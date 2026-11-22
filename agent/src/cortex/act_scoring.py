"""Act scoring: how likely the model finds each act's own words as its answer (no letters).

The live service lists the acts as letters (A., B., ...) and reads the next-token probability
of each letter. R4 (docs/mission-2026-11-21-progress.md) found that an edit to the layer's
weights cannot learn through that read-out while the letters are shuffled per question: the
"which act" -> "which letter" binding is done after the edited layer. Here each act is scored
by the mean log-probability of its own text as the answer, after a prompt that lists the acts
as plain bullets. An act's score does not depend on a letter, so an edit that favours "eat
when hungry" can carry over between menus.

One forward pass of the shared prompt (its key/value cache), then all acts as one batch of
continuations on that cache. The same function serves scoring (no grad) and teaching (grad
flows into an edit hooked on a down_proj, through the cache).
"""
import torch

import steer_trial as st


def prefix(case, acts, tok=None):
    tok = tok or st.tok
    lines = [case.get("job", ""), "", "Right now: " + case.get("situation", "")]
    mem = case.get("memories") or []
    if mem:
        if isinstance(mem, str):
            mem = [mem]
        lines += ["", "What I remember that fits:"] + [f"- {m}" for m in mem]
    lines += ["", "Which ONE of these should I do now?"] + [f"- {a}" for a in acts]
    lines += ["", "Answer with the action itself, word for word."]
    msgs = [{"role": "user", "content": "\n".join(lines)}]
    try:
        return tok.apply_chat_template(msgs, enable_thinking=False, add_generation_prompt=True, tokenize=False)
    except TypeError:
        return tok.apply_chat_template(msgs, add_generation_prompt=True, tokenize=False)


def act_logits(case, tok=None, model=None):
    """Mean log-probability of each act's text (in case["acts"] order) as the answer."""
    tok, model = tok or st.tok, model or st.model
    acts = case["acts"]
    pre = tok(prefix(case, acts, tok), return_tensors="pt").to("cuda")
    out = model(**pre, use_cache=True)
    past = out.past_key_values
    last = out.logits[0, -1].float().log_softmax(-1)  # predicts each act's first token
    conts = [tok(a, add_special_tokens=False)["input_ids"] for a in acts]
    n, T = len(acts), max(len(c) for c in conts)
    pad = tok.pad_token_id if tok.pad_token_id is not None else 0
    ids = torch.full((n, T), pad, device="cuda")
    mask = torch.zeros(n, T, dtype=torch.long, device="cuda")
    for i, c in enumerate(conts):
        ids[i, : len(c)] = torch.tensor(c, device="cuda")
        mask[i, : len(c)] = 1
    past.batch_repeat_interleave(n)
    P = pre["input_ids"].shape[1]
    full_mask = torch.cat([torch.ones(n, P, dtype=torch.long, device="cuda"), mask], 1)
    pos = torch.arange(P, P + T, device="cuda").unsqueeze(0).expand(n, T)
    o = model(input_ids=ids, attention_mask=full_mask, past_key_values=past, position_ids=pos, use_cache=False)
    lp = o.logits.float().log_softmax(-1)  # [n, T, V]: position t predicts token t+1
    scores = []
    for i, c in enumerate(conts):
        first = last[c[0]]
        rest = lp[i, torch.arange(len(c) - 1, device="cuda"), torch.tensor(c[1:], device="cuda")] if len(c) > 1 else lp.new_zeros(0)
        scores.append((first + rest.sum()) / len(c))
    return torch.stack(scores)


@torch.no_grad()
def score_case(case):
    """Same output as steer_trial.score_case, with act scoring in place of letters."""
    s = act_logits(case)
    probs = torch.softmax(s, -1).tolist()
    total = dict(zip(case["keys"], probs))
    pick = max(total, key=total.get)
    ok = pick in case["rightAny"] if case.get("rightAny") else pick == case["right"]
    return {"id": case["id"], "set": case["set"], "kind": case.get("kind"), "probs": {k: round(v, 4) for k, v in total.items()},
            "pick": pick, "right": case["right"], "rightAny": case.get("rightAny"), "ok": ok}


def act_loss(case):
    """Cross-entropy of the right act under act scoring (for teaching an edit)."""
    s = act_logits(case)
    return -torch.log_softmax(s, -1)[case["keys"].index(case["right"])]


def install():
    """Make nightly_write.score / steer_trial.score_case use act scoring in this process."""
    st.score_case = score_case


@torch.no_grad()
def selftest(case, tol=0.05):
    """The cached batch must agree with scoring each act as one full sequence (checked before every run)."""
    fast = act_logits(case).tolist()
    pre = st.tok(prefix(case, case["acts"]), return_tensors="pt")["input_ids"][0].tolist()
    slow = []
    for a in case["acts"]:
        c = st.tok(a, add_special_tokens=False)["input_ids"]
        lp = st.model(input_ids=torch.tensor([pre + c], device="cuda")).logits[0].float().log_softmax(-1)
        slow.append(float(sum(lp[len(pre) - 1 + j, t] for j, t in enumerate(c)) / len(c)))
    worst = max(abs(x - y) for x, y in zip(fast, slow))
    print(f"[act] selftest on {case['id']}: worst gap {worst:.4f} (cached {[round(x, 3) for x in fast]}, "
          f"full {[round(x, 3) for x in slow]})", flush=True)
    assert worst < tol, "cached act scoring disagrees with full sequences"

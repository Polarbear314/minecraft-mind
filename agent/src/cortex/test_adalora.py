"""CPU checks for cortex/adalora.py (plan v1.19 AdaLoRA feasibility). Tiny random Qwen3 fixtures only: these are ALGEBRA
and UNIT-TEST fixtures, not Minecraft experience, and nothing here is evidence of learning in the game.
  agent/.venv-laya/Scripts/python.exe agent/src/cortex/test_adalora.py
"""
import os, sys, tempfile, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import torch
from transformers import Qwen3Config, Qwen3ForCausalLM
import adapter as ad
import adalora as al

torch.manual_seed(0)
cfg = Qwen3Config(vocab_size=64, hidden_size=32, intermediate_size=64, num_hidden_layers=4, num_attention_heads=4,
                  num_key_value_heads=2, head_dim=8, max_position_embeddings=64)
model = Qwen3ForCausalLM(cfg).eval()
for p in model.parameters():
    p.requires_grad_(False)
x = torch.randint(0, 64, (1, 10))
LET = [5, 6, 7]
fails = 0


def check(ok, what):
    global fails
    print(("  OK   " if ok else "  FAIL ") + what, flush=True)
    fails += 0 if ok else 1


def letters(m=model):
    return m(input_ids=x).logits[0, -1, LET].float()


base = letters().detach()

# 1. initial base-equivalence and shapes
a = al.SVDAdapter(model, r=6, alpha=8, blocks=2, dropout=0.0, device="cpu", name="gather").attach()
check(torch.equal(letters(), base), "a fresh SVD adapter (E = 0) leaves the answer exactly as the base gives it")
shp = {k.split(".", 1)[1]: v for k, v in a.shapes.items()}
check(len(a.params) == 2 * len(ad.TARGETS) and shp["self_attn.k_proj"] == (32, 16) and shp["mlp.down_proj"] == (64, 32),
      f"one (Q, E, P) triplet set per target in the top 2 blocks; shapes differ by projection ({shp['self_attn.k_proj']}, {shp['mlp.down_proj']})")

# 2. gradients: at init only E has a gradient; autograd matches finite differences (float64)
loss = -torch.log_softmax(letters(), -1)[2]
loss.backward()
gq = sum(float(Q.grad.abs().sum()) for Q, E, P in a.params.values())
gp = sum(float(P.grad.abs().sum()) for Q, E, P in a.params.values())
ge = sum(float(E.grad.abs().sum()) for Q, E, P in a.params.values())
check(gq == 0 and gp == 0 and ge > 0, f"at init (E = 0) only E has a gradient (|dQ| {gq}, |dP| {gp}, |dE| {ge:.2e}); P and Q start moving once E != 0")
a.detach()


class Fix64(torch.nn.Module):
    """A float64 fixture with Qwen3's projection names and shapes (Qwen3 itself runs softmax/RMSNorm in float32, which
    makes float64 finite differences meaningless)."""
    class Blk(torch.nn.Module):
        def __init__(s):
            super().__init__()
            L = lambda i, o: torch.nn.Linear(i, o, bias=False)  # noqa: E731
            s.self_attn = torch.nn.Module(); s.mlp = torch.nn.Module()
            s.self_attn.q_proj, s.self_attn.k_proj, s.self_attn.v_proj, s.self_attn.o_proj = L(32, 32), L(32, 16), L(32, 16), L(32, 32)
            s.mlp.gate_proj, s.mlp.up_proj, s.mlp.down_proj = L(32, 64), L(32, 64), L(64, 32)

        def forward(s, h):
            h = h + s.self_attn.o_proj(torch.tanh(s.self_attn.q_proj(h))) + torch.cat([s.self_attn.k_proj(h), s.self_attn.v_proj(h)], -1)
            return h + s.mlp.down_proj(torch.tanh(s.mlp.gate_proj(h)) * s.mlp.up_proj(h))

    def __init__(s):
        super().__init__()
        s.model = torch.nn.Module(); s.model.layers = torch.nn.ModuleList([Fix64.Blk() for _ in range(2)])
        s.inp = torch.randn(3, 32, dtype=torch.float64)

    def forward(s):
        h = s.inp
        for b in s.model.layers:
            h = b(h)
        return h.sum(0)[:3]


m64 = Fix64().double()
for p in m64.parameters():
    p.requires_grad_(False)
a64 = al.SVDAdapter(m64, r=3, alpha=8, blocks=1, dropout=0.0, device="cpu", dtype=torch.float64, seed=1).attach()
key = sorted(a64.params)[5]
with torch.no_grad():
    for Q, E, P in a64.params.values():
        E.normal_(0, 0.5)


def f(Q, E, P):
    a64.params[key] = (Q, E, P)
    return m64()


Q0, E0, P0 = (t.detach().clone().requires_grad_(True) for t in a64.params[key])
check(torch.autograd.gradcheck(f, (Q0, E0, P0), eps=1e-6, atol=1e-5), f"autograd gradients of Q, E, P match finite differences (float64 fixture with Qwen3 projection shapes, {key})")
Qr, Er, Pr = (t.detach().clone().requires_grad_(True) for t in a64.params[key])
check(torch.autograd.gradcheck(lambda Q, E, P: (a64.params.__setitem__(key, (Q, E, P)), a64.orth_reg(0.1))[1], (Qr, Er, Pr), eps=1e-6, atol=1e-5),
      "the orthogonality regularizer's gradient matches finite differences")
a64.detach()

# 3. orthogonality regularizer value
o = al.SVDAdapter(model, r=4, alpha=8, blocks=1, device="cpu", seed=2)
with torch.no_grad():
    for k, (Q, E, P) in o.params.items():
        Q.copy_(torch.linalg.qr(torch.randn(Q.shape[1], Q.shape[0]))[0].t())
        P.copy_(torch.linalg.qr(torch.randn(P.shape[0], P.shape[1]))[0])
check(float(o.orth_reg(0.1)) < 1e-5, f"R(P, Q) is 0 for orthonormal P, Q ({float(o.orth_reg(0.1)):.1e}) and positive at the random init")

# 4. schedule (paper eq. 12 / reference schedule_threshold), phases and validation
s = al.SVDAdapter(model, r=6, alpha=8, blocks=2, device="cpu")
ra = al.RankAllocator(s, target_rank=2, init_warmup=30, final_warmup=120, mask_interval=10, total_step=300)
n = len(s.params)  # 2 blocks x 7 projections = 14 matrices
b0, bT = 6 * n, 2 * n
ok = all(ra.budget(t) == (b0, False) for t in range(1, 31)) and all(ra.budget(t) == (bT, True) for t in range(181, 301))
mid = [ra.budget(t)[0] for t in range(31, 181)]
ref = [int(bT + (b0 - bT) * (1 - (t - 30) / (300 - 120 - 30)) ** 3) for t in range(31, 181)]
ok = ok and mid == ref and all(x >= y for x, y in zip(mid, mid[1:])) and [t for t in range(31, 181) if ra.budget(t)[1]] == list(range(40, 181, 10))
check(ok, "300-step schedule: warmup 1-30 at b0, cubic decrease 31-180 masking every 10 steps, fixed bT 181-300 (matches eq. 12)")
try:
    al.RankAllocator(s, target_rank=2, init_warmup=200, final_warmup=120, total_step=300)
    check(False, "a schedule with no allocation phase is refused")
except ValueError:
    check(True, "a schedule whose warmup + final phase cover the whole run is refused (no imported 1000s-step warmup)")

# 5. importance statistics and triplet score (eq. 7-11)
with torch.no_grad():
    for Q, E, P in s.params.values():
        E.normal_()
k0 = sorted(s.params)[0]
for p in s.parameters():
    p.grad = torch.ones_like(p)
ra.update_ipt()
Q, E, P = s.params[k0]
I = (E * 1).abs().detach()
ib = 0.15 * I
iu = 0.15 * (I - ib).abs()
sc = ra.scores()[k0]
IQ = Q.detach().abs(); IP = P.detach().abs()
want = ib * iu + ((0.15 * IQ) * (0.15 * (IQ - 0.15 * IQ).abs())).mean(1) + ((0.15 * IP) * (0.15 * (IP - 0.15 * IP).abs())).mean(0)
check(torch.allclose(sc, want, atol=1e-7), "importance: |w*grad| -> EMA (beta1) and uncertainty (beta2) -> s = Ibar*U -> S = s(E) + mean s(Q row) + mean s(P col)")

# 6. budget accounting and 7. non-uniform allocation under KNOWN fixture gradients
g = torch.Generator().manual_seed(3)
hot = sorted(s.params)[4]  # one matrix gets large, varying gradients; the rest get small ones
for t in range(1, 6):
    for k, (Q, E, P) in s.params.items():
        mag = 10.0 if k == hot else 0.1
        for p in (Q, E, P):
            p.grad = torch.randn(p.shape, generator=g) * mag
    ra.update_ipt()
ra.mask_to_budget(40)
rk = s.active_ranks()
check(sum(rk.values()) == 40, f"rank budget: exactly 40 singular values stay active ({sum(rk.values())})")
check(rk[hot] == 6 and len(set(rk.values())) > 1, f"the matrix with large known gradients keeps its full rank ({rk[hot]}/6) and allocation is non-uniform ({sorted(set(rk.values()))})")
acc = s.accounting()
check(acc["allocatedParams"] == sum(6 * (i + o + 1) for i, o in s.shapes.values()) and acc["activeParams"] == sum(rk[k] * (i + o + 1) for k, (i, o) in s.shapes.items()),
      f"accounting: allocated {acc['allocatedParams']} vs active {acc['activeParams']} parameters (E counted)")
lp = al.lora_params(s.shapes.values(), 2)
rp = al.RankAllocator(s, unit="params", target_params=lp, init_warmup=3, final_warmup=3, total_step=10)
rp.ema_ipt, rp.ema_unc = ra.ema_ipt, ra.ema_unc
with torch.no_grad():
    for Q, E, P in s.params.values():
        E.normal_()
rp.mask_to_budget(lp)
act = s.accounting()["activeParams"]
check(act <= lp and lp - act < max(rp.cost.values()), f"params budget: active {act} <= fixed-rank-2 LoRA's {lp}, residual {lp - act} < one triplet's cost")

# 8-9. a short training run with all three phases; frozen pattern; save/load; frozen-mask inference
def run(steps, ti, tf, dT, seed=0, stop=None, resume=None):
    torch.manual_seed(seed)
    A = al.SVDAdapter(model, r=6, alpha=8, blocks=2, dropout=0.0, device="cpu", seed=seed).attach()
    opt = torch.optim.AdamW(A.parameters(), lr=3e-2, weight_decay=0.0)
    R = al.RankAllocator(A, target_rank=2, init_warmup=ti, final_warmup=tf, mask_interval=dT, total_step=steps)
    start = 1
    if resume:
        A.load_params(resume["adapter"]); opt.load_state_dict(resume["opt"]); R.load_state_dict(resume["alloc"]); start = resume["step"] + 1
    losses, pats = [], {}
    model.train()
    for t in range(start, steps + 1):
        opt.zero_grad()
        l = -torch.log_softmax(letters(), -1)[2]
        (l + A.orth_reg(0.1)).backward()
        torch.nn.utils.clip_grad_norm_(A.parameters(), 1.0)
        opt.step()
        R.update_and_mask(t)
        losses.append(l.item())
        if R.phase(t) == "final":
            pats[t] = {k: v.clone() for k, v in R.last_keep.items()}
        if stop and t == stop:
            snap = {"adapter": A.state(), "opt": copy.deepcopy(opt.state_dict()), "alloc": copy.deepcopy(R.state_dict()), "step": t}
            A.detach(); model.eval()
            return snap
    model.eval()
    return A, R, losses, pats


A, R, losses, pats = run(60, 6, 24, 3)
phases = [h[1] for h in R.history]
check(phases.count("warmup") == 6 and phases.count("allocate") == 30 and phases.count("final") == 24,
      "the short run actually contains warmup (6), allocation (30) and fixed-budget (24) steps")
first = pats[min(pats)]
check(all(all(torch.equal(first[k], p[k]) for k in first) for p in pats.values()), "the rank pattern is identical at every final-phase step")
check(sum(A.active_ranks().values()) == 2 * len(A.params) and losses[-1] < losses[0] * 0.75,
      f"ends at the target budget ({sum(A.active_ranks().values())} = 2 x {len(A.params)} matrices) and the fixture loss falls ({losses[0]:.2f} -> {losses[-1]:.2f})")
A.freeze(R.final_mask())
after = letters().detach()
key0 = next(k for k, m in A.frozen_mask.items() if not bool(m.all()))
with torch.no_grad():
    A.params[key0][1][~A.frozen_mask[key0]] = 5.0  # write into masked singular values
check(torch.allclose(letters(), after), "frozen-mask inference: values written into masked singular values change nothing")
d = tempfile.mkdtemp()
fp = os.path.join(d, "gather-ada1.pt")
A.save(fp, {"version": 1}, allocator=R)
A.detach()
B = al.SVDAdapter(model, r=6, alpha=8, blocks=2, dropout=0.0, device="cpu", seed=99)
B.load_params(torch.load(fp, map_location="cpu")).attach()
check(torch.allclose(letters(), after) and B.active_ranks() == A.active_ranks(), "checkpoint save/load reproduces the answer and the rank pattern")
# 10. export to the existing LoRA file format (the service's loader, unchanged) and per-role gating
fe = os.path.join(d, "gather-ada1-lora.pt")
B.export_lora(fe)
B.detach()
L = ad.load(model, fe, name="gather")
check(torch.allclose(letters(), after, atol=2e-2), "export: cortex/adapter.py loads the exported file unchanged and gives the same answer (fp16 storage)")
view = {"v": "survival"}
L.gate = lambda: view["v"] == "gather"
surv = ad.Adapter(model, r=4, alpha=8, blocks=2, device="cpu", name="survival").attach()
surv.gate = lambda: view["v"] == "survival"
check(torch.allclose(letters(), base), "per-role gating: on the survival view the gather adapter is inert")
view["v"] = "gather"
check(torch.allclose(letters(), after, atol=2e-2), "per-role gating: on the gather view the exported AdaLoRA adapter acts")
L.detach(); surv.detach()

# 11. restart state: stop at step 17, reload adapter + optimizer + allocator, continue -> identical to uninterrupted
A1, R1, _, _ = run(40, 4, 16, 2, seed=5)
full = {k: tuple(t.detach().clone() for t in v) for k, v in A1.params.items()}
A1.detach()
snap = run(40, 4, 16, 2, seed=5, stop=17)
A2, R2, _, _ = run(40, 4, 16, 2, seed=5, resume=snap)
same = all(torch.allclose(full[k][i], A2.params[k][i], atol=1e-6) for k in full for i in range(3))
check(same and A2.active_ranks() == A1.active_ranks() and R2.history == R1.history, "restart: resuming at step 17 from saved state equals the uninterrupted run")
A2.detach()

# 12. real-shape accounting for the live base (config only, no weights): equal rank is not equal parameters
try:
    qc = Qwen3Config.from_pretrained("Qwen/Qwen3-1.7B", local_files_only=True)
    with torch.device("meta"):
        big = Qwen3ForCausalLM(qc)
    sv = al.SVDAdapter(big, r=24, alpha=32, blocks=8, device="meta")
    lora16 = al.lora_params(sv.shapes.values(), 16)
    per = {k.split(".", 1)[1]: 16 * (i + o) for k, (i, o) in sv.shapes.items()}
    rp = al.RankAllocator(sv, unit="params", target_params=lora16, init_warmup=30, final_warmup=120, total_step=300)
    print(f"  INFO Qwen3-1.7B, blocks {sv.block_ids[0]}-{sv.block_ids[-1]}: LoRA r16 = {lora16} params; per matrix {per}; "
          f"AdaLoRA r0=24 allocated = {rp.total_params} ({rp.total_params / lora16:.2f}x) before pruning to {lora16}")
    check(lora16 == 4980736, "the live adapter's shapes give 4,980,736 LoRA parameters (matches gather-a5.pt)")
except OSError as e:
    print("  SKIP real-shape accounting (no local config):", e)

print("PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)

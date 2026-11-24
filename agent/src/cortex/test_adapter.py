"""CPU checks for cortex/adapter.py on a tiny random Qwen3 (no download, no GPU):
  python agent/src/cortex/test_adapter.py
A fresh adapter changes nothing; training changes the weights and the answer; save/load reproduces it;
a disabled adapter gives the base back; two adapters on one base act only when enabled; rollback restores."""
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import torch
from transformers import Qwen3Config, Qwen3ForCausalLM
import adapter as ad

torch.manual_seed(0)
cfg = Qwen3Config(vocab_size=64, hidden_size=32, intermediate_size=64, num_hidden_layers=4, num_attention_heads=4,
                  num_key_value_heads=2, head_dim=8, max_position_embeddings=64)
model = Qwen3ForCausalLM(cfg).eval()
for p in model.parameters():
    p.requires_grad_(False)
x = torch.randint(0, 64, (1, 10))
LET = [5, 6, 7]  # the "letters"
fails = 0


def check(ok, what):
    global fails
    print(("  OK   " if ok else "  FAIL ") + what)
    fails += 0 if ok else 1


def letters():
    return model(input_ids=x).logits[0, -1, LET].float()


base = letters().detach()
a = ad.Adapter(model, r=4, alpha=8, blocks=2, device="cpu", name="gather").attach()
check(torch.allclose(letters(), base), "a fresh adapter (B = 0) leaves the answer exactly as the base gives it")
check(len(a.params) == 2 * len(ad.TARGETS), "one A/B pair per target projection in the top blocks")
opt = torch.optim.AdamW(a.parameters(), lr=5e-2)
model.train()
losses = []
for _ in range(200):
    loss = -torch.log_softmax(letters(), -1)[2]
    opt.zero_grad(); loss.backward(); opt.step(); losses.append(loss.item())
model.eval()
after = letters().detach()
check(losses[-1] < losses[0] * 0.75 and a.norm() > 0, f"training moves the weights (|BA| {a.norm():.3f}) and the loss falls ({losses[0]:.2f} -> {losses[-1]:.2f})")
check(int(after.argmax()) == 2 and int(base.argmax()) != 2, f"training turns the pick from {int(base.argmax())} to the trained answer 2")
d = tempfile.mkdtemp()
f = os.path.join(d, "gather-a1.pt")
a.save(f, {"version": 1})
a.enabled = False
check(torch.allclose(letters(), base), "a disabled adapter gives the base model back")
a.detach()
b = ad.load(model, f, name="gather")
check(torch.allclose(letters(), after, atol=1e-2), "a saved adapter loaded from file gives the same answer (fp16 storage)")
fresh = ad.Adapter(model, r=4, alpha=8, blocks=2, device="cpu", name="survival").attach()
b.enabled, fresh.enabled = False, True
check(torch.allclose(letters(), base), "two adapters on one base: only the enabled one acts (the other is a no-op)")
fresh.enabled, b.enabled = False, True
check(torch.allclose(letters(), after, atol=1e-2), "switching back to the trained adapter restores its answer")
# rollback: a version 2 trained further, then the version 1 file reloaded
opt = torch.optim.AdamW([p.requires_grad_(True) for p in b.parameters()], lr=5e-2)
model.train()
for _ in range(30):
    loss = -torch.log_softmax(letters(), -1)[0]
    opt.zero_grad(); loss.backward(); opt.step()
model.eval()
v2 = letters().detach()
b.load_params(torch.load(f))
check(not torch.allclose(v2, after, atol=1e-2) and torch.allclose(letters(), after, atol=1e-2), "rollback: reloading version 1 undoes version 2")
active = {"view": "survivala"}
b.gate = lambda: active["view"] == "gathera"
check(torch.allclose(letters(), base), "service gate: an adapter is silent while another view is asked")
active["view"] = "gathera"
check(torch.allclose(letters(), after, atol=1e-2), "service gate: the adapter acts while its own view is asked")
print(f"\n{fails} failure(s)")
sys.exit(1 if fails else 0)

"""Derive exu_sp4env.js from sp4/sp4env.js by asserted substitutions only (PROTOCOL.md §6): own home sandbox/exu-ret, flat
arena ports 25587/25597. Behaviour, observation, motors, scenarios and episode logic unchanged.  python make_ret_env.py"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(HERE, "..", "sp4", "sp4env.js"), encoding="utf8", newline="").read()


def sub(a, b, count=1):
    global s
    n = s.count(a)
    assert n == count, (a[:70], n)
    s = s.replace(a, b)


sub("const HOME = path.join(M, 'sandbox', 'sp4');", "const HOME = path.join(M, 'sandbox', 'exu-ret'); // EXU retention copy (make_ret_env.py)")
sub("MC_PORT: WORLD === 'nat' ? 25571 : 25570, RCON_PORT: WORLD === 'nat' ? 25581 : 25580,", "MC_PORT: WORLD === 'nat' ? 25588 : 25587, RCON_PORT: WORLD === 'nat' ? 25598 : 25597,")
sub("const l = `[sp4:${WORLD}] ${iso()} ${s}`;", "const l = `[exu-ret:${WORLD}] ${iso()} ${s}`;")
open(os.path.join(HERE, "exu_sp4env.js"), "w", encoding="utf8", newline="").write(s)
print("exu_sp4env.js written")

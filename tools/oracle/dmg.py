"""実装から独立したダメージ計算器。計画に書く期待値（乱数 16 個）を出すためのもの。

pokewiki のダメージ計算式（【1】〜【16】）を Python で実装している。src/domain の
実装とは別物なので、両者が一致して初めて期待値として使う。食い違ったら止めて原因を調べる。

使い方（リポジトリのルートで）:
    python3 tools/oracle/dmg.py '{"power": 90, "a": 152, "d": 120, "stab": 1.5, "eff": 2.0}'
"""
import math, sys, json
from pathlib import Path

NATURES = {  # (up, down)
    "Timid": ("s", "a"), "Impish": ("b", "c"), "Adamant": ("a", "c"), "Jolly": ("s", "c"),
    "Modest": ("c", "a"), "Bold": ("b", "a"), "Calm": ("d", "a"), "Careful": ("d", "c"),
    "Hardy": (None, None),
}

def rhd(x):
    f = math.floor(x)
    return f + 1 if x - f > 0.5 else f

def stats(base, sp, nature):
    up, down = NATURES[nature]
    out = {"h": base["h"] + sp["h"] + 75}
    for k in "abcds":
        v = base[k] + sp[k] + 20
        if k == up: v = math.floor(v * 1.1)
        elif k == down: v = math.floor(v * 0.9)
        out[k] = v
    return out

def damage(power, a, d, *, stab=1.0, eff=1.0, power_mod=1.0, attack_mod=1.0, defense_mod=1.0,
           damage_mod=1.0, spread=1.0, crit=1.0, burn=1.0, weather_weak=1.0, weather_strong=1.0,
           parental=1.0, level=50):
    a = rhd(a * attack_mod)
    d = rhd(d * defense_mod)
    fp = rhd(power * power_mod)
    s1 = math.floor(level * 2 / 5 + 2)
    s2 = math.floor(s1 * fp * a / d)
    s3 = math.floor(s2 / 50 + 2)
    s4 = rhd(s3 * spread); s5 = rhd(s4 * parental); s6 = rhd(s5 * weather_weak)
    s7 = rhd(s6 * weather_strong); s9 = rhd(s7 * crit)
    rolls = []
    for i in range(16):
        s10 = math.floor(s9 * (i + 85) / 100)
        s11 = rhd(s10 * stab); s12 = math.floor(s11 * eff); s13 = rhd(s12 * burn)
        rolls.append(rhd(s13 * damage_mod))
    return rolls, dict(a=a, d=d, fp=fp, s3=s3, s9=s9)

TYPES_PATH = Path(__file__).resolve().parents[2] / "src" / "data" / "types.json"
TYPES = json.load(open(TYPES_PATH, encoding="utf-8"))
def eff(move_type, defender_types):
    """Type effectiveness from the repo's own chart (never hand-enter it)."""
    e = 1.0
    for t in defender_types:
        e *= TYPES[move_type]["matchups"].get(t, 1.0)
    return e

if __name__ == "__main__":
    kw = json.loads(sys.argv[1])
    print(damage(**kw))

import { describe, expect, it } from "vitest"
import {
    type BatchResult,
    formatBatch,
    formatCriticalHit,
    formatDamage,
    formatDamageRange,
    formatKnockOut,
    formatKnockOutStatPoints,
    formatPercent,
    formatRealStats,
    formatResidualDamage,
    formatSurvivalStatPoints,
    formatTurnOrder,
    toKnockOutJson,
} from "@/cli/format"
import type { DamageSummary, KnockOut, MoveId, PokemonId } from "@/index"

const luminaCrashSummary: DamageSummary = {
    minDamage: 45,
    maxDamage: 54,
    minDamageRatio: 45 / 215,
    maxDamageRatio: 54 / 215,
    minRemainingHp: 161,
    maxRemainingHp: 170,
}
const luminaCrashKnockOut: KnockOut = {
    guaranteedHits: 5,
    possibleHits: 4,
    possibleHitsProbability: 1 / 65536,
}

describe("formatRealStats", () => {
    it("桁が揃っていれば余分な空白を入れずHからSの順に並べること", () => {
        expect(
            formatRealStats({ h: 99, a: 88, b: 77, c: 66, d: 55, s: 44 }),
        ).toBe(["H 99", "A 88", "B 77", "C 66", "D 55", "S 44"].join("\n"))
    })

    it("桁が違えば数値を右揃えにすること", () => {
        expect(
            formatRealStats({ h: 202, a: 72, b: 108, c: 121, d: 80, s: 144 }),
        ).toBe(
            ["H 202", "A  72", "B 108", "C 121", "D  80", "S 144"].join("\n"),
        )
    })
})

describe("formatPercent", () => {
    it("割合を小数第1位までの%にすること", () => {
        expect(formatPercent(45 / 215, "ja")).toBe("20.9%")
    })

    it("割り切れても小数第1位まで出すこと", () => {
        expect(formatPercent(1, "ja")).toBe("100.0%")
    })

    it("0.0%に丸まる0でない割合は0.1%未満と出すこと", () => {
        expect(formatPercent(1 / 65536, "ja")).toBe("0.1% 未満")
        expect(formatPercent(0.0004999, "ja")).toBe("0.1% 未満")
    })

    it("0.05%からは0.1%と出すこと", () => {
        expect(formatPercent(0.0005, "ja")).toBe("0.1%")
    })

    it("100.0%に丸まる1未満の割合は99.9%超と出すこと", () => {
        expect(formatPercent(1 - 1 / 65536, "ja")).toBe("99.9% 超")
        expect(formatPercent(0.9995, "ja")).toBe("99.9% 超")
    })

    it("99.95%未満は99.9%と出すこと", () => {
        expect(formatPercent(0.99949, "ja")).toBe("99.9%")
    })

    it("1を超える割合はそのまま出すこと", () => {
        expect(formatPercent(188 / 166, "ja")).toBe("113.3%")
    })

    it("0は0.0%になること", () => {
        expect(formatPercent(0, "ja")).toBe("0.0%")
    })
})

describe("formatKnockOut", () => {
    it("確定数と乱数n発が同じなら確定数だけ出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 4,
                    possibleHits: 4,
                    possibleHitsProbability: 1,
                },
                "ja",
            ),
        ).toBe("確定 4 発")
    })

    it("確定数と乱数n発が違えば両方と確率を出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 5,
                    possibleHits: 4,
                    possibleHitsProbability: 1 / 65536,
                },
                "ja",
            ),
        ).toBe("確定 5 発 / 乱数 4 発 (0.1% 未満)")
    })

    it("確率0は倒せないと出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 100,
                    possibleHits: 100,
                    possibleHitsProbability: 0,
                },
                "ja",
            ),
        ).toBe("倒せない")
    })
})

describe("toKnockOutJson", () => {
    it("確率0は確定数と乱数n発をnullにすること", () => {
        expect(
            toKnockOutJson({
                guaranteedHits: 100,
                possibleHits: 100,
                possibleHitsProbability: 0,
            }),
        ).toStrictEqual({
            guaranteedHits: null,
            possibleHits: null,
            possibleHitsProbability: 0,
        })
    })

    it("倒せる見込みがあれば確定数と乱数n発をそのまま返すこと", () => {
        expect(toKnockOutJson(luminaCrashKnockOut)).toStrictEqual(
            luminaCrashKnockOut,
        )
    })
})

describe("formatDamage", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]

    it("乱数と最小最大と確定数を3行にすること", () => {
        expect(
            formatDamage(
                luminaCrashRolls,
                luminaCrashSummary,
                luminaCrashKnockOut,
                "ja",
            ),
        ).toBe(
            [
                "45 45 46 46 48 48 48 49 49 49 51 51 51 52 52 54",
                "45 - 54 (20.9% - 25.1%)",
                "確定 5 発 / 乱数 4 発 (0.1% 未満)",
            ].join("\n"),
        )
    })

    it("相性が0で倒せなければ確定数の代わりに効果なしと出すこと", () => {
        expect(
            formatDamage(
                Array.from({ length: 16 }, () => 0),
                {
                    minDamage: 0,
                    maxDamage: 0,
                    minDamageRatio: 0,
                    maxDamageRatio: 0,
                    minRemainingHp: 215,
                    maxRemainingHp: 215,
                },
                {
                    guaranteedHits: 100,
                    possibleHits: 100,
                    possibleHitsProbability: 0,
                },
                "ja",
                0,
            ).split("\n")[2],
        ).toBe("効果なし")
    })

    it("末尾に改行を付けないこと", () => {
        expect(
            formatDamage(
                luminaCrashRolls,
                luminaCrashSummary,
                luminaCrashKnockOut,
                "ja",
            ).endsWith("\n"),
        ).toBe(false)
    })
})

describe("formatDamageRange", () => {
    it("最小最大と割合を1行にすること", () => {
        expect(formatDamageRange(luminaCrashSummary, "ja")).toBe(
            "45 - 54 (20.9% - 25.1%)",
        )
    })
})

describe("formatResidualDamage", () => {
    it("使用のあいだの列が無ければ1回目の使用の前の1行だけにすること", () => {
        expect(
            formatResidualDamage({ beforeFirstUse: [], betweenUses: [] }, "ja"),
        ).toBe("1 回目の使用の前の定数ダメージ: なし")
    })

    it("出どころと増減を読点でつなぎ何も無ければなしと出すこと", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [
                        { effectId: "stealth-rock", hpChange: -26 },
                        { effectId: "spikes", hpChange: -26 },
                    ],
                    betweenUses: [[]],
                },
                "ja",
            ),
        ).toBe(
            [
                "1 回目の使用の前の定数ダメージ: ステルスロック -26、まきびし -26",
                "1 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
        )
    })

    it("同じ並びが続く回を1行にまとめること", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [],
                    betweenUses: [
                        [{ effectId: "bind", hpChange: -26 }],
                        [{ effectId: "bind", hpChange: -26 }],
                        [{ effectId: "bind", hpChange: -26 }],
                        [{ effectId: "bind", hpChange: -26 }],
                        [],
                        [],
                    ],
                },
                "ja",
            ),
        ).toBe(
            [
                "1 回目の使用の前の定数ダメージ: なし",
                "1〜4 回目の使用のあとの定数ダメージ: バインド -26",
                "5 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
        )
    })

    it("変わる回は1行ずつ出し最後に続く回を以降にまとめること", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [],
                    betweenUses: [
                        [{ effectId: "badly-poisoned", hpChange: -7 }],
                        [{ effectId: "badly-poisoned", hpChange: -14 }],
                        [{ effectId: "badly-poisoned", hpChange: -14 }],
                    ],
                },
                "ja",
            ),
        ).toBe(
            [
                "1 回目の使用の前の定数ダメージ: なし",
                "1 回目の使用のあとの定数ダメージ: もうどく -7",
                "2 回目以降の使用のあとの定数ダメージ: もうどく -14",
            ].join("\n"),
        )
    })

    it("とくせいともちものはデータの名前で出し回復に＋を付けること", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [],
                    betweenUses: [
                        [
                            { abilityId: "Poison-Heal", hpChange: 14 },
                            { itemId: "Leftovers", hpChange: 7 },
                        ],
                    ],
                },
                "ja",
            ),
        ).toBe(
            [
                "1 回目の使用の前の定数ダメージ: なし",
                "1 回目以降の使用のあとの定数ダメージ: ポイズンヒール +14、たべのこし +7",
            ].join("\n"),
        )
    })

    it.each([
        ["sandstorm", -7, "1 回目の使用の前の定数ダメージ: すなあらし -7"],
        [
            "grassy-terrain",
            7,
            "1 回目の使用の前の定数ダメージ: グラスフィールド +7",
        ],
        ["poison", -14, "1 回目の使用の前の定数ダメージ: どく -14"],
        ["burn", -7, "1 回目の使用の前の定数ダメージ: やけど -7"],
    ] as const)("%sの出どころを日本語の名前で出すこと", (effectId, hpChange, expected) => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [{ effectId, hpChange }],
                    betweenUses: [],
                },
                "ja",
            ),
        ).toBe(expected)
    })

    it("末尾に改行を付けないこと", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [],
                    betweenUses: [[]],
                },
                "ja",
            ).endsWith("\n"),
        ).toBe(false)
    })
})

describe("formatCriticalHit", () => {
    it("ランク0は符号を付けずに急所率を分数で出すこと", () => {
        expect(
            formatCriticalHit(
                {
                    kind: "chance",
                    stage: 0,
                    chance: { criticals: 1, outOf: 24 },
                },
                "ja",
            ),
        ).toBe("急所率: 1/24（ランク 0）")
    })

    it("ランク1は+を付けて急所率を分数で出すこと", () => {
        expect(
            formatCriticalHit(
                {
                    kind: "chance",
                    stage: 1,
                    chance: { criticals: 1, outOf: 8 },
                },
                "ja",
            ),
        ).toBe("急所率: 1/8（ランク +1）")
    })

    it("ランク2は1/2と出すこと", () => {
        expect(
            formatCriticalHit(
                {
                    kind: "chance",
                    stage: 2,
                    chance: { criticals: 1, outOf: 2 },
                },
                "ja",
            ),
        ).toBe("急所率: 1/2（ランク +2）")
    })

    it("ランクによる確定急所は必ず急所とランクを出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "always", cause: "stage", stage: 3 },
                "ja",
            ),
        ).toBe("急所率: 必ず急所（ランク +3）")
    })

    it("とくせいによる確定急所は必ず急所ととくせいの名前を出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "always", cause: "ability", abilityId: "Merciless" },
                "ja",
            ),
        ).toBe("急所率: 必ず急所（ひとでなし）")
    })

    it("とくせいによる急所無効は急所に当たらないととくせいの名前を出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "never", cause: "ability", abilityId: "Shell-Armor" },
                "ja",
            ),
        ).toBe("急所率: 急所に当たらない（シェルアーマー）")
    })

    it("固定ダメージの技は急所に当たらないと固定ダメージを出すこと", () => {
        expect(
            formatCriticalHit({ kind: "never", cause: "fixed-damage" }, "ja"),
        ).toBe("急所率: 急所に当たらない（固定ダメージ）")
    })
})

describe("formatSurvivalStatPoints", () => {
    const spOf = (h: number, b: number) => ({
        h,
        a: 0,
        b,
        c: 0,
        d: 0,
        s: 0,
    })

    it("合計が最小の組が複数あればどれにも印を付けること", () => {
        expect(
            formatSurvivalStatPoints(
                2,
                {
                    defenseStatKey: "b",
                    statPoints: [spOf(0, 10), spOf(4, 6), spOf(9, 2)],
                },
                "ja",
            ),
        ).toBe(
            [
                "2 回の使用まで確定で耐える H と B の能力ポイント",
                "H 0 + B 10 = 10 (最小)",
                "H 4 + B 6 = 10 (最小)",
                "H 9 + B 2 = 11",
            ].join("\n"),
        )
    })

    it("満たす組が無ければなしの行を出すこと", () => {
        expect(
            formatSurvivalStatPoints(
                4,
                {
                    defenseStatKey: "d",
                    statPoints: [],
                },
                "ja",
            ),
        ).toBe("4 回の使用まで確定で耐える H と D の能力ポイント\nなし")
    })
})

describe("formatKnockOutStatPoints", () => {
    it("火力調整の最小の能力ポイントを1行にすること", () => {
        expect(
            formatKnockOutStatPoints(
                4,
                {
                    attackStatKey: "a",
                    statPoints: { h: 2, a: 9, b: 0, c: 0, d: 0, s: 32 },
                },
                "ja",
            ),
        ).toBe("4 回の使用までに確定で倒す A の能力ポイント: 9")
    })

    it("火力調整で満たす値が無ければなしと書くこと", () => {
        expect(
            formatKnockOutStatPoints(
                3,
                {
                    attackStatKey: "a",
                    statPoints: undefined,
                },
                "ja",
            ),
        ).toBe("3 回の使用までに確定で倒す A の能力ポイント: なし")
    })
})

describe("formatTurnOrder", () => {
    it("優先度と素早さと先に動く確率を3行にすること", () => {
        expect(
            formatTurnOrder(
                {
                    attackerPriority: 0,
                    defenderPriority: 0,
                    attackerSpeed: 144,
                    defenderSpeed: 67,
                    attackerMovingBeforeDefenderProbability: 1,
                },
                "ja",
            ),
        ).toBe(
            "優先度: 攻撃側 0 / 防御側 0\n素早さ: 攻撃側 144 / 防御側 67\n攻撃側が防御側より先に動く確率: 100.0%",
        )
    })

    it("正の優先度に+を付け負の優先度は-のまま出すこと", () => {
        expect(
            formatTurnOrder(
                {
                    attackerPriority: 2,
                    defenderPriority: -7,
                    attackerSpeed: 67,
                    defenderSpeed: 144,
                    attackerMovingBeforeDefenderProbability: 1,
                },
                "ja",
            ).split("\n")[0],
        ).toBe("優先度: 攻撃側 +2 / 防御側 -7")
    })

    it("先に動く確率を小数第1位の百分率にすること", () => {
        expect(
            formatTurnOrder(
                {
                    attackerPriority: 0,
                    defenderPriority: 0,
                    attackerSpeed: 144,
                    defenderSpeed: 144,
                    attackerMovingBeforeDefenderProbability: 3 / 5,
                },
                "ja",
            ),
        ).toBe(
            "優先度: 攻撃側 0 / 防御側 0\n素早さ: 攻撃側 144 / 防御側 144\n攻撃側が防御側より先に動く確率: 60.0%",
        )
    })

    it("0でない先に動く確率は0.1%未満と出すこと", () => {
        expect(
            formatTurnOrder(
                {
                    attackerPriority: 0,
                    defenderPriority: 0,
                    attackerSpeed: 144,
                    defenderSpeed: 144,
                    attackerMovingBeforeDefenderProbability: 1 / 20000,
                },
                "ja",
            ).split("\n")[2],
        ).toBe("攻撃側が防御側より先に動く確率: 0.1% 未満")
    })
})

describe("formatBatch", () => {
    const row = (
        attackerIndex: number,
        attackerId: PokemonId,
        defenderIndex: number,
        defenderId: PokemonId,
        moveId: MoveId,
    ): BatchResult => ({
        attacker: { index: attackerIndex, pokemonId: attackerId },
        defender: { index: defenderIndex, pokemonId: defenderId },
        moveId,
        typeEffectiveness: 1,
        summary: luminaCrashSummary,
        knockOut: luminaCrashKnockOut,
    })
    const rows = [
        row(0, "Espathra", 0, "Hippowdon", "Lumina-Crash"),
        row(0, "Espathra", 0, "Hippowdon", "Shadow-Ball"),
        row(1, "Espathra", 0, "Hippowdon", "Lumina-Crash"),
    ]

    it("攻撃側と防御側の位置が同じ行をまとめて見出しを付けること", () => {
        expect(formatBatch(rows, "ja")).toBe(
            [
                "attackers[0] クエスパトラ → defenders[0] カバルドン",
                "ルミナコリジョン: 45 - 54 (20.9% - 25.1%) 確定 5 発 / 乱数 4 発 (0.1% 未満)",
                "シャドーボール: 45 - 54 (20.9% - 25.1%) 確定 5 発 / 乱数 4 発 (0.1% 未満)",
                "",
                "attackers[1] クエスパトラ → defenders[0] カバルドン",
                "ルミナコリジョン: 45 - 54 (20.9% - 25.1%) 確定 5 発 / 乱数 4 発 (0.1% 未満)",
            ].join("\n"),
        )
    })

    it("相性が0で倒せない行は確定数の代わりに効果なしと出すこと", () => {
        expect(
            formatBatch(
                [
                    {
                        ...row(0, "Espathra", 0, "Tyranitar", "Lumina-Crash"),
                        typeEffectiveness: 0,
                        knockOut: {
                            guaranteedHits: 100,
                            possibleHits: 100,
                            possibleHitsProbability: 0,
                        },
                    },
                ],
                "ja",
            ).split("\n")[1],
        ).toBe("ルミナコリジョン: 45 - 54 (20.9% - 25.1%) 効果なし")
    })

    it("相性が0でも倒せる行は確定数を出すこと", () => {
        expect(
            formatBatch(
                [
                    {
                        ...row(0, "Espathra", 0, "Tyranitar", "Lumina-Crash"),
                        typeEffectiveness: 0,
                    },
                ],
                "ja",
            ).split("\n")[1],
        ).toBe(
            "ルミナコリジョン: 45 - 54 (20.9% - 25.1%) 確定 5 発 / 乱数 4 発 (0.1% 未満)",
        )
    })

    it("英語では見出しのポケモンと技を英語名で出すこと", () => {
        expect(
            formatBatch(
                [row(0, "Mega-Charizard-Y", 1, "Hippowdon", "Shadow-Ball")],
                "en",
            ),
        ).toBe(
            [
                "attackers[0] Mega Charizard Y → defenders[1] Hippowdon",
                "Shadow Ball: 45 - 54 (20.9% - 25.1%) guaranteed 5HKO / under 0.1% chance to 4HKO",
            ].join("\n"),
        )
    })

    it("末尾に改行を付けないこと", () => {
        expect(formatBatch(rows, "ja").endsWith("\n")).toBe(false)
    })
})

describe("英語の結果の文", () => {
    it("急所率をランクと分数で出すこと", () => {
        expect(
            formatCriticalHit(
                {
                    kind: "chance",
                    stage: 1,
                    chance: { criticals: 1, outOf: 8 },
                },
                "en",
            ),
        ).toBe("Critical hit chance: 1/8 (stage +1)")
    })

    it("ランクによる確定急所をalwaysとランクで出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "always", cause: "stage", stage: 3 },
                "en",
            ),
        ).toBe("Critical hit chance: always (stage +3)")
    })

    it("とくせいによる確定急所をalwaysと英語名で出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "always", cause: "ability", abilityId: "Merciless" },
                "en",
            ),
        ).toBe("Critical hit chance: always (Merciless)")
    })

    it("とくせいによる急所無効をneverと英語名で出すこと", () => {
        expect(
            formatCriticalHit(
                { kind: "never", cause: "ability", abilityId: "Battle-Armor" },
                "en",
            ),
        ).toBe("Critical hit chance: never (Battle Armor)")
    })

    it("固定ダメージの技をneverとfixed damageで出すこと", () => {
        expect(
            formatCriticalHit({ kind: "never", cause: "fixed-damage" }, "en"),
        ).toBe("Critical hit chance: never (fixed damage)")
    })

    it("0.0%と100.0%に丸まる割合をunderとoverで出すこと", () => {
        expect(formatPercent(1 / 65536, "en")).toBe("under 0.1%")
        expect(formatPercent(1 - 1 / 65536, "en")).toBe("over 99.9%")
        expect(formatPercent(45 / 215, "en")).toBe("20.9%")
    })

    it("確定1発はguaranteed OHKOと出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 1,
                    possibleHits: 1,
                    possibleHitsProbability: 1,
                },
                "en",
            ),
        ).toBe("guaranteed OHKO")
    })

    it("確定2発はguaranteed 2HKOと出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 2,
                    possibleHits: 2,
                    possibleHitsProbability: 1,
                },
                "en",
            ),
        ).toBe("guaranteed 2HKO")
    })

    it("乱数ありは確定数と乱数の発数と確率を出すこと", () => {
        expect(formatKnockOut(luminaCrashKnockOut, "en")).toBe(
            "guaranteed 5HKO / under 0.1% chance to 4HKO",
        )
    })

    it("乱数1発はOHKOと出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 2,
                    possibleHits: 1,
                    possibleHitsProbability: 1 / 16,
                },
                "en",
            ),
        ).toBe("guaranteed 2HKO / 6.3% chance to OHKO")
    })

    it("倒せなければcan't knock outと出すこと", () => {
        expect(
            formatKnockOut(
                {
                    guaranteedHits: 100,
                    possibleHits: 100,
                    possibleHitsProbability: 0,
                },
                "en",
            ),
        ).toBe("can't knock out")
    })

    it("相性が0で倒せなければno effectと出すこと", () => {
        expect(
            formatDamage(
                [0],
                {
                    minDamage: 0,
                    maxDamage: 0,
                    minDamageRatio: 0,
                    maxDamageRatio: 0,
                    minRemainingHp: 215,
                    maxRemainingHp: 215,
                },
                {
                    guaranteedHits: 100,
                    possibleHits: 100,
                    possibleHitsProbability: 0,
                },
                "en",
                0,
            ).split("\n")[2],
        ).toBe("no effect")
    })

    it("続く回をハイフンでまとめ出どころを英語名でつなぐこと", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [
                        { effectId: "stealth-rock", hpChange: -26 },
                        { effectId: "spikes", hpChange: -26 },
                    ],
                    betweenUses: [
                        [{ effectId: "bind", hpChange: -26 }],
                        [{ effectId: "bind", hpChange: -26 }],
                        [{ effectId: "bind", hpChange: -26 }],
                        [
                            { abilityId: "Poison-Heal", hpChange: 14 },
                            { itemId: "Leftovers", hpChange: 7 },
                        ],
                    ],
                },
                "en",
            ),
        ).toBe(
            [
                "Residual damage before use 1: Stealth Rock -26, Spikes -26",
                "Residual damage after uses 1-3: Binding -26",
                "Residual damage after use 4 and later: Poison Heal +14, Leftovers +7",
            ].join("\n"),
        )
    })

    it("変わる回は1回ずつ単数で書くこと", () => {
        expect(
            formatResidualDamage(
                {
                    beforeFirstUse: [],
                    betweenUses: [
                        [{ effectId: "badly-poisoned", hpChange: -7 }],
                        [{ effectId: "badly-poisoned", hpChange: -14 }],
                    ],
                },
                "en",
            ),
        ).toBe(
            [
                "Residual damage before use 1: none",
                "Residual damage after use 1: Bad poison -7",
                "Residual damage after use 2 and later: Bad poison -14",
            ].join("\n"),
        )
    })

    it.each([
        ["sandstorm", -7, "Sandstorm -7"],
        ["grassy-terrain", 7, "Grassy Terrain +7"],
        ["poison", -14, "Poison -14"],
        ["burn", -7, "Burn -7"],
    ] as const)("%sの出どころを英語の名前で出すこと", (effectId, hpChange, expected) => {
        expect(
            formatResidualDamage(
                { beforeFirstUse: [{ effectId, hpChange }], betweenUses: [] },
                "en",
            ),
        ).toBe(`Residual damage before use 1: ${expected}`)
    })

    it("定数ダメージが無ければnoneと出すこと", () => {
        expect(
            formatResidualDamage(
                { beforeFirstUse: [], betweenUses: [[]] },
                "en",
            ),
        ).toBe(
            [
                "Residual damage before use 1: none",
                "Residual damage after use 1 and later: none",
            ].join("\n"),
        )
    })

    it("耐久調整の見出しと最小の印を英語で出すこと", () => {
        expect(
            formatSurvivalStatPoints(
                2,
                {
                    defenseStatKey: "b",
                    statPoints: [
                        { h: 32, a: 0, b: 2, c: 0, d: 0, s: 0 },
                        { h: 31, a: 0, b: 4, c: 0, d: 0, s: 0 },
                    ],
                },
                "en",
            ),
        ).toBe(
            [
                "Stat points of H and B to survive 2 uses for sure",
                "H 32 + B 2 = 34 (smallest)",
                "H 31 + B 4 = 35",
            ].join("\n"),
        )
    })

    it("耐久調整の1回の使用は単数で書き満たす組が無ければnoneと出すこと", () => {
        expect(
            formatSurvivalStatPoints(
                1,
                { defenseStatKey: "d", statPoints: [] },
                "en",
            ),
        ).toBe("Stat points of H and D to survive 1 use for sure\nnone")
    })

    it("火力調整の結果を英語で出すこと", () => {
        expect(
            formatKnockOutStatPoints(
                2,
                {
                    attackStatKey: "a",
                    statPoints: { h: 0, a: 12, b: 0, c: 0, d: 0, s: 0 },
                },
                "en",
            ),
        ).toBe("Stat points of A to knock out within 2 uses for sure: 12")
    })

    it("火力調整で満たす値が無ければnoneと出すこと", () => {
        expect(
            formatKnockOutStatPoints(
                1,
                { attackStatKey: "c", statPoints: undefined },
                "en",
            ),
        ).toBe("Stat points of C to knock out within 1 use for sure: none")
    })

    it("行動順を英語で3行にすること", () => {
        expect(
            formatTurnOrder(
                {
                    attackerPriority: 1,
                    defenderPriority: 0,
                    attackerSpeed: 150,
                    defenderSpeed: 120,
                    attackerMovingBeforeDefenderProbability: 1 / 2,
                },
                "en",
            ),
        ).toBe(
            [
                "Priority: attacker +1 / defender 0",
                "Speed: attacker 150 / defender 120",
                "Chance that the attacker moves before the defender: 50.0%",
            ].join("\n"),
        )
    })
})

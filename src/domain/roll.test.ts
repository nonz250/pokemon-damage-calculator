import { describe, expect, it } from "vitest"
import {
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutProbability,
    countStatesAfterUse,
    isKnockOutGuaranteedWithin,
    isKnockOutPossibleWithin,
    type KnockOutDamage,
    type KnockOutItem,
    toDamageDistribution,
    toWeightedDamageDistribution,
} from "./roll"

describe("calculateDamageSummary", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const fixedDamageRolls = [
        50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
    ]
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    it("カバルドンへのルミナコリジョンの最小・最大・割合・残り HP を返すこと", () => {
        expect(
            calculateDamageSummary(luminaCrashRolls, hippowdonMaxHp),
        ).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 45 / 215,
            maxDamageRatio: 54 / 215,
            minRemainingHp: 161,
            maxRemainingHp: 170,
        })
    })

    it("降順に並んだ乱数配列でも同じ結果になること", () => {
        expect(
            calculateDamageSummary(
                [...luminaCrashRolls].reverse(),
                hippowdonMaxHp,
            ),
        ).toStrictEqual(
            calculateDamageSummary(luminaCrashRolls, hippowdonMaxHp),
        )
    })

    it("乱数が 1 個でも最小と最大が同じになること", () => {
        expect(calculateDamageSummary([45], hippowdonMaxHp)).toStrictEqual({
            minDamage: 45,
            maxDamage: 45,
            minDamageRatio: 45 / 215,
            maxDamageRatio: 45 / 215,
            minRemainingHp: 170,
            maxRemainingHp: 170,
        })
    })

    it("固定ダメージのようにすべて同じ値の乱数配列も最小と最大が同じになること", () => {
        expect(
            calculateDamageSummary(fixedDamageRolls, hippowdonMaxHp),
        ).toStrictEqual({
            minDamage: 50,
            maxDamage: 50,
            minDamageRatio: 50 / 215,
            maxDamageRatio: 50 / 215,
            minRemainingHp: 165,
            maxRemainingHp: 165,
        })
    })

    it("最大ダメージが最大 HP を超えると最小の残り HP が 0 になること", () => {
        expect(calculateDamageSummary(luminaCrashRolls, 50)).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 0.9,
            maxDamageRatio: 1.08,
            minRemainingHp: 0,
            maxRemainingHp: 5,
        })
    })

    it("最小ダメージでも倒せるなら残る HP がどちらも 0 になること", () => {
        expect(calculateDamageSummary(luminaCrashRolls, 45)).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 1,
            maxDamageRatio: 1.2,
            minRemainingHp: 0,
            maxRemainingHp: 0,
        })
    })

    it("最大 HP が 1 でも割合を丸めずに返すこと", () => {
        expect(calculateDamageSummary(luminaCrashRolls, 1)).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 45,
            maxDamageRatio: 54,
            minRemainingHp: 0,
            maxRemainingHp: 0,
        })
    })
})

describe("calculateDamageSummary: 入力の検証", () => {
    it("空の乱数配列は例外になること", () => {
        expect(() => calculateDamageSummary([], 215)).toThrow(
            "Invalid rolls length: 0",
        )
    })

    it("乱数の個数が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateDamageSummary(
                Array.from({ length: 256 }, () => 50),
                215,
            ),
        ).toStrictEqual({
            minDamage: 50,
            maxDamage: 50,
            minDamageRatio: 50 / 215,
            maxDamageRatio: 50 / 215,
            minRemainingHp: 165,
            maxRemainingHp: 165,
        })
    })

    it("負のダメージを含む乱数配列は例外になること", () => {
        expect(() => calculateDamageSummary([-1], 215)).toThrow(
            "Invalid roll: -1",
        )
    })

    it("最大 HP が 0 は例外になること", () => {
        expect(() => calculateDamageSummary([45], 0)).toThrow(
            "Invalid maxHp: 0",
        )
    })

    it("最大 HP が負の値は例外になること", () => {
        expect(() => calculateDamageSummary([45], -1)).toThrow(
            "Invalid maxHp: -1",
        )
    })

    it("最大 HP が整数でない値は例外になること", () => {
        expect(() => calculateDamageSummary([45], 214.5)).toThrow(
            "Invalid maxHp: 214.5",
        )
    })

    it("最大 HP が NaN は例外になること", () => {
        expect(() => calculateDamageSummary([45], Number.NaN)).toThrow(
            "Invalid maxHp: NaN",
        )
    })

    it("最大 HP が上限を超えると例外になること", () => {
        expect(() => calculateDamageSummary([45], 1000)).toThrow(
            "Invalid maxHp: 1000",
        )
    })

    it("最大 HP が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateDamageSummary(
                [
                    45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52,
                    54,
                ],
                999,
            ),
        ).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 45 / 999,
            maxDamageRatio: 54 / 999,
            minRemainingHp: 945,
            maxRemainingHp: 954,
        })
    })

    it("乱数と最大HPがどちらも範囲外なら乱数の例外になること", () => {
        expect(() => calculateDamageSummary([], 0)).toThrow(
            "Invalid rolls length: 0",
        )
    })
})

describe("calculateKnockOut", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const noDamageRolls = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    it("カバルドンへのルミナコリジョンが確定 5 発の乱数 4 発になること", () => {
        expect(
            calculateKnockOut(luminaCrashRolls, hippowdonMaxHp),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("残り HP が減ると確定数も乱数 n 発も減ること", () => {
        expect(calculateKnockOut(luminaCrashRolls, 100)).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 94 / 256,
        })
    })

    it("最小乱数でも倒せる HP は確定 1 発で確率が 1 になること", () => {
        expect(calculateKnockOut(luminaCrashRolls, 45)).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("最大乱数でだけ倒せる HP は確率が乱数 1 個ぶんになること", () => {
        expect(calculateKnockOut(luminaCrashRolls, 54)).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 1 / 16,
        })
    })

    it("降順に並んだ乱数配列でも同じ結果になること", () => {
        expect(
            calculateKnockOut([...luminaCrashRolls].reverse(), hippowdonMaxHp),
        ).toStrictEqual(calculateKnockOut(luminaCrashRolls, hippowdonMaxHp))
    })

    it("ダメージが 0 の乱数配列は上限の発数で倒せない扱いになること", () => {
        expect(calculateKnockOut(noDamageRolls, hippowdonMaxHp)).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("最小乱数が 0 でも最大乱数で倒せるなら乱数 n 発が求まること", () => {
        expect(calculateKnockOut([0, 27, 54], hippowdonMaxHp)).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 4,
            possibleHitsProbability: 1 / 81,
        })
    })

    it("HP が上限ちょうどでも例外にならずに確定数を返すこと", () => {
        expect(calculateKnockOut([45], 999)).toStrictEqual({
            guaranteedHits: 23,
            possibleHits: 23,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOut: 入力の検証", () => {
    it("空の乱数配列は例外になること", () => {
        expect(() => calculateKnockOut([], 215)).toThrow(
            "Invalid rolls length: 0",
        )
    })

    it("乱数の個数が上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                Array.from({ length: 257 }, () => 45),
                215,
            ),
        ).toThrow("Invalid rolls length: 257")
    })

    it("負のダメージを含む乱数配列は例外になること", () => {
        expect(() => calculateKnockOut([-1], 215)).toThrow("Invalid roll: -1")
    })

    it("整数でないダメージを含む乱数配列は例外になること", () => {
        expect(() => calculateKnockOut([45.5], 215)).toThrow(
            "Invalid roll: 45.5",
        )
    })

    it("NaN を含む乱数配列は例外になること", () => {
        expect(() => calculateKnockOut([Number.NaN], 215)).toThrow(
            "Invalid roll: NaN",
        )
    })

    it("HP が 0 は例外になること", () => {
        expect(() => calculateKnockOut([45], 0)).toThrow("Invalid hp: 0")
    })

    it("HP が負の値は例外になること", () => {
        expect(() => calculateKnockOut([45], -1)).toThrow("Invalid hp: -1")
    })

    it("HP が整数でない値は例外になること", () => {
        expect(() => calculateKnockOut([45], 214.5)).toThrow(
            "Invalid hp: 214.5",
        )
    })

    it("HP が NaN は例外になること", () => {
        expect(() => calculateKnockOut([45], Number.NaN)).toThrow(
            "Invalid hp: NaN",
        )
    })

    it("HP が上限を超えると例外になること", () => {
        expect(() => calculateKnockOut([45], 1000)).toThrow("Invalid hp: 1000")
    })
})

describe("calculateKnockOutProbability", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    it("1 発で倒せる確率を返すこと", () => {
        expect(calculateKnockOutProbability(luminaCrashRolls, 54, 1)).toBe(
            1 / 16,
        )
    })

    it("最大乱数でも届かない発数では確率が 0 になること", () => {
        expect(
            calculateKnockOutProbability(luminaCrashRolls, hippowdonMaxHp, 3),
        ).toBe(0)
    })

    it("乱数 n 発の発数で倒せる確率を場合の数から返すこと", () => {
        expect(
            calculateKnockOutProbability(luminaCrashRolls, hippowdonMaxHp, 4),
        ).toBe(1 / 65536)
    })

    it("確定数ぶん撃てば確率が 1 になること", () => {
        expect(
            calculateKnockOutProbability(luminaCrashRolls, hippowdonMaxHp, 5),
        ).toBe(1)
    })

    it("発数が上限でも場合の数が桁あふれせず確率が 1 ちょうどになること", () => {
        expect(
            calculateKnockOutProbability(luminaCrashRolls, hippowdonMaxHp, 100),
        ).toBe(1)
    })
})

describe("calculateKnockOutProbability: 入力の検証", () => {
    it("発数が 0 は例外になること", () => {
        expect(() => calculateKnockOutProbability([45], 215, 0)).toThrow(
            "Invalid hits: 0",
        )
    })

    it("発数が上限を超えると例外になること", () => {
        expect(() => calculateKnockOutProbability([45], 215, 101)).toThrow(
            "Invalid hits: 101",
        )
    })

    it("発数が整数でない値は例外になること", () => {
        expect(() => calculateKnockOutProbability([45], 215, 1.5)).toThrow(
            "Invalid hits: 1.5",
        )
    })

    it("発数が NaN は例外になること", () => {
        expect(() =>
            calculateKnockOutProbability([45], 215, Number.NaN),
        ).toThrow("Invalid hits: NaN")
    })

    it("空の乱数配列は例外になること", () => {
        expect(() => calculateKnockOutProbability([], 215, 1)).toThrow(
            "Invalid rolls length: 0",
        )
    })

    it("HP が 0 は例外になること", () => {
        expect(() => calculateKnockOutProbability([45], 0, 1)).toThrow(
            "Invalid hp: 0",
        )
    })

    it("HP が上限ちょうどなら例外にならないこと", () => {
        expect(calculateKnockOutProbability([45], 999, 23)).toBe(1)
    })

    it("HP が上限を超えると例外になること", () => {
        expect(() => calculateKnockOutProbability([45], 1000, 1)).toThrow(
            "Invalid hp: 1000",
        )
    })
})

describe("toDamageDistribution", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const dualWingbeatHitRolls = [
        20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
    ]
    const dualWingbeatDistribution = {
        outcomes: [
            { damage: 40, count: 9n },
            { damage: 41, count: 24n },
            { damage: 42, count: 40n },
            { damage: 43, count: 56n },
            { damage: 44, count: 54n },
            { damage: 45, count: 40n },
            { damage: 46, count: 24n },
            { damage: 47, count: 8n },
            { damage: 48, count: 1n },
        ],
        total: 256n,
    }

    it("1発の乱数配列を同じ値でまとめた分布にすること", () => {
        expect(toDamageDistribution([luminaCrashRolls])).toStrictEqual({
            outcomes: [
                { damage: 45, count: 2n },
                { damage: 46, count: 2n },
                { damage: 48, count: 3n },
                { damage: 49, count: 3n },
                { damage: 51, count: 3n },
                { damage: 52, count: 2n },
                { damage: 54, count: 1n },
            ],
            total: 16n,
        })
    })

    it("2発ぶんの乱数を合計ごとに畳み込むこと", () => {
        expect(
            toDamageDistribution([dualWingbeatHitRolls, dualWingbeatHitRolls]),
        ).toStrictEqual(dualWingbeatDistribution)
    })

    it("発ごとに乱数が違っても畳み込めること", () => {
        expect(
            toDamageDistribution([
                [1, 2],
                [10, 20],
            ]),
        ).toStrictEqual({
            outcomes: [
                { damage: 11, count: 1n },
                { damage: 12, count: 1n },
                { damage: 21, count: 1n },
                { damage: 22, count: 1n },
            ],
            total: 4n,
        })
    })

    it("降順に並んだ乱数配列でも同じ分布になること", () => {
        expect(
            toDamageDistribution([[...luminaCrashRolls].reverse()]),
        ).toStrictEqual(toDamageDistribution([luminaCrashRolls]))
    })

    it("発が0個なら例外になること", () => {
        expect(() => toDamageDistribution([])).toThrow(
            "Invalid hit rolls length: 0",
        )
    })

    it("空の乱数配列を含むと例外になること", () => {
        expect(() => toDamageDistribution([[]])).toThrow(
            "Invalid rolls length: 0",
        )
    })

    it("負のダメージを含むと例外になること", () => {
        expect(() => toDamageDistribution([[-1]])).toThrow("Invalid roll: -1")
    })
})

describe("toWeightedDamageDistribution", () => {
    it("同じダメージは組をまたいでまとめ小さい順に並べること", () => {
        expect(
            toWeightedDamageDistribution([
                { rolls: [3, 1], weight: 2n },
                { rolls: [2, 3], weight: 1n },
            ]),
        ).toStrictEqual({
            outcomes: [
                { damage: 1, count: 2n },
                { damage: 2, count: 1n },
                { damage: 3, count: 3n },
            ],
            total: 6n,
        })
    })

    it("重みが0の組は分布に入れないこと", () => {
        expect(
            toWeightedDamageDistribution([
                { rolls: [1, 2], weight: 1n },
                { rolls: [5], weight: 0n },
            ]),
        ).toStrictEqual({
            outcomes: [
                { damage: 1, count: 1n },
                { damage: 2, count: 1n },
            ],
            total: 2n,
        })
    })

    it("重みが0の組の乱数は検証しないこと", () => {
        expect(
            toWeightedDamageDistribution([
                { rolls: [1, 2], weight: 1n },
                { rolls: [], weight: 0n },
            ]),
        ).toStrictEqual(toDamageDistribution([[1, 2]]))
    })

    it("重みが1と0なら乱数配列の分布と同じであること", () => {
        expect(
            toWeightedDamageDistribution([
                { rolls: [45, 45, 46], weight: 1n },
                { rolls: [60], weight: 0n },
            ]),
        ).toStrictEqual(toDamageDistribution([[45, 45, 46]]))
    })

    it("負の重みの組は例外になること", () => {
        expect(() =>
            toWeightedDamageDistribution([
                { rolls: [3], weight: 2n },
                { rolls: [3], weight: -1n },
            ]),
        ).toThrow("Invalid weight: -1")
    })

    it.each<
        [
            string,
            { readonly rolls: readonly number[]; readonly weight: bigint }[],
        ]
    >([
        ["空の並び", []],
        ["重みがすべて0の並び", [{ rolls: [1], weight: 0n }]],
    ])("%sは例外になること", (_label, weightedRolls) => {
        expect(() => toWeightedDamageDistribution(weightedRolls)).toThrow(
            "Invalid weighted rolls length: 0",
        )
    })
})

describe("calculateKnockOut: 分布", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const dualWingbeatDistribution = {
        outcomes: [
            { damage: 40, count: 9n },
            { damage: 41, count: 24n },
            { damage: 42, count: 40n },
            { damage: 43, count: 56n },
            { damage: 44, count: 54n },
            { damage: 45, count: 40n },
            { damage: 46, count: 24n },
            { damage: 47, count: 8n },
            { damage: 48, count: 1n },
        ],
        total: 256n,
    }

    it("ダブルウイングの分布はHP44を確定2発・乱数1発で倒すこと", () => {
        expect(calculateKnockOut(dualWingbeatDistribution, 44)).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 127 / 256,
        })
    })

    it("乱数配列と分布で同じ確定数になること", () => {
        expect(
            calculateKnockOut(toDamageDistribution([luminaCrashRolls]), 215),
        ).toStrictEqual(calculateKnockOut(luminaCrashRolls, 215))
    })

    it("要素の無い分布は例外になること", () => {
        expect(() =>
            calculateKnockOut({ outcomes: [], total: 0n }, 215),
        ).toThrow("Invalid outcomes length: 0")
    })

    it("整数でないダメージを含む分布は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { outcomes: [{ damage: 45.5, count: 16n }], total: 16n },
                215,
            ),
        ).toThrow("Invalid damage: 45.5")
    })

    it("負のダメージを含む分布は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { outcomes: [{ damage: -1, count: 16n }], total: 16n },
                215,
            ),
        ).toThrow("Invalid damage: -1")
    })

    it("組み合わせ数が0の要素を含む分布は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { outcomes: [{ damage: 45, count: 0n }], total: 0n },
                215,
            ),
        ).toThrow("Invalid count: 0")
    })

    it("合計が要素の和と違う分布は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { outcomes: [{ damage: 45, count: 8n }], total: 16n },
                215,
            ),
        ).toThrow("Invalid total: 16")
    })

    it("分布でもHPを検証すること", () => {
        expect(() => calculateKnockOut(dualWingbeatDistribution, 0)).toThrow(
            "Invalid hp: 0",
        )
    })
})

describe("calculateKnockOut: 1 回目だけ違うダメージ", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const luminaCrash = toDamageDistribution([luminaCrashRolls])
    const noDamage = toDamageDistribution([[0]])
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    it("1回目と2回目以降が同じなら乱数配列と同じ結果になること", () => {
        expect(
            calculateKnockOut(
                { first: luminaCrash, rest: luminaCrash },
                hippowdonMaxHp,
            ),
        ).toStrictEqual(calculateKnockOut(luminaCrashRolls, hippowdonMaxHp))
    })

    it("1回目が0ダメージなら1発ぶん多く掛かること", () => {
        expect(
            calculateKnockOut(
                { first: noDamage, rest: luminaCrash },
                hippowdonMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 5,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("1回目だけで倒せるなら確定1発になること", () => {
        const lethalFirst = toDamageDistribution([[hippowdonMaxHp]])
        expect(
            calculateKnockOut(
                { first: lethalFirst, rest: luminaCrash },
                hippowdonMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("1回目も2回目以降も0なら上限の発数で倒せない扱いになること", () => {
        expect(
            calculateKnockOut(
                { first: noDamage, rest: noDamage },
                hippowdonMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("1回目の分布も検証すること", () => {
        expect(() =>
            calculateKnockOut(
                { first: { outcomes: [], total: 0n }, rest: luminaCrash },
                hippowdonMaxHp,
            ),
        ).toThrow("Invalid outcomes length: 0")
    })

    it("2回目以降の分布も検証すること", () => {
        expect(() =>
            calculateKnockOut(
                { first: luminaCrash, rest: { outcomes: [], total: 0n } },
                hippowdonMaxHp,
            ),
        ).toThrow("Invalid outcomes length: 0")
    })
})

describe("calculateKnockOutProbability: 分布", () => {
    const dualWingbeatDistribution = {
        outcomes: [
            { damage: 40, count: 9n },
            { damage: 41, count: 24n },
            { damage: 42, count: 40n },
            { damage: 43, count: 56n },
            { damage: 44, count: 54n },
            { damage: 45, count: 40n },
            { damage: 46, count: 24n },
            { damage: 47, count: 8n },
            { damage: 48, count: 1n },
        ],
        total: 256n,
    }
    const bulletSeedDistribution = {
        outcomes: [
            { damage: 130, count: 243n },
            { damage: 132, count: 2430n },
            { damage: 134, count: 12150n },
            { damage: 136, count: 39285n },
            { damage: 138, count: 90720n },
            { damage: 140, count: 156816n },
            { damage: 142, count: 207630n },
            { damage: 144, count: 212220n },
            { damage: 146, count: 166860n },
            { damage: 148, count: 99450n },
            { damage: 150, count: 43776n },
            { damage: 152, count: 13680n },
            { damage: 154, count: 2895n },
            { damage: 156, count: 390n },
            { damage: 158, count: 30n },
            { damage: 160, count: 1n },
        ],
        total: 1048576n,
    }

    it("ダブルウイングの分布でHP85を2回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(dualWingbeatDistribution, 85, 2),
        ).toBe(55539 / 65536)
    })

    it("ダブルウイングの分布でHP88を2回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(dualWingbeatDistribution, 88, 2),
        ).toBe(27395 / 65536)
    })

    it("ダブルウイングの分布でHP90を2回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(dualWingbeatDistribution, 90, 2),
        ).toBe(9981 / 65536)
    })

    it("ダブルウイングの分布でHP130を3回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(dualWingbeatDistribution, 130, 3),
        ).toBe(5284187 / 8388608)
    })

    it("タネマシンガンの分布でHP140を1回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(bulletSeedDistribution, 140, 1),
        ).toBe(225937 / 262144)
    })

    it("タネマシンガンの分布でHP150を1回で倒す確率を返すこと", () => {
        expect(
            calculateKnockOutProbability(bulletSeedDistribution, 150, 1),
        ).toBe(15193 / 262144)
    })

    it("分母がdoubleの範囲を超えても確率が求まること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    outcomes: [
                        { damage: 9, count: 1099511627776n },
                        { damage: 10, count: 1099511627776n },
                    ],
                    total: 2199023255552n,
                },
                999,
                100,
            ),
        ).toBe(101 / 2 ** 100)
    })

    it("最大でも届かない発数では分母が大きくても0になること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    outcomes: [{ damage: 10, count: 1099511627776n }],
                    total: 1099511627776n,
                },
                999,
                99,
            ),
        ).toBe(0)
    })

    it("発数を指定しても要素の無い分布は例外になること", () => {
        expect(() =>
            calculateKnockOutProbability({ outcomes: [], total: 0n }, 215, 1),
        ).toThrow("Invalid outcomes length: 0")
    })
})

describe("calculateKnockOutProbability: 1 回目だけ違うダメージ", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const luminaCrash = toDamageDistribution([luminaCrashRolls])
    const noDamage = toDamageDistribution([[0]])
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    it("1回目が0ダメージなら1発ぶんずれた確率になること", () => {
        expect(
            calculateKnockOutProbability(
                { first: noDamage, rest: luminaCrash },
                hippowdonMaxHp,
                5,
            ),
        ).toBe(1 / 65536)
    })
})

describe("calculateKnockOut: 発ごとのダメージ", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const dualWingbeatHitRolls = [
        20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
    ]
    const luminaCrash = toDamageDistribution([luminaCrashRolls])
    const dualWingbeatHit = toDamageDistribution([dualWingbeatHitRolls])
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("発ごとに分けてもダブルウイングの分布と同じ確定数になること", () => {
        expect(
            calculateKnockOut({ hits: [dualWingbeatHit, dualWingbeatHit] }, 44),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 127 / 256,
        })
    })

    it("発ごとに分けてもダブルウイングの分布と同じ確率になること", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [dualWingbeatHit, dualWingbeatHit] },
                130,
                3,
            ),
        ).toBe(5284187 / 8388608)
    })

    it("本体が最初に受ける発だけ別の分布を使うこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(10)],
                    firstBodyHits: [hitOf(4), hitOf(4)],
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("1回目の使用の2発目と2回目以降の使用には本体への最初の発の分布を使わないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(10)],
                    firstBodyHits: [hitOf(4), hitOf(4)],
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが無ければ本体への最初の発の組み合わせ数が違ってもよいこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [luminaCrash],
                    firstBodyHits: [toDamageDistribution([[0]])],
                },
                215,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 5,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("発が無い入力は例外になること", () => {
        expect(() => calculateKnockOut({ hits: [] }, 215)).toThrow(
            "Invalid hits length: 0",
        )
    })

    it("発が上限の10を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: Array.from({ length: 11 }, () => luminaCrash) },
                215,
            ),
        ).toThrow("Invalid hits length: 11")
    })

    it("発が上限の10ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut(
                { hits: Array.from({ length: 10 }, () => luminaCrash) },
                215,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("本体への最初の発の数が発の数と違うと例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [luminaCrash, luminaCrash],
                    firstBodyHits: [luminaCrash],
                },
                215,
            ),
        ).toThrow("Invalid firstBodyHits length: 1")
    })

    it("発の分布も検証すること", () => {
        expect(() =>
            calculateKnockOut({ hits: [{ outcomes: [], total: 0n }] }, 215),
        ).toThrow("Invalid outcomes length: 0")
    })

    it("発の配列に穴があると例外になること", () => {
        expect(() => calculateKnockOut({ hits: new Array(2) }, 215)).toThrow(
            TypeError,
        )
    })

    it("本体への最初の発の分布も検証すること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [luminaCrash],
                    firstBodyHits: [
                        {
                            outcomes: [{ damage: -1, count: 1n }],
                            total: 1n,
                        },
                    ],
                },
                215,
            ),
        ).toThrow("Invalid damage: -1")
    })

    it("発ごとの入力は確率を求めるときも検証すること", () => {
        expect(() =>
            calculateKnockOutProbability({ hits: [] }, 215, 1),
        ).toThrow("Invalid hits length: 0")
    })
})

describe("calculateKnockOut: 1 回目の使用だけ違う発", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("1回目の使用だけfirstUseの分布を使い、2回目以降はhitsを使うこと", () => {
        // 4 → 14 → 24 で 3 回目に倒れる。どの使用も 10 なら 2 回、どの使用も 4 なら 5 回
        expect(
            calculateKnockOut(
                { hits: [hitOf(10)], firstUse: { hits: [hitOf(4)] } },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物が残っている1回目の使用にはfirstUseの持ち物の分布を使うこと", () => {
        // 1 回目は持ち物が残っていて 2、2 回目と 3 回目は 10 で、2 → 12 → 22 で 3 回目に倒れる。
        // 持ち物の分布を item.hits の 5 にすると 2 回、firstUse.hits の 4 にすると 2 回で倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                    firstUse: { hits: [hitOf(4)], itemHits: [hitOf(2)] },
                },
                13,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物が半減きのみなのにfirstUseの持ち物の分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                    firstUse: { hits: [hitOf(4)] },
                },
                13,
            ),
        ).toThrow("Invalid firstUse itemHits: undefined")
    })

    it("firstUseの持ち物の分布に負のダメージがあれば例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                    firstUse: {
                        hits: [hitOf(4)],
                        itemHits: [
                            {
                                outcomes: [{ damage: -5, count: 1n }],
                                total: 1n,
                            },
                        ],
                    },
                },
                13,
            ),
        ).toThrow("Invalid damage: -5")
    })

    it("本体が最初に受ける発の分布があるのにfirstUseのその分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    firstBodyHits: [hitOf(4)],
                    firstUse: { hits: [hitOf(4)] },
                },
                13,
            ),
        ).toThrow("Invalid firstUse firstBodyHits: undefined")
    })

    it("firstUseに発の分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(10)], firstUse: {} as never }, 13),
        ).toThrow("Invalid firstUse hits: undefined")
    })

    it("firstUseの発の分布が配列でなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], firstUse: { hits: hitOf(4) as never } },
                13,
            ),
        ).toThrow("Invalid firstUse hits: [object Object]")
    })

    it("1回目の使用だけ本体が最初に受ける発にfirstUseのその分布を使うこと", () => {
        // 1 回目は本体が最初に受ける発で 1、2 回目と 3 回目は 10 で、1 → 11 → 21 で 3 回目に倒れる。
        // 外側の firstBodyHits の 4 を使うと 2 回で倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    firstBodyHits: [hitOf(4)],
                    firstUse: { hits: [hitOf(6)], firstBodyHits: [hitOf(1)] },
                },
                14,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("1回目の使用の発の数が範囲外なら例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], firstUse: { hits: [] } },
                13,
            ),
        ).toThrow("Invalid hits length: 0")
    })
})

describe("calculateKnockOut: 2 回目からの使用ごとに違う発", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    /** 99 回目の使用まで並べられる laterUses の長さの上限。 */
    const MAXIMUM_LATER_USES = 99

    it("2回目からの使用にlaterUsesを順に使い、列より後の使用はhitsを使うこと", () => {
        // 2 → 5 → 9 → 19 → 29 で 5 回目に倒れる。laterUses を使わなければ 2 → 12 → 22 で 3 回目に倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    firstUse: { hits: [hitOf(2)] },
                    laterUses: [{ hits: [hitOf(3)] }, { hits: [hitOf(4)] }],
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 5,
            possibleHitsProbability: 1,
        })
    })

    it("firstUseが無ければ1回目の使用にhitsを使い、2回目からlaterUsesを使うこと", () => {
        // 10 → 11 → 21 で 3 回目に倒れる。laterUses を使わなければ 2 回目に倒れる
        expect(
            calculateKnockOut(
                { hits: [hitOf(10)], laterUses: [{ hits: [hitOf(1)] }] },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("倒せる確率もlaterUsesを使って数えること", () => {
        // 2 回目までの合計は 10 + 1 = 11 で、HP 20 は倒せない。laterUses を使わなければ 20 で倒せる
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(10)], laterUses: [{ hits: [hitOf(1)] }] },
                20,
                2,
            ),
        ).toBe(0)
    })

    it("持ち物が残っている使用にはlaterUsesの持ち物の分布を使うこと", () => {
        // 1 回目はみがわりが受けて壊れ、持ち物は 2 回目まで残る。2 回目は laterUses の itemHits の 1 で 3 → 2、3 回目の 10 で倒れる。
        // 2 回目に item.hits の 5 か laterUses の hits の 7 を使うと 2 回目に倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    substituteHp: 5,
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                    laterUses: [{ hits: [hitOf(7)], itemHits: [hitOf(1)] }],
                },
                3,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物が半減きのみなのにlaterUsesの持ち物の分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                    laterUses: [{ hits: [hitOf(4)] }],
                },
                13,
            ),
        ).toThrow("Invalid laterUses[0] itemHits: undefined")
    })

    it("本体が最初に受ける発の分布があるのにlaterUsesのその分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    firstBodyHits: [hitOf(4)],
                    laterUses: [
                        { hits: [hitOf(4)], firstBodyHits: [hitOf(4)] },
                        { hits: [hitOf(4)] },
                    ],
                },
                13,
            ),
        ).toThrow("Invalid laterUses[1] firstBodyHits: undefined")
    })

    it("laterUsesの使用の発の数が範囲外なら例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], laterUses: [{ hits: [] }] },
                13,
            ),
        ).toThrow("Invalid hits length: 0")
    })

    it("laterUsesの要素が分布のオブジェクトでなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], laterUses: [null as never] },
                13,
            ),
        ).toThrow("Invalid laterUses[0]: null")
    })

    it("laterUsesの要素に発の分布が無ければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], laterUses: [{} as never] },
                13,
            ),
        ).toThrow("Invalid laterUses[0] hits: undefined")
    })

    it("laterUsesの要素の発の分布が配列でなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    laterUses: [
                        { hits: [hitOf(4)] },
                        { hits: hitOf(4) as never },
                    ],
                },
                13,
            ),
        ).toThrow("Invalid laterUses[1] hits: [object Object]")
    })

    it("laterUsesに穴があれば例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    // biome-ignore lint/suspicious/noSparseArray: 穴を検証に通すことを確かめる
                    laterUses: [, { hits: [hitOf(4)] }] as never,
                },
                13,
            ),
        ).toThrow("Invalid laterUses[0]: undefined")
    })

    it("laterUsesが配列でなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    laterUses: { hits: [hitOf(4)] } as never,
                },
                13,
            ),
        ).toThrow("Invalid laterUses: [object Object]")
    })

    it("laterUsesは99回目の使用の分まで並べられること", () => {
        // 1 回目の 1 と laterUses の 1 が 99 個で、100 回目までに 100 減って倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(1)],
                    laterUses: Array.from(
                        { length: MAXIMUM_LATER_USES },
                        () => ({ hits: [hitOf(1)] }),
                    ),
                },
                100,
            ).guaranteedHits,
        ).toBe(100)
    })

    it("laterUsesが100回目の使用の分まであれば例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(1)],
                    laterUses: Array.from(
                        { length: MAXIMUM_LATER_USES + 1 },
                        () => ({ hits: [hitOf(1)] }),
                    ),
                },
                100,
            ),
        ).toThrow("Invalid laterUses length: 100")
    })
})

describe("calculateKnockOut: みがわり", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("壊れた発の余りは本体に及ばないこと", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(30)], substituteHp: 10 }, 20),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("1回で壊れないみがわりは次の使用も攻撃を受けること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(10)], substituteHp: 25 }, 20),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 5,
            possibleHitsProbability: 1,
        })
    })

    it("連続技はみがわりが壊れた後の発が本体に当たること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(10), hitOf(10), hitOf(10)], substituteHp: 15 },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("連続技でも壊れた発の余りは本体に及ばないこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(10), hitOf(10), hitOf(10)], substituteHp: 15 },
                12,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが壊れる使用が乱数で決まるときの確定数を求めること", () => {
        expect(
            calculateKnockOut(
                { hits: [toDamageDistribution([[5, 10]])], substituteHp: 10 },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 2,
            possibleHitsProbability: 1 / 4,
        })
    })

    it("みがわりが壊れる使用が乱数で決まるときの確率を求めること", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [toDamageDistribution([[5, 10]])], substituteHp: 10 },
                10,
                3,
            ),
        ).toBe(3 / 4)
    })

    it("みがわりが壊れた後に本体が最初に受ける発で別の分布を使うこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(30)],
                    firstBodyHits: [hitOf(3)],
                    substituteHp: 10,
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが使用の途中で壊れると次の発に本体への最初の発の分布を使うこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(5)],
                    firstBodyHits: [hitOf(1), hitOf(20)],
                    substituteHp: 10,
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりの残りHPが上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(999)], substituteHp: 999 }, 1),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりの残りHPが0は例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(30)], substituteHp: 0 }, 30),
        ).toThrow("Invalid substituteHp: 0")
    })

    it("みがわりの残りHPが1なら例外にならないこと", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(30)], substituteHp: 1 }, 30),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("整数でないみがわりの残りHPは例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(30)], substituteHp: 1.5 }, 30),
        ).toThrow("Invalid substituteHp: 1.5")
    })

    it("みがわりの残りHPが上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(30)], substituteHp: 1000 }, 30),
        ).toThrow("Invalid substituteHp: 1000")
    })

    it("みがわりがあると本体への最初の発の組み合わせ数が違えば例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [toDamageDistribution([[30, 30]])],
                    firstBodyHits: [hitOf(3)],
                    substituteHp: 10,
                },
                30,
            ),
        ).toThrow("Invalid firstBodyHits total: 1")
    })
})

describe("calculateKnockOut: みがわりが受けた発の数で変わる発", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const hitsOf = (...damages: readonly number[]) => damages.map(hitOf)
    const ONE_USE = 1
    const TWO_USES = 2
    const MAX_HP = 100
    const LOWEST_HP = 1
    // 本体が受けた発の数だけ 10、6、3 と軽くなる
    const damage = {
        hits: hitsOf(10, 6, 3),
        usesBySubstituteHits: [
            { hits: hitsOf(10, 10, 6) },
            { hits: hitsOf(10, 10, 10) },
            { hits: hitsOf(10, 10, 10) },
        ],
        maxHp: MAX_HP,
    }
    const expectReceivedExactly = (
        input: KnockOutDamage,
        received: number,
        uses: number,
    ) => {
        expect(isKnockOutGuaranteedWithin(input, received, uses)).toBe(true)
        expect(isKnockOutPossibleWithin(input, received + 1, uses)).toBe(false)
    }

    it.each([
        { substituteHp: 1, brokenBy: 1, received: 16 },
        { substituteHp: 10, brokenBy: 1, received: 16 },
        { substituteHp: 11, brokenBy: 2, received: 10 },
    ])("残りHP$substituteHpのみがわりが$brokenBy発目で壊れたら、本体は残りの発で$receivedを受けること", ({
        substituteHp,
        received,
    }) => {
        expectReceivedExactly({ ...damage, substituteHp }, received, ONE_USE)
    })

    it.each([
        { name: "最後の発で壊れた", substituteHp: 30, received: 19 },
        { name: "1残って次の使用で壊れた", substituteHp: 31, received: 16 },
    ])("みがわりが$nameときは、2回目の使用で本体が$receivedを受けること", ({
        substituteHp,
        received,
    }) => {
        const input = { ...damage, substituteHp }
        expect(isKnockOutPossibleWithin(input, LOWEST_HP, ONE_USE)).toBe(false)
        expectReceivedExactly(input, received, TWO_USES)
    })

    it("壊れたあとの使用では、みがわりが無いときの発を使うこと", () => {
        // 1 回目に 10 + 6、2 回目に 10 + 6 + 3
        expectReceivedExactly({ ...damage, substituteHp: 1 }, 35, TWO_USES)
    })

    it("みがわりが無ければ使わないこと", () => {
        expectReceivedExactly(damage, 19, ONE_USE)
    })

    it("壊れる発が乱数で決まるときは、壊れた発ごとに受けるダメージを分けて確率を求めること", () => {
        // 1 発目が 5 なら 2 発目で壊れて本体は 5 か 10、10 なら 1 発目で壊れて本体は 5 か 10 と 3
        const wide = toDamageDistribution([[5, 10]])
        const narrow = toDamageDistribution([[3, 3]])
        const input = {
            hits: [wide, narrow, narrow],
            usesBySubstituteHits: [
                { hits: [wide, wide, narrow] },
                { hits: [wide, wide, wide] },
                { hits: [wide, wide, wide] },
            ],
            substituteHp: 10,
        }
        const probabilityOf = (hp: number) =>
            calculateKnockOutProbability(input, hp, ONE_USE)
        expect(probabilityOf(5)).toBe(1)
        expect(probabilityOf(8)).toBe(3 / 4)
        expect(probabilityOf(10)).toBe(1 / 2)
        expect(probabilityOf(13)).toBe(1 / 4)
        expect(probabilityOf(14)).toBe(0)
    })

    it("きあいのハチマキは、みがわりが壊れたあとに倒れる発でも同じ確率で耐えること", () => {
        // 本体は 2 発目の 10 で倒れ、1/10 で耐えたあとの 3 発目でも 1/10 で耐える
        const input: KnockOutDamage = {
            ...damage,
            substituteHp: 1,
            item: { kind: "survive-by-chance", survivals: 1, outOf: 10 },
        }
        expect(calculateKnockOutProbability(input, 10, ONE_USE)).toBe(0.99)
    })

    it("1回目の使用にはfirstUse、2回目の使用にはlaterUsesの分布を使うこと", () => {
        const firstUse = {
            hits: hitsOf(20, 12, 6),
            usesBySubstituteHits: [
                { hits: hitsOf(20, 20, 12) },
                { hits: hitsOf(20, 20, 20) },
                { hits: hitsOf(20, 20, 20) },
            ],
        }
        // 1 発目で壊れて 20 + 12
        expectReceivedExactly(
            { ...damage, firstUse, substituteHp: 1 },
            32,
            ONE_USE,
        )
        // 1 回目の 30 でちょうど 1 残り、2 回目の 1 発目で壊れて 20 + 12
        expectReceivedExactly(
            { ...damage, laterUses: [firstUse], substituteHp: 31 },
            32,
            TWO_USES,
        )
    })

    const [firstAlternative, ...otherAlternatives] = damage.usesBySubstituteHits
    const twoCombinations = toDamageDistribution([[1, 2]])
    it.each<[string, KnockOutDamage, string]>([
        [
            "配列でない",
            { ...damage, usesBySubstituteHits: firstAlternative as never },
            "Invalid usesBySubstituteHits: [object Object]",
        ],
        [
            "数がhitsと違う",
            { ...damage, usesBySubstituteHits: otherAlternatives },
            "Invalid usesBySubstituteHits length: 2",
        ],
        [
            "穴がある",
            { ...damage, usesBySubstituteHits: new Array(damage.hits.length) },
            "Invalid usesBySubstituteHits[0]: undefined",
        ],
        [
            "要素の発の数がhitsと違う",
            {
                ...damage,
                usesBySubstituteHits: [
                    { hits: hitsOf(10) },
                    ...otherAlternatives,
                ],
            },
            "Invalid usesBySubstituteHits[0] hits length: 1",
        ],
        [
            "要素の組み合わせ数の合計がhitsと違う",
            {
                hits: hitsOf(10),
                usesBySubstituteHits: [{ hits: [twoCombinations] }],
            },
            "Invalid usesBySubstituteHits[0] hits total: 2",
        ],
        [
            "firstUseに無い",
            { ...damage, firstUse: { hits: damage.hits } },
            "Invalid firstUse usesBySubstituteHits: undefined",
        ],
        [
            "laterUsesの要素に無い",
            { ...damage, laterUses: [{ hits: damage.hits }] },
            "Invalid laterUses[0] usesBySubstituteHits: undefined",
        ],
    ])("usesBySubstituteHitsが%sと例外になること", (_name, input, message) => {
        expect(() => calculateKnockOut(input, MAX_HP)).toThrow(message)
    })
})

describe("calculateKnockOut: こらえる", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("こらえるは1回目の使用をHP1で耐えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], endured: true }, 30),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるは2回目以降の使用には効かないこと", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(50)], endured: true },
                30,
                2,
            ),
        ).toBe(1)
    })

    it("こらえるは1回目の使用のすべての発でHP1を残すこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(20), hitOf(20)], endured: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("HP1でこらえると1回目の使用で受けるダメージが0になること", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(5)], endured: true },
                1,
                1,
            ),
        ).toBe(0)
    })

    it("こらえた後はHP1が残り次の使用の1ダメージで倒れること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(1)],
                    firstBodyHits: [hitOf(50)],
                    endured: true,
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるはみがわりが壊れた後の発もHP1で止めること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(10), hitOf(10)],
                    substituteHp: 15,
                    endured: true,
                },
                5,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるは本体が最初に受ける発の分布にも効くこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(50)],
                    firstBodyHits: [hitOf(40)],
                    endured: true,
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるはみがわりには効かないこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(10)], substituteHp: 10, endured: true },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるが明示的にfalseなら1回目の使用で倒れること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], endured: false }, 30),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOut: 満タンで耐える", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("満タンなら倒れる発をHP1で耐えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], survivesAtFullHp: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("満タンでなければ耐えないこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], survivesAtFullHp: true, maxHp: 40 },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("1発目で満タンでなくなった連続技の2発目では耐えないこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(10), hitOf(50)], survivesAtFullHp: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("満タンのまま受けた次の発でも耐えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(0), hitOf(50)], survivesAtFullHp: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが壊れた後の満タンの本体への発で耐えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(30)], substituteHp: 10, survivesAtFullHp: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("満タンで耐える入力が明示的にfalseなら耐えないこと", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], survivesAtFullHp: false },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("満タンで耐えると1回目の使用では倒れないこと", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(50)], survivesAtFullHp: true },
                30,
                1,
            ),
        ).toBe(0)
    })

    it("こらえると満タンで耐えるが重なってもHP1が残るだけであること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], endured: true, survivesAtFullHp: true },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("HPが最大HPを超えると例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 29 }, 30),
        ).toThrow("Invalid hp: 30")
    })

    it("HPが最大HPと同じなら例外にならないこと", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 30 }, 30),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("最大HPが上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 1000 }, 30),
        ).toThrow("Invalid maxHp: 1000")
    })

    it("最大HPが0は例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 0 }, 30),
        ).toThrow("Invalid maxHp: 0")
    })

    it("整数でない最大HPは例外になること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 1.5 }, 30),
        ).toThrow("Invalid maxHp: 1.5")
    })

    it("確率を求めるときもHPと最大HPを検証すること", () => {
        expect(() =>
            calculateKnockOutProbability(
                { hits: [hitOf(50)], maxHp: 29 },
                30,
                1,
            ),
        ).toThrow("Invalid hp: 30")
    })

    it("発の検証は最大HPより先であること", () => {
        expect(() => calculateKnockOut({ hits: [], maxHp: 0 }, 30)).toThrow(
            "Invalid hits length: 0",
        )
    })

    it("最大HPの検証はHPより先であること", () => {
        expect(() =>
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 0 }, 0),
        ).toThrow("Invalid maxHp: 0")
    })
})

describe("calculateKnockOut: 技以外のHPの増減", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("1回目の使用の前に増減を受けること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [-5], betweenUses: [] },
                },
                45,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあいだに毎回増減を受けること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-5]] },
                },
                25,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあとの増減で倒れる組み合わせは次の使用に数えること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-5]] },
                },
                15,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあとの増減で倒れてもその使用までの確率には入らないこと", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-5]] },
                },
                15,
                1,
            ),
        ).toBe(0)
    })

    it("回復は最大HPを超えないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    maxHp: 20,
                    hpChanges: { beforeFirstUse: [20], betweenUses: [] },
                },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("技を受けた本体も始めのHPより上まで回復すること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(25)],
                    maxHp: 40,
                    hpChanges: { beforeFirstUse: [10], betweenUses: [[22]] },
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("倒れたあとの回復で生き返らないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    maxHp: 40,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-20, 30]] },
                },
                15,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("同じあいだの回復は1つずつ最大HPで頭打ちにしてから次の増減を受けること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(5)],
                    hpChanges: { beforeFirstUse: [], betweenUses: [[10, -15]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("列が尽きたら最後の要素を繰り返すこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(5)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: [[-1], [-5]],
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが残っていても本体が増減を受けること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    substituteHp: 15,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-1]] },
                },
                12,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが残っていても本体が増減で倒れること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(1)],
                    substituteHp: 100,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-5]] },
                },
                12,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが残ったまま増減で倒れた組み合わせはあとの回数の確率でも1回だけ数えること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(1)],
                    substituteHp: 100,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-5]] },
                },
                12,
                5,
            ),
        ).toBe(1)
    })

    it("回復で満タンに戻ると満タンで耐える下限が再び効くこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(40)],
                    survivesAtFullHp: true,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[29]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("満タンに戻らなければ満タンで耐える下限は効かないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(40)],
                    survivesAtFullHp: true,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[28]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("1回目の使用の前に減ると満タンで耐える下限が効かないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(40)],
                    survivesAtFullHp: true,
                    hpChanges: { beforeFirstUse: [-1], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるは使用のあとの増減を止めないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    firstBodyHits: [hitOf(40)],
                    endured: true,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-1]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえた後の増減で倒れても1回目の使用までの確率には入らないこと", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(40)],
                    endured: true,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-1]] },
                },
                30,
                1,
            ),
        ).toBe(0)
    })

    it("1回目の使用の前に倒れた組み合わせは1回目に数えること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    hpChanges: { beforeFirstUse: [-30], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるの下限で1回目の使用の前に倒れた組み合わせを生き返らせないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    endured: true,
                    hpChanges: { beforeFirstUse: [-30], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("本体が最初に受ける発は増減を受けたあとのHPから受けること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    firstBodyHits: [hitOf(4)],
                    hpChanges: { beforeFirstUse: [-6], betweenUses: [] },
                },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("乱数の分布と増減が重なったときの確率を求めること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [toDamageDistribution([[5, 10]])],
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-3]] },
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 1 / 4,
        })
    })

    it("整数でない増減は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [1.5], betweenUses: [] },
                },
                30,
            ),
        ).toThrow("Invalid hpChange: 1.5")
    })

    it("NaNの増減は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: [[Number.NaN]],
                    },
                },
                30,
            ),
        ).toThrow("Invalid hpChange: NaN")
    })

    it("1回ぶんの増減が上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: Array.from({ length: 17 }, () => -1),
                        betweenUses: [],
                    },
                },
                30,
            ),
        ).toThrow("Invalid hpChanges length: 17")
    })

    it("1回ぶんの増減が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: Array.from({ length: 16 }, () => -1),
                        betweenUses: [],
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあいだの列が上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: Array.from({ length: 101 }, () => [-1]),
                    },
                },
                30,
            ),
        ).toThrow("Invalid betweenUses length: 101")
    })

    it("使用のあいだの列が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: Array.from({ length: 100 }, () => [-1]),
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあいだの列の穴は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: new Array<readonly number[]>(2),
                    },
                },
                30,
            ),
        ).toThrow("Invalid hpChanges: undefined")
    })

    it("増減の検証は最大HPより先であること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    maxHp: 0,
                    hpChanges: { beforeFirstUse: [1.5], betweenUses: [] },
                },
                30,
            ),
        ).toThrow("Invalid hpChange: 1.5")
    })

    it("確率を求めるときも増減を検証すること", () => {
        expect(() =>
            calculateKnockOutProbability(
                {
                    hits: [hitOf(10)],
                    hpChanges: { beforeFirstUse: [1.5], betweenUses: [] },
                },
                30,
                1,
            ),
        ).toThrow("Invalid hpChange: 1.5")
    })

    it("使用のあいだの列が配列でなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: new Set([
                            [-100],
                        ]) as unknown as readonly (readonly number[])[],
                    },
                },
                30,
            ),
        ).toThrow("Invalid betweenUses: [object Set]")
    })
})

describe("calculateKnockOut: きあいのタスキ", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const sash: KnockOutItem = { kind: "survive-at-full-hp" }

    it("満タンなら倒れる発をHP1で耐えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], item: sash }, 30),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("満タンでなければ耐えないこと", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], maxHp: 40, item: sash }, 30),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("1回目の使用の前に減ると耐えないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(50)],
                    item: sash,
                    hpChanges: { beforeFirstUse: [-1], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("耐えると無くなること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(40)],
                    item: sash,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[29]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえた発では使わず回復で満タンに戻った次の使用で耐えること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(40)],
                    item: sash,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[29]] },
                    endured: true,
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("満タンのまま受けた2発目で耐えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(0), hitOf(50)], item: sash }, 30),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("技以外の増減では耐えないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    item: sash,
                    hpChanges: { beforeFirstUse: [-30], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物が残ったまま倒れた組み合わせも倒れた状態に数えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(20)], item: sash }, 30),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物が残ったまま技以外の増減で倒れた組み合わせも倒れた状態に数えること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: sash,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-25]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが壊れた後の満タンの本体への発で耐えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], substituteHp: 10, item: sash },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("確率を求めるときも耐えること", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(50)], item: sash },
                30,
                1,
            ),
        ).toBe(0)
    })
})

describe("calculateKnockOut: 回復のきのみ", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("倒れた組み合わせでは食べないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    item: { kind: "heal-at-hp", triggerHp: 5, hpRecovery: 10 },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("技以外の増減で倒れた組み合わせでは食べないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                    hpChanges: { beforeFirstUse: [-30], betweenUses: [] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("ちょうど発動のHPで食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(15)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("食べると無くなること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 15,
                    },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("連続技の発のあいだで食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(21), hitOf(21)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 10,
                    },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("技以外の増減1つずつのあとに食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(0)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 10,
                    },
                    hpChanges: {
                        beforeFirstUse: [-21, -25],
                        betweenUses: [],
                    },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("技以外の増減で発動しなければ持ったまま次の発のあとに食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                    hpChanges: { beforeFirstUse: [-5], betweenUses: [] },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("撃破判定を始めるHPでは食べないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(16)],
                    maxHp: 40,
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 10,
                    },
                },
                15,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("回復は最大HPを超えないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(25)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 46,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりの裏で食べると技を受ける前の本体も持ち物が無くなること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    substituteHp: 10,
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 10,
                    },
                    hpChanges: { beforeFirstUse: [-25], betweenUses: [] },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるでHP1になったあとに食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    maxHp: 30,
                    endured: true,
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                },
                8,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうでHP1になったあとに食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(30), hitOf(5)],
                    survivesAtFullHp: true,
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("確率を求めるときも発のあいだで食べること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(21), hitOf(21)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 20,
                        hpRecovery: 10,
                    },
                },
                40,
                1,
            ),
        ).toBe(0)
    })

    it("本体が最初に受ける発のあとでも食べること", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    firstBodyHits: [hitOf(15)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 15,
                        hpRecovery: 10,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOut: 半減きのみ", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it("使った発で無くなり2回目の使用には使わないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    item: { kind: "reduce-hit", hits: [hitOf(10)] },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが受けた発では使わないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(10)],
                    substituteHp: 10,
                    item: { kind: "reduce-hit", hits: [hitOf(4), hitOf(4)] },
                },
                22,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("本体が最初に受ける発では使わず次の発で使うこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20)],
                    firstBodyHits: [hitOf(4)],
                    item: { kind: "reduce-hit", hits: [hitOf(10)] },
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("1回の使用の中でも2発目からは使わないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(20), hitOf(20), hitOf(20)],
                    item: {
                        kind: "reduce-hit",
                        hits: [hitOf(10), hitOf(10), hitOf(10)],
                    },
                },
                50,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが使用をまたいで残るときは壊れた後に本体が受ける発で使うこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    substituteHp: 15,
                    item: { kind: "reduce-hit", hits: [hitOf(4)] },
                },
                10,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("確率を求めるときも使うこと", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(20)],
                    item: { kind: "reduce-hit", hits: [hitOf(10)] },
                },
                40,
                2,
            ),
        ).toBe(0)
    })
})

describe("calculateKnockOut: 本体が満タンで1発も受けていないあいだの発", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const FULL_DAMAGE = 20
    const HALF_DAMAGE = 10
    const RESISTED_DAMAGE = 9
    const HALF_RESISTED_DAMAGE = 4
    const MAX_HP = 50
    const RESIDUAL_DAMAGE = 10
    const RECOVERY = 10
    /** 半分のダメージの 1 発でちょうど壊れるみがわり。 */
    const SUBSTITUTE_HP = HALF_DAMAGE
    const ONE_USE = 1
    const full = hitOf(FULL_DAMAGE)
    const half = hitOf(HALF_DAMAGE)
    const resisted = hitOf(RESISTED_DAMAGE)
    const halfResisted = hitOf(HALF_RESISTED_DAMAGE)
    const resistBerry = { kind: "reduce-hit", hits: [resisted] } as const
    const certainAt = (uses: number) => ({
        guaranteedHits: uses,
        possibleHits: uses,
        possibleHitsProbability: 1,
    })

    it("1回目の使用だけfullHpHitsを使い、2回目以降はhitsを使うこと", () => {
        // 10 → 30 → 50。どの使用も 10 なら 5 回かかる
        expect(
            calculateKnockOut({ hits: [full], fullHpHits: [half] }, MAX_HP),
        ).toStrictEqual(certainAt(3))
    })

    it("連続技では最初の発だけにfullHpHitsを使うこと", () => {
        // 10 + 20 + 20 = 50。どの発も 10 なら 30 で倒せない
        expect(
            calculateKnockOut(
                { hits: [full, full, full], fullHpHits: [half, half, half] },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(1))
    })

    it("満タンより1少ない本体には使わないこと", () => {
        const hp = FULL_DAMAGE
        const damage = { hits: [full], fullHpHits: [half] }
        expect(calculateKnockOut({ ...damage, maxHp: hp }, hp)).toStrictEqual(
            certainAt(2),
        )
        expect(
            calculateKnockOut({ ...damage, maxHp: hp + 1 }, hp),
        ).toStrictEqual(certainAt(1))
    })

    it("最初の使用の前に減った本体には使わないこと", () => {
        // 50 - 10 = 40 から 20 → 40。使うと 10 → 30 → 50 で 3 回かかる
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    hpChanges: {
                        beforeFirstUse: [-RESIDUAL_DAMAGE],
                        betweenUses: [],
                    },
                },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(2))
    })

    it("1発受けた本体が回復で満タンに戻っても使わないこと", () => {
        // 30 - 10 = 20、10 回復して 30、30 - 20 = 10、10 回復して 20、20 - 20 = 0。
        // 満タンに戻るたびに使うと、いつまでも倒せない
        const hp = 30
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: [[RECOVERY]],
                    },
                },
                hp,
            ),
        ).toStrictEqual(certainAt(3))
    })

    it("みがわりが1回目の使用で壊れたら、みがわりが受けた発と本体が最初に受ける発の両方に使うこと", () => {
        // 1 回目の 10 でみがわりが壊れ、本体は 10 → 30 → 50
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    substituteHp: SUBSTITUTE_HP,
                },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(4))
    })

    it("みがわりが壊れなければ、2回目以降の使用でみがわりが受ける発にも使うこと", () => {
        // 10 → 20 → 30 でみがわりが壊れ、本体は 10 → 30 → 50。2 回目から 20 なら、みがわりは 2 回で壊れる
        const USES_TO_BREAK = 3
        const substituteHp = HALF_DAMAGE * USES_TO_BREAK
        expect(
            calculateKnockOut(
                { hits: [full], fullHpHits: [half], substituteHp },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(6))
    })

    it.each([
        // 1 発目で壊れ、本体は 10 → 30
        [SUBSTITUTE_HP, HALF_DAMAGE + FULL_DAMAGE],
        // 2 発目で壊れ、本体は 10
        [SUBSTITUTE_HP + 1, HALF_DAMAGE],
    ])("残りHPが%iのみがわりが連続技の途中で壊れたら、みがわりが受けた発と次の1発に使い、本体が%i受けること", (substituteHp, received) => {
        const damage = {
            hits: [full, full, full],
            fullHpHits: [half, half, half],
            substituteHp,
        }
        expect(isKnockOutGuaranteedWithin(damage, received, ONE_USE)).toBe(true)
        expect(isKnockOutPossibleWithin(damage, received + 1, ONE_USE)).toBe(
            false,
        )
    })

    it("本体が満タンより1少なければ、みがわりが受ける発にも使わないこと", () => {
        // 1 回目の 20 でみがわりが壊れ、本体は 20 → 40 → 60。使うと、みがわりが壊れるのは 2 回目になる
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    substituteHp: FULL_DAMAGE,
                    maxHp: MAX_HP,
                },
                MAX_HP - 1,
            ),
        ).toStrictEqual(certainAt(4))
    })

    it("最初の使用の前に減った本体のみがわりが受ける発には使わないこと", () => {
        // 1 回目の 20 でみがわりが壊れ、40 の本体は 20 → 40。使うと、みがわりが壊れるのは 2 回目になる
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    substituteHp: FULL_DAMAGE,
                    hpChanges: {
                        beforeFirstUse: [-RESIDUAL_DAMAGE],
                        betweenUses: [],
                    },
                },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(3))
    })

    it("みがわりがあるあいだに定数ダメージで本体が減ったら、そのあとの発には使わないこと", () => {
        // みがわりは 10、20 を受けて壊れ、41 の本体は定数ダメージ 10 で 31 になり、31 - 20 - 20 で倒れる。
        // みがわりが 2 回目も 10 なら壊れるのが 1 回遅れ、本体が 10 なら 1 が残る
        const hp = 41
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    substituteHp: HALF_DAMAGE + FULL_DAMAGE,
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: [[-RESIDUAL_DAMAGE], [0]],
                    },
                },
                hp,
            ),
        ).toStrictEqual(certainAt(4))
    })

    it("みがわりがあるあいだに回復で本体が満タンに戻ったら、そのあとの発に使うこと", () => {
        // みがわりは 20、10 を受けて 1 が残り、3 回目で壊れる。50 に戻った本体は 10 → 30 → 50。
        // 戻ったあとも 20 なら、みがわりは 2 回目で壊れる
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    substituteHp: FULL_DAMAGE + HALF_DAMAGE + 1,
                    maxHp: MAX_HP,
                    hpChanges: {
                        beforeFirstUse: [],
                        betweenUses: [[RECOVERY], [0]],
                    },
                },
                MAX_HP - RECOVERY,
            ),
        ).toStrictEqual(certainAt(6))
    })

    it("乱数の発では、本体への最初の発だけを替えた組み合わせで確率を数えること", () => {
        // 最初の発は 10 か 11、次の発は 20 か 22。合計 33 に届くのは 11 と 22 の 1 / 4
        const damage = {
            hits: [toDamageDistribution([[20, 22]])],
            fullHpHits: [toDamageDistribution([[10, 11]])],
        }
        expect(calculateKnockOutProbability(damage, 33, 2)).toBe(1 / 4)
    })

    it("みがわりが無ければ、組み合わせ数の合計が違ってもよいこと", () => {
        const damage = {
            hits: [toDamageDistribution([[20, 22]])],
            fullHpHits: [half],
        }
        expect(calculateKnockOutProbability(damage, 32, 2)).toBe(1 / 2)
    })

    it("firstBodyHitsもあればfirstBodyHitsを使うこと", () => {
        // 0 → 20 → 40 → 60 で 4 回。fullHpHits を使うと 3 回で倒れる
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    firstBodyHits: [hitOf(0)],
                    fullHpHits: [half],
                },
                MAX_HP,
            ),
        ).toStrictEqual(certainAt(4))
    })

    it("半減きのみが残っていれば両方が掛かり、次の発ではどちらも掛からないこと", () => {
        const damage = {
            hits: [full],
            fullHpHits: [half],
            fullHpItemHits: [halfResisted],
            item: resistBerry,
        }
        const received = HALF_RESISTED_DAMAGE + FULL_DAMAGE
        expect(calculateKnockOut(damage, received)).toStrictEqual(certainAt(2))
        expect(calculateKnockOut(damage, received + 1)).toStrictEqual(
            certainAt(3),
        )
    })

    it("みがわりが受ける発には半減きのみを使わず、本体への最初の発で両方が掛かること", () => {
        const damage = {
            hits: [full],
            fullHpHits: [half],
            fullHpItemHits: [halfResisted],
            item: resistBerry,
            substituteHp: SUBSTITUTE_HP,
        }
        const received = HALF_RESISTED_DAMAGE + FULL_DAMAGE
        expect(calculateKnockOut(damage, received)).toStrictEqual(certainAt(3))
        expect(calculateKnockOut(damage, received + 1)).toStrictEqual(
            certainAt(4),
        )
    })

    it("満タンでなければ半減きのみだけが掛かること", () => {
        const received = RESISTED_DAMAGE + FULL_DAMAGE
        expect(
            calculateKnockOut(
                {
                    hits: [full],
                    fullHpHits: [half],
                    fullHpItemHits: [halfResisted],
                    item: resistBerry,
                    maxHp: received + 1,
                },
                received,
            ),
        ).toStrictEqual(certainAt(2))
    })

    it("回復のきのみは、fullHpHitsを使った発で無くならずに残ること", () => {
        // 51 - 10 - 20 - 20 = 1 で食べて 21 に戻り、21 - 20 = 1、1 - 20 で倒れる。最初の発で無くなると 4 回で倒れる
        const hp = 51
        const item: KnockOutItem = {
            kind: "heal-at-hp",
            triggerHp: 5,
            hpRecovery: 20,
        }
        expect(
            calculateKnockOut({ hits: [full], fullHpHits: [half], item }, hp),
        ).toStrictEqual(certainAt(5))
    })

    it("1回目の使用にはfirstUse、2回目の使用にはlaterUsesのfullHpHitsを使うこと", () => {
        // みがわりがあれば、1 回目は firstUse の 1 で壊れ、2 回目に本体が laterUses の 3 を受ける。3 → 23 で倒れる
        const FIRST_USE_DAMAGE = 1
        const LATER_USE_DAMAGE = 3
        const damage = {
            hits: [full],
            fullHpHits: [half],
            firstUse: { hits: [full], fullHpHits: [hitOf(FIRST_USE_DAMAGE)] },
            laterUses: [
                { hits: [full], fullHpHits: [hitOf(LATER_USE_DAMAGE)] },
            ],
        }
        const firstUseHp = FIRST_USE_DAMAGE + FULL_DAMAGE
        expect(calculateKnockOut(damage, firstUseHp)).toStrictEqual(
            certainAt(2),
        )
        expect(calculateKnockOut(damage, firstUseHp + 1)).toStrictEqual(
            certainAt(3),
        )
        const behindSubstitute = {
            ...damage,
            substituteHp: FIRST_USE_DAMAGE,
        }
        const laterUseHp = LATER_USE_DAMAGE + FULL_DAMAGE
        expect(calculateKnockOut(behindSubstitute, laterUseHp)).toStrictEqual(
            certainAt(3),
        )
        expect(
            calculateKnockOut(behindSubstitute, laterUseHp + 1),
        ).toStrictEqual(certainAt(4))
    })

    const twoCombinations = toDamageDistribution([[1, 2]])
    const negativeDamage = { outcomes: [{ damage: -1, count: 1n }], total: 1n }
    it.each<[string, KnockOutDamage, string]>([
        [
            "fullHpHitsの発の数がhitsと違う",
            { hits: [full], fullHpHits: [half, half] },
            "Invalid fullHpHits length: 2",
        ],
        [
            "fullHpHitsが配列でない",
            { hits: [full], fullHpHits: half as never },
            "Invalid fullHpHits: [object Object]",
        ],
        [
            "fullHpHitsに穴がある",
            { hits: [full], fullHpHits: new Array(1) },
            "Invalid fullHpHits[0]: undefined",
        ],
        [
            "fullHpHitsに負のダメージがある",
            { hits: [full], fullHpHits: [negativeDamage] },
            "Invalid damage: -1",
        ],
        [
            "みがわりがあるのにfullHpHitsの合計がhitsと違う",
            {
                hits: [full],
                fullHpHits: [twoCombinations],
                substituteHp: SUBSTITUTE_HP,
            },
            "Invalid fullHpHits total: 2",
        ],
        [
            "半減きのみがあるのにfullHpItemHitsが無い",
            { hits: [full], fullHpHits: [half], item: resistBerry },
            "Invalid fullHpItemHits: undefined",
        ],
        [
            "fullHpItemHitsの発の数がhitsと違う",
            {
                hits: [full],
                fullHpHits: [half],
                fullHpItemHits: [],
                item: resistBerry,
            },
            "Invalid fullHpItemHits length: 0",
        ],
        [
            "fullHpItemHitsに穴がある",
            {
                hits: [full],
                fullHpHits: [half],
                fullHpItemHits: new Array(1),
                item: resistBerry,
            },
            "Invalid fullHpItemHits[0]: undefined",
        ],
        [
            "fullHpItemHitsの合計がhitsと違う",
            {
                hits: [full],
                fullHpHits: [half],
                fullHpItemHits: [twoCombinations],
                item: resistBerry,
            },
            "Invalid fullHpItemHits total: 2",
        ],
        [
            "firstUseにfullHpHitsが無い",
            {
                hits: [full],
                fullHpHits: [half],
                firstUse: { hits: [full] },
            },
            "Invalid firstUse fullHpHits: undefined",
        ],
        [
            "laterUsesの要素にfullHpHitsが無い",
            {
                hits: [full],
                fullHpHits: [half],
                laterUses: [
                    { hits: [full], fullHpHits: [half] },
                    { hits: [full] },
                ],
            },
            "Invalid laterUses[1] fullHpHits: undefined",
        ],
        [
            "半減きのみがあるのにfirstUseにfullHpItemHitsが無い",
            {
                hits: [full],
                fullHpHits: [half],
                fullHpItemHits: [halfResisted],
                item: resistBerry,
                firstUse: {
                    hits: [full],
                    fullHpHits: [half],
                    itemHits: [resisted],
                },
            },
            "Invalid firstUse fullHpItemHits: undefined",
        ],
    ])("%sと例外になること", (_name, damage, message) => {
        expect(() => calculateKnockOut(damage, MAX_HP)).toThrow(message)
    })
})

describe("calculateKnockOut: きあいのハチマキ", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const band: KnockOutItem = {
        kind: "survive-by-chance",
        survivals: 1,
        outOf: 10,
    }

    it("倒れる発を1/10でHP1で耐えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50)], item: band }, 30),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 1,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("連続技は発ごとに耐えるか決まること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(50), hitOf(50)], item: band }, 30),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 1,
            possibleHitsProbability: 99 / 100,
        })
    })

    it("HP1からもまた耐えること", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(50)], item: band },
                30,
                2,
            ),
        ).toBe(99 / 100)
    })

    it("倒れない発も10通りに分けて数えること", () => {
        expect(
            calculateKnockOut({ hits: [hitOf(10)], item: band }, 30),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 3,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("みがわりへの発も10通りに分けて数えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(50)], substituteHp: 10, item: band },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 2,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("みがわりが壊れずに残る遷移も10通りに分けて数えること", () => {
        expect(
            calculateKnockOut(
                { hits: [hitOf(4)], substituteHp: 10, item: band },
                12,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 6,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("こらえた使用では使わないこと", () => {
        expect(
            calculateKnockOutProbability(
                { hits: [hitOf(50)], endured: true, item: band },
                30,
                1,
            ),
        ).toBe(0)
    })

    it("技以外の増減では耐えないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(50)],
                    item: band,
                    hpChanges: { beforeFirstUse: [], betweenUses: [[-1]] },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("耐える数が0ならハチマキが無いのと同じであること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(50)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 0,
                        outOf: 10,
                    },
                },
                30,
                2,
            ),
        ).toStrictEqual(
            calculateKnockOutProbability({ hits: [hitOf(50)] }, 30, 2),
        )
    })

    it("耐える数が分母と同じなら技では倒れないこと", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(50)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 10,
                        outOf: 10,
                    },
                },
                30,
                2,
            ),
        ).toBe(0)
    })

    it("本体が最初に受ける発で倒れるときも耐えること", () => {
        expect(
            calculateKnockOutProbability(
                {
                    hits: [hitOf(0)],
                    firstBodyHits: [hitOf(5)],
                    item: band,
                },
                5,
                1,
            ),
        ).toBe(9 / 10)
    })
})

describe("calculateKnockOut: 持ち物の入力の検証", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])

    it.each([null, false])("持ち物が%sなら例外になること", (item) => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], item: item as unknown as KnockOutItem },
                30,
            ),
        ).toThrow(`Invalid item: ${item}`)
    })

    it.each([
        "unknown",
        "constructor",
    ])("種類が%sなら例外になること", (kind) => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind } as unknown as KnockOutItem,
                },
                30,
            ),
        ).toThrow(`Invalid item kind: ${kind}`)
    })

    it("種類の無い持ち物は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                { hits: [hitOf(10)], item: {} as unknown as KnockOutItem },
                30,
            ),
        ).toThrow("Invalid item kind: undefined")
    })

    it("みがわりの残りHPの検証は持ち物より先であること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    substituteHp: 0,
                    item: null as unknown as KnockOutItem,
                },
                30,
            ),
        ).toThrow("Invalid substituteHp: 0")
    })

    it("持ち物の検証は発より先であること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [],
                    item: { kind: "unknown" } as unknown as KnockOutItem,
                },
                30,
            ),
        ).toThrow("Invalid item kind: unknown")
    })

    it("確率を求めるときも持ち物を検証すること", () => {
        expect(() =>
            calculateKnockOutProbability(
                {
                    hits: [hitOf(10)],
                    item: null as unknown as KnockOutItem,
                },
                30,
                1,
            ),
        ).toThrow("Invalid item: null")
    })

    it("回復する残りHPが0は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "heal-at-hp", triggerHp: 0, hpRecovery: 10 },
                },
                30,
            ),
        ).toThrow("Invalid triggerHp: 0")
    })

    it("回復する残りHPが上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 1000,
                        hpRecovery: 10,
                    },
                },
                30,
            ),
        ).toThrow("Invalid triggerHp: 1000")
    })

    it("整数でない回復する残りHPは例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 1.5,
                        hpRecovery: 10,
                    },
                },
                30,
            ),
        ).toThrow("Invalid triggerHp: 1.5")
    })

    it("回復量が0は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "heal-at-hp", triggerHp: 10, hpRecovery: 0 },
                },
                30,
            ),
        ).toThrow("Invalid hpRecovery: 0")
    })

    it("回復量が上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 10,
                        hpRecovery: 1000,
                    },
                },
                30,
            ),
        ).toThrow("Invalid hpRecovery: 1000")
    })

    it("回復する残りHPの検証は回復量より先であること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "heal-at-hp", triggerHp: 0, hpRecovery: 0 },
                },
                30,
            ),
        ).toThrow("Invalid triggerHp: 0")
    })

    it("回復する残りHPと回復量が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "heal-at-hp",
                        triggerHp: 999,
                        hpRecovery: 999,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("持ち物の分布が配列でなければ例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit" } as unknown as KnockOutItem,
                },
                30,
            ),
        ).toThrow("Invalid item hits: undefined")
    })

    it("持ち物の分布の穴は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "reduce-hit", hits: new Array(1) },
                },
                30,
            ),
        ).toThrow(TypeError)
    })

    it("持ち物の分布も検証すること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "reduce-hit",
                        hits: [
                            {
                                outcomes: [{ damage: -1, count: 1n }],
                                total: 1n,
                            },
                        ],
                    },
                },
                30,
            ),
        ).toThrow("Invalid damage: -1")
    })

    it("持ち物の分布の数が発の数と違うと例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10), hitOf(10)],
                    item: { kind: "reduce-hit", hits: [hitOf(5)] },
                },
                30,
            ),
        ).toThrow("Invalid item hits length: 1")
    })

    it("持ち物の分布の数が上限の10を超えると分布より先に例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "reduce-hit",
                        hits: [
                            {
                                outcomes: [{ damage: -1, count: 1n }],
                                total: 1n,
                            },
                            ...Array.from({ length: 10 }, () => hitOf(5)),
                        ],
                    },
                },
                30,
            ),
        ).toThrow("Invalid item hits length: 11")
    })

    it("みがわりが無くても持ち物の分布の組み合わせ数が違えば例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "reduce-hit",
                        hits: [toDamageDistribution([[5, 6]])],
                    },
                },
                30,
            ),
        ).toThrow("Invalid item hits total: 2")
    })

    it("分母が0は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: { kind: "survive-by-chance", survivals: 0, outOf: 0 },
                },
                30,
            ),
        ).toThrow("Invalid outOf: 0")
    })

    it("分母が上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 1,
                        outOf: 101,
                    },
                },
                30,
            ),
        ).toThrow("Invalid outOf: 101")
    })

    it("整数でない分母は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 1,
                        outOf: 1.5,
                    },
                },
                30,
            ),
        ).toThrow("Invalid outOf: 1.5")
    })

    it("負の耐える数は例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: -1,
                        outOf: 10,
                    },
                },
                30,
            ),
        ).toThrow("Invalid survivals: -1")
    })

    it("耐える数が分母を超えると例外になること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 11,
                        outOf: 10,
                    },
                },
                30,
            ),
        ).toThrow("Invalid survivals: 11")
    })

    it("分母の検証は耐える数より先であること", () => {
        expect(() =>
            calculateKnockOut(
                {
                    hits: [hitOf(10)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: -1,
                        outOf: 0,
                    },
                },
                30,
            ),
        ).toThrow("Invalid outOf: 0")
    })

    it("分母と耐える数が上限ちょうどなら例外にならないこと", () => {
        expect(
            calculateKnockOut(
                {
                    hits: [hitOf(50)],
                    item: {
                        kind: "survive-by-chance",
                        survivals: 100,
                        outOf: 100,
                    },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })
})

describe("isKnockOutPossibleWithin", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const tinyChance = {
        outcomes: [
            { damage: 0, count: 2n ** 1100n - 1n },
            { damage: 10, count: 1n },
        ],
        total: 2n ** 1100n,
    }

    it("使用の回数までに倒せる組み合わせが無ければ倒せないとすること", () => {
        expect(isKnockOutPossibleWithin({ hits: [hitOf(10)] }, 30, 2)).toBe(
            false,
        )
    })

    it("使用の回数ちょうどで倒せる組み合わせがあれば倒せるとすること", () => {
        expect(isKnockOutPossibleWithin({ hits: [hitOf(10)] }, 30, 3)).toBe(
            true,
        )
    })

    it("0に丸まる確率でも倒せる組み合わせがあれば倒せるとすること", () => {
        expect(isKnockOutPossibleWithin(tinyChance, 10, 1)).toBe(true)
        expect(calculateKnockOutProbability(tinyChance, 10, 1)).toBe(0)
    })

    it.each([0, 101, 1.5])("使用の回数%sは例外になること", (hits) => {
        expect(() =>
            isKnockOutPossibleWithin({ hits: [hitOf(10)] }, 30, hits),
        ).toThrow(`Invalid hits: ${hits}`)
    })

    it("撃破判定の入力は使用の回数より先に見ること", () => {
        expect(() => isKnockOutPossibleWithin({ hits: [] }, 30, 0)).toThrow(
            "Invalid hits length: 0",
        )
    })
})

describe("isKnockOutGuaranteedWithin", () => {
    const hitOf = (damage: number) => toDamageDistribution([[damage]])
    const nearlyCertain = {
        outcomes: [
            { damage: 0, count: 1n },
            { damage: 10, count: 2n ** 60n - 1n },
        ],
        total: 2n ** 60n,
    }

    it("一部の組み合わせでしか倒せなければすべてとしないこと", () => {
        expect(
            isKnockOutGuaranteedWithin(
                { hits: [toDamageDistribution([[9, 10]])] },
                30,
                3,
            ),
        ).toBe(false)
    })

    it("すべての組み合わせで倒せる使用の回数ならすべてとすること", () => {
        expect(
            isKnockOutGuaranteedWithin(
                { hits: [toDamageDistribution([[9, 10]])] },
                30,
                4,
            ),
        ).toBe(true)
    })

    it("1に丸まる確率でも倒せない組み合わせが残ればすべてとしないこと", () => {
        expect(isKnockOutGuaranteedWithin(nearlyCertain, 10, 1)).toBe(false)
        expect(calculateKnockOutProbability(nearlyCertain, 10, 1)).toBe(1)
    })

    it.each([0, 101, 1.5])("使用の回数%sは例外になること", (hits) => {
        expect(() =>
            isKnockOutGuaranteedWithin({ hits: [hitOf(10)] }, 30, hits),
        ).toThrow(`Invalid hits: ${hits}`)
    })

    it("撃破判定の入力は使用の回数より先に見ること", () => {
        expect(() => isKnockOutGuaranteedWithin({ hits: [] }, 30, 0)).toThrow(
            "Invalid hits length: 0",
        )
    })
})

describe("countStatesAfterUse", () => {
    const maxHp = 100
    const halfHp = 50
    const knockedOutHp = 0
    const survivedHp = 1
    const substituteHp = 20
    const focusBand = {
        kind: "survive-by-chance",
        survivals: 1,
        outOf: 10,
    } as const satisfies KnockOutItem
    const tenOrTwenty = toDamageDistribution([[10, 20]])
    const thirtyOrForty = toDamageDistribution([[30, 40]])
    const unchanged = {
        itemConsumed: false,
        substituteHp: 0,
        substituteHits: 0,
    }

    it("ダメージごとに、残りHPと組み合わせ数とダメージの範囲を返すこと", () => {
        expect(
            countStatesAfterUse(
                { hits: [toDamageDistribution([[10, 20, 20]])], maxHp },
                maxHp,
            ),
        ).toStrictEqual({
            states: [
                {
                    ...unchanged,
                    count: 1n,
                    minDamage: 10,
                    maxDamage: 10,
                    hp: 90,
                },
                {
                    ...unchanged,
                    count: 2n,
                    minDamage: 20,
                    maxDamage: 20,
                    hp: 80,
                },
            ],
            total: 3n,
            hitCount: 1,
        })
    })

    it("連続技では、同じ残りHPになる組み合わせをまとめること", () => {
        const { states, total, hitCount } = countStatesAfterUse(
            { hits: [tenOrTwenty, tenOrTwenty], maxHp },
            maxHp,
        )
        expect(states.map(({ hp, count }) => [hp, count])).toStrictEqual([
            [80, 1n],
            [70, 2n],
            [60, 1n],
        ])
        expect(total).toBe(4n)
        expect(hitCount).toBe(2)
    })

    it("倒れた組み合わせは残りHPを0にし、倒れたあとの攻撃のダメージも範囲に含めること", () => {
        expect(
            countStatesAfterUse(
                { hits: [tenOrTwenty, thirtyOrForty], maxHp },
                10,
            ).states,
        ).toStrictEqual([
            {
                ...unchanged,
                count: 4n,
                minDamage: 40,
                maxDamage: 60,
                hp: knockedOutHp,
            },
        ])
    })

    it("満タンで倒れるダメージを受けると、きあいのタスキで耐えて持ち物が無くなること", () => {
        const fatal = {
            hits: [toDamageDistribution([[150, 160]])],
            maxHp,
            item: { kind: "survive-at-full-hp" },
        } as const satisfies KnockOutDamage
        expect(countStatesAfterUse(fatal, maxHp).states).toStrictEqual([
            {
                ...unchanged,
                count: 2n,
                minDamage: 150,
                maxDamage: 160,
                hp: survivedHp,
                itemConsumed: true,
            },
        ])
        expect(countStatesAfterUse(fatal, maxHp - 1).states).toStrictEqual([
            {
                ...unchanged,
                count: 2n,
                minDamage: 150,
                maxDamage: 160,
                hp: knockedOutHp,
            },
        ])
    })

    it("きあいのハチマキは無くならず、耐える組み合わせと倒れる組み合わせに分けること", () => {
        const { states, total } = countStatesAfterUse(
            {
                hits: [toDamageDistribution([[50, 150]])],
                maxHp,
                item: focusBand,
            },
            maxHp,
        )
        expect(
            states.map(({ hp, count, itemConsumed }) => [
                hp,
                count,
                itemConsumed,
            ]),
        ).toStrictEqual([
            [50, 10n, false],
            [survivedHp, 1n, false],
            [knockedOutHp, 9n, false],
        ])
        expect(total).toBe(20n)
    })

    it("回復のきのみは、発動のHP以下になった組み合わせでだけ食べること", () => {
        const { states } = countStatesAfterUse(
            {
                hits: [toDamageDistribution([[49, 50]])],
                maxHp,
                item: { kind: "heal-at-hp", triggerHp: halfHp, hpRecovery: 25 },
            },
            maxHp,
        )
        expect(
            states.map(({ hp, itemConsumed }) => [hp, itemConsumed]),
        ).toStrictEqual([
            [51, false],
            [75, true],
        ])
    })

    it("半減きのみは、受けた攻撃で使って無くなること", () => {
        const { states } = countStatesAfterUse(
            {
                hits: [thirtyOrForty],
                maxHp,
                item: {
                    kind: "reduce-hit",
                    hits: [toDamageDistribution([[15, 20]])],
                },
            },
            maxHp,
        )
        expect(
            states.map(({ hp, itemConsumed }) => [hp, itemConsumed]),
        ).toStrictEqual([
            [85, true],
            [80, true],
        ])
    })

    it("みがわりが受けた攻撃の数を数え、壊れた攻撃の余りを本体に与えないこと", () => {
        const { states } = countStatesAfterUse(
            {
                hits: [tenOrTwenty, thirtyOrForty],
                maxHp,
                substituteHp,
            },
            maxHp,
        )
        expect(
            states.map(({ hp, substituteHp, substituteHits, count }) => [
                hp,
                substituteHp,
                substituteHits,
                count,
            ]),
        ).toStrictEqual([
            [maxHp, 0, 2, 2n],
            [70, 0, 1, 1n],
            [60, 0, 1, 1n],
        ])
    })

    it("みがわりが残ったら、みがわりの残りHPを返すこと", () => {
        expect(
            countStatesAfterUse(
                { hits: [tenOrTwenty], maxHp, substituteHp },
                maxHp,
            ).states.map(({ hp, substituteHp }) => [hp, substituteHp]),
        ).toStrictEqual([
            [maxHp, 10],
            [maxHp, 0],
        ])
    })

    it("本体が最初に受ける攻撃を防いだときは、消費したHPではなく技のダメージを範囲にすること", () => {
        expect(
            countStatesAfterUse(
                {
                    hits: [thirtyOrForty],
                    firstBodyHits: [toDamageDistribution([[12, 12]])],
                    maxHp,
                },
                maxHp,
            ).states,
        ).toStrictEqual([
            { ...unchanged, count: 2n, minDamage: 30, maxDamage: 40, hp: 88 },
        ])
    })

    it("1回目の使用だけ違うダメージがあれば、そのダメージで数えること", () => {
        expect(
            countStatesAfterUse(
                {
                    hits: [thirtyOrForty],
                    firstUse: { hits: [tenOrTwenty] },
                    maxHp,
                },
                maxHp,
            ).states.map(({ hp }) => hp),
        ).toStrictEqual([90, 80])
    })

    it.each<[string, KnockOutDamage, number]>([
        ["持ち物が無い", { hits: [tenOrTwenty, thirtyOrForty], maxHp }, halfHp],
        [
            "きあいのハチマキを持つ",
            {
                hits: [tenOrTwenty, thirtyOrForty],
                maxHp,
                item: focusBand,
            },
            halfHp,
        ],
        [
            "回復のきのみを持つ",
            {
                hits: [thirtyOrForty, thirtyOrForty, thirtyOrForty],
                maxHp,
                item: { kind: "heal-at-hp", triggerHp: halfHp, hpRecovery: 10 },
            },
            maxHp,
        ],
        [
            "みがわりが受けた攻撃の数でダメージが変わる",
            {
                hits: [tenOrTwenty, tenOrTwenty, tenOrTwenty],
                usesBySubstituteHits: [
                    { hits: [tenOrTwenty, thirtyOrForty, thirtyOrForty] },
                    { hits: [tenOrTwenty, tenOrTwenty, thirtyOrForty] },
                    { hits: [tenOrTwenty, tenOrTwenty, tenOrTwenty] },
                ],
                substituteHp,
                maxHp,
            },
            70,
        ],
        ["こらえている", { hits: [thirtyOrForty], endured: true, maxHp }, 30],
        [
            "満タンで耐える",
            {
                hits: [toDamageDistribution([[90, 110]]), tenOrTwenty],
                survivesAtFullHp: true,
                maxHp,
            },
            maxHp,
        ],
    ])("%s相手では、倒れた組み合わせの割合が1回の使用で倒せる確率と同じになること", (_name, damage, hp) => {
        const { states, total } = countStatesAfterUse(damage, hp)
        const knockedOut = states
            .filter((state) => state.hp === knockedOutHp)
            .reduce((sum, { count }) => sum + count, 0n)
        expect(Number(knockedOut) / Number(total)).toBe(
            calculateKnockOutProbability(damage, hp, 1),
        )
    })

    it("技以外のHPの増減を渡すと拒否すること", () => {
        expect(() =>
            countStatesAfterUse(
                {
                    hits: [tenOrTwenty],
                    hpChanges: { beforeFirstUse: [-10], betweenUses: [] },
                },
                maxHp,
            ),
        ).toThrow("Invalid hpChanges: not supported")
    })
})

import { describe, expect, it } from "vitest"
import {
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutProbability,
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

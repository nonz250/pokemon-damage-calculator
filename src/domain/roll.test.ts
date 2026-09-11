import { describe, expect, it } from "vitest"
import { calculateDamageSummary } from "./roll"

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
})

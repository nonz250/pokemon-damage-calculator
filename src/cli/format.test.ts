import { describe, expect, it } from "vitest"
import {
    formatDamage,
    formatKnockOut,
    formatPercent,
    formatRealStats,
} from "@/cli/format"
import type { DamageSummary, KnockOut } from "@/index"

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
        expect(formatPercent(45 / 215)).toBe("20.9%")
    })

    it("割り切れても小数第1位まで出すこと", () => {
        expect(formatPercent(1)).toBe("100.0%")
    })

    it("非常に小さい確率は0.0%になること", () => {
        expect(formatPercent(1 / 65536)).toBe("0.0%")
    })

    it("0は0.0%になること", () => {
        expect(formatPercent(0)).toBe("0.0%")
    })
})

describe("formatKnockOut", () => {
    it("確定数と乱数n発が同じなら確定数だけ出すこと", () => {
        expect(
            formatKnockOut({
                guaranteedHits: 4,
                possibleHits: 4,
                possibleHitsProbability: 1,
            }),
        ).toBe("確定 4 発")
    })

    it("確定数と乱数n発が違えば両方と確率を出すこと", () => {
        expect(
            formatKnockOut({
                guaranteedHits: 5,
                possibleHits: 4,
                possibleHitsProbability: 1 / 65536,
            }),
        ).toBe("確定 5 発 / 乱数 4 発 (0.0%)")
    })

    it("確率0は倒せないと出すこと", () => {
        expect(
            formatKnockOut({
                guaranteedHits: 100,
                possibleHits: 100,
                possibleHitsProbability: 0,
            }),
        ).toBe("倒せない")
    })
})

describe("formatDamage", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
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

    it("乱数と最小最大と確定数を3行にすること", () => {
        expect(
            formatDamage(
                luminaCrashRolls,
                luminaCrashSummary,
                luminaCrashKnockOut,
            ),
        ).toBe(
            [
                "45 45 46 46 48 48 48 49 49 49 51 51 51 52 52 54",
                "45 - 54 (20.9% - 25.1%)",
                "確定 5 発 / 乱数 4 発 (0.0%)",
            ].join("\n"),
        )
    })

    it("末尾に改行を付けないこと", () => {
        expect(
            formatDamage(
                luminaCrashRolls,
                luminaCrashSummary,
                luminaCrashKnockOut,
            ).endsWith("\n"),
        ).toBe(false)
    })
})

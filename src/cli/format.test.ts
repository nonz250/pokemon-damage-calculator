import { describe, expect, it } from "vitest"
import { formatRealStats } from "@/cli/format"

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

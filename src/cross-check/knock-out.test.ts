import { describe, expect, it } from "vitest"
import {
    formatKnockOut,
    includesResidual,
    parseKoChance,
    roundChancePercent,
    summarizeKnockOut,
} from "./knock-out"

describe("roundChancePercent", () => {
    it("0.1% 単位に四捨五入すること", () => {
        expect(roundChancePercent(0.67236)).toBe(67.2)
        expect(roundChancePercent(0.67251)).toBe(67.3)
    })

    it("0 より大きく 0.05% 未満の確率は 0.1% にすること", () => {
        expect(roundChancePercent(0.0001)).toBe(0.1)
    })

    it("1 未満で 99.95% 以上の確率は 99.9% にすること", () => {
        expect(roundChancePercent(0.9999)).toBe(99.9)
    })
})

describe("parseKoChance", () => {
    it.each([
        ["guaranteed OHKO", { kind: "guaranteed", hits: 1 }],
        ["guaranteed 3HKO", { kind: "guaranteed", hits: 3 }],
        ["67.2% chance to 2HKO", { kind: "chance", hits: 2, percent: 67.2 }],
        ["50% chance to OHKO", { kind: "chance", hits: 1, percent: 50 }],
        ["possible 6HKO", { kind: "possible", hits: 6 }],
        [
            "approx. 12.5% chance to 2HKO",
            { kind: "chance", hits: 2, percent: 12.5 },
        ],
        ["", { kind: "none" }],
        ["not a KO", { kind: "none" }],
    ])("「%s」を読むこと", (text, expected) => {
        expect(parseKoChance(text)).toStrictEqual(expected)
    })

    it("後ろの注記を読まずに先頭の確定数を返すこと", () => {
        expect(
            parseKoChance(
                "42.2% chance to 2HKO after Leftovers recovery (guaranteed 2HKO after sandstorm damage)",
            ),
        ).toStrictEqual({ kind: "chance", hits: 2, percent: 42.2 })
        expect(
            parseKoChance("guaranteed 3HKO after Stealth Rock"),
        ).toStrictEqual({ kind: "guaranteed", hits: 3 })
    })

    it.each([
        "guaranteed KO",
        "possible",
        "chance to 2HKO",
        "100 chance to 2HKO",
        "something else",
    ])("知らない文面「%s」は undefined にすること", (text) => {
        expect(parseKoChance(text)).toBeUndefined()
    })
})

describe("includesResidual", () => {
    const readResidual = (text: string, hasEndOfTurnEffect: boolean) => {
        const summary = parseKoChance(text)
        if (summary === undefined) throw new Error(`Invalid text: ${text}`)
        return includesResidual(text, summary, hasEndOfTurnEffect)
    }

    it.each([
        "42.2% chance to 2HKO after Leftovers recovery",
        "guaranteed 5HKO after Fire Spin damage",
    ])("先頭の確定数に注記が付いた「%s」は入力にかかわらず true にすること", (text) => {
        expect(readResidual(text, false)).toBe(true)
        expect(readResidual(text, true)).toBe(true)
    })

    it.each([
        "guaranteed 2HKO",
        "67.2% chance to 2HKO",
        "guaranteed OHKO",
        "50% chance to OHKO (75% chance to OHKO after Leftovers recovery)",
    ])("確率を出す確定数で先頭に注記が無い「%s」は入力にかかわらず false にすること", (text) => {
        expect(readResidual(text, false)).toBe(false)
        expect(readResidual(text, true)).toBe(false)
    })

    it.each([
        "possible 5HKO",
        "possible 9HKO",
        "",
        "not a KO",
    ])("注記の付かない「%s」はターン終わりの効果が起こる組み合わせなら true にすること", (text) => {
        expect(readResidual(text, true)).toBe(true)
    })

    it.each([
        "possible 5HKO",
        "possible 9HKO",
        "",
        "not a KO",
    ])("注記の付かない「%s」はターン終わりの効果が起こらない組み合わせなら false にすること", (text) => {
        expect(readResidual(text, false)).toBe(false)
    })
})

describe("summarizeKnockOut", () => {
    it("確定数と乱数 n 発が同じなら確定 n 発にすること", () => {
        expect(
            summarizeKnockOut({
                guaranteedHits: 2,
                possibleHits: 2,
                possibleHitsProbability: 1,
            }),
        ).toStrictEqual({ kind: "guaranteed", hits: 2 })
    })

    it("4 発までの乱数は 0.1% 単位の確率を付けること", () => {
        expect(
            summarizeKnockOut({
                guaranteedHits: 3,
                possibleHits: 2,
                possibleHitsProbability: 0.67236,
            }),
        ).toStrictEqual({ kind: "chance", hits: 2, percent: 67.2 })
        expect(
            summarizeKnockOut({
                guaranteedHits: 5,
                possibleHits: 4,
                possibleHitsProbability: 0.5,
            }),
        ).toStrictEqual({ kind: "chance", hits: 4, percent: 50 })
    })

    it("5 発から 9 発の乱数は確率を付けないこと", () => {
        expect(
            summarizeKnockOut({
                guaranteedHits: 6,
                possibleHits: 5,
                possibleHitsProbability: 0.5,
            }),
        ).toStrictEqual({ kind: "possible", hits: 5 })
        expect(
            summarizeKnockOut({
                guaranteedHits: 10,
                possibleHits: 9,
                possibleHitsProbability: 0.5,
            }),
        ).toStrictEqual({ kind: "possible", hits: 9 })
    })

    it("9 発までに倒せなければ倒せないにすること", () => {
        expect(
            summarizeKnockOut({
                guaranteedHits: 10,
                possibleHits: 10,
                possibleHitsProbability: 1,
            }),
        ).toStrictEqual({ kind: "none" })
    })

    it("倒せる確率が 0 なら倒せないにすること", () => {
        expect(
            summarizeKnockOut({
                guaranteedHits: 100,
                possibleHits: 100,
                possibleHitsProbability: 0,
            }),
        ).toStrictEqual({ kind: "none" })
    })
})

describe("formatKnockOut", () => {
    it.each([
        [{ kind: "guaranteed", hits: 1 } as const, "確定 1 発"],
        [
            { kind: "chance", hits: 2, percent: 67.2 } as const,
            "乱数 2 発（67.2%）",
        ],
        [{ kind: "possible", hits: 6 } as const, "乱数 6 発"],
        [{ kind: "none" } as const, "9 発で倒せない"],
    ])("%o を「%s」にすること", (summary, expected) => {
        expect(formatKnockOut(summary)).toBe(expected)
    })
})

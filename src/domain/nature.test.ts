import { describe, expect, it } from "vitest"
import { getNatureModifier, getNatureModifiers } from "@/domain/nature"

describe("getNatureModifier", () => {
    it("おくびょうは S↑ A↓", () => {
        expect(
            getNatureModifier(
                {
                    name: { ja: "おくびょう", en: "Timid" },
                    increase: "s",
                    decrease: "a",
                },
                "s",
            ),
        ).toBe(1.1)
        expect(
            getNatureModifier(
                {
                    name: { ja: "おくびょう", en: "Timid" },
                    increase: "s",
                    decrease: "a",
                },
                "a",
            ),
        ).toBe(0.9)
    })
})

describe("getNatureModifiers", () => {
    it("存在しない性格を入れると undefined になること", () => {
        expect(getNatureModifiers("")).toBe(undefined)
        expect(getNatureModifiers("unknown")).toBe(undefined)
    })

    it("おくびょうは S↑ A↓", () => {
        expect(getNatureModifiers("Timid")).toStrictEqual({
            h: 1.0,
            a: 0.9,
            b: 1.0,
            c: 1.0,
            d: 1.0,
            s: 1.1,
        })
    })
})

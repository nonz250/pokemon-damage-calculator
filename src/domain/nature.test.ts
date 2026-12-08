import { describe, expect, expectTypeOf, it } from "vitest"
import naturesJson from "@/data/natures.json"
import {
    getNatureModifier,
    getNatureModifiers,
    type Nature,
} from "@/domain/nature"
import { uncheckedId } from "@/domain/test-helper"

describe("Nature", () => {
    it("上がる能力値と下がる能力値を H 以外の能力値キーか null で表すこと", () => {
        type Expected = "a" | "b" | "c" | "d" | "s" | null
        expectTypeOf<Nature["increase"]>().toEqualTypeOf<Expected>()
        expectTypeOf<Nature["decrease"]>().toEqualTypeOf<Expected>()
    })
})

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
        expect(getNatureModifiers(uncheckedId(""))).toBe(undefined)
        expect(getNatureModifiers(uncheckedId("unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来の性格を入れると undefined になること", () => {
        expect(getNatureModifiers(uncheckedId("constructor"))).toBe(undefined)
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

describe("natures.json のデータ整合性", () => {
    // HP はせいかくで上下しない
    const NATURE_STAT_KEYS: readonly (string | null)[] = [
        "a",
        "b",
        "c",
        "d",
        "s",
        null,
    ]

    it("上がる能力値と下がる能力値が H 以外の能力値か null であること", () => {
        const invalid = Object.entries(naturesJson)
            .filter(
                ([, nature]) =>
                    !NATURE_STAT_KEYS.includes(nature.increase) ||
                    !NATURE_STAT_KEYS.includes(nature.decrease),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })
})

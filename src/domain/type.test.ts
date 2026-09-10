import { describe, expect, it } from "vitest"
import { getType, getTypeEffectiveness, getTypeMatchup } from "@/domain/type"

describe("getType", () => {
    it("ノーマルのタイプ相性が取得できること", () => {
        expect(getType("Normal")).toStrictEqual({
            name: { ja: "ノーマル", en: "Normal" },
            matchups: {
                Rock: 0.5,
                Steel: 0.5,
                Ghost: 0,
            },
        })
    })
})

describe("getTypeMatchup", () => {
    it("かくとうはノーマルに抜群", () => {
        expect(getTypeMatchup("Fighting", "Normal")).toBe(2)
    })

    it("かくとうはゴーストに無効", () => {
        expect(getTypeMatchup("Fighting", "Ghost")).toBe(0)
    })

    it("相性表に載っていない組み合わせは等倍", () => {
        expect(getTypeMatchup("Normal", "Water")).toBe(1)
    })

    it("存在しないタイプは例外になる", () => {
        expect(() => getTypeMatchup("Unknown", "Normal")).toThrow(
            "Invalid type ID",
        )
    })
})

describe("getTypeEffectiveness", () => {
    it("かくとうはノーマルに抜群", () => {
        expect(getTypeEffectiveness("Fighting", ["Normal"])).toBe(2)
    })

    it("複合タイプに対して倍率を掛け合わせる", () => {
        expect(getTypeEffectiveness("Fighting", ["Normal", "Ghost"])).toBe(0)
    })

    it("ほのおはむし/はがねに4倍", () => {
        expect(getTypeEffectiveness("Fire", ["Bug", "Steel"])).toBe(4)
    })
})

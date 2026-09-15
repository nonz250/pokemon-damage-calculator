import { describe, expect, it } from "vitest"
import { uncheckedId } from "@/domain/test-helper"
import { getType, getTypeMatchup } from "@/domain/type"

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

    it("未登録のタイプはundefinedを返すこと", () => {
        expect(getType(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のタイプはundefinedを返すこと", () => {
        expect(getType(uncheckedId("constructor"))).toBe(undefined)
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
        expect(() => getTypeMatchup(uncheckedId("Unknown"), "Normal")).toThrow(
            "Invalid type ID",
        )
    })
})

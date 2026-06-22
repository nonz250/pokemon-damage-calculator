import { describe, expect, it } from "vitest"
import { getTypeEffectiveness } from "@/domain/type"

describe("getTypeEffectiveness", () => {
    it("ノーマルのタイプ相性が取得できること", () => {
        expect(getTypeEffectiveness("Normal")).toStrictEqual({
            Rock: 0.5,
            Steel: 0.5,
            Ghost: 0,
        })
    })
})

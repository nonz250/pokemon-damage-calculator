import { describe, expect, it } from "vitest"
import expeteds from "@/data/moves.json"
import { getMoves } from "@/domain/move"

describe("getMoves", () => {
    it("ルミナコリジョンのわざ情報が取得できること", () => {
        const id = "Lumina-Crash"
        const luminaCrash = getMoves(id)
        expect(luminaCrash?.type).toBe(expeteds[id].type)
        expect(luminaCrash?.category).toBe(expeteds[id].category)
        expect(luminaCrash?.power).toBe(expeteds[id].power)
    })

    it("ナイトヘッドは固定ダメージの種別が level であること", () => {
        expect(getMoves("Night-Shade")?.fixedDamage).toBe("level")
    })

    it("ルミナコリジョンは固定ダメージの種別を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.fixedDamage).toBeUndefined()
    })
})

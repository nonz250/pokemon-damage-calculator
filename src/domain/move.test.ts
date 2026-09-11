import { describe, expect, it } from "vitest"
import expeteds from "@/data/moves.json"
import { getMoveMatchup, getMoves, type Move } from "@/domain/move"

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

    it("ハイパーボイスは音の技であること", () => {
        expect(getMoves("Hyper-Voice")?.flags).toStrictEqual(["sound"])
    })

    it("シャドーボールは弾の技であること", () => {
        expect(getMoves("Shadow-Ball")?.flags).toStrictEqual(["bullet"])
    })

    it("ルミナコリジョンはフラグを持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.flags).toBeUndefined()
    })

    it("フリーズドライはみずへの相性の上書きを持つこと", () => {
        expect(getMoves("Freeze-Dry")?.matchupOverrides).toStrictEqual({
            Water: 2,
        })
    })

    it("フライングプレスはひこうを相性判定に加えること", () => {
        expect(getMoves("Flying-Press")?.extraMatchupTypes).toStrictEqual([
            "Flying",
        ])
    })

    it("サイコカッターは急所ランクを1上げること", () => {
        expect(getMoves("Psycho-Cut")?.criticalStage).toBe(1)
    })

    it("やまあらしは確定急所の段階を持つこと", () => {
        expect(getMoves("Storm-Throw")?.criticalStage).toBe(3)
    })

    it("ルミナコリジョンは急所ランクを持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.criticalStage).toBeUndefined()
    })
})

describe("getMoveMatchup", () => {
    it("フリーズドライはみずに2倍", () => {
        expect(getMoveMatchup(getMoves("Freeze-Dry") as Move, "Water")).toBe(2)
    })

    it("フリーズドライは上書きの無いタイプでは本来のこおり相性になる", () => {
        const freezeDry = getMoves("Freeze-Dry") as Move
        expect(getMoveMatchup(freezeDry, "Ground")).toBe(2)
        expect(getMoveMatchup(freezeDry, "Steel")).toBe(0.5)
    })

    it("フライングプレスはかくとうとひこうの相性を掛け合わせる", () => {
        const flyingPress = getMoves("Flying-Press") as Move
        expect(getMoveMatchup(flyingPress, "Rock")).toBe(1)
        expect(getMoveMatchup(flyingPress, "Grass")).toBe(2)
    })

    it("固有の相性を持たない技は技のタイプの相性そのもの", () => {
        expect(getMoveMatchup(getMoves("Lumina-Crash") as Move, "Steel")).toBe(
            0.5,
        )
    })

    it("0倍の上書きは0倍のまま扱われる", () => {
        const move: Move = {
            ...(getMoves("Lumina-Crash") as Move),
            matchupOverrides: { Normal: 0 },
        }
        expect(getMoveMatchup(move, "Normal")).toBe(0)
    })
})

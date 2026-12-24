import { describe, expect, it } from "vitest"
import {
    getTerrain,
    getTerrainAttackerPowerModifier,
    getTerrainDefenderPowerModifier,
    getTerrainTypeId,
} from "@/domain/terrain"
import { uncheckedId } from "@/domain/test-helper"

const TERRAIN_ATTACKER_POWER_MODIFIER = 5325 / 4096

describe("getTerrain", () => {
    it("エレキフィールドのデータが取得できること", () => {
        expect(getTerrain("Electric-Terrain")).toStrictEqual({
            name: { ja: "エレキフィールド", en: "Electric Terrain" },
            typeId: "Electric",
            attackerPower: { Electric: TERRAIN_ATTACKER_POWER_MODIFIER },
            defenderPower: {},
            defenderPowerByMove: {},
        })
    })

    it("存在しないフィールドはundefinedを返すこと", () => {
        expect(getTerrain(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のフィールドはundefinedを返すこと", () => {
        expect(getTerrain(uncheckedId("constructor"))).toBe(undefined)
    })
})

describe("getTerrainTypeId", () => {
    it("エレキフィールドはでんきタイプ", () => {
        expect(getTerrainTypeId("Electric-Terrain")).toBe("Electric")
    })

    it("サイコフィールドはエスパータイプ", () => {
        expect(getTerrainTypeId("Psychic-Terrain")).toBe("Psychic")
    })

    it("グラスフィールドはくさタイプ", () => {
        expect(getTerrainTypeId("Grassy-Terrain")).toBe("Grass")
    })

    it("ミストフィールドはフェアリータイプ", () => {
        expect(getTerrainTypeId("Misty-Terrain")).toBe("Fairy")
    })

    it("未登録のterrainIdはundefinedを返すこと", () => {
        expect(getTerrainTypeId(uncheckedId("Unknown"))).toBe(undefined)
    })
})

describe("getTerrainAttackerPowerModifier", () => {
    it("エレキフィールドででんき技は1.3倍", () => {
        expect(
            getTerrainAttackerPowerModifier("Electric-Terrain", "Electric"),
        ).toBe(TERRAIN_ATTACKER_POWER_MODIFIER)
    })

    it("サイコフィールドでエスパー技は1.3倍", () => {
        expect(
            getTerrainAttackerPowerModifier("Psychic-Terrain", "Psychic"),
        ).toBe(TERRAIN_ATTACKER_POWER_MODIFIER)
    })

    it("グラスフィールドでくさ技は1.3倍", () => {
        expect(getTerrainAttackerPowerModifier("Grassy-Terrain", "Grass")).toBe(
            TERRAIN_ATTACKER_POWER_MODIFIER,
        )
    })

    it("ミストフィールドは攻撃側の威力を上げないこと", () => {
        expect(getTerrainAttackerPowerModifier("Misty-Terrain", "Dragon")).toBe(
            1.0,
        )
    })

    it("エレキフィールドで対象外のタイプは1.0倍", () => {
        expect(
            getTerrainAttackerPowerModifier("Electric-Terrain", "Psychic"),
        ).toBe(1.0)
    })

    it("未登録のterrainIdは1.0倍", () => {
        expect(
            getTerrainAttackerPowerModifier(uncheckedId("Unknown"), "Electric"),
        ).toBe(1.0)
    })
})

describe("getTerrainDefenderPowerModifier", () => {
    it("グラスフィールドで受けるじしんは0.5倍", () => {
        expect(
            getTerrainDefenderPowerModifier(
                "Grassy-Terrain",
                "Earthquake",
                "Ground",
            ),
        ).toBe(0.5)
    })

    it("グラスフィールドで技指定のないくさ技は1.0倍", () => {
        expect(
            getTerrainDefenderPowerModifier(
                "Grassy-Terrain",
                "Energy-Ball",
                "Grass",
            ),
        ).toBe(1.0)
    })

    it("ミストフィールドで受けるドラゴン技は0.5倍", () => {
        expect(
            getTerrainDefenderPowerModifier(
                "Misty-Terrain",
                "Dragon-Claw",
                "Dragon",
            ),
        ).toBe(0.5)
    })

    it("ミストフィールドでドラゴン以外の技は1.0倍", () => {
        expect(
            getTerrainDefenderPowerModifier(
                "Misty-Terrain",
                "Earthquake",
                "Ground",
            ),
        ).toBe(1.0)
    })

    it("エレキフィールドは受ける側の威力を下げないこと", () => {
        expect(
            getTerrainDefenderPowerModifier(
                "Electric-Terrain",
                "Earthquake",
                "Ground",
            ),
        ).toBe(1.0)
    })

    it("未登録のterrainIdは1.0倍", () => {
        expect(
            getTerrainDefenderPowerModifier(
                uncheckedId("Unknown"),
                "Earthquake",
                "Ground",
            ),
        ).toBe(1.0)
    })
})

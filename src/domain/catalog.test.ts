import { describe, expect, it } from "vitest"
import { isAbilityId } from "@/domain/ability"
import { CATALOG_KINDS, type CatalogEntry, getCatalog } from "@/domain/catalog"
import { isItemId } from "@/domain/item"
import { isMoveId } from "@/domain/move"
import { isNatureId } from "@/domain/nature"
import { isPokemonId } from "@/domain/pokemon"
import { isTerrainId } from "@/domain/terrain"
import { isTypeId, TYPELESS } from "@/domain/type"
import { isWeatherId } from "@/domain/weather"

type CatalogEntryList = CatalogEntry[]

describe("getCatalog", () => {
    it("種類ごとの一覧の ID はすべてその種類の登録済みの ID であること", () => {
        const isIdOf = {
            pokemon: isPokemonId,
            move: isMoveId,
            ability: isAbilityId,
            item: isItemId,
            nature: isNatureId,
            weather: isWeatherId,
            terrain: isTerrainId,
            type: isTypeId,
        }
        for (const kind of CATALOG_KINDS) {
            expect(getCatalog(kind).every(({ id }) => isIdOf[kind](id))).toBe(
                true,
            )
        }
    })

    it("ID と日本語名と英語名を持つこと", () => {
        expect(getCatalog("pokemon")).toContainEqual({
            id: "Mr-Mime",
            name: { ja: "バリヤード", en: "Mr. Mime" },
        })
        expect(getCatalog("nature")).toContainEqual({
            id: "Adamant",
            name: { ja: "いじっぱり", en: "Adamant" },
        })
    })

    it.each(
        CATALOG_KINDS,
    )("%s のすべての項目が空でない日本語名と英語名を持つこと", (kind) => {
        expect(
            getCatalog(kind).filter(
                ({ name }) => name.ja.trim() === "" || name.en.trim() === "",
            ),
        ).toStrictEqual([])
    })

    it("せいかくは 25 種類すべてを持つこと", () => {
        const NATURE_COUNT = 25
        expect(getCatalog("nature")).toHaveLength(NATURE_COUNT)
    })

    it("タイプは 18 種類すべてを持ち、タイプなしは含まないこと", () => {
        const TYPE_COUNT = 18
        const ids = getCatalog("type").map(({ id }) => id)
        expect(ids).toHaveLength(TYPE_COUNT)
        expect(ids).not.toContain(TYPELESS)
    })

    it("一覧は凍結され書き換えられないこと", () => {
        const catalog = getCatalog("move") as unknown as CatalogEntryList
        expect(() => {
            catalog.pop()
        }).toThrow(TypeError)
    })
})

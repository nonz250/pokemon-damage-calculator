import abilitiesJson from "@/data/abilities.json"
import itemsJson from "@/data/items.json"
import movesJson from "@/data/moves.json"
import naturesJson from "@/data/natures.json"
import pokemonsJson from "@/data/pokemons.json"
import terrainsJson from "@/data/terrains.json"
import typesJson from "@/data/types.json"
import weathersJson from "@/data/weathers.json"
import { deepFreeze } from "@/domain/deep-freeze"

/** 名前で引ける master の種類。 */
export const CATALOG_KINDS = [
    "pokemon",
    "move",
    "ability",
    "item",
    "nature",
    "weather",
    "terrain",
    "type",
] as const
export type CatalogKind = (typeof CATALOG_KINDS)[number]

/** master の 1 件の ID と名前。 */
export interface CatalogEntry {
    readonly id: string
    readonly name: { readonly ja: string; readonly en: string }
}

const entriesOf = (
    master: Readonly<Record<string, { readonly name: CatalogEntry["name"] }>>,
): readonly CatalogEntry[] =>
    Object.entries(master).map(([id, { name }]) => ({
        id,
        name: { ja: name.ja, en: name.en },
    }))

const catalogs: Readonly<Record<CatalogKind, readonly CatalogEntry[]>> =
    deepFreeze({
        pokemon: entriesOf(pokemonsJson),
        move: entriesOf(movesJson),
        ability: entriesOf(abilitiesJson),
        item: entriesOf(itemsJson),
        nature: entriesOf(naturesJson),
        weather: entriesOf(weathersJson),
        terrain: entriesOf(terrainsJson),
        type: entriesOf(typesJson),
    })

/**
 * ja: master の種類ごとに、ID と日本語名・英語名の一覧を data の並びのまま返します。
 * en: Returns the IDs with the Japanese and English names of a master, in data order.
 */
export const getCatalog = (kind: CatalogKind): readonly CatalogEntry[] =>
    catalogs[kind]

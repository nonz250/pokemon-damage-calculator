import megasJson from "@/data/megas.json"
import type { AbilityId } from "@/domain/ability"
import { deepFreeze } from "@/domain/deep-freeze"
import type { ItemId } from "@/domain/item"
import {
    type Build,
    type PokemonId,
    type PokemonReal,
    pokemon,
} from "@/domain/pokemon"

export interface Mega {
    readonly pokemonId: PokemonId
    readonly megaPokemonId: PokemonId
    readonly abilityId: AbilityId
}

/**
 * メガシンカの対応。メガストーンを鍵にする。1 つの種が複数のメガを持つ
 * （メガリザードン X / Y）ため、種を鍵にすると 1 種 1 行で表せない。
 * 値が配列なのは 1 つのメガストーンが複数の種に対応するため。ニャオニクス
 * ナイトは雌雄で別のメガに、カエンジシナイトは雌雄で同じメガになる
 */
export type Megas = Readonly<Partial<Record<ItemId, readonly Mega[]>>>
const megas = deepFreeze(megasJson) as unknown as Megas

export const getMega = (itemId: ItemId): readonly Mega[] | undefined =>
    // Object.prototype 由来のキー("constructor" など)をメガシンカとして拾わないため
    Object.hasOwn(megas, itemId) ? megas[itemId] : undefined

export interface MegaSource {
    readonly pokemonId: PokemonId
    readonly megaStoneId: ItemId
}

const megaSources: ReadonlyMap<string, MegaSource> = new Map(
    Object.entries(megasJson).flatMap(([itemId, megas]) =>
        megas.map(({ pokemonId, megaPokemonId }): [string, MegaSource] => [
            megaPokemonId,
            {
                pokemonId: pokemonId as PokemonId,
                megaStoneId: itemId as ItemId,
            },
        ]),
    ),
)

/**
 * メガシンカ後の姿から、メガシンカ前の姿とメガストーンを取得する。
 * メガシンカ前の姿が複数ある場合は、どの姿からメガシンカしたかを ID から決められないので、代表の 1 つを返す
 */
export const getMegaSource = (
    megaPokemonId: PokemonId,
): MegaSource | undefined => megaSources.get(megaPokemonId)

/** 持ち物が、持っているポケモンのメガシンカに使うメガストーンかを判定する。 */
export const isOwnMegaStone = (itemId: ItemId, pokemonId: PokemonId): boolean =>
    // メガシンカ後もメガストーンは持ったままなので、メガシンカ後の種でも自分のメガストーンとみなす
    getMega(itemId)?.some(
        (mega) =>
            mega.pokemonId === pokemonId || mega.megaPokemonId === pokemonId,
    ) === true

/**
 * ja: メガストーンを持たせた育成内容から、メガシンカ後のポケモンを返します。
 * en: Returns the Pokémon after Mega Evolution from a build holding its Mega Stone.
 */
export const megaPokemon = (build: Build): PokemonReal | undefined => {
    if (build.itemId === undefined) return undefined
    const mega = getMega(build.itemId)?.find(
        ({ pokemonId }) => pokemonId === build.pokemonId,
    )
    if (mega === undefined) return undefined
    // メガシンカ後もメガストーンは持ったまま。アクロバット等の
    // 「持ち物なし」の判定に効くので落とさない
    return pokemon({
        ...build,
        pokemonId: mega.megaPokemonId,
        abilityId: mega.abilityId,
    })
}

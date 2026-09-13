import pokemonsJson from "@/data/pokemons.json"
import type { AbilityId } from "@/domain/ability"
import { deepFreeze } from "@/domain/deep-freeze"
import type { ItemId } from "@/domain/item"
import {
    getNatureModifiers,
    type NatureId,
    type NatureModifier,
} from "@/domain/nature"
import type { TypeId } from "@/domain/type"

export type PokemonId = keyof typeof pokemonsJson

export const isPokemonId = (value: string): value is PokemonId =>
    Object.hasOwn(pokemonsJson, value)

export interface Build {
    pokemonId: PokemonId
    sp: StatPoints
    natureId: NatureId
    abilityId: AbilityId
    itemId?: ItemId
}

type H = number
type A = number
type B = number
type C = number
type D = number
type S = number

export type StatKey = "h" | "a" | "b" | "c" | "d" | "s"
export type Stat = H | A | B | C | D | S

export interface StatsValues {
    h: H // HP
    a: A // Attack
    b: B // Defence
    c: C // Special Attack
    d: D // Special Defence
    s: S // Speed
}

// 種族値
interface BaseStats extends StatsValues {}

// 努力値
export interface StatPoints extends StatsValues {}

// 実数値
interface RealStats extends StatsValues {}

/** 体重（0.1kg 単位の整数）。282.8kg なら 2828。 */
export type WeightHg = number

/** 1kg あたりの、0.1kg 単位の体重の数。 */
const HECTOGRAMS_PER_KILOGRAM = 10

interface Pokemon {
    /** 種族マスターデータと共有する、変更できないタイプ一覧。 */
    readonly types: readonly TypeId[]
}

interface PokemonBase extends Pokemon {
    name: { ja: string; en: string }
    /** 体重(kg)。0.1kg 刻みで、計算には weightHg に変換して使う */
    weight: number
    baseStats: BaseStats
}
type BasePokemons = Record<string, PokemonBase>
const pokemons = deepFreeze(pokemonsJson) as unknown as BasePokemons

export interface PokemonReal extends Pokemon {
    pokemonId: PokemonId
    weightHg: WeightHg
    realStats: RealStats
    abilityId: AbilityId
    itemId?: ItemId
}

/**
 * kg の体重を 0.1kg 単位の整数にする。
 * kg の小数のまま割ると、比がちょうど境界でも誤差で外れるため、体重は整数で比べる。
 */
export const toWeightHg = (kilograms: number): WeightHg =>
    Math.round(kilograms * HECTOGRAMS_PER_KILOGRAM)

/**
 * ja: 育成内容から実際のポケモン（実数値・タイプ・とくせい）を返します。
 * en: Returns the actual Pokémon (real stats, types, ability) from the build.
 */
export const pokemon = (build: Build): PokemonReal | undefined => {
    const pokemon = pokemons[build.pokemonId]
    if (pokemon === undefined) return undefined
    const natures = getNatureModifiers(build.natureId)
    if (natures === undefined) return undefined
    return {
        pokemonId: build.pokemonId,
        types: pokemon.types,
        weightHg: toWeightHg(pokemon.weight),
        realStats: {
            h: calculateRealHP(pokemon.baseStats.h, build.sp.h),
            a: calculateRealABCDS(pokemon.baseStats.a, build.sp.a, natures.a),
            b: calculateRealABCDS(pokemon.baseStats.b, build.sp.b, natures.b),
            c: calculateRealABCDS(pokemon.baseStats.c, build.sp.c, natures.c),
            d: calculateRealABCDS(pokemon.baseStats.d, build.sp.d, natures.d),
            s: calculateRealABCDS(pokemon.baseStats.s, build.sp.s, natures.s),
        },
        abilityId: build.abilityId,
        ...(build.itemId !== undefined && { itemId: build.itemId }),
    }
}

/**
 * 最大HP: 種族値+能力ポイント+75
 * @see https://wiki.pokemonwiki.com/wiki/%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9#Pok%C3%A9mon_Champions
 * @param baseStat
 * @param sp
 */
export const calculateRealHP = (baseStat: H, sp: H) => {
    return baseStat + sp + 75
}

/**
 * 攻撃・防御・特攻・特防・素早さ: (種族値+能力ポイント+20)×能力補正
 * @see https://wiki.pokemonwiki.com/wiki/%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9#Pok%C3%A9mon_Champions
 * @param baseStat
 * @param sp
 * @param natureModifier
 */
export const calculateRealABCDS = (
    baseStat: A | B | C | D | S,
    sp: A | B | C | D | S,
    natureModifier: NatureModifier,
) => {
    return Math.floor((baseStat + sp + 20) * natureModifier)
}

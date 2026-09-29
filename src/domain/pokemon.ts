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

/**
 * ja: 種族値を取得します。
 * en: Returns the base stats.
 */
export const getBaseStats = (pokemonId: PokemonId): StatsValues | undefined =>
    // Object.prototype 由来のキー("constructor" など)をポケモンとして拾わないため
    isPokemonId(pokemonId) ? pokemons[pokemonId]?.baseStats : undefined

export interface PokemonReal extends Pokemon {
    pokemonId: PokemonId
    weightHg: WeightHg
    realStats: RealStats
    abilityId: AbilityId
    itemId?: ItemId
}

export const MINIMUM_STAT_POINT = 0
export const MAXIMUM_STAT_POINT = 32
export const MAXIMUM_TOTAL_STAT_POINTS = 66

export const STAT_KEYS: readonly StatKey[] = ["h", "a", "b", "c", "d", "s"]

/**
 * ja: 能力ポイントの配分が規則どおりかを検証します。違反は例外にします。
 * en: Validates the stat point spread. Throws on violation.
 */
export const validateStatPoints = (sp: StatPoints): void => {
    for (const key of STAT_KEYS) {
        const value = sp[key]
        if (
            !Number.isInteger(value) ||
            value < MINIMUM_STAT_POINT ||
            value > MAXIMUM_STAT_POINT
        )
            throw new Error(`Invalid sp.${key}: ${value}`)
    }
    // 合計は各能力を検証したあとに見る。NaN を先に弾かないと合計も NaN になり、
    // どの能力が不正かが分からなくなる
    const total = STAT_KEYS.reduce((sum, key) => sum + sp[key], 0)
    if (total > MAXIMUM_TOTAL_STAT_POINTS)
        throw new Error(`Invalid sp total: ${total}`)
}

/**
 * ja: 検証済みの育成内容を作ります。
 * en: Creates a validated build.
 */
export const createBuild = (input: Build): Build => {
    validateStatPoints(input.sp)
    // 入力の sp を共有すると、呼び出し側の書き換えで検証済みの値が崩れる
    return {
        pokemonId: input.pokemonId,
        sp: { ...input.sp },
        natureId: input.natureId,
        abilityId: input.abilityId,
        ...(input.itemId !== undefined && { itemId: input.itemId }),
    }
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
    validateStatPoints(build.sp)
    // Object.prototype 由来のキー("constructor" など)をポケモンとして拾わないため
    const pokemon = isPokemonId(build.pokemonId)
        ? pokemons[build.pokemonId]
        : undefined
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

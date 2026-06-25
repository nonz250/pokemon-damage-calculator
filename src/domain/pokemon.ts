import pokemonsJson from "@/data/pokemons.json"
import {
    getNatureModifiers,
    type NatureId,
    type NatureModifier,
} from "@/domain/nature"
import type { TypeId } from "@/domain/type"

export type PokemonId = string

type H = number
type A = number
type B = number
type C = number
type D = number
type S = number

export type StatKey = "h" | "a" | "b" | "c" | "d" | "s"
export type Stat = H | A | B | C | D | S

interface StatsValues {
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

interface Pokemon {
    types: TypeId[]
}

interface PokemonBase extends Pokemon {
    baseStats: BaseStats
}
type BasePokemons = Record<string, PokemonBase>

export interface PokemonReal extends Pokemon {
    realStats: RealStats
}

/**
 * ja: どのポケモンをどう育てたかで実際のポケモンを返します。
 * en: Returns the actual Pokémon based on how you trained which Pokémon.
 * @param id
 * @param sps
 * @param natureId
 */
export const pokemon = (
    id: PokemonId,
    sps: StatPoints,
    natureId: NatureId,
): PokemonReal | null => {
    const pokemons: BasePokemons = pokemonsJson
    const pokemon = pokemons[id]
    if (pokemon === undefined) return null
    const natures = getNatureModifiers(natureId)
    if (natures === null) return null
    return {
        types: pokemon.types,
        realStats: {
            h: calculateRealHP(pokemon.baseStats.h, sps.h),
            a: calculateRealABCDS(pokemon.baseStats.a, sps.a, natures.a),
            b: calculateRealABCDS(pokemon.baseStats.b, sps.b, natures.b),
            c: calculateRealABCDS(pokemon.baseStats.c, sps.c, natures.c),
            d: calculateRealABCDS(pokemon.baseStats.d, sps.d, natures.d),
            s: calculateRealABCDS(pokemon.baseStats.s, sps.s, natures.s),
        },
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

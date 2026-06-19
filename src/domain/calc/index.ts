import { POKEMON_CHAMPIONS_LEVEL } from "@/domain/foundation"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import type { NatureId } from "@/domain/nature"
import {
    type Pokemon,
    type PokemonId,
    pokemon,
    type StatPoints,
} from "@/domain/pokemon"

interface Build {
    pokemonId: PokemonId
    sp: StatPoints
    natureId: NatureId
}

export type Adjustment = number

/**
 * ja: ダメージ = (((レベル × 2/5 + 2) × 威力 × A/D) / 50 + 2) × M
 * en: damage = (((level * 2/5 + 2) * power * A/D) / 50 + 2) * M
 * @see https://wiki.pokemonwiki.com/wiki/%E3%83%80%E3%83%A1%E3%83%BC%E3%82%B8
 */
export const calculateDamage = (
    moveId: MoveId,
    mainBuild: Build,
    targetBuild: Build,
    adjustment?: Adjustment,
) => {
    const move = getMoves(moveId)
    if (move === null) throw new Error(`Invalid moveId: ${moveId}`)

    const main = pokemon(mainBuild.pokemonId, mainBuild.sp, mainBuild.natureId)
    if (main === null)
        throw new Error(`Invalid mainBuild: ${JSON.stringify(mainBuild)}`)

    const target = pokemon(
        targetBuild.pokemonId,
        targetBuild.sp,
        targetBuild.natureId,
    )
    if (target === null)
        throw new Error(`Invalid targetBuild: ${JSON.stringify(targetBuild)}`)

    const levelPart = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2)
    const powerPart = move.power
    const statPart = calculateAD(move, main, target)
    const partA = Math.floor(levelPart * powerPart * statPart)
    const partB = Math.floor(partA / 50 + 2)
    return partB * (adjustment ?? 1)
}

export const calculateAD = (move: Move, main: Pokemon, target: Pokemon) => {
    if (move.category === "physical")
        return main.realStats.a / target.realStats.b
    else if (move.category === "special")
        return main.realStats.c / main.realStats.d
    throw new Error("Invalid move category")
}

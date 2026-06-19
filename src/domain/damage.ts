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
 * ja: ダメージ = 攻撃側のレベル * 2 / 5 + 2 -> 切り捨て
 *     * 物理技(特殊技)の威力 × タイプ相性 × 攻撃側のこうげき(とくこう) ÷ 防御側のぼうぎょ(とくぼう) → 切り捨て
 *     / 50 + 2 -> 切り捨て
 *     × 乱数(0.85, 0.86, …… ,0.99, 1.00 のどれか) -> 切り捨て
 * en: damage = level * 2 / 5 + 2 -> floor
 *     * move power × type effectiveness × attack / defense -> floor
 *     / 50 + 2 -> floor
 *     * random(0.85 ~ 1.00) -> floor
 * @see https://champions.pokewiki.net/%E3%83%80%E3%83%A1%E3%83%BC%E3%82%B8%E8%A8%88%E7%AE%97%E5%BC%8F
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
    const typePart = 1
    const statPart = calculateAD(move, main, target)

    const partA = Math.floor(levelPart * powerPart * typePart * statPart)
    const partB = Math.floor(partA / 50 + 2)
    const random = Math.random() * (1 - 0.85) + 0.85
    const partC = Math.floor(partB * random)

    return partC * (adjustment ?? 1)
}

export const calculateAD = (move: Move, main: Pokemon, target: Pokemon) => {
    if (move.category === "physical")
        return main.realStats.a / target.realStats.b
    else if (move.category === "special")
        return main.realStats.c / target.realStats.d
    throw new Error("Invalid move category")
}

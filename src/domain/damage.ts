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
 * ja: ダメージ =
 *     1.   攻撃側のレベル * 2 / 5 + 2 -> 切り捨て
 *     2. * 物理技(特殊技)の威力 × タイプ相性 × 攻撃側のこうげき(とくこう) ÷ 防御側のぼうぎょ(とくぼう) → 切り捨て
 *     3. / 50 + 2 -> 切り捨て
 *     4. × 乱数(0.85, 0.86, …… ,0.99, 1.00 のどれか) -> 切り捨て
 * en: damage =
 *     1. level * 2 / 5 + 2 -> floor
 *     2. * move power × type effectiveness × attack / defense -> floor
 *     3. / 50 + 2 -> floor
 *     4. * random(0.85 ~ 1.00) -> floor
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

    const typeMain = 1.5
    const typeTarget = 0.5
    const { a, d } = calculateAD(move, main, target)
    const random = (Math.floor(Math.random() * 16) + 85) / 100

    const part1 = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2)
    const part2 = Math.floor(
        (part1 * move.power * typeMain * typeTarget * a) / d,
    )
    const part3 = Math.floor(part2 / 50 + 2)
    const part4 = Math.floor(part3 * random)

    return Math.floor(part4 * (adjustment ?? 1))
}

export const calculateAD = (move: Move, main: Pokemon, target: Pokemon) => {
    if (move.category === "physical")
        return { a: main.realStats.a, d: target.realStats.b }
    else if (move.category === "special")
        return { a: main.realStats.c, d: target.realStats.d }
    throw new Error("Invalid move category")
}

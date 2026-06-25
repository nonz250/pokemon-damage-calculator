import { POKEMON_CHAMPIONS_LEVEL } from "@/domain/foundation"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import type { NatureId } from "@/domain/nature"
import {
    type PokemonId,
    type PokemonReal,
    pokemon,
    type StatPoints,
} from "@/domain/pokemon"
import { getTypeEffectiveness, type TypeId } from "@/domain/type"
import {
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherWeaken,
    type WeatherId,
} from "@/domain/weather"

interface Build {
    pokemonId: PokemonId
    sp: StatPoints
    natureId: NatureId
}

export type Adjustment = number

const SAME_ATTACK_BONUS = 1.5

/**
 * 【8】最終ダメージ =
 *     1.   攻撃側のレベル * 2 / 5 + 2 -> 切り捨て
 *     2. * 最終威力 × 最終攻撃 ÷ 最終防御 -> 切り捨て
 *     3. / 50 + 2 -> 切り捨て
 *     4. × 複数対象補正 3072/4096 -> 五捨五超入
 *     5. × おやこあい補正(2発目) 1024/4096 -> 五捨五超入
 *     6. × 天気弱化 2048/4096 -> 五捨五超入
 *     7. × 天気強化 6144/4096 -> 五捨五超入
 *     8. × きょけんとつげき 8192/4096 -> 五捨五超入
 *     9. × 急所補正 6144/4096 -> 五捨五超入
 *    10. × 乱数(0.85, 0.86, …… ,0.99, 1.00 のどれか) -> 切り捨て
 *    11. × タイプ一致(STAB) 6144/4096 -> 五捨五超入
 *    12. × タイプ相性 -> 切り捨て
 *    13. × やけど補正 2048/4096 -> 五捨五超入
 *    14. × ダメージ補正値(【7】) /4096 -> 五捨五超入
 *    15. × Z技・ダイマックス技にまもる 1024/4096 -> 五捨五超入
 * @see https://champions.pokewiki.net/%E3%83%80%E3%83%A1%E3%83%BC%E3%82%B8%E8%A8%88%E7%AE%97%E5%BC%8F
 */
export const calculateDamage = (
    moveId: MoveId,
    mainBuild: Build,
    targetBuild: Build,
    weatherId?: WeatherId,
    _adjustment?: Adjustment,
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

    // 補正関連
    const weatherWeaken = weatherId
        ? getWeatherWeaken(weatherId, move.type)
        : 1.0
    const weatherStrengthen = weatherId
        ? getWeatherStrengthen(weatherId, move.type)
        : 1.0
    const sameTypeAttackBonus = getSameTypeAttackBonus(main.types, move)
    const typeEffectiveness = getTypeEffectiveness(move.type, target.types)

    // 計算開始
    const ad = calculateAD(move, main, target)
    const a = ad.a
    const d = weatherId
        ? getWeatherDefenseBoost(weatherId, target.types, move.category, ad.d)
        : ad.d

    const part1 = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2)
    const part2 = Math.floor((part1 * move.power * a) / d)
    const part3 = Math.floor(part2 / 50 + 2)
    const part4 = Math.floor(part3 * weatherWeaken)
    const part5 = Math.floor(part4 * weatherStrengthen)

    return Array.from({ length: 16 }, (_, i) => {
        const random = (i + 85) / 100
        const part6 = Math.floor(part5 * random)
        const part7 = Math.floor(part6 * sameTypeAttackBonus)
        return Math.floor(part7 * typeEffectiveness)
    })
}

export const calculateAD = (
    move: Move,
    main: PokemonReal,
    target: PokemonReal,
) => {
    if (move.category === "physical")
        return { a: main.realStats.a, d: target.realStats.b }
    else if (move.category === "special")
        return { a: main.realStats.c, d: target.realStats.d }
    throw new Error("Invalid move category")
}

export const getSameTypeAttackBonus = (typeIds: TypeId[], move: Move) => {
    return typeIds.includes(move.type) ? SAME_ATTACK_BONUS : 1.0
}

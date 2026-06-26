import {
    type AbilityContext,
    type AbilityId,
    getAttackerDamageModifier,
    getAttackerStabValue,
    getDefenderDamageModifier,
} from "@/domain/ability"
import { POKEMON_CHAMPIONS_LEVEL } from "@/domain/foundation"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import { getTypeEffectiveness } from "@/domain/type"
import {
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherWeaken,
    type WeatherId,
} from "@/domain/weather"

export type Adjustment = number

export type StatusCondition =
    | "burn"
    | "poison"
    | "badly-poisoned"
    | "paralysis"
    | "sleep"
    | "freeze"

const SAME_ATTACK_BONUS = 1.5
const CRITICAL_MODIFIER = 1.5
const BURN_MODIFIER = 0.5

interface CalculateDamageInput {
    moveId: MoveId
    main: PokemonReal
    target: PokemonReal
    weatherId?: WeatherId
    isCritical?: boolean
    mainStatus?: StatusCondition
    adjustment?: Adjustment
}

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
export const calculateDamage = ({
    moveId,
    main,
    target,
    weatherId,
    isCritical,
    mainStatus,
}: CalculateDamageInput) => {
    const move = getMoves(moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${moveId}`)

    // 補正関連
    // 天気補正
    const weatherWeaken = weatherId
        ? getWeatherWeaken(weatherId, move.type)
        : 1.0
    const weatherStrengthen = weatherId
        ? getWeatherStrengthen(weatherId, move.type)
        : 1.0
    // 急所補正
    const criticalModifier = isCritical ? CRITICAL_MODIFIER : 1.0
    // やけど補正（物理技のみ）
    const burnModifier =
        mainStatus === "burn" && move.category === "physical"
            ? BURN_MODIFIER
            : 1.0
    // タイプ相性補正
    const typeEffectiveness = getTypeEffectiveness(move.type, target.types)
    // タイプ一致補正（てきおうりょく考慮）
    const abilityCtx: AbilityContext = {
        move,
        attacker: main,
        defender: target,
    }
    const sameTypeAttackBonus = getSameTypeAttackBonus(
        abilityCtx,
        main.abilityId,
    )
    // ダメージ補正値（とくせい等）
    const damageModifier =
        getAttackerDamageModifier(main.abilityId, abilityCtx) *
        getDefenderDamageModifier(target.abilityId, abilityCtx)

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
    const part6 = Math.floor(part5 * criticalModifier)

    return Array.from({ length: 16 }, (_, i) => {
        const random = (i + 85) / 100
        const part7 = Math.floor(part6 * random)
        const part8 = Math.floor(part7 * sameTypeAttackBonus)
        const part9 = Math.floor(part8 * typeEffectiveness)
        const part10 = Math.floor(part9 * burnModifier)
        return Math.floor(part10 * damageModifier)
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

export const getSameTypeAttackBonus = (
    ctx: AbilityContext,
    abilityId?: AbilityId,
) => {
    if (!ctx.attacker.types.includes(ctx.move.type)) return 1.0
    if (abilityId !== undefined) {
        const override = getAttackerStabValue(abilityId, ctx)
        if (override !== undefined) return override
    }
    return SAME_ATTACK_BONUS
}

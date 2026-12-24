import {
    type AbilityId,
    getDefenderAttackModifier,
    getDefenderDamageModifier,
    getDefenderPowerModifier,
    getFieldPowerModifier,
    isAbilityId,
} from "@/domain/ability"
import {
    replaceMoveWithType,
    resolveCombatContext,
} from "@/domain/combat-context"
import { LATER_HIT_INDEX } from "@/domain/foundation"
import type { MoveId } from "@/domain/move"
import {
    MINIMUM_STAT_POINT,
    type PokemonId,
    pokemon,
    type StatPoints,
} from "@/domain/pokemon"
import { isTypeId, type TypeId } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

/** 特性なしを表す ID。登録済みの ID ではないので型は偽る */
const NO_ABILITY_ID = "" as AbilityId
const NEUTRAL_NATURE_ID = "Hardy"
const NO_STAT_POINTS: StatPoints = {
    h: MINIMUM_STAT_POINT,
    a: MINIMUM_STAT_POINT,
    b: MINIMUM_STAT_POINT,
    c: MINIMUM_STAT_POINT,
    d: MINIMUM_STAT_POINT,
    s: MINIMUM_STAT_POINT,
}
/** 戦闘状態を解決するためだけに使う技。解決したあとで、攻撃のタイプだけを持つ技に差し替える */
const PLACEHOLDER_MOVE_ID: MoveId = "Struggle"
const HP_BELOW_FULL = 1

/**
 * ja: ポケモンが攻撃のタイプから受ける倍率を、ダメージ計算と同じ相性と特性の補正から求めます。丸めはしません。特性を省略すると、1 つ目の特性で補わず、タイプの相性だけの倍率を返します。マルチスケイルや、もふもふの接触技の半減のように、攻撃のタイプ以外の条件で決まる特性の効果と、持ち物・天候・フィールド・攻撃側の特性の効果は含めません。登録されていない ID を渡すと例外を投げます。
 * en: Returns the multiplier a Pokémon takes from an attacking type, without rounding, from the same type matchups and ability modifiers as the damage calculation. Without an ability, returns the type matchup alone instead of using the first ability. Leaves out ability effects that depend on anything other than the attacking type, such as Multiscale or the halved contact moves of Fluffy, and the effects of items, weather, terrain and the attacker's ability. Throws on an unregistered ID.
 */
export const calculateDefensiveTypeMultiplier = (
    pokemonId: PokemonId,
    attackTypeId: TypeId,
    abilityId?: AbilityId,
): number => {
    const target = pokemon({
        pokemonId,
        sp: NO_STAT_POINTS,
        natureId: NEUTRAL_NATURE_ID,
        abilityId: abilityId ?? NO_ABILITY_ID,
    })
    if (target === undefined) throw new Error(`Invalid pokemonId: ${pokemonId}`)
    if (!isTypeId(attackTypeId))
        throw new Error(`Invalid attackTypeId: ${attackTypeId}`)
    if (abilityId !== undefined && !isAbilityId(abilityId))
        throw new Error(`Invalid abilityId: ${abilityId}`)

    const ctx = replaceMoveWithType(
        resolveCombatContext({
            moveId: PLACEHOLDER_MOVE_ID,
            attacker: { ...target, abilityId: NO_ABILITY_ID },
            defender: {
                ...target,
                // 最大 HP のままだと、マルチスケイルのように満タンのときだけ働く効果が倍率に入る
                currentHp: target.realStats.h - HP_BELOW_FULL,
            },
        }),
        attackTypeId,
    )
    const { effectiveDefenderAbilityId, move } = ctx
    const typeEffectiveness = getFinalTypeEffectiveness(ctx)
    return (
        typeEffectiveness *
        getDefenderPowerModifier(effectiveDefenderAbilityId, ctx, {
            power: move.power,
        }) *
        getFieldPowerModifier(ctx) *
        getDefenderAttackModifier(effectiveDefenderAbilityId, ctx) *
        getDefenderDamageModifier(
            effectiveDefenderAbilityId,
            ctx,
            typeEffectiveness,
            // 最初の 1 発だけに掛かる効果は、攻撃のタイプでは決まらないので倍率に入れない
            LATER_HIT_INDEX,
        )
    )
}

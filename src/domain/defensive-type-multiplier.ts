import {
    type AbilityId,
    affectsDefensiveTypeMultiplierByAbility,
    getDefenderAttackModifier,
    getDefenderDamageModifier,
    getDefenderPowerModifier,
    getFieldPowerModifier,
    isAbilityId,
} from "@/domain/ability"
import type { DefensiveContext } from "@/domain/combat-context"
import { LATER_HIT_INDEX } from "@/domain/foundation"
import type { Move } from "@/domain/move"
import { getPokemonTypes, type PokemonId } from "@/domain/pokemon"
import { isTypeId, type TypeId } from "@/domain/type"
import { getTypeEffectiveness } from "@/domain/type-effectiveness"

const ATTACK_NAME: Move["name"] = { ja: "", en: "" }
const ATTACK_POWER = 50
const CURRENT_HP = 1
// マルチスケイルは LATER_HIT_INDEX で外れる。満タンかどうかだけで決まる効果が増えても倍率に入らないように、最大 HP より下げておく
const HP_BELOW_FULL = 1
const MAX_HP = CURRENT_HP + HP_BELOW_FULL

/**
 * ja: ポケモンが攻撃のタイプから受ける倍率を、ダメージ計算と同じ相性と特性の補正から求めます。丸めはしません。特性を省略すると、1 つ目の特性で補わず、タイプの相性だけの倍率を返します。マルチスケイルや、もふもふの接触技の半減のように、攻撃のタイプ以外の条件で決まる特性の効果と、持ち物・天候・フィールド・攻撃側の特性の効果は含めません。登録されていない ID を渡すと例外を投げます。
 * en: Returns the multiplier a Pokémon takes from an attacking type, without rounding, from the same type matchups and ability modifiers as the damage calculation. Without an ability, returns the type matchup alone instead of using the first ability. Leaves out ability effects that depend on anything other than the attacking type, such as Multiscale or the halved contact moves of Fluffy, and the effects of items, weather, terrain and the attacker's ability. Throws on an unregistered ID.
 */
export const calculateDefensiveTypeMultiplier = (
    pokemonId: PokemonId,
    attackTypeId: TypeId,
    abilityId?: AbilityId,
): number => {
    const types = getPokemonTypes(pokemonId)
    if (types === undefined) throw new Error(`Invalid pokemonId: ${pokemonId}`)
    if (!isTypeId(attackTypeId))
        throw new Error(`Invalid attackTypeId: ${attackTypeId}`)
    if (abilityId !== undefined && !isAbilityId(abilityId))
        throw new Error(`Invalid abilityId: ${abilityId}`)

    const effectiveDefenderAbilityId = affectsDefensiveTypeMultiplierByAbility(
        abilityId,
    )
        ? abilityId
        : undefined
    const ctx: DefensiveContext = {
        // 登録済みの技から選ばないのは、旗も優先度も持たない技がすべてのタイプにそろっていないため
        move: {
            name: ATTACK_NAME,
            type: attackTypeId,
            category: "special",
            power: ATTACK_POWER,
        },
        attacker: { abilityId: undefined },
        defender: {
            types,
            abilityId,
            currentHp: CURRENT_HP,
            realStats: { h: MAX_HP },
        },
        effectiveDefenderAbilityId,
    }
    const typeEffectiveness = getTypeEffectiveness(ctx)
    if (effectiveDefenderAbilityId === undefined) return typeEffectiveness
    return (
        typeEffectiveness *
        getDefenderPowerModifier(effectiveDefenderAbilityId, ctx, {
            power: ATTACK_POWER,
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

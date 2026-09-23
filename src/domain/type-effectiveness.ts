import {
    applyAttackerTypeMatchupByAbility,
    isImmuneByAbility,
} from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { isGrounded } from "@/domain/grounded"
import { getMoveMatchup } from "@/domain/move"
import { NO_EFFECT } from "@/domain/type"

/** 技・両者の特性・防御側の接地を反映した最終タイプ相性を取得する。 */
export const getFinalTypeEffectiveness = (
    ctx: ResolvedCombatContext,
): number => {
    const { move, attacker, defender, effectiveDefenderAbilityId } = ctx
    if (isImmuneByAbility(effectiveDefenderAbilityId, ctx)) return NO_EFFECT
    if (
        move.type === "Ground" &&
        !isGrounded(defender, effectiveDefenderAbilityId)
    )
        return NO_EFFECT

    // 複合タイプの片方だけが無効のとき、積を書き換えると残り半分の耐性まで消える
    return defender.types.reduce(
        (acc, defenderTypeId) =>
            acc *
            applyAttackerTypeMatchupByAbility(attacker.abilityId, {
                move,
                defenderTypeId,
                matchup: getMoveMatchup(move, defenderTypeId),
            }),
        1.0,
    )
}

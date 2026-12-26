import {
    applyAttackerTypeMatchupByAbility,
    blocksPriorityMovesByAbility,
    isImmuneByAbility,
} from "@/domain/ability"
import type {
    DefensiveContext,
    ResolvedCombatContext,
} from "@/domain/combat-context"
import { isGrounded, isGroundedByState } from "@/domain/grounded"
import { getMoveMatchup } from "@/domain/move"
import { NO_PRIORITY, resolveMovePriority } from "@/domain/priority"
import { NO_EFFECT } from "@/domain/type"

const isPriorityMoveBlocked = (ctx: ResolvedCombatContext): boolean => {
    const { defender, effectiveDefenderAbilityId, terrainId, gravity } = ctx
    if (resolveMovePriority(ctx) <= NO_PRIORITY) return false
    return (
        blocksPriorityMovesByAbility(effectiveDefenderAbilityId) ||
        (terrainId === "Psychic-Terrain" &&
            isGrounded(defender, effectiveDefenderAbilityId, gravity === true))
    )
}

/** 技・両者の特性・防御側の接地を反映したタイプ相性を取得する。先制技が防がれるかは見ない */
export const getTypeEffectiveness = (ctx: DefensiveContext): number => {
    const { move, attacker, defender, effectiveDefenderAbilityId, gravity } =
        ctx
    if (isImmuneByAbility(effectiveDefenderAbilityId, ctx)) return NO_EFFECT
    const isGroundMove = move.type === "Ground"
    if (
        isGroundMove &&
        !isGrounded(defender, effectiveDefenderAbilityId, gravity === true)
    )
        return NO_EFFECT
    // 接地判定を通ったひこうタイプは、じゅうりょく・ねをはるで接地していなければ
    // くろいてっきゅうで接地している。このときはもう一方のタイプの相性も掛けずに等倍で当たる
    if (
        isGroundMove &&
        defender.types.includes("Flying") &&
        !isGroundedByState(defender, gravity === true)
    )
        return 1.0

    // 複合タイプの片方だけが無効のとき、積を書き換えると残り半分の耐性まで消える
    return defender.types.reduce(
        (acc, defenderTypeId) =>
            acc *
            applyAttackerTypeMatchupByAbility(attacker.abilityId, {
                move,
                defenderTypeId,
                // ひこうの じめん無効は上の接地判定が受け持つ。ここに来るひこうタイプは
                // じゅうりょく・ねをはるで接地しているので、相性表の 0 を使わない
                matchup:
                    isGroundMove && defenderTypeId === "Flying"
                        ? 1.0
                        : getMoveMatchup(move, defenderTypeId),
            }),
        1.0,
    )
}

/** getTypeEffectiveness に、先制技が防がれる場合の 0 を加えた最終タイプ相性を取得する。 */
export const getFinalTypeEffectiveness = (
    ctx: ResolvedCombatContext,
): number =>
    isPriorityMoveBlocked(ctx) ? NO_EFFECT : getTypeEffectiveness(ctx)

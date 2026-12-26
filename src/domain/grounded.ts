// タイプ・とくせい・もちものを横断するため、ability.ts に置くと item.ts 経由で循環参照になる
import { type AbilityId, isUngroundedByAbility } from "@/domain/ability"
import type { GroundedState } from "@/domain/combat-context"
import {
    isGroundedByItem,
    isUngroundedByItem,
    resolveEffectiveItemId,
} from "@/domain/item"

/**
 * じゅうりょく・ねをはるの状態で接地しているか判定する。接地を強いる状態を足すときはここに足す。
 * これが偽のまま接地したひこうタイプは、くろいてっきゅうだけで接地したものとして
 * type-effectiveness.ts がじめん技を等倍にする
 */
export const isGroundedByState = (
    pokemon: GroundedState,
    gravity: boolean,
): boolean => gravity || pokemon.ingrained === true

/**
 * 接地しているか判定する。第 2 引数はこの技から見えているとくせいで、攻撃側は自分の abilityId、
 * 防御側は ctx.effectiveDefenderAbilityId を渡す。既定値を持たせないのは、かたやぶりが
 * 無視を表して渡す undefined でも既定値が発動し、本人のとくせいに戻ってしまうため
 */
export const isGrounded = (
    pokemon: GroundedState,
    visibleAbilityId: AbilityId | undefined,
    gravity: boolean,
): boolean => {
    const itemId = resolveEffectiveItemId(pokemon.abilityId, pokemon.itemId)
    if (isGroundedByState(pokemon, gravity) || isGroundedByItem(itemId))
        return true
    return (
        !pokemon.types.includes("Flying") &&
        !isUngroundedByAbility(visibleAbilityId) &&
        !isUngroundedByItem(itemId) &&
        pokemon.magnetRisen !== true
    )
}

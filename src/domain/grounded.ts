// タイプ・とくせい・もちものを横断するため、ability.ts に置くと item.ts 経由で循環参照になる
import { type AbilityId, isUngroundedByAbility } from "@/domain/ability"
import type { BattlePokemon } from "@/domain/combat-context"
import { isUngroundedByItem, resolveEffectiveItemId } from "@/domain/item"

/**
 * 接地しているか判定する。第 2 引数はこの技から見えているとくせいで、攻撃側は自分の abilityId、
 * 防御側は ctx.effectiveDefenderAbilityId を渡す。既定値を持たせないのは、かたやぶりが
 * 無視を表して渡す undefined でも既定値が発動し、本人のとくせいに戻ってしまうため
 */
export const isGrounded = (
    pokemon: BattlePokemon,
    visibleAbilityId: AbilityId | undefined,
    gravity: boolean,
): boolean => {
    if (gravity || pokemon.ingrained === true) return true
    return (
        !pokemon.types.includes("Flying") &&
        !isUngroundedByAbility(visibleAbilityId) &&
        !isUngroundedByItem(
            resolveEffectiveItemId(pokemon.abilityId, pokemon.itemId),
        ) &&
        pokemon.magnetRisen !== true
    )
}

// タイプ・とくせい・接地を横断するため、ability.ts に置くと grounded.ts 経由で循環参照になる
import type { AbilityId } from "@/domain/ability"
import type {
    GroundedState,
    ResolvedCombatContext,
} from "@/domain/combat-context"
import { isGrounded } from "@/domain/grounded"
import type { InflictedStatus } from "@/domain/move"
import type { TypeId } from "@/domain/type"

const IMMUNE_TYPES: Readonly<Record<InflictedStatus, readonly TypeId[]>> = {
    burn: ["Fire"],
    paralysis: ["Electric"],
    poison: ["Poison", "Steel"],
}

/**
 * タイプかミストフィールドで状態異常にならないか判定する。とくせいによる予防は含まない。
 * visibleAbilityId には、isGrounded と同じく、この技から見えているとくせいを渡す
 */
export const isStatusPreventedByTypeOrTerrain = (
    status: InflictedStatus,
    pokemon: GroundedState,
    visibleAbilityId: AbilityId | undefined,
    {
        terrainId,
        gravity,
    }: Pick<ResolvedCombatContext, "terrainId" | "gravity">,
): boolean =>
    IMMUNE_TYPES[status].some((typeId) => pokemon.types.includes(typeId)) ||
    (terrainId === "Misty-Terrain" &&
        isGrounded(pokemon, visibleAbilityId, gravity === true))

// タイプ・とくせい・接地を横断するため、ability.ts に置くと grounded.ts 経由で循環参照になる
import {
    type AbilityId,
    blocksAddedEffectsByAbility,
    getDefenderDefenseModifier,
    preventsStatusByAbility,
    removesAddedEffectsByAbility,
} from "@/domain/ability"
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

// ねっとうのようにほのおタイプでなくてもこおりを解く技を見ないのは、どれもとくぼうで受け、続けて使ってもダメージが変わらないため
export const isDefenderThawedByMove = ({
    defender,
    move,
}: ResolvedCombatContext): boolean =>
    defender.status === "freeze" && move.type === "Fire"

/**
 * 技の追加効果で必ず防御側がなる状態異常を取得する。ならなければ undefined。
 * きのみですぐ治る場合も、状態異常にはなるので返す
 */
export const getInflictedStatus = (
    ctx: ResolvedCombatContext,
): InflictedStatus | undefined => {
    const { attacker, defender, effectiveDefenderAbilityId } = ctx
    const status = ctx.move.inflictedStatus
    return status === undefined ||
        defender.status !== undefined ||
        removesAddedEffectsByAbility(attacker.abilityId) ||
        blocksAddedEffectsByAbility(effectiveDefenderAbilityId) ||
        preventsStatusByAbility(effectiveDefenderAbilityId, status, ctx) ||
        isStatusPreventedByTypeOrTerrain(
            status,
            defender,
            effectiveDefenderAbilityId,
            ctx,
        )
        ? undefined
        : status
}

/** getInflictedStatus のうち、防御側の特性による防御補正が変わる状態異常を取得する。無ければ undefined */
export const getDefenseChangingInflictedStatus = (
    ctx: ResolvedCombatContext,
): InflictedStatus | undefined => {
    const { defender, effectiveDefenderAbilityId } = ctx
    const status = getInflictedStatus(ctx)
    if (status === undefined) return undefined
    const changesDefense =
        getDefenderDefenseModifier(effectiveDefenderAbilityId, ctx) !==
        getDefenderDefenseModifier(effectiveDefenderAbilityId, {
            ...ctx,
            defender: { ...defender, status },
        })
    return changesDefense ? status : undefined
}

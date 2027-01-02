// タイプ・とくせい・接地を横断するため、ability.ts に置くと grounded.ts 経由で循環参照になる
import {
    burnsAttackerOnBodyHitByAbility,
    preventsStatusByAbility,
} from "@/domain/ability"
import {
    burnAttacker,
    consumeAttackerItem,
    type ResolvedCombatContext,
} from "@/domain/combat-context"
import { curesStatusByItem } from "@/domain/item"
import { isStatusPreventedByTypeOrTerrain } from "@/domain/status-infliction"

/**
 * 技を本体が受けたときに、防御側のとくせいで攻撃側がやけどになるか判定する。
 * きのみですぐ治る場合も、やけどにはなるので true を返す
 */
const isAttackerBurnedOnBodyHit = (ctx: ResolvedCombatContext): boolean => {
    const { attacker, defender } = ctx
    return (
        burnsAttackerOnBodyHitByAbility(defender.abilityId) &&
        attacker.status === undefined &&
        !preventsStatusByAbility(attacker.abilityId, "burn", ctx) &&
        !isStatusPreventedByTypeOrTerrain(
            "burn",
            attacker,
            attacker.abilityId,
            ctx,
        )
    )
}

/** 技を本体が受けたあとの、とくせいによる攻撃側のやけどを反映した戦闘状態。やけどにならなければ同じ参照を返す */
export const changeBurnAfterBodyHit = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => {
    if (!isAttackerBurnedOnBodyHit(ctx)) return ctx
    return curesStatusByItem(ctx.attacker.effectiveItemId, "burn")
        ? consumeAttackerItem(ctx)
        : burnAttacker(ctx)
}

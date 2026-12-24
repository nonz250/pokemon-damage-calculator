import { getAttackerPriorityBonus } from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { isPowerConditionMet } from "@/domain/power"

/** 優先度を持たない技の優先度と、条件を満たさない条件付きの優先度の加算。 */
export const NO_PRIORITY = 0

/** 技のデータの優先度に、条件付きの優先度と技を使う側のとくせいの加算を足す。 */
export const resolveMovePriority = (ctx: ResolvedCombatContext): number => {
    const { priority = NO_PRIORITY, conditionalPriority } = ctx.move
    const conditional =
        conditionalPriority !== undefined &&
        isPowerConditionMet(conditionalPriority.condition, ctx)
            ? conditionalPriority.bonus
            : NO_PRIORITY
    return (
        priority +
        conditional +
        getAttackerPriorityBonus(ctx.attacker.abilityId, ctx)
    )
}

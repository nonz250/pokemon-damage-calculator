// 攻撃側のとくせい・もちもの・技を集約するため、ability.ts に置くと item.ts 経由で循環参照になる
import {
    type AbilityContext,
    blocksCriticalByAbility,
    getAttackerCriticalStage,
} from "@/domain/ability"
import { getAttackerItemCriticalStage } from "@/domain/item"

export type CriticalContext = AbilityContext

// index が急所ランクに対応する。範囲外（3 以上）は確定急所
const CRITICAL_RATES = [1 / 24, 1 / 8, 1 / 2] as const
const GUARANTEED_CRITICAL_RATE = 1
const NO_CRITICAL_RATE = 0

export const criticalRate = (stage: number): number =>
    // 負の段階は配列外になり確定急所に化けるため 0 に丸める
    CRITICAL_RATES[Math.max(stage, 0)] ?? GUARANTEED_CRITICAL_RATE

export const getCriticalRate = (
    ctx: CriticalContext,
    criticalStage = 0,
): number => {
    if (blocksCriticalByAbility(ctx.defender.abilityId, ctx))
        return NO_CRITICAL_RATE
    return criticalRate(
        (ctx.move.criticalStage ?? 0) +
            getAttackerCriticalStage(ctx.attacker.abilityId, ctx) +
            getAttackerItemCriticalStage(ctx.attacker.itemId, ctx) +
            criticalStage,
    )
}

export const resolveCriticalHit = (
    rate: number,
    isCritical: boolean | undefined,
): boolean => {
    // 確定急所は指定が無くても急所、シェルアーマー等の無効化は指定があっても非急所
    if (rate >= GUARANTEED_CRITICAL_RATE) return true
    if (rate <= NO_CRITICAL_RATE) return false
    return isCritical === true
}

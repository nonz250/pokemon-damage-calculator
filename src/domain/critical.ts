// 攻撃側のとくせい・もちもの・技を集約するため、ability.ts に置くと item.ts 経由で循環参照になる
import {
    blocksCriticalByAbility,
    getAttackerCriticalStage,
    guaranteesCriticalByAbility,
} from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { getAttackerItemCriticalStage } from "@/domain/item"

export type CriticalContext = ResolvedCombatContext

/**
 * 急所に当たる確率。outOf 通りのうち criticals 通りで急所に当たる。
 * 撃破判定の組み合わせ数の重みにそのまま使うので、浮動小数ではなく整数の比で持つ。
 * 約分しておくと、急所率が 0 か 1 のとき急所を混ぜた分布が混ぜない分布と同じになる
 */
export interface CriticalChance {
    readonly criticals: number
    readonly outOf: number
}

/** 急所ランク 0〜2 に対応する急所率。 */
const CRITICAL_CHANCES: readonly CriticalChance[] = [
    { criticals: 1, outOf: 24 },
    { criticals: 1, outOf: 8 },
    { criticals: 1, outOf: 2 },
]
/** 急所が必ず発生する急所率の比。 */
const GUARANTEED_CRITICAL_CHANCE: CriticalChance = { criticals: 1, outOf: 1 }
/** 急所が発生しない急所率の比。 */
const NO_CRITICAL_CHANCE: CriticalChance = { criticals: 0, outOf: 1 }
/** 急所が必ず発生する急所率。 */
const GUARANTEED_CRITICAL_RATE = 1
/** 急所が発生しない急所率。 */
const NO_CRITICAL_RATE = 0

/** 急所ランクから急所率の比を取得する。ランク 3 以上は確定急所として扱う。 */
const criticalChanceOf = (stage: number): CriticalChance =>
    // 負の段階は配列外になり確定急所に化けるため 0 に丸める
    CRITICAL_CHANCES[Math.max(stage, 0)] ?? GUARANTEED_CRITICAL_CHANCE

/** 急所ランクから急所率を取得する。ランク 3 以上は確定急所として扱う。 */
export const criticalRate = (stage: number): number => {
    const { criticals, outOf } = criticalChanceOf(stage)
    return criticals / outOf
}

/** 技・攻撃側の特性ともちもの・指定ランクを反映した最終急所率を、整数の比で取得する。 */
export const getCriticalChance = (
    ctx: CriticalContext,
    criticalStage = 0,
): CriticalChance => {
    // 固定ダメージの技は、急所ランクを上げてもひとでなしでも急所に当たらない
    if (ctx.move.fixedDamage !== undefined) return NO_CRITICAL_CHANCE
    if (blocksCriticalByAbility(ctx.effectiveDefenderAbilityId, ctx))
        return NO_CRITICAL_CHANCE
    // シェルアーマー・カブトアーマーは確定急所より優先するので、無効化の判定より後に置く
    if (guaranteesCriticalByAbility(ctx.attacker.abilityId, ctx))
        return GUARANTEED_CRITICAL_CHANCE
    return criticalChanceOf(
        (ctx.move.criticalStage ?? 0) +
            getAttackerCriticalStage(ctx.attacker.abilityId, ctx) +
            getAttackerItemCriticalStage(ctx.attacker.effectiveItemId, ctx) +
            criticalStage,
    )
}

/** 技・攻撃側の特性ともちもの・指定ランクを反映した最終急所率を取得する。 */
export const getCriticalRate = (
    ctx: CriticalContext,
    criticalStage = 0,
): number => {
    const { criticals, outOf } = getCriticalChance(ctx, criticalStage)
    return criticals / outOf
}

/** 急所率と任意指定から、その攻撃を急所として扱うか判定する。 */
export const resolveCriticalHit = (
    rate: number,
    isCritical: boolean | undefined,
): boolean => {
    // 確定急所は指定が無くても急所、シェルアーマー等の無効化は指定があっても非急所
    if (rate >= GUARANTEED_CRITICAL_RATE) return true
    if (rate <= NO_CRITICAL_RATE) return false
    return isCritical === true
}

// 攻撃側のとくせい・もちもの・技を集約するため、ability.ts に置くと item.ts 経由で循環参照になる
import {
    type AbilityId,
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

/** 急所ランクを上げていないときの段階。段階の合計はこれより下げない */
const BASE_CRITICAL_STAGE = 0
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

/**
 * 急所に当たるかの判定結果。
 * 確定急所と急所無効は急所率の 1 と 0 に潰さず、何によってそうなったかを持つ
 */
export type CriticalHit =
    /** 固定ダメージの技（一撃必殺を含む）は急所に当たらない */
    | { readonly kind: "never"; readonly cause: "fixed-damage" }
    /** 防御側のとくせい（シェルアーマー・カブトアーマー）で急所に当たらない */
    | {
          readonly kind: "never"
          readonly cause: "ability"
          readonly abilityId: AbilityId
      }
    /** 攻撃側のとくせい（ひとでなし）で必ず急所に当たる */
    | {
          readonly kind: "always"
          readonly cause: "ability"
          readonly abilityId: AbilityId
      }
    /** 急所ランクの合計が 3 以上で必ず急所に当たる。stage はその合計 */
    | {
          readonly kind: "always"
          readonly cause: "stage"
          readonly stage: number
      }
    /** 急所ランクの合計（0〜2）で決まる急所率で急所に当たる */
    | {
          readonly kind: "chance"
          readonly stage: number
          readonly chance: CriticalChance
      }

/**
 * 技・攻撃側の特性ともちもの・防御側の特性・指定ランクから、急所に当たるかを判定する。
 * 負の急所ランクの合計は 0 として扱う
 */
export const getCriticalHit = (
    ctx: CriticalContext,
    criticalStage = BASE_CRITICAL_STAGE,
): CriticalHit => {
    // 固定ダメージの技は、急所ランクを上げてもひとでなしでも急所に当たらない
    if (ctx.move.fixedDamage !== undefined)
        return { kind: "never", cause: "fixed-damage" }
    const defenderAbilityId = ctx.effectiveDefenderAbilityId
    if (
        defenderAbilityId !== undefined &&
        blocksCriticalByAbility(defenderAbilityId, ctx)
    )
        return { kind: "never", cause: "ability", abilityId: defenderAbilityId }
    // シェルアーマー・カブトアーマーは確定急所より優先するので、無効化の判定より後に置く
    const attackerAbilityId = ctx.attacker.abilityId
    if (
        attackerAbilityId !== undefined &&
        guaranteesCriticalByAbility(attackerAbilityId, ctx)
    )
        return {
            kind: "always",
            cause: "ability",
            abilityId: attackerAbilityId,
        }
    // 負の段階は計算上 0 と同じなので、0 に丸めた値を返す
    const stage = Math.max(
        (ctx.move.criticalStage ?? BASE_CRITICAL_STAGE) +
            getAttackerCriticalStage(attackerAbilityId, ctx) +
            getAttackerItemCriticalStage(ctx.attacker.effectiveItemId, ctx) +
            criticalStage,
        BASE_CRITICAL_STAGE,
    )
    const chance = CRITICAL_CHANCES[stage]
    if (chance === undefined) return { kind: "always", cause: "stage", stage }
    return { kind: "chance", stage, chance }
}

/** 急所の判定結果を、急所に当たる確率の整数の比にする。 */
const criticalChanceOfHit = (hit: CriticalHit): CriticalChance => {
    switch (hit.kind) {
        case "never":
            return NO_CRITICAL_CHANCE
        case "always":
            return GUARANTEED_CRITICAL_CHANCE
        case "chance":
            return hit.chance
    }
}

/** 技・攻撃側の特性ともちもの・指定ランクを反映した最終急所率を、整数の比で取得する。 */
export const getCriticalChance = (
    ctx: CriticalContext,
    criticalStage = BASE_CRITICAL_STAGE,
): CriticalChance => criticalChanceOfHit(getCriticalHit(ctx, criticalStage))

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

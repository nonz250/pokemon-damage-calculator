import type { ResolvedCombatContext } from "@/domain/combat-context"
import type {
    Move,
    Power,
    PowerConditionId,
    PowerFormulaId,
} from "@/domain/move"

/** Object.prototype 由来のキーを規則として拾わずに取得する。 */
const lookupRule = <T>(rules: Record<string, T>, id: string): T | undefined =>
    Object.hasOwn(rules, id) ? rules[id] : undefined

/** 威力の計算式で保証する最小威力。 */
const MINIMUM_POWER = 1
const INVERSE_SPEED_POWER_FACTOR = 25
const INVERSE_SPEED_POWER_LIMIT = 150
const POWER_PER_RAISED_RANK = 20

const SPEED_RATIO_POWER_TIERS: readonly { minRatio: number; power: Power }[] = [
    { minRatio: 4, power: 150 },
    { minRatio: 3, power: 120 },
    { minRatio: 2, power: 80 },
    { minRatio: 1, power: 60 },
]
const MINIMUM_SPEED_RATIO_POWER = 40

const WEIGHT_POWER_TIERS: readonly { minWeight: number; power: Power }[] = [
    { minWeight: 200, power: 120 },
    { minWeight: 100, power: 100 },
    { minWeight: 50, power: 80 },
    { minWeight: 25, power: 60 },
    { minWeight: 10, power: 40 },
]
const MINIMUM_WEIGHT_POWER = 20

const WEIGHT_RATIO_POWER_TIERS: readonly { maxRatio: number; power: Power }[] =
    [
        { maxRatio: 1 / 5, power: 120 },
        { maxRatio: 1 / 4, power: 100 },
        { maxRatio: 1 / 3, power: 80 },
        { maxRatio: 1 / 2, power: 60 },
    ]
const MINIMUM_WEIGHT_RATIO_POWER = 40

/** 技の基礎威力を戦闘状態から計算する規則。 */
type PowerFormulaRule = (power: Power, ctx: ResolvedCombatContext) => Power

const powerFormulaRules = {
    "remaining-hp-ratio": (power, { attacker }) =>
        Math.max(
            Math.floor((power * attacker.currentHp) / attacker.realStats.h),
            MINIMUM_POWER,
        ),
    "inverse-speed-ratio": (_power, ctx) =>
        Math.min(
            Math.floor(
                (INVERSE_SPEED_POWER_FACTOR * ctx.defender.speed) /
                    ctx.attacker.speed,
            ) + 1,
            INVERSE_SPEED_POWER_LIMIT,
        ),
    "speed-ratio-tiers": (_power, ctx) => {
        const ratio = ctx.attacker.speed / ctx.defender.speed
        return (
            SPEED_RATIO_POWER_TIERS.find(({ minRatio }) => ratio >= minRatio)
                ?.power ?? MINIMUM_SPEED_RATIO_POWER
        )
    },
    "target-weight-tiers": (_power, { defender }) =>
        WEIGHT_POWER_TIERS.find(({ minWeight }) => defender.weight >= minWeight)
            ?.power ?? MINIMUM_WEIGHT_POWER,
    "weight-ratio-tiers": (_power, { attacker, defender }) => {
        const ratio = defender.weight / attacker.weight
        return (
            WEIGHT_RATIO_POWER_TIERS.find(({ maxRatio }) => ratio <= maxRatio)
                ?.power ?? MINIMUM_WEIGHT_RATIO_POWER
        )
    },
    "raised-rank-total": (power, { attacker }) =>
        power + POWER_PER_RAISED_RANK * attacker.raisedRankTotal,
} satisfies Record<PowerFormulaId, PowerFormulaRule>

const applyPowerFormula = (
    formulaId: PowerFormulaId,
    power: Power,
    ctx: ResolvedCombatContext,
): Power => {
    const rule = lookupRule(powerFormulaRules, formulaId)
    if (rule === undefined)
        throw new Error(`Invalid powerFormula: ${formulaId}`)
    return rule(power, ctx)
}

type PowerConditionRule = (ctx: ResolvedCombatContext) => boolean

const powerConditionRules = {
    "attacker-has-no-item": ({ attacker }) => attacker.itemId === undefined,
    "defender-has-item": ({ defender }) => defender.itemId !== undefined,
    "attacker-moves-after-defender": ({ attackerMovingAfterDefender }) =>
        attackerMovingAfterDefender === true,
    "attacker-damaged-this-turn": ({ attackerDamagedThisTurn }) =>
        attackerDamagedThisTurn === true,
} satisfies Record<PowerConditionId, PowerConditionRule>

const isPowerConditionMet = (
    conditionId: PowerConditionId,
    ctx: ResolvedCombatContext,
): boolean => {
    const rule = lookupRule(powerConditionRules, conditionId)
    if (rule === undefined)
        throw new Error(`Invalid powerCondition: ${conditionId}`)
    return rule(ctx)
}

/** 基礎威力の式と条件付き変化を反映した、技の基礎威力を取得する。 */
export const resolvePower = (move: Move, ctx: ResolvedCombatContext): Power => {
    const base =
        move.powerFormula === undefined
            ? move.power
            : applyPowerFormula(move.powerFormula, move.power, ctx)
    const rule = move.conditionalPower
    if (rule === undefined) return base
    return isPowerConditionMet(rule.condition, ctx)
        ? base * rule.modifier
        : base
}

/** 条件を満たすと【1】の威力補正として掛かる倍率を取得する。 */
export const getConditionalPowerModifier = (
    move: Move,
    ctx: ResolvedCombatContext,
): number => {
    const rule = move.conditionalPowerModifier
    if (rule === undefined) return 1.0
    return isPowerConditionMet(rule.condition, ctx) ? rule.modifier : 1.0
}

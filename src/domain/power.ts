import {
    type ResolvedBattlePokemon,
    type ResolvedCombatContext,
    type ResolvedRanks,
    rankMultiplier,
} from "@/domain/combat-context"
import type {
    Move,
    Power,
    PowerConditionId,
    PowerFormulaId,
} from "@/domain/move"
import { toWeightHg, type WeightHg } from "@/domain/pokemon"

/** Object.prototype 由来のキーを規則として拾わずに取得する。 */
const lookupRule = <T>(rules: Record<string, T>, id: string): T | undefined =>
    Object.hasOwn(rules, id) ? rules[id] : undefined

/** 威力の計算式で保証する最小威力。 */
const MINIMUM_POWER = 1
/** ジャイロボールなど、自分より相手が速いほど威力が上がる技で速度比に掛ける係数。 */
const INVERSE_SPEED_POWER_FACTOR = 25
/** ジャイロボールなど、自分より相手が速いほど威力が上がる技の威力の上限。 */
const INVERSE_SPEED_POWER_LIMIT = 150
/** アシストパワーなど、上昇した能力ランクの合計で威力が変わる技の、ランク 1 段階あたりの加算威力。 */
const POWER_PER_RAISED_RANK = 20
/** まひ状態で素早さに適用する除数。 */
const PARALYSIS_SPEED_DIVISOR = 2

/** エレキボールなど、自分と相手の素早さの比の段階で威力が決まる技の対応表。比の大きい順に並べる。 */
const SPEED_RATIO_POWER_TIERS: readonly { minRatio: number; power: Power }[] = [
    { minRatio: 4, power: 150 },
    { minRatio: 3, power: 120 },
    { minRatio: 2, power: 80 },
    { minRatio: 1, power: 60 },
]
/** 素早さの比がどの段階の最小値にも満たないときの威力。 */
const MINIMUM_SPEED_RATIO_POWER = 40

/** けたぐり・くさむすびなど、相手の体重の段階で威力が決まる技の対応表。重い順に並べる。 */
const WEIGHT_POWER_TIERS: readonly { minWeightHg: WeightHg; power: Power }[] = [
    { minWeightHg: toWeightHg(200), power: 120 },
    { minWeightHg: toWeightHg(100), power: 100 },
    { minWeightHg: toWeightHg(50), power: 80 },
    { minWeightHg: toWeightHg(25), power: 60 },
    { minWeightHg: toWeightHg(10), power: 40 },
]
/** 相手の体重がどの段階の最小値にも満たないときの威力。 */
const MINIMUM_WEIGHT_POWER = 20

/**
 * ヘビーボンバーなど、自分の体重が相手の何倍あるかの段階で威力が決まる技の対応表。倍率の大きい順に並べる。
 * 比を割り算で求めると丸めが入るので、相手の体重に倍率を掛けて整数のまま比べる。
 */
const WEIGHT_RATIO_POWER_TIERS: readonly { minRatio: number; power: Power }[] =
    [
        { minRatio: 5, power: 120 },
        { minRatio: 4, power: 100 },
        { minRatio: 3, power: 80 },
        { minRatio: 2, power: 60 },
    ]
/** 自分の体重が相手のどの倍率にも届かないときの威力。 */
const MINIMUM_WEIGHT_RATIO_POWER = 40

/**
 * 素早さで威力が決まる技が比べる素早さ。
 * 実数値にランク補正を掛けて切り捨て、まひならさらに半減して切り捨てる。持ち物・特性・天候は反映しない。
 */
const speedOf = ({
    realStats,
    ranks,
    status,
}: ResolvedBattlePokemon): number => {
    const ranked = Math.floor(realStats.s * rankMultiplier(ranks.s))
    // まひの半減はランク補正を切り捨てたあとに掛ける。切り捨てが 2 回入るので順序で 1 ずれる
    return status === "paralysis"
        ? Math.floor(ranked / PARALYSIS_SPEED_DIVISOR)
        : ranked
}

/** 上昇している能力ランクだけの合計。下降したランクで打ち消さない。 */
const sumRaisedRanks = (ranks: ResolvedRanks): number =>
    Object.values(ranks).reduce((total, rank) => total + Math.max(rank, 0), 0)

/**
 * 技の基礎威力を戦闘状態から計算する規則。技データの威力を入力に使うかを式ごとに宣言する。
 * 使わない式の計算関数には威力を渡さないので、宣言と実装が食い違わない。
 */
type PowerFormulaRule =
    | {
          /** 技データの威力を式の入力に使う。技データの威力は 1 以上にする */
          readonly usesMovePower: true
          readonly resolve: (power: Power, ctx: ResolvedCombatContext) => Power
      }
    | {
          /** 技データの威力を使わず、戦闘状態だけで決まる。技データの威力は 0 にする */
          readonly usesMovePower: false
          readonly resolve: (ctx: ResolvedCombatContext) => Power
      }

/** 基礎威力の式 ID と計算規則の対応表。 */
const powerFormulaRules = {
    "remaining-hp-ratio": {
        usesMovePower: true,
        resolve: (power, { attacker }) =>
            Math.max(
                Math.floor((power * attacker.currentHp) / attacker.realStats.h),
                MINIMUM_POWER,
            ),
    },
    "inverse-speed-ratio": {
        usesMovePower: false,
        resolve: ({ attacker, defender }) =>
            Math.min(
                Math.floor(
                    (INVERSE_SPEED_POWER_FACTOR * speedOf(defender)) /
                        speedOf(attacker),
                ) + 1,
                INVERSE_SPEED_POWER_LIMIT,
            ),
    },
    "speed-ratio-tiers": {
        usesMovePower: false,
        resolve: ({ attacker, defender }) => {
            const ratio = speedOf(attacker) / speedOf(defender)
            return (
                SPEED_RATIO_POWER_TIERS.find(
                    ({ minRatio }) => ratio >= minRatio,
                )?.power ?? MINIMUM_SPEED_RATIO_POWER
            )
        },
    },
    "target-weight-tiers": {
        usesMovePower: false,
        resolve: ({ defender }) =>
            WEIGHT_POWER_TIERS.find(
                ({ minWeightHg }) => defender.weightHg >= minWeightHg,
            )?.power ?? MINIMUM_WEIGHT_POWER,
    },
    "weight-ratio-tiers": {
        usesMovePower: false,
        resolve: ({ attacker, defender }) =>
            WEIGHT_RATIO_POWER_TIERS.find(
                ({ minRatio }) =>
                    attacker.weightHg >= defender.weightHg * minRatio,
            )?.power ?? MINIMUM_WEIGHT_RATIO_POWER,
    },
    "raised-rank-total": {
        usesMovePower: true,
        resolve: (power, { attacker }) =>
            power + POWER_PER_RAISED_RANK * sumRaisedRanks(attacker.ranks),
    },
} satisfies Record<PowerFormulaId, PowerFormulaRule>

/**
 * 基礎威力の式 ID に対応する規則を取得する。
 * @throws 未定義の威力式が指定された場合。
 */
const getPowerFormulaRule = (formulaId: PowerFormulaId): PowerFormulaRule => {
    const rule = lookupRule<PowerFormulaRule>(powerFormulaRules, formulaId)
    if (rule === undefined)
        throw new Error(`Invalid powerFormula: ${formulaId}`)
    return rule
}

/**
 * 基礎威力の式が技データの威力を入力に使うか判定する。
 * 使う式の技は技データの威力を 1 以上、使わない式の技は 0 にする。
 * @throws 未定義の威力式が指定された場合。
 */
export const usesMovePower = (formulaId: PowerFormulaId): boolean =>
    getPowerFormulaRule(formulaId).usesMovePower

/** 指定された基礎威力の式を適用する。 */
const applyPowerFormula = (
    formulaId: PowerFormulaId,
    power: Power,
    ctx: ResolvedCombatContext,
): Power => {
    const rule = getPowerFormulaRule(formulaId)
    return rule.usesMovePower ? rule.resolve(power, ctx) : rule.resolve(ctx)
}

/** 条件付き威力変化を有効にするか判定する規則。 */
type PowerConditionRule = (ctx: ResolvedCombatContext) => boolean

/** 威力条件 ID と判定規則の対応表。 */
const powerConditionRules = {
    "attacker-has-no-item": ({ attacker }) => attacker.itemId === undefined,
    "defender-has-item": ({ defender }) => defender.itemId !== undefined,
    "attacker-moves-after-defender": ({ attackerMovingAfterDefender }) =>
        attackerMovingAfterDefender === true,
    "attacker-damaged-this-turn": ({ attackerDamagedThisTurn }) =>
        attackerDamagedThisTurn === true,
} satisfies Record<PowerConditionId, PowerConditionRule>

/** 指定された威力条件が戦闘状態で満たされるか判定する。 */
const isPowerConditionMet = (
    conditionId: PowerConditionId,
    ctx: ResolvedCombatContext,
): boolean => {
    const rule = lookupRule(powerConditionRules, conditionId)
    if (rule === undefined)
        throw new Error(`Invalid powerCondition: ${conditionId}`)
    return rule(ctx)
}

/**
 * 基礎威力の式と条件付き変化を反映した、技の基礎威力を取得する。
 * @throws 未定義の威力式または威力条件が指定された場合。
 */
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

import { getBattleStartFormId } from "@/domain/battle-form"
import {
    markDefenderDamaged,
    type ResolvedCombatContext,
    type ResolvedRanks,
} from "@/domain/combat-context"
import { roundHalfDown } from "@/domain/foundation"
import { isGrounded } from "@/domain/grounded"
import { getItem } from "@/domain/item"
import { getMegaSource, isOwnMegaStone } from "@/domain/mega"
import type {
    HitPowerFormulaId,
    Power,
    PowerConditionId,
    PowerFormulaId,
} from "@/domain/move"
import {
    getBaseStats,
    type PokemonId,
    toWeightHg,
    type WeightHg,
} from "@/domain/pokemon"
import { resolveSpeed } from "@/domain/speed"
import { GRASSY_TERRAIN_ID } from "@/domain/terrain"
import { TYPELESS } from "@/domain/type"

/** Object.prototype 由来のキーを規則として拾わずに取得する。 */
const lookupRule = <T>(rules: Record<string, T>, id: string): T | undefined =>
    Object.hasOwn(rules, id) ? rules[id] : undefined

/** 威力の計算式で保証する最小威力。 */
const MINIMUM_POWER = 1
/**
 * ハードプレスの威力の上限。
 * 出典の威力の欄が「-」でデータ上の威力が 0 なので、上限は式の側に置く。
 */
const HARD_PRESS_MAX_POWER = 100
/**
 * にぎりつぶすの威力の上限。
 * ハードプレスと同じく出典の威力の欄が「-」なので、データの威力ではなく式の側に置く。
 */
const CRUSH_GRIP_MAX_POWER = 120
/** ハードプレス・にぎりつぶすで、相手の残り HP の割合を切り捨てる分母。 */
const REMAINING_HP_RATIO_SCALE = 4096
/** ハードプレス・にぎりつぶすで、割合を掛ける前に威力を何倍にして丸めるか。 */
const TARGET_HP_POWER_SCALE = 100
/** ジャイロボールなど、自分より相手が速いほど威力が上がる技で速度比に掛ける係数。 */
const INVERSE_SPEED_POWER_FACTOR = 25
/** ジャイロボールなど、自分より相手が速いほど威力が上がる技の威力の上限。 */
const INVERSE_SPEED_POWER_LIMIT = 150
/** アシストパワーなど、上昇した能力ランクの合計で威力が変わる技の、ランク 1 段階あたりの加算威力。 */
const POWER_PER_RAISED_RANK = 20
/** ふんどのこぶしの、攻撃技に当たった 1 回あたりの加算威力。 */
const POWER_PER_HIT_TAKEN = 50
/** ふんどのこぶしの威力の上限。 */
const HITS_TAKEN_POWER_LIMIT = 350
/** おはかまいりの、ひんしになった手持ち 1 匹あたりの加算威力。 */
const POWER_PER_FAINTED_ALLY = 50
/** ふくろだたきの、参加者のこうげき種族値を割る数。 */
const PARTY_BASE_ATTACK_DIVISOR = 10
/** ふくろだたきの、参加者ごとの威力に足す値。 */
const PARTY_BASE_ATTACK_OFFSET = 5
/** はきだすの、たくわえた 1 回あたりの威力。 */
const POWER_PER_STOCKPILE = 100
/** はきだすが失敗する、たくわえた回数。 */
const NO_STOCKPILE = 0

/** きしかいせいなど、残り HP の段階を決めるために残り HP の割合を分割する数。 */
const REMAINING_HP_TIER_SCALE = 48

/** きしかいせいなど、48 分割した残り HP の段階で威力が決まる技の対応表。残り HP の多い順に並べる。 */
const REMAINING_HP_POWER_TIERS: readonly {
    minScaledHp: number
    power: Power
}[] = [
    { minScaledHp: 33, power: 20 },
    { minScaledHp: 17, power: 40 },
    { minScaledHp: 10, power: 80 },
    { minScaledHp: 5, power: 100 },
    { minScaledHp: 2, power: 150 },
]
/**
 * 残り HP がどの段階の最小値にも満たないときの威力。
 * 残り HP が少ないほど威力が上がるので、この段階が最大威力になる。
 */
const MINIMUM_REMAINING_HP_POWER = 200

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

/** 上昇している能力ランクだけの合計。下降したランクで打ち消さない。 */
const sumRaisedRanks = (ranks: ResolvedRanks): number =>
    Object.values(ranks).reduce((total, rank) => total + Math.max(rank, 0), 0)

// メガソーラーの晴れは自分の技だけに掛かるので、素早さには晴れを含む ctx.weatherId を使わない
const attackerSpeedOf = (ctx: ResolvedCombatContext): number =>
    resolveSpeed(ctx.attacker, ctx.attacker.abilityId, {
        weatherId: ctx.fieldWeatherId,
        terrainId: ctx.terrainId,
        tailwind: ctx.attackerTailwind === true,
    })

// 素早さを変えるとくせいはかたやぶりの対象外なので、effectiveDefenderAbilityId ではなく素のとくせいを読む
const defenderSpeedOf = (ctx: ResolvedCombatContext): number =>
    resolveSpeed(ctx.defender, ctx.defender.abilityId, {
        weatherId: ctx.fieldWeatherId,
        terrainId: ctx.terrainId,
        tailwind: ctx.defenderTailwind === true,
    })

/**
 * 相手の残り HP の割合で威力が下がる技の威力。
 * 本家は割合をそのまま掛けず、4096 分率に切り捨てた割合を 100 倍の威力に掛けて五捨五超入し、100 で割って切り捨てる。
 * 割合をそのまま掛けて切り捨てると、この丸めと威力が 1 ずれる残り HP がある
 */
const targetRemainingHpPower = (
    maxPower: Power,
    defender: ResolvedCombatContext["defender"],
): Power => {
    const hpRatio = Math.floor(
        (defender.currentHp * REMAINING_HP_RATIO_SCALE) / defender.realStats.h,
    )
    const scaledPower = roundHalfDown(
        (maxPower * TARGET_HP_POWER_SCALE * hpRatio) / REMAINING_HP_RATIO_SCALE,
    )
    return Math.max(
        Math.floor(scaledPower / TARGET_HP_POWER_SCALE),
        MINIMUM_POWER,
    )
}

/** 技の基礎威力を戦闘状態から計算する規則。 */
type PowerFormulaRule = (power: Power, ctx: ResolvedCombatContext) => Power

/** 基礎威力の式 ID と計算規則の対応表。 */
const powerFormulaRules = {
    "remaining-hp-ratio": (power, { attacker }) =>
        Math.max(
            Math.floor((power * attacker.currentHp) / attacker.realStats.h),
            MINIMUM_POWER,
        ),
    "target-remaining-hp-ratio": (_power, { defender }) =>
        targetRemainingHpPower(HARD_PRESS_MAX_POWER, defender),
    "target-remaining-hp-ratio-120": (_power, { defender }) =>
        targetRemainingHpPower(CRUSH_GRIP_MAX_POWER, defender),
    "remaining-hp-tiers": (_power, { attacker }) => {
        const scaledHp = Math.floor(
            (REMAINING_HP_TIER_SCALE * attacker.currentHp) /
                attacker.realStats.h,
        )
        return (
            REMAINING_HP_POWER_TIERS.find(
                ({ minScaledHp }) => scaledHp >= minScaledHp,
            )?.power ?? MINIMUM_REMAINING_HP_POWER
        )
    },
    "inverse-speed-ratio": (_power, ctx) =>
        Math.min(
            Math.floor(
                (INVERSE_SPEED_POWER_FACTOR * defenderSpeedOf(ctx)) /
                    attackerSpeedOf(ctx),
            ) + 1,
            INVERSE_SPEED_POWER_LIMIT,
        ),
    "speed-ratio-tiers": (_power, ctx) => {
        const ratio = attackerSpeedOf(ctx) / defenderSpeedOf(ctx)
        return (
            SPEED_RATIO_POWER_TIERS.find(({ minRatio }) => ratio >= minRatio)
                ?.power ?? MINIMUM_SPEED_RATIO_POWER
        )
    },
    "target-weight-tiers": (_power, { defenderWeightHg }) =>
        WEIGHT_POWER_TIERS.find(
            ({ minWeightHg }) => defenderWeightHg >= minWeightHg,
        )?.power ?? MINIMUM_WEIGHT_POWER,
    "weight-ratio-tiers": (_power, { attackerWeightHg, defenderWeightHg }) =>
        WEIGHT_RATIO_POWER_TIERS.find(
            ({ minRatio }) => attackerWeightHg >= defenderWeightHg * minRatio,
        )?.power ?? MINIMUM_WEIGHT_RATIO_POWER,
    "raised-rank-total": (power, { attacker }) =>
        power + POWER_PER_RAISED_RANK * sumRaisedRanks(attacker.ranks),
    "times-hit-total": (power, { attackerTimesHit }) =>
        Math.min(
            power + POWER_PER_HIT_TAKEN * attackerTimesHit,
            HITS_TAKEN_POWER_LIMIT,
        ),
    "fainted-allies-total": (power, { attackerFaintedAllies }) =>
        power + POWER_PER_FAINTED_ALLY * attackerFaintedAllies,
} satisfies Record<PowerFormulaId, PowerFormulaRule>

/** 指定された基礎威力の式を適用する。 */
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

/** 条件付き威力変化を有効にするか判定する規則。 */
type PowerConditionRule = (ctx: ResolvedCombatContext) => boolean

/** 威力条件 ID と判定規則の対応表。 */
const powerConditionRules = {
    "attacker-has-no-item": ({ attacker }) => attacker.itemId === undefined,
    "defender-has-item": ({ defender }) => defender.itemId !== undefined,
    // ポルターガイストは外せないメガストーンを持つ相手にも成功するので、defender-has-item とは分ける
    "defender-has-removable-item": ({ defender }) =>
        defender.itemId !== undefined &&
        !isOwnMegaStone(defender.itemId, defender.pokemonId),
    // 交代で出てきたことは行動に数えないので、交代で出てきた相手より後に動いても成り立たない
    "attacker-moves-after-defender": ({
        attackerMovingAfterDefender,
        defenderSwitchedIn,
    }) => attackerMovingAfterDefender === true && defenderSwitchedIn !== true,
    "attacker-damaged-this-turn": ({ attackerDamagedThisTurn }) =>
        attackerDamagedThisTurn === true,
    "defender-damaged-this-turn": ({ defenderDamagedThisTurn }) =>
        defenderDamagedThisTurn === true,
    "attacker-ranks-lowered-this-turn": ({ attackerRanksLoweredThisTurn }) =>
        attackerRanksLoweredThisTurn === true,
    "attacker-move-failed-last-turn": ({ attackerMoveFailedLastTurn }) =>
        attackerMoveFailedLastTurn === true,
    "move-already-used-this-turn": ({ moveAlreadyUsedThisTurn }) =>
        moveAlreadyUsedThisTurn === true,
    "weather-changes-move-type": ({ moveTypeChangedByWeather }) =>
        moveTypeChangedByWeather,
    "weather-blocks-sunlight": ({ weatherId }) =>
        weatherId !== undefined && weatherId !== "Sunny",
    "attacker-on-psychic-terrain": ({ terrainId, attacker, gravity }) =>
        terrainId === "Psychic-Terrain" &&
        isGrounded(attacker, attacker.abilityId, gravity === true),
    "defender-on-electric-terrain": ({
        terrainId,
        defender,
        effectiveDefenderAbilityId,
        gravity,
    }) =>
        terrainId === "Electric-Terrain" &&
        isGrounded(defender, effectiveDefenderAbilityId, gravity === true),
    "attacker-on-misty-terrain": ({ terrainId, attacker, gravity }) =>
        terrainId === "Misty-Terrain" &&
        isGrounded(attacker, attacker.abilityId, gravity === true),
    "attacker-on-grassy-terrain": ({ terrainId, attacker, gravity }) =>
        terrainId === GRASSY_TERRAIN_ID &&
        isGrounded(attacker, attacker.abilityId, gravity === true),
    "terrain-changes-move-type": ({ moveTypeChangedByTerrain }) =>
        moveTypeChangedByTerrain,
    "terrain-exists": ({ terrainId }) => terrainId !== undefined,
    "gravity-active": ({ gravity }) => gravity === true,
    // フィールドや天候でタイプが変わる技が同じ条件を持ったときに、場の状態で成否が変わらないよう素のタイプで見る
    "attacker-has-move-type": ({ attacker, baseMove }) =>
        baseMove.type !== TYPELESS && attacker.types.includes(baseMove.type),
    "attacker-asleep": ({ attacker }) => attacker.status === "sleep",
    "power-doubled": ({ powerDoubled }) => powerDoubled === true,
} satisfies Record<PowerConditionId, PowerConditionRule>

/** 指定された威力条件が戦闘状態で満たされるか判定する。 */
export const isPowerConditionMet = (
    conditionId: PowerConditionId,
    ctx: ResolvedCombatContext,
): boolean => {
    const rule = lookupRule(powerConditionRules, conditionId)
    if (rule === undefined)
        throw new Error(`Invalid powerCondition: ${conditionId}`)
    return rule(ctx)
}

export const meetsSuccessCondition = (ctx: ResolvedCombatContext): boolean =>
    ctx.move.failsUnless === undefined ||
    isPowerConditionMet(ctx.move.failsUnless, ctx)

/**
 * 基礎威力の式と条件付き変化を反映した、技の基礎威力を取得する。
 * @throws 未定義の威力式または威力条件が指定された場合。
 */
export const resolvePower = (ctx: ResolvedCombatContext): Power => {
    const { move } = ctx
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

export const changesPowerOnceDefenderDamaged = (
    ctx: ResolvedCombatContext,
): boolean => resolvePower(ctx) !== resolvePower(markDefenderDamaged(ctx))

/** 条件を満たすと【1】の威力補正として掛かる倍率を取得する。 */
export const getConditionalPowerModifier = (
    ctx: ResolvedCombatContext,
): number => {
    const { move } = ctx
    const rule = move.conditionalPowerModifier
    if (rule === undefined) return 1.0
    return isPowerConditionMet(rule.condition, ctx) ? rule.modifier : 1.0
}

/** ふくろだたきの、参加者 1 匹ぶんの威力。 */
const partyHitPower = (pokemonId: PokemonId): Power => {
    const preMegaFormId = getMegaSource(pokemonId)?.pokemonId ?? pokemonId
    const baseStats = getBaseStats(getBattleStartFormId(preMegaFormId))
    if (baseStats === undefined) throw new Error(`Invalid party: ${pokemonId}`)
    return (
        Math.floor(baseStats.a / PARTY_BASE_ATTACK_DIVISOR) +
        PARTY_BASE_ATTACK_OFFSET
    )
}

/** なげつけるの威力。投げられない持ち物なら undefined。 */
const flingPower = ({ attacker }: ResolvedCombatContext): Power | undefined => {
    const itemId = attacker.effectiveItemId
    if (itemId === undefined) return undefined
    if (isOwnMegaStone(itemId, attacker.pokemonId)) return undefined
    return getItem(itemId)?.flingPower
}

/** 発ごとの基礎威力を返す規則。空の配列は技の失敗を表す。 */
type HitPowerRule = (ctx: ResolvedCombatContext) => readonly Power[]

/** 発ごとの威力の式 ID と計算規則の対応表。 */
const hitPowerRules = {
    "held-item": (ctx) => {
        const power = flingPower(ctx)
        return power === undefined ? [] : [power]
    },
    "stockpile-count": ({ attackerStockpileCount }) =>
        attackerStockpileCount === NO_STOCKPILE
            ? []
            : [POWER_PER_STOCKPILE * attackerStockpileCount],
    "party-base-attack": ({ attackerParty }) =>
        attackerParty.map(partyHitPower),
} satisfies Record<HitPowerFormulaId, HitPowerRule>

/**
 * 発ごとの基礎威力を発の順に返す。配列の長さが発数になり、空の配列は技の失敗を表す。
 * @throws 未定義の発ごとの威力の式が指定された場合。
 */
export const resolveHitPowers = (
    ctx: ResolvedCombatContext,
    hitCount: number,
): readonly Power[] => {
    const { move } = ctx
    const formulaId = move.hitPowerFormula
    if (formulaId === undefined) {
        const power = resolvePower(ctx)
        return Array.from(
            { length: hitCount },
            (_, hit) => power + (move.powerIncrement ?? 0) * hit,
        )
    }
    const rule = lookupRule(hitPowerRules, formulaId)
    if (rule === undefined)
        throw new Error(`Invalid hitPowerFormula: ${formulaId}`)
    return rule(ctx)
}

import {
    type AbilityId,
    blocksAddedEffectsByAbility,
    getDefenderSurvival,
    negatesOpponentBerriesByAbility,
    negatesWeatherByAbility,
    removesAddedEffectsByAbility,
} from "@/domain/ability"
import { isDefenderItemRemovedByMove } from "@/domain/after-hit"
import {
    contextAfterUse,
    defenderInputAfterUse,
    faintsAttackerByUse,
    fieldInputAfterUse,
} from "@/domain/after-use"
import {
    type ResolvedCombatContext,
    resolveBattlePokemonWithTerrain,
    resolveCombatContext,
} from "@/domain/combat-context"
import {
    type CalculateDamageInput,
    calculateDamage,
    calculateKnockOutDamage,
    type DefenderTransientState,
    toCombatContext,
} from "@/domain/damage"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
import {
    countStatesAfterUse,
    KNOCKED_OUT_HP,
    type KnockOutItem,
    probabilityOf,
    type StateAfterUse,
    type StatesAfterUse,
    SURVIVED_HP,
} from "@/domain/roll"

type AttackKey =
    | "moveId"
    | "attacker"
    | "isLoneTarget"
    | "isHelpingHand"
    | "hasPlusMinusAlly"
    | "hasSteelySpiritAlly"
    | "hasUnnerveAlly"
    | "isCritical"
    | "criticalStage"
    | "isAttackerMovingAfterDefender"
    | "isAttackerMovingLast"
    | "isAttackerDamagedThisTurn"
    | "isAttackerRanksLoweredThisTurn"
    | "isAttackerMoveFailedLastTurn"
    | "isMoveAlreadyUsedThisTurn"
    | "isPowerDoubled"
    | "isAttackerCharged"
    | "isAttackerFireBoosted"
    | "isAttackerLiberoOrProteanUsed"
    | "hits"
    | "consecutiveUses"
    | "timesHit"
    | "faintedAllies"
    | "damageTakenThisTurn"
    | "party"
    | "stockpileCount"

type UnsupportedKey = "battleFormat" | "isCriticalByChance" | "residualDamage"

/**
 * ja: 2 匹の攻撃のうちの 1 匹の攻撃です。項目の意味は CalculateDamageInput と同じです。
 * en: The attack of one of the two Pokemon. Each field means the same as in CalculateDamageInput.
 */
export type CombinedAttack = Pick<CalculateDamageInput, AttackKey>

type DefenderAndFieldInput = Omit<
    CalculateDamageInput,
    AttackKey | UnsupportedKey
>

/**
 * ja: 同じターンに 2 匹が 1 回ずつ同じ相手を攻撃する計算の入力です。常にダブルバトルとして計算します。防御側と場の状態は、1 匹目が攻撃する前のものを渡します。
 * en: Input for two Pokemon each attacking the same target once in the same turn. Always calculated as a double battle. Pass the defender and the field as they are before the first attack.
 */
export interface CombinedAttackInput extends DefenderAndFieldInput {
    /**
     * ja: 攻撃する順に並べた 2 匹の攻撃です。
     * en: The two attacks in the order they are made.
     */
    readonly attacks: readonly [CombinedAttack, CombinedAttack]
}

/**
 * ja: 2 匹の攻撃の計算が置いている前提の ID です。added-effects-excluded は、1 匹目の技の確率で起きる追加効果と変化技の効果を引き継がないことを表します。こごえるかぜで下がる素早さのように、必ず起きる追加効果にも引き継がないものがあります。defender-reactions-excluded は、攻撃を受けた防御側の特性や持ち物による能力の変化と交代を引き継がないことを表します。berry-before-item-removal は、はたきおとすで持ち物が無くなる前に回復のきのみを食べるものとして数えたことを表します。protection-remains は、1 匹目の技でまもるが解けることを引き継がないことを表します。
 * en: The ID of a premise behind the combined attack. added-effects-excluded: chance-based added effects and status move effects of the first move do not carry over, nor do some guaranteed added effects such as the Speed drop of Icy Wind. defender-reactions-excluded: stat changes and switching caused by the target's ability or item do not carry over. berry-before-item-removal: a healing berry is counted as eaten before Knock Off removes the item. protection-remains: the first move lifting Protect does not carry over.
 */
export type CombinedAttackPremise =
    | "added-effects-excluded"
    | "defender-reactions-excluded"
    | "berry-before-item-removal"
    | "protection-remains"

/**
 * ja: ダメージの最小と最大と、最大 HP に対する割合です。割合は丸めません。
 * en: The minimum and maximum damage, and their unrounded ratios to the maximum HP.
 */
export interface DamageRange {
    readonly minDamage: number
    readonly maxDamage: number
    readonly minDamageRatio: number
    readonly maxDamageRatio: number
}

/**
 * ja: 2 匹の攻撃の計算結果です。
 * en: The result of the attacks of two Pokemon.
 */
export interface CombinedAttackResult {
    /**
     * ja: 攻撃した順に並べた、1 匹ずつのダメージの範囲です。2 匹目の範囲は、1 匹目の攻撃のあとに起こりうるすべての状態を含みます。1 匹目の攻撃で倒れた相手は、残り HP が 1 のものとして範囲に含めます。1 匹目の範囲は、みがわりが受ける攻撃の数を反映するので、みがわりがあると calculateDamage の範囲と違うことがあります。
     * en: The damage range of each attack in order. The second range covers every state the first attack can leave. A target knocked out by the first attack is included as if it had 1 HP left. The first range reflects how many hits the substitute takes, so it can differ from the range of calculateDamage when the target has a substitute.
     */
    readonly attacks: readonly [DamageRange, DamageRange]
    /**
     * ja: 2 匹のダメージの合計の範囲です。2 匹目のダメージが 1 匹目の乱数で変わるときは、1 匹ずつの最小と最大の和と一致しないことがあります。
     * en: The range of the summed damage. It can differ from the sum of each attack's minimum and maximum when the second damage depends on the first roll.
     */
    readonly total: DamageRange
    /**
     * ja: 2 匹の攻撃が終わるまでに倒せる確率です。1 匹目だけで倒せる場合も含みます。
     * en: The probability that the target is knocked out by the end of both attacks, including by the first one alone.
     */
    readonly knockOutProbability: number
    /**
     * ja: 計算が置いている前提のうち、この入力に当てはまるものすべてです。無ければ空の配列です。
     * en: Every premise that applies to this input. Empty when there is none.
     */
    readonly premises: readonly CombinedAttackPremise[]
}

const FAIRY_AURA: AbilityId = "Fairy-Aura"
const STEELY_SPIRIT: AbilityId = "Steely-Spirit"
const PLUS_MINUS: readonly AbilityId[] = ["Plus", "Minus"]

const REACTING_ABILITIES: readonly AbilityId[] = [
    "Water-Compaction",
    "Justified",
    "Thermal-Exchange",
    "Rattled",
    "Anger-Point",
    "Defiant",
    "Competitive",
    "Weak-Armor",
    "Emergency-Exit",
]
const REACTING_ITEMS: readonly ItemId[] = [
    "White-Herb",
    "Weakness-Policy",
    "Eject-Button",
]
// ignoresProtect で決めないのは、みらいよちがまもるを解かずに当たるため
const PROTECTION_LIFTING_MOVES: readonly MoveId[] = ["Feint", "Phantom-Force"]

const SWITCHING_MOVES: readonly MoveId[] = [
    "U-turn",
    "Volt-Switch",
    "Flip-Turn",
]

const ATTACK_COUNT = 2
const NO_DAMAGE = 0

interface DamageBounds {
    readonly minDamage: number
    readonly maxDamage: number
}

interface Fraction {
    readonly numerator: bigint
    readonly denominator: bigint
}

const addFractions = (a: Fraction, b: Fraction): Fraction =>
    a.denominator === b.denominator
        ? { ...a, numerator: a.numerator + b.numerator }
        : {
              numerator:
                  a.numerator * b.denominator + b.numerator * a.denominator,
              denominator: a.denominator * b.denominator,
          }

const boundsOf = (rolls: readonly number[]): DamageBounds => ({
    minDamage: Math.min(...rolls),
    maxDamage: Math.max(...rolls),
})

const unionOf = (bounds: readonly DamageBounds[]): DamageBounds => ({
    minDamage: Math.min(...bounds.map(({ minDamage }) => minDamage)),
    maxDamage: Math.max(...bounds.map(({ maxDamage }) => maxDamage)),
})

const sumOf = (a: DamageBounds, b: DamageBounds): DamageBounds => ({
    minDamage: a.minDamage + b.minDamage,
    maxDamage: a.maxDamage + b.maxDamage,
})

const toDamageRange = (
    { minDamage, maxDamage }: DamageBounds,
    maxHp: number,
): DamageRange => ({
    minDamage,
    maxDamage,
    minDamageRatio: minDamage / maxHp,
    maxDamageRatio: maxDamage / maxHp,
})

/** 味方の特性が攻撃に与える効果。効果が無い項目を false で返すと利用者の指定を消すので、入れない */
const allyEffectsOf = (
    abilityId: AbilityId | undefined,
): Partial<CalculateDamageInput> => ({
    ...(abilityId === FAIRY_AURA && { isFairyAuraOnField: true }),
    ...(abilityId === STEELY_SPIRIT && { hasSteelySpiritAlly: true }),
    ...(abilityId !== undefined &&
        PLUS_MINUS.includes(abilityId) && { hasPlusMinusAlly: true }),
    ...(negatesWeatherByAbility(abilityId) && { isWeatherNegated: true }),
    ...(negatesOpponentBerriesByAbility(abilityId) && {
        hasUnnerveAlly: true,
    }),
})

const toDamageInput = (
    target: DefenderAndFieldInput,
    attack: CombinedAttack,
    allyAbilityId: AbilityId | undefined,
): CalculateDamageInput => ({
    ...target,
    ...attack,
    ...allyEffectsOf(allyAbilityId),
    battleFormat: "doubles",
})

interface AttackOutcome {
    readonly ctx: ResolvedCombatContext
    readonly bounds: DamageBounds
    readonly after: StatesAfterUse
    readonly dealsDamage: boolean
    readonly item: KnockOutItem | undefined
    /** 攻撃がみがわりに当たるか。すりぬけや音の技では、みがわりがあっても当たらない */
    readonly hitsSubstitute: boolean
}

const resolveAttack = (input: CalculateDamageInput): AttackOutcome => {
    const ctx = resolveCombatContext(toCombatContext(input))
    const damage = calculateKnockOutDamage(input)
    const bounds = boundsOf(calculateDamage(input))
    return {
        ctx,
        bounds,
        dealsDamage: bounds.maxDamage !== NO_DAMAGE,
        item: damage.item,
        after: countStatesAfterUse(damage, ctx.defender.currentHp),
        hitsSubstitute: damage.substituteHp !== undefined,
    }
}

const knockOutCountOf = ({ states }: StatesAfterUse): bigint =>
    states
        .filter(({ hp }) => hp === KNOCKED_OUT_HP)
        .reduce((sum, { count }) => sum + count, 0n)

const withSubstituteHp = (
    defenderState: DefenderTransientState | undefined,
    substituteHp: number,
): DefenderTransientState => {
    const {
        substitute: _substitute,
        substituteHp: _previousHp,
        ...others
    } = defenderState ?? {}
    return substituteHp === KNOCKED_OUT_HP
        ? others
        : { ...others, substitute: true, substituteHp }
}

/**
 * 1 匹目の攻撃のあとの、防御側と場の入力。
 * 交代で出てきた扱い、まもる、こらえるを外さないのは、2 匹目も同じターンに攻撃するため
 */
const targetAfterAttack = (
    target: DefenderAndFieldInput,
    { ctx, after: { hitCount }, hitsSubstitute }: AttackOutcome,
    after: ResolvedCombatContext,
    state: StateAfterUse,
): DefenderAndFieldInput => {
    const { screens, ...withoutScreens } = target
    const hitsBody = state.substituteHits < hitCount
    const breaksDisguise =
        hitsBody &&
        getDefenderSurvival(ctx.effectiveDefenderAbilityId, ctx) !== undefined
    return {
        ...fieldInputAfterUse(withoutScreens, ctx, after),
        ...(screens !== undefined &&
            ctx.move.ignoresScreens !== true && { screens }),
        defender: {
            ...defenderInputAfterUse(target.defender, ctx, after),
            currentHp: Math.max(state.hp, SURVIVED_HP),
        },
        ...(hitsSubstitute && {
            defenderState: withSubstituteHp(
                target.defenderState,
                state.substituteHp,
            ),
        }),
        ...(hitsBody && { isDefenderDamagedThisTurn: true }),
        ...(breaksDisguise && { isDefenderDisguiseBroken: true }),
    }
}

const excludesAddedEffects = ({
    attacker,
    move,
    effectiveDefenderAbilityId,
}: ResolvedCombatContext): boolean =>
    move.sheerForceEligible === true &&
    move.changedRanks === undefined &&
    move.inflictedStatus === undefined &&
    !removesAddedEffectsByAbility(attacker.abilityId) &&
    !blocksAddedEffectsByAbility(effectiveDefenderAbilityId)

const reactsToAttack = ({
    defender: { abilityId, effectiveItemId },
}: ResolvedCombatContext): boolean =>
    (abilityId !== undefined && REACTING_ABILITIES.includes(abilityId)) ||
    (effectiveItemId !== undefined && REACTING_ITEMS.includes(effectiveItemId))

const premisesOf = (
    { ctx, after, dealsDamage, item }: AttackOutcome,
    defenderState: DefenderTransientState | undefined,
): CombinedAttackPremise[] => {
    if (ctx.move.category === "status") return ["added-effects-excluded"]
    if (!dealsDamage) return []
    const hitsBody = after.states.some(
        ({ substituteHits }) => substituteHits < after.hitCount,
    )
    const premises: [CombinedAttackPremise, boolean][] = [
        ["added-effects-excluded", hitsBody && excludesAddedEffects(ctx)],
        ["defender-reactions-excluded", hitsBody && reactsToAttack(ctx)],
        [
            "berry-before-item-removal",
            hitsBody &&
                item?.kind === "heal-at-hp" &&
                isDefenderItemRemovedByMove(ctx),
        ],
        [
            "protection-remains",
            defenderState?.protected === true &&
                PROTECTION_LIFTING_MOVES.includes(ctx.moveId),
        ],
    ]
    return premises.filter(([, applies]) => applies).map(([id]) => id)
}

/**
 * ja: 同じターンに 2 匹が 1 回ずつ同じ相手を攻撃したときの、1 匹ずつのダメージ、合計、倒せる確率を返します。1 匹目の攻撃で変わった残り HP、持ち物、能力ランク、場の状態などを 2 匹目の計算に引き継ぎます。
 * en: Returns the damage of each attack, their total, and the knock-out probability when two Pokemon each attack the same target once in the same turn. Remaining HP, item, ranks, field and so on changed by the first attack carry over to the second.
 * @throws ja: attacks が 2 つでない場合と、calculateDamage が例外を投げる入力の場合。 / en: When attacks does not have two elements, or when calculateDamage would throw for the input.
 */
export const calculateCombinedAttack = (
    input: CombinedAttackInput,
): CombinedAttackResult => {
    const { attacks, ...target } = input
    if (!Array.isArray(attacks) || attacks.length !== ATTACK_COUNT)
        throw new Error(`Invalid attacks length: ${attacks?.length}`)
    const [firstAttack, secondAttack] = attacks
    // シードを先に発動させないと、1 匹目がフィールドを変えたときに、変わる前のフィールドのシードが発動しない
    const settledTarget = {
        ...target,
        defender: resolveBattlePokemonWithTerrain(
            "defender",
            target.defender,
            target.terrainId,
        ),
    }
    const settledSecondAttack = {
        ...secondAttack,
        attacker: resolveBattlePokemonWithTerrain(
            "attacker",
            secondAttack.attacker,
            target.terrainId,
        ),
        ...(firstAttack.moveId === secondAttack.moveId && {
            isMoveAlreadyUsedThisTurn: true,
        }),
    }

    const first = resolveAttack(
        toDamageInput(
            settledTarget,
            firstAttack,
            secondAttack.attacker.abilityId,
        ),
    )
    const { dealsDamage } = first
    const leavesField =
        faintsAttackerByUse(first.ctx, dealsDamage) ||
        (dealsDamage && SWITCHING_MOVES.includes(firstAttack.moveId))
    const { states, total, hitCount } = first.after

    const pairs = states.map((state) => {
        const after = dealsDamage
            ? contextAfterUse(first.ctx, { ...state, hitCount })
            : first.ctx
        const second = resolveAttack(
            toDamageInput(
                dealsDamage
                    ? targetAfterAttack(settledTarget, first, after, state)
                    : settledTarget,
                settledSecondAttack,
                leavesField ? undefined : after.attacker.abilityId,
            ),
        )
        const knockOutCount =
            state.hp === KNOCKED_OUT_HP
                ? second.after.total
                : knockOutCountOf(second.after)
        const knockOut: Fraction = {
            numerator: state.count * knockOutCount,
            denominator: total * second.after.total,
        }
        return { first: state, second: second.bounds, knockOut }
    })

    const secondBounds = unionOf(pairs.map(({ second }) => second))
    const totalBounds = unionOf(
        pairs.map((pair) => sumOf(pair.first, pair.second)),
    )
    // 状態ごとに割ってから足すと、必ず倒せる計算の確率が丸めで 1 にならないことがある
    const knockOut = pairs.map((pair) => pair.knockOut).reduce(addFractions)
    const maxHp = target.defender.realStats.h
    return {
        attacks: [
            toDamageRange(unionOf(states), maxHp),
            toDamageRange(secondBounds, maxHp),
        ],
        total: toDamageRange(totalBounds, maxHp),
        knockOutProbability: probabilityOf(
            knockOut.numerator,
            knockOut.denominator,
        ),
        premises: premisesOf(first, target.defenderState),
    }
}

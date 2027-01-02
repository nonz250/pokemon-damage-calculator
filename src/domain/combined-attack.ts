import {
    type AbilityId,
    getDefenderSurvival,
    negatesOpponentBerriesByAbility,
    negatesWeatherByAbility,
} from "@/domain/ability"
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
import {
    countStatesAfterUse,
    KNOCKED_OUT_HP,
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
     * ja: 攻撃した順に並べた、1 匹ずつのダメージの範囲です。2 匹目の範囲は、1 匹目の攻撃のあとに起こりうるすべての状態を含みます。1 匹目の攻撃で倒れた相手は、残り HP が 1 のものとして範囲に含めます。
     * en: The damage range of each attack in order. The second range covers every state the first attack can leave. A target knocked out by the first attack is included as if it had 1 HP left.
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
}

const FAIRY_AURA: AbilityId = "Fairy-Aura"
const STEELY_SPIRIT: AbilityId = "Steely-Spirit"
const PLUS_MINUS: readonly AbilityId[] = ["Plus", "Minus"]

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

/** 1 回の攻撃の結果。 */
interface AttackOutcome {
    readonly ctx: ResolvedCombatContext
    readonly bounds: DamageBounds
    readonly after: StatesAfterUse
    /** 攻撃がみがわりに当たるか。すりぬけや音の技では、みがわりがあっても当たらない */
    readonly hitsSubstitute: boolean
}

const resolveAttack = (input: CalculateDamageInput): AttackOutcome => {
    const ctx = resolveCombatContext(toCombatContext(input))
    const damage = calculateKnockOutDamage(input)
    return {
        ctx,
        bounds: boundsOf(calculateDamage(input)),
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
    const dealsDamage = first.bounds.maxDamage !== NO_DAMAGE
    const isFirstAttackerFainted = faintsAttackerByUse(first.ctx, dealsDamage)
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
                isFirstAttackerFainted ? undefined : after.attacker.abilityId,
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
    const isSecondSteady = pairs.every(
        ({ second }) =>
            second.minDamage === secondBounds.minDamage &&
            second.maxDamage === secondBounds.maxDamage,
    )
    const totalBounds = isSecondSteady
        ? sumOf(first.bounds, secondBounds)
        : unionOf(pairs.map((pair) => sumOf(pair.first, pair.second)))
    // 状態ごとに割ってから足すと、必ず倒せる計算の確率が丸めで 1 にならないことがある
    const knockOut = pairs.map((pair) => pair.knockOut).reduce(addFractions)
    const maxHp = target.defender.realStats.h
    return {
        attacks: [
            toDamageRange(first.bounds, maxHp),
            toDamageRange(secondBounds, maxHp),
        ],
        total: toDamageRange(totalBounds, maxHp),
        knockOutProbability: probabilityOf(
            knockOut.numerator,
            knockOut.denominator,
        ),
    }
}

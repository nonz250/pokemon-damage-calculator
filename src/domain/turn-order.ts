import {
    getAttackerFirstInPriorityChance,
    getAttackerPriorityBonus,
    movesLastInPriorityByAbility,
} from "@/domain/ability"
import {
    type ResolvedCombatContext,
    resolveCombatContext,
} from "@/domain/combat-context"
import { type CalculateDamageInput, toCombatContext } from "@/domain/damage"
import { getAttackerItemFirstInPriorityChance } from "@/domain/item"
import { getMoves, type MoveId } from "@/domain/move"
import { isPowerConditionMet } from "@/domain/power"
import { resolveSpeed } from "@/domain/speed"

export interface TurnOrder {
    /** 行動順に使った攻撃側の技の優先度。技のデータ・条件付きの優先度・とくせいの加算を足したもの */
    readonly attackerPriority: number
    /** 行動順に使った防御側の技の優先度。 */
    readonly defenderPriority: number
    /** 行動順に使った攻撃側の素早さ。ランク・とくせい・もちもの・おいかぜ・まひを反映し、トリックルームでは変わらない */
    readonly attackerSpeed: number
    /** 行動順に使った防御側の素早さ。 */
    readonly defenderSpeed: number
    /** このターンに攻撃側が防御側より先に行動する確率。0 以上 1 以下で、まひ・ひるみなどで行動できないことは数えない */
    readonly attackerMovingBeforeDefenderProbability: number
}

/**
 * 同じ優先度の中で最初に行動する効果が発動する確率。outOf 通りのうち activations 通りで発動する。
 * 掛け合わせる順で値がずれないよう、浮動小数ではなく整数の比で持つ
 */
export interface FirstInPriorityChance {
    readonly activations: number
    readonly outOf: number
}

/** 優先度を持たない技の優先度と、条件を満たさない条件付きの優先度の加算。 */
const NO_PRIORITY = 0
/** 同じ優先度の中で最初に行動する効果が無いことを表す比。 */
const NO_FIRST_IN_PRIORITY_CHANCE: FirstInPriorityChance = {
    activations: 0,
    outOf: 1,
}
// 同じ優先度の中の区分。小さいほど先に行動する
const FIRST_BRACKET = 0
const NORMAL_BRACKET = 1
const LAST_BRACKET = 2
// 同速の 1/2 を整数のまま数えるため、攻撃側が先に動く組を 2 点、同じ組を 1 点、後に動く組を 0 点にし、最後に 2 で割る
const BEFORE_POINTS = 2
const TIE_POINTS = 1
const AFTER_POINTS = 0

/** 行動順を決める、その側の技の優先度と素早さと、同じ優先度の中の順番を変える効果。 */
interface SideAction {
    readonly priority: number
    readonly speed: number
    readonly firstInPriorityChance: FirstInPriorityChance
    readonly movesLastInPriority: boolean
}

/** その側が同じ優先度の中で入る区分と、その区分に入る通り数。 */
interface Placement {
    readonly action: SideAction
    readonly bracket: number
    readonly count: number
}

/** 技のデータの優先度に、条件付きの優先度と技を使う側のとくせいの加算を足す。 */
const priorityOf = (ctx: ResolvedCombatContext): number => {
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

/** どちらかが発動する確率。片方が発動すればもう片方は見ないので、どちらも発動しない通りを引く */
const eitherChanceOf = (
    a: FirstInPriorityChance,
    b: FirstInPriorityChance,
): FirstInPriorityChance => ({
    activations:
        a.outOf * b.outOf -
        (a.outOf - a.activations) * (b.outOf - b.activations),
    outOf: a.outOf * b.outOf,
})

/** その側が自分の技を使う戦闘状態から、行動順を決める値を求める。 */
const sideActionOf = (ctx: ResolvedCombatContext): SideAction => ({
    priority: priorityOf(ctx),
    // メガソーラーの晴れは技を使うときだけなので、技を使う前に決まる行動順は場の天候で解決する
    speed: resolveSpeed(ctx.attacker, ctx.attacker.abilityId, {
        weatherId: ctx.fieldWeatherId,
        terrainId: ctx.terrainId,
        tailwind: ctx.attackerTailwind === true,
    }),
    firstInPriorityChance: eitherChanceOf(
        getAttackerFirstInPriorityChance(ctx.attacker.abilityId, ctx) ??
            NO_FIRST_IN_PRIORITY_CHANCE,
        getAttackerItemFirstInPriorityChance(
            ctx.attacker.effectiveItemId,
            ctx,
        ) ?? NO_FIRST_IN_PRIORITY_CHANCE,
    ),
    movesLastInPriority: movesLastInPriorityByAbility(
        ctx.attacker.abilityId,
        ctx,
    ),
})

/** 最初に行動する効果が発動した通りを最初の区分に、残りを通常か最後の区分に分ける。あとだしでも発動すれば最初 */
const placementsOf = (action: SideAction): readonly Placement[] => {
    const { activations, outOf } = action.firstInPriorityChance
    return [
        { action, bracket: FIRST_BRACKET, count: activations },
        {
            action,
            bracket: action.movesLastInPriority ? LAST_BRACKET : NORMAL_BRACKET,
            count: outOf - activations,
        },
    ]
}

/** 値の大きいほうが先に動くとして、first の側が先に動く点。 */
const pointsByLarger = (first: number, second: number): number => {
    if (first === second) return TIE_POINTS
    return first > second ? BEFORE_POINTS : AFTER_POINTS
}

/** 攻撃側が先に動く点。優先度、同じ優先度の中の区分、素早さの順に比べる */
const movingBeforePointsOf = (
    attacker: Placement,
    defender: Placement,
    trickRoom: boolean,
): number => {
    const byPriority = pointsByLarger(
        attacker.action.priority,
        defender.action.priority,
    )
    if (byPriority !== TIE_POINTS) return byPriority
    // 区分は小さいほど先で、トリックルームでも逆にならない
    const byBracket = pointsByLarger(defender.bracket, attacker.bracket)
    if (byBracket !== TIE_POINTS) return byBracket
    // トリックルームは同じ区分の中の素早さの比べ方だけを逆にする
    return trickRoom
        ? pointsByLarger(defender.action.speed, attacker.action.speed)
        : pointsByLarger(attacker.action.speed, defender.action.speed)
}

/** 攻撃側が先に動く確率。区分の組ごとの通り数に点を掛けて足し、最後に 1 回だけ割る */
const movingBeforeProbabilityOf = (
    attacker: SideAction,
    defender: SideAction,
    trickRoom: boolean,
): number => {
    const points = placementsOf(attacker)
        .flatMap((attackerPlacement) =>
            placementsOf(defender).map(
                (defenderPlacement) =>
                    attackerPlacement.count *
                    defenderPlacement.count *
                    movingBeforePointsOf(
                        attackerPlacement,
                        defenderPlacement,
                        trickRoom,
                    ),
            ),
        )
        .reduce((sum, value) => sum + value, 0)
    return (
        points /
        (attacker.firstInPriorityChance.outOf *
            defender.firstInPriorityChance.outOf *
            BEFORE_POINTS)
    )
}

/**
 * 攻撃側（input.moveId）と防御側（defenderMoveId）の技と素早さから、このターンに攻撃側が防御側より先に行動する確率を求める。
 * 防御側がこのターンにこの技を使う前提で求め、交代・まもる・こらえるの入力とは突き合わせない。
 * 攻撃側が防御側より後に行動するなどのダメージ計算の入力も、この結果からは決めない
 * @throws 戦闘状態の解決と同じ範囲の入力の誤り（ほかの計算と同じメッセージ）か、防御側の技が未登録の場合。
 */
export const calculateTurnOrder = (
    input: CalculateDamageInput,
    defenderMoveId: MoveId,
): TurnOrder => {
    // リベロ・へんげんじざいでタイプが変わるのは技を出すときで、行動順はその前に決まるので、どちらの戦闘状態も発動済みとして作る
    const attackerContext = resolveCombatContext({
        ...toCombatContext(input),
        attackerLiberoOrProteanUsed: true,
    })
    if (getMoves(defenderMoveId) === undefined)
        throw new Error(`Invalid defenderMoveId: ${defenderMoveId}`)
    // 計算の入力を確かめたあとに作るので、防御側のポケモンの誤りは防御側の名前で出る。
    // 連続使用回数や手持ちは攻撃側の技のものなので渡さず、場の状態とおいかぜだけを入れ替えて渡す
    const defenderContext = resolveCombatContext({
        moveId: defenderMoveId,
        attacker: input.defender,
        defender: input.attacker,
        weatherId: input.weatherId,
        weatherEffectsNegated: input.isWeatherNegated === true,
        terrainId: input.terrainId,
        gravity: input.isGravity === true,
        attackerTailwind: input.isDefenderTailwind === true,
        defenderTailwind: input.isAttackerTailwind === true,
        attackerLiberoOrProteanUsed: true,
    })
    const attacker = sideActionOf(attackerContext)
    const defender = sideActionOf(defenderContext)
    return {
        attackerPriority: attacker.priority,
        defenderPriority: defender.priority,
        attackerSpeed: attacker.speed,
        defenderSpeed: defender.speed,
        attackerMovingBeforeDefenderProbability: movingBeforeProbabilityOf(
            attacker,
            defender,
            input.isTrickRoom === true,
        ),
    }
}

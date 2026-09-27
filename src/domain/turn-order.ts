import { getAttackerPriorityBonus } from "@/domain/ability"
import {
    type ResolvedCombatContext,
    resolveCombatContext,
} from "@/domain/combat-context"
import { type CalculateDamageInput, toCombatContext } from "@/domain/damage"
import { getMoves, type MoveId } from "@/domain/move"
import { isPowerConditionMet } from "@/domain/power"
import { resolveSpeed } from "@/domain/speed"

export interface TurnOrder {
    /** 行動順に使った攻撃側の素早さ。ランク・とくせい・もちもの・おいかぜ・まひを反映し、トリックルームでは変わらない */
    readonly attackerSpeed: number
    /** 行動順に使った防御側の素早さ。 */
    readonly defenderSpeed: number
    /** このターンに攻撃側が防御側より先に行動する確率。0 以上 1 以下で、まひ・ひるみなどで行動できないことは数えない */
    readonly attackerMovingBeforeDefenderProbability: number
}

/** 優先度を持たない技の優先度と、条件を満たさない条件付きの優先度の加算。 */
const NO_PRIORITY = 0
// 同速の 1/2 を整数のまま数えるため、攻撃側が先に動く組を 2 点、同じ組を 1 点、後に動く組を 0 点にし、最後に 2 で割る
const BEFORE_POINTS = 2
const TIE_POINTS = 1
const AFTER_POINTS = 0

/** 行動順を決める、その側の技の優先度と素早さ。 */
interface SideAction {
    readonly priority: number
    readonly speed: number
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

/** その側が自分の技を使う戦闘状態から、行動順を決める値を求める。 */
const sideActionOf = (ctx: ResolvedCombatContext): SideAction => ({
    priority: priorityOf(ctx),
    // メガソーラーの晴れは技を使うときだけなので、技を使う前に決まる行動順は場の天候で解決する
    speed: resolveSpeed(ctx.attacker, ctx.attacker.abilityId, {
        weatherId: ctx.fieldWeatherId,
        terrainId: ctx.terrainId,
        tailwind: ctx.attackerTailwind === true,
    }),
})

/** 値の大きいほうが先に動くとして、first の側が先に動く点。 */
const pointsByLarger = (first: number, second: number): number => {
    if (first === second) return TIE_POINTS
    return first > second ? BEFORE_POINTS : AFTER_POINTS
}

/** 攻撃側が先に動く点。優先度、素早さの順に比べる */
const movingBeforePointsOf = (
    attacker: SideAction,
    defender: SideAction,
    trickRoom: boolean,
): number => {
    const byPriority = pointsByLarger(attacker.priority, defender.priority)
    if (byPriority !== TIE_POINTS) return byPriority
    // トリックルームは同じ優先度の中の素早さの比べ方だけを逆にする
    return trickRoom
        ? pointsByLarger(defender.speed, attacker.speed)
        : pointsByLarger(attacker.speed, defender.speed)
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
        attackerSpeed: attacker.speed,
        defenderSpeed: defender.speed,
        attackerMovingBeforeDefenderProbability:
            movingBeforePointsOf(
                attacker,
                defender,
                input.isTrickRoom === true,
            ) / BEFORE_POINTS,
    }
}

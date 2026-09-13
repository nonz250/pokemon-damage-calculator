import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

export type StatusCondition =
    | "burn"
    | "poison"
    | "badly-poisoned"
    | "paralysis"
    | "sleep"
    | "freeze"

/** 状態依存の威力補正で判定できる状態異常。 */
export const STATUS_CONDITIONS: readonly StatusCondition[] = [
    "burn",
    "poison",
    "badly-poisoned",
    "paralysis",
    "sleep",
    "freeze",
]

export interface Ranks {
    readonly a?: number
    readonly b?: number
    readonly c?: number
    readonly d?: number
    readonly s?: number
}

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    readonly move: Move
    readonly attacker: PokemonReal
    readonly defender: PokemonReal
    /** 攻撃側の現在 HP。省略時は最大 HP。 */
    readonly attackerCurrentHp?: number | undefined
    /** 防御側の現在 HP。省略時は最大 HP。 */
    readonly defenderCurrentHp?: number | undefined
    readonly attackerStatus?: StatusCondition | undefined
    readonly defenderStatus?: StatusCondition | undefined
    readonly attackerRanks?: Ranks | undefined
    readonly defenderRanks?: Ranks | undefined
    /** 防御側がこのターン交代で場に出てきた状態。 */
    readonly defenderSwitchedIn?: boolean
    /** 攻撃側が防御側より後に行動する状態。 */
    readonly attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    readonly attackerDamagedThisTurn?: boolean
}

/** 入力の検証と派生値の解決を済ませた戦闘状態。 */
export interface ResolvedCombatContext extends CombatContext {
    readonly attackerCurrentHp: number
    readonly defenderCurrentHp: number
    readonly attackerSpeed: number
    readonly defenderSpeed: number
    readonly attackerRaisedRankTotal: number
}

const MINIMUM_CURRENT_HP = 1
const MINIMUM_RANK = -6
const MAXIMUM_RANK = 6
const PARALYSIS_SPEED_DIVISOR = 2
const RANK_KEYS: readonly (keyof Ranks)[] = ["a", "b", "c", "d", "s"]

/** 能力ランクから補正値を取得する。正は (2+rank)/2、負は 2/(2+|rank|)。 */
export const rankMultiplier = (rank: number): number => {
    if (rank >= 0) return (2 + rank) / 2
    return 2 / (2 + Math.abs(rank))
}

/** 現在 HP の省略値を補い、取り得る範囲であることを検証する。 */
export const resolveCurrentHp = (maxHp: number, currentHp?: number): number => {
    if (currentHp === undefined) return maxHp
    if (
        !Number.isInteger(currentHp) ||
        currentHp < MINIMUM_CURRENT_HP ||
        currentHp > maxHp
    )
        throw new Error(`Invalid currentHp: ${currentHp}`)
    return currentHp
}

/** ランク補正と状態異常を反映した素早さを解決する。 */
export const resolveSpeed = (
    speed: number,
    rank?: number,
    status?: StatusCondition,
): number => {
    const ranked = Math.floor(speed * rankMultiplier(rank ?? 0))
    // まひの半減はランク補正を切り捨てたあとに掛ける。切り捨てが 2 回入るので順序で 1 ずれる
    return status === "paralysis"
        ? Math.floor(ranked / PARALYSIS_SPEED_DIVISOR)
        : ranked
}

/** 上昇している能力ランクだけを合計する。 */
export const sumRaisedRanks = (ranks?: Ranks): number =>
    RANK_KEYS.reduce((total, key) => total + Math.max(ranks?.[key] ?? 0, 0), 0)

const resolveStatus = (
    side: "attacker" | "defender",
    status?: StatusCondition,
): StatusCondition | undefined => {
    if (status !== undefined && !STATUS_CONDITIONS.includes(status))
        throw new Error(`Invalid ${side}Status: ${status}`)
    return status
}

const resolveRanks = (side: "attacker" | "defender", ranks?: Ranks) => {
    if (ranks === undefined) return undefined
    for (const key of RANK_KEYS) {
        const rank = ranks[key]
        if (
            rank !== undefined &&
            (!Number.isInteger(rank) ||
                rank < MINIMUM_RANK ||
                rank > MAXIMUM_RANK)
        )
            throw new Error(`Invalid ${side}Ranks.${key}: ${rank}`)
    }
    return Object.freeze({ ...ranks })
}

/** 入力を検証・コピーし、ダメージ計算で必要な派生値を解決する。 */
export const resolveCombatContext = (
    ctx: CombatContext,
): ResolvedCombatContext => {
    const attackerStatus = resolveStatus("attacker", ctx.attackerStatus)
    const defenderStatus = resolveStatus("defender", ctx.defenderStatus)
    const attackerRanks = resolveRanks("attacker", ctx.attackerRanks)
    const defenderRanks = resolveRanks("defender", ctx.defenderRanks)

    return Object.freeze({
        ...ctx,
        attackerStatus,
        defenderStatus,
        attackerRanks,
        defenderRanks,
        attackerCurrentHp: resolveCurrentHp(
            ctx.attacker.realStats.h,
            ctx.attackerCurrentHp,
        ),
        defenderCurrentHp: resolveCurrentHp(
            ctx.defender.realStats.h,
            ctx.defenderCurrentHp,
        ),
        attackerSpeed: resolveSpeed(
            ctx.attacker.realStats.s,
            attackerRanks?.s,
            attackerStatus,
        ),
        defenderSpeed: resolveSpeed(
            ctx.defender.realStats.s,
            defenderRanks?.s,
            defenderStatus,
        ),
        attackerRaisedRankTotal: sumRaisedRanks(attackerRanks),
    })
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

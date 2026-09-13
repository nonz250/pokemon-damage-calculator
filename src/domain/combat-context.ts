import { getMoves, type Move, type MoveId } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import {
    isStatusCondition,
    type StatusCondition,
} from "@/domain/status-condition"
import type { TypeId } from "@/domain/type"

export {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"

export interface Ranks {
    readonly a?: number
    readonly b?: number
    readonly c?: number
    readonly d?: number
    readonly s?: number
}

/** 省略された能力を 0 で補った能力ランク。 */
export type ResolvedRanks = Required<Ranks>

/** 育成結果に、ダメージ計算時点のポケモン単体の状態を加えたもの。 */
export interface BattlePokemon extends PokemonReal {
    /** 省略時は最大 HP。 */
    readonly currentHp?: number | undefined
    readonly status?: StatusCondition | undefined
    /** 省略した能力は 0。 */
    readonly ranks?: Ranks | undefined
}

/** 状態を検証し、省略された値を既定値で補った計算時点のポケモン。 */
export interface ResolvedBattlePokemon extends BattlePokemon {
    readonly currentHp: number
    readonly ranks: ResolvedRanks
    readonly [resolvedBattlePokemonBrand]: true
}

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    readonly moveId: MoveId
    readonly attacker: BattlePokemon
    readonly defender: BattlePokemon
    /** 防御側がこのターン交代で場に出てきた状態。 */
    readonly defenderSwitchedIn?: boolean
    /** 攻撃側が防御側より後に行動する状態。 */
    readonly attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    readonly attackerDamagedThisTurn?: boolean
}

/**
 * 入力を検証し、省略された値を既定値で補った戦闘状態。戦闘ルールはこの型を受け取る。
 * 素早さのように入力から求まる値は持たせず、使うルールの側で計算する。
 */
export interface ResolvedCombatContext extends CombatContext {
    readonly move: Move
    readonly attacker: ResolvedBattlePokemon
    readonly defender: ResolvedBattlePokemon
    readonly [resolvedCombatContextBrand]: true
}

/**
 * 未解決の入力を戦闘ルールへ渡す誤りを型で防ぐ、公開しないブランド。
 * スプレッドで写すとブランドも写るため、上書きした値までは保証しない。状態を変えるときは解決関数に入力し直す。
 */
const resolvedBattlePokemonBrand: unique symbol = Symbol(
    "resolvedBattlePokemon",
)
const resolvedCombatContextBrand: unique symbol = Symbol(
    "resolvedCombatContext",
)

/** 戦闘中の現在 HP として有効な最小値。 */
const MINIMUM_CURRENT_HP = 1
/** 能力ランクとして有効な最小段階。 */
const MINIMUM_RANK = -6
/** 能力ランクとして有効な最大段階。 */
const MAXIMUM_RANK = 6
/** 能力ランクを省略したときの段階。 */
const DEFAULT_RANK = 0

/**
 * 能力ランクから補正値を取得する。
 * 正のランクは `(2 + rank) / 2`、負のランクは `2 / (2 + |rank|)` を返す。
 */
export const rankMultiplier = (rank: number): number => {
    if (rank >= 0) return (2 + rank) / 2
    return 2 / (2 + Math.abs(rank))
}

/**
 * 現在 HP の省略値を最大 HP で補い、有効範囲であることを検証する。
 * @throws 整数でない、または 1 から最大 HP の範囲外である場合。
 */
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

/**
 * 指定側の状態異常が既知の値であることを検証する。
 * @throws 未知の状態異常が指定された場合。
 */
const resolveStatus = (
    side: "attacker" | "defender",
    status?: StatusCondition,
): StatusCondition | undefined => {
    if (status !== undefined && !isStatusCondition(status))
        throw new Error(`Invalid ${side}Status: ${status}`)
    return status
}

/**
 * 指定側の能力ランクを 1 つ検証し、省略時は 0 で補う。
 * @throws 能力ランクが整数でない、または -6 から 6 の範囲外である場合。
 */
const resolveRank = (
    side: "attacker" | "defender",
    key: keyof Ranks,
    rank = DEFAULT_RANK,
): number => {
    if (!Number.isInteger(rank) || rank < MINIMUM_RANK || rank > MAXIMUM_RANK)
        throw new Error(`Invalid ${side}Ranks.${key}: ${rank}`)
    return rank
}

/** 指定側の能力ランクをすべて検証し、省略された能力を 0 で補う。 */
const resolveRanks = (
    side: "attacker" | "defender",
    ranks?: Ranks,
): ResolvedRanks => ({
    a: resolveRank(side, "a", ranks?.a),
    b: resolveRank(side, "b", ranks?.b),
    c: resolveRank(side, "c", ranks?.c),
    d: resolveRank(side, "d", ranks?.d),
    s: resolveRank(side, "s", ranks?.s),
})

/** ポケモン単体の現在状態を検証し、省略された値を既定値で補う。 */
const resolveBattlePokemon = (
    side: "attacker" | "defender",
    pokemon: BattlePokemon,
): ResolvedBattlePokemon => ({
    ...pokemon,
    status: resolveStatus(side, pokemon.status),
    ranks: resolveRanks(side, pokemon.ranks),
    currentHp: resolveCurrentHp(pokemon.realStats.h, pokemon.currentHp),
    [resolvedBattlePokemonBrand]: true,
})

/**
 * 戦闘コンテキストと各ポケモンの現在状態を検証し、省略された値を既定値で補う。
 * 入力は複製も凍結もしない。計算中に共有するマスターデータ（技・種族）は読み込み時に凍結している。
 */
export const resolveCombatContext = (
    ctx: CombatContext,
): ResolvedCombatContext => {
    const move = getMoves(ctx.moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${ctx.moveId}`)

    return {
        ...ctx,
        move,
        attacker: resolveBattlePokemon("attacker", ctx.attacker),
        defender: resolveBattlePokemon("defender", ctx.defender),
        [resolvedCombatContextBrand]: true,
    }
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

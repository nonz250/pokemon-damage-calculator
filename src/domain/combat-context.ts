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

/** 育成結果に、ダメージ計算時点のポケモン単体の状態を加えたもの。 */
export interface BattlePokemon extends PokemonReal {
    /** 省略時は最大 HP。 */
    readonly currentHp?: number | undefined
    readonly status?: StatusCondition | undefined
    readonly ranks?: Ranks | undefined
}

/** 検証と派生値の解決を済ませた、計算時点のポケモン。 */
export interface ResolvedBattlePokemon extends BattlePokemon {
    readonly currentHp: number
    readonly speed: number
    readonly raisedRankTotal: number
    readonly [resolvedBattlePokemonBrand]: true
}

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    readonly move: Move
    readonly attacker: BattlePokemon
    readonly defender: BattlePokemon
    /** 防御側がこのターン交代で場に出てきた状態。 */
    readonly defenderSwitchedIn?: boolean
    /** 攻撃側が防御側より後に行動する状態。 */
    readonly attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    readonly attackerDamagedThisTurn?: boolean
}

/** 入力の検証と派生値の解決を済ませた戦闘状態。 */
export interface ResolvedCombatContext extends CombatContext {
    readonly attacker: ResolvedBattlePokemon
    readonly defender: ResolvedBattlePokemon
    readonly [resolvedCombatContextBrand]: true
}

/** 解決関数だけが生成できることを示す、公開しない型ブランド。 */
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
/** まひ状態で素早さに適用する除数。 */
const PARALYSIS_SPEED_DIVISOR = 2
/** ランクとして保持・集計する能力値のキー。 */
const RANK_KEYS: readonly (keyof Ranks)[] = ["a", "b", "c", "d", "s"]

/** JSON 由来の戦闘データを、ネストした値まで再帰的に凍結する。 */
const deepFreeze = <T extends object>(
    value: T,
    visited = new WeakSet<object>(),
): T => {
    if (visited.has(value)) return value
    visited.add(value)
    for (const nested of Object.values(value)) {
        if (
            nested !== null &&
            typeof nested === "object" &&
            !Object.isFrozen(nested)
        )
            deepFreeze(nested, visited)
    }
    return Object.freeze(value)
}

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
 * ランク補正と状態異常を反映した素早さを解決する。
 * まひ時はランク補正後に半減し、それぞれの段階で切り捨てる。
 */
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

/**
 * 上昇している能力ランクだけを合計する。
 * 下降ランクと未指定の能力ランクは 0 として扱う。
 */
export const sumRaisedRanks = (ranks?: Ranks): number =>
    RANK_KEYS.reduce((total, key) => total + Math.max(ranks?.[key] ?? 0, 0), 0)

/**
 * 指定側の状態異常が既知の値であることを検証する。
 * @throws 未知の状態異常が指定された場合。
 */
const resolveStatus = (
    side: "attacker" | "defender",
    status?: StatusCondition,
): StatusCondition | undefined => {
    if (status !== undefined && !STATUS_CONDITIONS.includes(status))
        throw new Error(`Invalid ${side}Status: ${status}`)
    return status
}

/**
 * 指定側の能力ランクを検証し、入力と独立した凍結済みコピーを返す。
 * @throws 能力ランクが整数でない、または -6 から 6 の範囲外である場合。
 */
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

/**
 * ポケモン単体の現在状態を検証・正規化し、ダメージ計算向けの派生値を加える。
 * 返却値とそのランクは凍結され、入力オブジェクトの後続変更の影響を受けない。
 */
const resolveBattlePokemon = (
    side: "attacker" | "defender",
    pokemon: BattlePokemon,
): ResolvedBattlePokemon => {
    const status = resolveStatus(side, pokemon.status)
    const ranks = resolveRanks(side, pokemon.ranks)
    return deepFreeze({
        ...pokemon,
        status,
        ranks,
        currentHp: resolveCurrentHp(pokemon.realStats.h, pokemon.currentHp),
        speed: resolveSpeed(pokemon.realStats.s, ranks?.s, status),
        raisedRankTotal: sumRaisedRanks(ranks),
        [resolvedBattlePokemonBrand]: true,
    }) as ResolvedBattlePokemon
}

/**
 * 戦闘コンテキストと各ポケモンの現在状態を検証・コピーし、派生値を解決する。
 * 返却するコンテキストと各ポケモンは凍結され、計算中の状態不整合を防ぐ。
 */
export const resolveCombatContext = (
    ctx: CombatContext,
): ResolvedCombatContext => {
    const copied = structuredClone(ctx)
    return deepFreeze({
        ...copied,
        attacker: resolveBattlePokemon("attacker", copied.attacker),
        defender: resolveBattlePokemon("defender", copied.defender),
        [resolvedCombatContextBrand]: true,
    }) as ResolvedCombatContext
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

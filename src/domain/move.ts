import movesJson from "@/data/moves.json"
import { getTypeMatchup, type TypeId } from "@/domain/type"

export type MoveId = string
export type Power = number
export type FixedDamageId = string /* "level" | "half-remaining-hp" */
export type MoveFlag = string /* "sound" | "bullet" | "contact" */
export type MoveRange = string /* "all-foes" | "all-adjacent" */
export type StatusPowerSide = string /* "attacker" | "defender" */
export type PowerFormulaId = string
/* "attacker-has-no-item" | "defender-has-item" | "attacker-moves-after-defender" | "attacker-damaged-this-turn" */
export type PowerConditionId = string

/** ダブルバトルで複数対象補正の対象となる技の範囲。 */
export const SPREAD_RANGES: readonly MoveRange[] = ["all-foes", "all-adjacent"]
/** 技の状態依存威力で参照するポケモンの側（攻撃側または防御側）。 */
export const STATUS_POWER_SIDES: readonly StatusPowerSide[] = [
    "attacker",
    "defender",
]
/** 技の追加効果を表す既知のフラグ。 */
export const MOVE_FLAGS: readonly MoveFlag[] = ["sound", "bullet", "contact"]
/** 基礎威力を計算する既知の式。 */
export const POWER_FORMULA_IDS: readonly PowerFormulaId[] = [
    "remaining-hp-ratio",
    "inverse-speed-ratio",
    "speed-ratio-tiers",
    "target-weight-tiers",
    "weight-ratio-tiers",
    "raised-rank-total",
]
/** 条件付きの威力変化を判定する既知の条件。 */
export const POWER_CONDITION_IDS: readonly PowerConditionId[] = [
    "attacker-has-no-item",
    "defender-has-item",
    "attacker-moves-after-defender",
    "attacker-damaged-this-turn",
]

export interface StatusPower {
    side: StatusPowerSide
    conditions: string[] /* StatusCondition[] */
    modifier: number
}

/**
 * 条件付きの威力変化。技威力そのものと【1】威力補正の 2 つの置き場所があるが、
 * どちらに置いても最終威力は変わらない。置き場所は pokewiki の分類に合わせる
 */
export interface ConditionalPower {
    condition: PowerConditionId
    modifier: number
}

export interface Move {
    name: { ja: string; en: string }
    type: TypeId
    category: string /* "physical" | "special" | "status" */
    power: Power
    fixedDamage?: FixedDamageId
    flags?: MoveFlag[]
    /** 対象範囲。省略時は相手 1 体だけに当たる技として扱う */
    range?: MoveRange
    /** 急所ランクの加算段階。3 以上で確定急所になる */
    criticalStage?: number
    /** 連続技の回数の範囲。省略時は 1 回だけ当たる技として扱う */
    hits?: { min: number; max: number }
    /** 連続技で 1 回ごとに加算される威力。1 回目は power そのもの */
    powerIncrement?: Power
    statusPower?: StatusPower
    powerFormula?: PowerFormulaId
    /** 条件を満たすと技威力そのものが変わる */
    conditionalPower?: ConditionalPower
    /** 条件を満たすと【1】威力補正が掛かる */
    conditionalPowerModifier?: ConditionalPower
    ignoresBurn?: boolean
    /** 必中の効果は持たない。命中率が未実装のため、ちいさくなる状態への威力2倍だけを表す */
    hitsMinimized?: boolean
    /** 相性判定でのみ追加参照するタイプ。タイプ一致・天候補正には効かない */
    extraMatchupTypes?: TypeId[]
    matchupOverrides?: Record<TypeId, number>
}

export type Moves = Record<string, Move>

/**
 * 技 ID に対応する技データを取得する。
 * @returns 技データ。ID が未定義の場合は undefined。
 */
export const getMoves = (id: MoveId) => {
    const moves: Moves = movesJson
    return moves[id]
}

/**
 * 技固有の相性上書き・追加タイプを反映し、防御側の単一タイプへの倍率を取得する。
 * @returns 通常は技タイプの倍率。複数の相性を持つ技では各倍率を乗算した値。
 */
export const getMoveMatchup = (move: Move, defenderTypeId: TypeId) => {
    const override = move.matchupOverrides?.[defenderTypeId]
    if (override !== undefined) return override

    return [move.type, ...(move.extraMatchupTypes ?? [])].reduce(
        (acc, typeId) => acc * getTypeMatchup(typeId, defenderTypeId),
        1.0,
    )
}

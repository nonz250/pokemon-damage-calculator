import movesJson from "@/data/moves.json"
import { deepFreeze } from "@/domain/deep-freeze"
import type { StatusCondition } from "@/domain/status-condition"
import { getTypeMatchup, type TypeId } from "@/domain/type"

export type MoveId = keyof typeof movesJson
export type Power = number
export const MOVE_CATEGORIES = ["physical", "special", "status"] as const
export type MoveCategory = (typeof MOVE_CATEGORIES)[number]
export const FIXED_DAMAGE_IDS = [
    "level",
    // 防御側の残り HP の半分。target- が付かないのは既存 ID との互換のため
    "half-remaining-hp",
    "target-remaining-hp",
    "main-remaining-hp",
    "hp-difference",
] as const
export type FixedDamageId = (typeof FIXED_DAMAGE_IDS)[number]
export const MOVE_FLAGS = [
    "sound",
    "bullet",
    "contact",
    "bite",
    "pulse",
    "punch",
    "slicing",
    "recoil",
] as const
export type MoveFlag = (typeof MOVE_FLAGS)[number]
export const MOVE_RANGES = ["all-foes", "all-adjacent"] as const
export type MoveRange = (typeof MOVE_RANGES)[number]
export const STATUS_POWER_SIDES = ["attacker", "defender"] as const
export type StatusPowerSide = (typeof STATUS_POWER_SIDES)[number]
/** ダブルバトルで複数対象補正の対象となる技の範囲。 */
export const SPREAD_RANGES = MOVE_RANGES
/** 基礎威力を計算する既知の式。 */
export const POWER_FORMULA_IDS = [
    "remaining-hp-ratio",
    "target-remaining-hp-ratio",
    "inverse-speed-ratio",
    "speed-ratio-tiers",
    "target-weight-tiers",
    "weight-ratio-tiers",
    "raised-rank-total",
] as const
export type PowerFormulaId = (typeof POWER_FORMULA_IDS)[number]
/** 条件付きの威力変化を判定する既知の条件。 */
export const POWER_CONDITION_IDS = [
    "attacker-has-no-item",
    "defender-has-item",
    "attacker-moves-after-defender",
    "attacker-damaged-this-turn",
    "weather-changes-move-type",
] as const
export type PowerConditionId = (typeof POWER_CONDITION_IDS)[number]

export interface StatusPower {
    readonly side: StatusPowerSide
    readonly conditions: readonly StatusCondition[]
    readonly modifier: number
}

/**
 * 条件付きの威力変化。技威力そのものと【1】威力補正の 2 つの置き場所があるが、
 * どちらに置いても最終威力は変わらない。置き場所は pokewiki の分類に合わせる
 */
export interface ConditionalPower {
    readonly condition: PowerConditionId
    readonly modifier: number
}

export interface Move {
    readonly name: { readonly ja: string; readonly en: string }
    readonly type: TypeId
    readonly category: string /* "physical" | "special" | "status" */
    readonly power: Power
    /** 命中率。省略時は命中判定をしない技。ダメージ計算では参照しない */
    readonly accuracy?: number
    /** 優先度。省略時は 0 */
    readonly priority?: number
    readonly fixedDamage?: FixedDamageId
    readonly flags?: readonly MoveFlag[]
    /** 対象範囲。省略時は相手 1 体だけに当たる技として扱う */
    readonly range?: MoveRange
    /** 急所ランクの加算段階。3 以上で確定急所になる */
    readonly criticalStage?: number
    /** 連続技の回数の範囲。省略時は 1 回だけ当たる技として扱う */
    readonly hits?: { readonly min: number; readonly max: number }
    /** 連続技で 1 回ごとに加算される威力。1 回目は power そのもの */
    readonly powerIncrement?: Power
    readonly statusPower?: StatusPower
    /** 基礎威力を計算する式。技データの威力を使うかは式ごとに決まり、使わない式の技は power を 0 にする */
    readonly powerFormula?: PowerFormulaId
    /** 条件を満たすと技威力そのものが変わる */
    readonly conditionalPower?: ConditionalPower
    /** 条件を満たすと【1】威力補正が掛かる */
    readonly conditionalPowerModifier?: ConditionalPower
    readonly ignoresBurn?: boolean
    /** 相手の壁を解除してから当たるため、リフレクターやひかりのかべの軽減を受けない */
    readonly ignoresScreens?: boolean
    /** ちからずくの対象になる追加効果を持つ。反動や能力低下などの確定効果は含めない */
    readonly hasSecondaryEffect?: boolean
    /** 必中の効果は持たない。命中率が未実装のため、ちいさくなる状態への威力2倍だけを表す */
    readonly hitsMinimized?: boolean
    /** 天候でタイプが変わる。 */
    readonly changesTypeByWeather?: boolean
    /** 相性判定でのみ追加参照するタイプ。タイプ一致・天候補正には効かない */
    readonly extraMatchupTypes?: readonly TypeId[]
    readonly matchupOverrides?: Readonly<Partial<Record<TypeId, number>>>
}

export type Moves = Readonly<Record<MoveId, Move>>
const moves = deepFreeze(movesJson) as unknown as Moves

export const isMoveId = (value: string): value is MoveId =>
    Object.hasOwn(movesJson, value)

export const isPowerFormulaId = (value: string): value is PowerFormulaId =>
    (POWER_FORMULA_IDS as readonly string[]).includes(value)

export const isMoveCategory = (value: string): value is MoveCategory =>
    (MOVE_CATEGORIES as readonly string[]).includes(value)

export const isFixedDamageId = (value: string): value is FixedDamageId =>
    (FIXED_DAMAGE_IDS as readonly string[]).includes(value)

export const isMoveFlag = (value: string): value is MoveFlag =>
    (MOVE_FLAGS as readonly string[]).includes(value)

export const isMoveRange = (value: string): value is MoveRange =>
    (MOVE_RANGES as readonly string[]).includes(value)

export const isStatusPowerSide = (value: string): value is StatusPowerSide =>
    (STATUS_POWER_SIDES as readonly string[]).includes(value)

export const isPowerConditionId = (value: string): value is PowerConditionId =>
    (POWER_CONDITION_IDS as readonly string[]).includes(value)

/**
 * 技 ID に対応する技データを取得する。
 * @returns 技データ。ID が未定義の場合は undefined。
 */
export const getMoves = (id: MoveId): Move | undefined => {
    // Object.prototype 由来のキー("constructor" など)を技として拾わないため
    return isMoveId(id) ? moves[id] : undefined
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

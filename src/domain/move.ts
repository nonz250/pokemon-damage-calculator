import movesJson from "@/data/moves.json"
import { deepFreeze } from "@/domain/deep-freeze"
import type { PokemonId } from "@/domain/pokemon"
import type { StatusCondition } from "@/domain/status-condition"
import {
    getTypeMatchup,
    type MoveTypeId,
    TYPELESS,
    type TypeId,
} from "@/domain/type"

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
    "double-damage-taken",
    "one-and-a-half-damage-taken",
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
    // 外したときに自傷する。すてみの対象だが、反動ではないのでいしあたまでは防げない
    "crash",
    "explosive",
] as const
export type MoveFlag = (typeof MOVE_FLAGS)[number]
export const MOVE_RANGES = ["all-foes", "all-adjacent", "all-pokemon"] as const
export type MoveRange = (typeof MOVE_RANGES)[number]
export const COMBAT_SIDES = ["attacker", "defender"] as const
export type CombatSide = (typeof COMBAT_SIDES)[number]
export const STATUS_POWER_SIDES = COMBAT_SIDES
export type StatusPowerSide = CombatSide
/** 攻撃・防御に使える能力値。HP とすばやさはダメージ計算の攻撃・防御に使わない */
export const COMBAT_STAT_KEYS = ["a", "b", "c", "d"] as const
export type CombatStatKey = (typeof COMBAT_STAT_KEYS)[number]
/** ダブルバトルで複数対象補正の対象となる技の範囲。 */
export const SPREAD_RANGES: readonly MoveRange[] = ["all-foes", "all-adjacent"]
/** 基礎威力を計算する既知の式。 */
export const POWER_FORMULA_IDS = [
    "remaining-hp-ratio",
    "target-remaining-hp-ratio",
    "target-remaining-hp-ratio-120",
    "remaining-hp-tiers",
    "inverse-speed-ratio",
    "speed-ratio-tiers",
    "target-weight-tiers",
    "weight-ratio-tiers",
    "raised-rank-total",
    "times-hit-total",
    "fainted-allies-total",
] as const
export type PowerFormulaId = (typeof POWER_FORMULA_IDS)[number]
/** 発数と発ごとの基礎威力を同時に決める既知の式。 */
export const HIT_POWER_FORMULA_IDS = [
    "held-item",
    "stockpile-count",
    "party-base-attack",
] as const
export type HitPowerFormulaId = (typeof HIT_POWER_FORMULA_IDS)[number]
/** 技を当てると無くなる既知の状態。 */
export const REMOVED_ON_HIT_IDS = [
    "defender-item",
    "defender-ranks",
    "terrain",
] as const
export type RemovedOnHitId = (typeof REMOVED_ON_HIT_IDS)[number]
/** 1 回の使用で 2 回以上当たるときに、技の効果が起きる既知のタイミング。last-hit は最後の攻撃のあとに 1 回だけ起きる */
export const STATE_CHANGE_TIMINGS = ["every-hit", "last-hit"] as const
export type StateChangeTiming = (typeof STATE_CHANGE_TIMINGS)[number]
export type InflictedStatus = Extract<
    StatusCondition,
    "burn" | "paralysis" | "poison"
>
/** 条件付きの威力・優先度の変化と技の成否を判定する既知の条件。 */
export const POWER_CONDITION_IDS = [
    "attacker-has-no-item",
    "defender-has-item",
    "defender-has-removable-item",
    "attacker-moves-after-defender",
    "attacker-damaged-this-turn",
    "defender-damaged-this-turn",
    "attacker-ranks-lowered-this-turn",
    "attacker-move-failed-last-turn",
    "move-already-used-this-turn",
    "weather-changes-move-type",
    "weather-blocks-sunlight",
    "attacker-on-psychic-terrain",
    "defender-on-electric-terrain",
    "attacker-on-misty-terrain",
    "attacker-on-grassy-terrain",
    "terrain-changes-move-type",
    "terrain-exists",
    "gravity-active",
    "attacker-has-move-type",
    "attacker-asleep",
    "power-doubled",
] as const
export type PowerConditionId = (typeof POWER_CONDITION_IDS)[number]

export interface StatusPower {
    readonly side: StatusPowerSide
    readonly conditions: readonly StatusCondition[]
    readonly modifier: number
}

/**
 * 条件付きの威力変化。技威力そのものと【1】威力補正の 2 つの置き場所がある。
 * テクニシャンのように補正前の威力を見る効果があると置き場所で最終威力が変わるので、
 * ダメージ計算式の分類に合わせて置く
 */
export interface ConditionalPower {
    readonly condition: PowerConditionId
    readonly modifier: number
}

/** 条件を満たすと優先度に bonus を足す。 */
export interface ConditionalPriority {
    readonly condition: PowerConditionId
    readonly bonus: number
}

/** どちら側のどの能力値を使うか。 */
export interface CombatStatRef {
    readonly side: CombatSide
    readonly key: CombatStatKey
}

export interface ChangedRank extends CombatStatRef {
    /** 変わる段階数。正が上昇、負が低下。 */
    readonly stages: number
}

export interface Move {
    readonly name: { readonly ja: string; readonly en: string }
    readonly type: MoveTypeId
    readonly category: MoveCategory
    readonly power: Power
    /** 命中率。省略時は命中判定をしない技。ダメージ計算では参照しない */
    readonly accuracy?: number
    /** 優先度。省略時は 0 */
    readonly priority?: number
    /** 条件を満たすと優先度が上がる */
    readonly conditionalPriority?: ConditionalPriority
    readonly fixedDamage?: FixedDamageId
    /** こうげきに使う能力値。省略時は技分類どおり（物理はこうげき・特殊はとくこう） */
    readonly attackStat?: CombatStatRef
    /** ぼうぎょに使う能力値。省略時は技分類どおり（物理はぼうぎょ・特殊はとくぼう） */
    readonly defenseStat?: CombatStatKey
    /** 力をためるときに 1 段階上がる自分の能力。上がったランクでダメージを計算する */
    readonly chargeRaisedStat?: CombatStatKey
    /**
     * 当てると必ずランクが変わる能力。確率や条件で変わる能力、素早さ、命中率は含めない。
     * 力をためるときに上がる能力は、当てる前に変わるので chargeRaisedStat で持つ
     */
    readonly changedRanks?: readonly ChangedRank[]
    readonly flags?: readonly MoveFlag[]
    /**
     * 対象範囲。省略時は相手 1 体だけに当たる技として扱う。
     * all-adjacent は使ったポケモンを含まず、all-pokemon は使ったポケモンを含む
     */
    readonly range?: MoveRange
    /** 急所ランクの加算段階。3 以上で確定急所になる */
    readonly criticalStage?: number
    /**
     * 連続技の回数の範囲。省略時は 1 回だけ当たる技として扱う。
     * default は回数を指定しないときの回数で、無ければ min を使う
     */
    readonly hits?: {
        readonly min: number
        readonly max: number
        readonly default?: number
    }
    /** ダブルで相手が 2 匹いると、発を 1 匹に 1 発ずつ分けて当てる */
    readonly splitsHitsAmongFoes?: boolean
    /** 連続技で 1 回ごとに加算される威力。1 回目は power そのもの */
    readonly powerIncrement?: Power
    readonly statusPower?: StatusPower
    /** 基礎威力を計算する式。技データの威力を使うかは式ごとに決まり、使わない式の技は power を 0 にする */
    readonly powerFormula?: PowerFormulaId
    /** 発数と発ごとの威力を決める式。持つ技は power・powerFormula・conditionalPower を使わない */
    readonly hitPowerFormula?: HitPowerFormulaId
    /** 条件を満たすと技威力そのものが変わる */
    readonly conditionalPower?: ConditionalPower
    /** 条件を満たすと【1】威力補正が掛かる */
    readonly conditionalPowerModifier?: ConditionalPower
    readonly ignoresBurn?: boolean
    /** 相手の壁を解除してから当たるため、リフレクターやひかりのかべの軽減を受けない */
    readonly ignoresScreens?: boolean
    /** 急所と違い、相手の下がったランクも無視する */
    readonly ignoresDefenseRank?: boolean
    /** まもるの効果を受けない攻撃技。特性による貫通と違い、1/4 の補正は掛けない。ダメージの無い変化技には付けない */
    readonly ignoresProtect?: boolean
    /** おやこあいの 2 発目が乗らない。 */
    readonly ignoresParentalBond?: boolean
    /**
     * ちからずくの対象。追加効果の有無そのものではなく、ちからずくの裁定を表す。
     * 当てたときの自分の能力上昇は含める。力をためるときの能力上昇、反動、
     * 自分の能力低下、バインド、着地、強制交代、とらわれは含めない
     */
    readonly sheerForceEligible?: boolean
    /** 必中の効果は持たない。命中率が未実装のため、ちいさくなる状態への威力2倍だけを表す */
    readonly hitsMinimized?: boolean
    /** 使用者のすがたで変わるタイプ。該当が無ければ type のまま */
    readonly typeByPokemon?: Readonly<Partial<Record<PokemonId, TypeId>>>
    /** 天候でタイプが変わる。 */
    readonly changesTypeByWeather?: boolean
    /** フィールドでタイプが変わる。使用者が地面にいるときだけ変わる */
    readonly changesTypeByTerrain?: boolean
    /** 使用者がサイコフィールドに接地しているとき、相手全体に当たる */
    readonly hitsAllFoesOnPsychicTerrain?: boolean
    /** 条件を満たさないと失敗する。成否だけを決め、威力には効かない */
    readonly failsUnless?: PowerConditionId
    /**
     * 続けて使うと、1 回目を使ったことが原因で 2 回目が必ず失敗する。間を空ければ成功する技と、使ったポケモンがひんしになる技には付けない。
     * failsUnless から導かないのは、ポルターガイストのように条件を持っていても続けて使える技があるため
     */
    readonly failsWhenRepeated?: boolean
    /** 当てると必ず無くなる、この技自身のダメージを変える状態。壁のように、当てる前に無くなる状態は含めない */
    readonly removesOnHit?: RemovedOnHitId
    /**
     * changedRanks と removesOnHit の変化が起きるタイミング。どちらかを持つ技には必ず書く。
     * 技のデータは JSON を型変換して読み込むので、書き忘れても型チェックでは見つからない
     */
    readonly stateChangeTiming?: StateChangeTiming
    /**
     * 当てると追加効果で必ず相手がなる状態異常。タイプや特性で防がれることは含めない。
     * しっとのほのおのように、確率や相手の行動で決まる状態異常は含めない
     */
    readonly inflictedStatus?: InflictedStatus
    /**
     * 物理技として計算した値が特殊技として計算した値より大きければ、物理技として相手に接触する。
     * 実機では 2 つの値が等しいと分類がランダムに決まるが、計算を 1 通りに決めるため category のままにする
     */
    readonly usesStrongerCategory?: boolean
    /** 相性判定でのみ追加参照するタイプ。タイプ一致・天候補正には効かない */
    readonly extraMatchupTypes?: readonly TypeId[]
    readonly matchupOverrides?: Readonly<Partial<Record<TypeId, number>>>
    /** どのポケモンも習得せずに使える。習得技には載らない */
    readonly usableWithoutLearning?: boolean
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

export const hasChanceToDoublePower = (move: Move): boolean =>
    move.conditionalPowerModifier?.condition === "power-doubled"

/**
 * 技固有の相性上書き・追加タイプを反映し、防御側の単一タイプへの倍率を取得する。
 * @returns 通常は技タイプの倍率。複数の相性を持つ技では各倍率を乗算した値。
 */
export const getMoveMatchup = (move: Move, defenderTypeId: TypeId) => {
    const override = move.matchupOverrides?.[defenderTypeId]
    if (override !== undefined) return override

    const matchupTypes = move.extraMatchupTypes ?? []
    return (
        move.type === TYPELESS ? matchupTypes : [move.type, ...matchupTypes]
    ).reduce((acc, typeId) => acc * getTypeMatchup(typeId, defenderTypeId), 1.0)
}

/** 技分類どおりに こうげき を使う既定値。 */
const PHYSICAL_ATTACK_STAT: CombatStatRef = { side: "attacker", key: "a" }
/** 技分類どおりに とくこう を使う既定値。 */
const SPECIAL_ATTACK_STAT: CombatStatRef = { side: "attacker", key: "c" }

/**
 * 技が こうげき に使う能力値を取得する。
 * @throws 未知の側か能力値が宣言されている場合。
 */
export const getAttackStatRef = (move: Move): CombatStatRef => {
    const ref = move.attackStat
    if (ref === undefined)
        return move.category === "physical"
            ? PHYSICAL_ATTACK_STAT
            : SPECIAL_ATTACK_STAT
    if (!COMBAT_SIDES.includes(ref.side) || !COMBAT_STAT_KEYS.includes(ref.key))
        throw new Error(`Invalid attackStat: ${ref.side}.${ref.key}`)
    return ref
}

/**
 * 技が ぼうぎょ に使う能力値を取得する。
 * @throws 未知の能力値が宣言されている場合。
 */
export const getDefenseStatKey = (move: Move): CombatStatKey => {
    const key = move.defenseStat
    if (key === undefined) return move.category === "physical" ? "b" : "d"
    if (!COMBAT_STAT_KEYS.includes(key))
        throw new Error(`Invalid defenseStat: ${key}`)
    return key
}

// target-remaining-hp を入れないのは、一撃必殺が当たれば残り HP をすべて減らし、
// 1 回目のダメージが続くものとして数えても確定数がずれないため
const REMAINING_HP_FIXED_DAMAGE_IDS: readonly FixedDamageId[] = [
    "half-remaining-hp",
    "hp-difference",
]
const TARGET_REMAINING_HP_POWER_FORMULA_IDS: readonly PowerFormulaId[] = [
    "target-remaining-hp-ratio",
    "target-remaining-hp-ratio-120",
]

/**
 * ja: 使うたびにダメージが変わるのに、確定数では 1 回目のダメージが続くものとして数える技かを返します。技だけで決め、特性や持ち物で変化が起きない場合も true になります。
 * en: Tells whether KO counts repeat the first use's damage although the move's damage changes with each use. Decided by the move alone, so it stays true when an ability or item prevents the change.
 */
export const assumesRepeatedFirstUseDamage = (move: Move): boolean => {
    if (
        move.fixedDamage !== undefined &&
        REMAINING_HP_FIXED_DAMAGE_IDS.includes(move.fixedDamage)
    )
        return true
    if (
        move.powerFormula !== undefined &&
        TARGET_REMAINING_HP_POWER_FORMULA_IDS.includes(move.powerFormula)
    )
        return true
    const attackStat = getAttackStatRef(move)
    const defenseStatKey = getDefenseStatKey(move)
    return (move.changedRanks ?? []).some(
        ({ side, key }) =>
            (side === attackStat.side && key === attackStat.key) ||
            (side === "defender" && key === defenseStatKey),
    )
}

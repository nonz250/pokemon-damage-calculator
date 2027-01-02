import abilitiesJson from "@/data/abilities.json"
import type {
    DefensiveContext,
    Ranks,
    ResolvedCombatContext,
    TypeMatchupContext,
} from "@/domain/combat-context"
import { FIRST_HIT_INDEX } from "@/domain/foundation"
import { isGendered } from "@/domain/gender"
import {
    type FixedDamageId,
    getDefenseStatKey,
    type InflictedStatus,
    type Move,
    type MoveCategory,
    type MoveFlag,
    type Power,
} from "@/domain/move"
import type { PokemonId, WeightHg } from "@/domain/pokemon"
import type { StatusCondition } from "@/domain/status-condition"
import {
    GRASSY_TERRAIN_ID,
    getTerrainTypeId,
    type TerrainId,
} from "@/domain/terrain"
import type { FirstInPriorityChance } from "@/domain/turn-order"
import {
    type MoveTypeId,
    NO_EFFECT,
    TYPELESS,
    type TypeId,
} from "@/domain/type"
import type { WeatherId } from "@/domain/weather"

export type AbilityId = keyof typeof abilitiesJson

export const isAbilityId = (value: string): value is AbilityId =>
    Object.hasOwn(abilitiesJson, value)

/** 特性ルールが受け取る、検証と既定値の補完を済ませた戦闘状態。 */
export type AbilityContext = ResolvedCombatContext

/** 発ごとの技威力と場の状態を表す、技威力補正フック専用の入力。 */
export interface PowerModifierInput {
    /** その回の条件を反映した、補正適用前の技威力。 */
    readonly power: Power
}

type ModifierHook = (ctx: AbilityContext) => number
type PowerModifierHook = (
    ctx: AbilityContext,
    input: PowerModifierInput,
) => number
type DamageModifierHook = (
    ctx: AbilityContext,
    typeEffectiveness: number,
) => number
type DefenderModifierHook = (ctx: DefensiveContext) => number
type DefenderPowerModifierHook = (
    ctx: DefensiveContext,
    input: PowerModifierInput,
) => number
/** hitIndex は 1 回の技の中で何発目か。0 が 1 発目で、連続技やおやこあいの 2 発目以降で増える。 */
type DefenderDamageModifierHook = (
    ctx: DefensiveContext,
    typeEffectiveness: number,
    hitIndex: number,
) => number
type ValueHook = (ctx: AbilityContext) => number
type MatchupHook = (ctx: TypeMatchupContext) => number
type StageHook = (ctx: AbilityContext) => number
type FirstInPriorityChanceHook = (
    ctx: AbilityContext,
) => FirstInPriorityChance | undefined
/** 戦闘状態から真偽を返すフック。何を判定するかはプロパティ名が示す */
type PredicateHook = (ctx: AbilityContext) => boolean
type ImmuneHook = (ctx: DefensiveContext) => boolean
type IgnoresAbilitiesHook = () => boolean
/**
 * 撃破判定で本体が最初に受ける 1 発だけに掛かる、防御側の生存効果。
 * ダメージ補正の倍率では「ダメージの代わりに HP を消費する」を表せないので別に持つ
 */
export interface Survival {
    /** 本体が最初に受ける 1 発のダメージの上限。 */
    readonly damageCap: number
    /** 生存と引き換えに減る HP。撃破判定ではその 1 発のダメージとして数える */
    readonly hpCost: number
}
type SurvivalHook = (ctx: AbilityContext) => Survival | undefined
interface MoveTypeChange {
    typeId: TypeId
}
type MoveTypeHook = (move: Move) => MoveTypeChange | undefined
type RemovesContactHook = () => boolean
type RemovesAddedEffectsHook = () => boolean
type WeatherHook = () => WeatherId
/**
 * 攻撃側のタイプを差し替える段で とくせい が読む状態。「登場ごとに 1 回」はフック全体の
 * 性質ではなくリベロ・へんげんじざい固有のルールなので、判定はとくせい側に置く
 */
export interface AttackerTypesInput {
    readonly move: Move
    /** 差し替える前の攻撃側のタイプ */
    readonly types: readonly TypeId[]
    /** この登場でリベロ・へんげんじざいが発動済み。他のとくせいのタイプ変更は止めない */
    readonly liberoOrProteanUsed: boolean
}
type AttackerTypesHook = (
    input: AttackerTypesInput,
) => readonly TypeId[] | undefined
type WeightHook = (weightHg: WeightHg) => WeightHg
type FieldPowerModifierHook = (move: Move) => number
type TerrainTypesHook = (terrainId: TerrainId) => readonly TypeId[] | undefined
type WeatherForms = Partial<
    Record<PokemonId, Partial<Record<WeatherId, PokemonId>>>
>
type AlternateForms = Partial<Record<PokemonId, PokemonId>>
type WeatherHpChangeHook = (weatherId: WeatherId, maxHp: number) => number
type StatusHpChangeHook = (
    status: StatusCondition,
    maxHp: number,
) => number | undefined
type ContactHpChangeHook = (contactorMaxHp: number) => number
type BerryHpRecoveryHook = (maxHp: number) => number
export interface StatusPreventionInput {
    /** ノーてんきの打ち消しを反映した場の天候。 */
    readonly fieldWeatherId: WeatherId | undefined
}
type StatusPreventionHook = (
    status: InflictedStatus,
    input: StatusPreventionInput,
) => boolean
/** 接触した攻撃側のとくせいの変え方。overwrite は持ち主と同じとくせいにし、swap は持ち主と入れ替える */
export type ContactAbilityChange = "overwrite" | "swap"
type HitRankChangeHook = (category: MoveCategory) => number

/** 素早さの解決段階で とくせい が読む、場とポケモンの状態。 */
export interface SpeedModifierInput {
    readonly weatherId: WeatherId | undefined
    readonly terrainId: TerrainId | undefined
    readonly status: StatusCondition | undefined
    /** 持っていた道具が無くなっている状態。 */
    readonly consumedItem: boolean
    /** スロースタートの半減が解除された状態。 */
    readonly slowStartEnded: boolean
}
type SpeedModifierHook = (input: SpeedModifierInput) => number

interface AttackerHooks {
    weatherOverride?: WeatherHook
    moveType?: MoveTypeHook
    removesContact?: RemovesContactHook
    /** 追加効果のある技から追加効果を無くす。いのちのたまの反動も追加効果に数える */
    removesAddedEffects?: RemovesAddedEffectsHook
    types?: AttackerTypesHook
    powerModifier?: PowerModifierHook
    attackModifier?: ModifierHook
    /** 【4】最終攻撃の独立ステップ。ランク補正後のこうげきに掛けて切り捨てる。 */
    attackFloorModifier?: ModifierHook
    stabValue?: ValueHook
    damageModifier?: DamageModifierHook
    typeMatchup?: MatchupHook
    criticalStage?: StageHook
    /** 技の優先度に足す値。 */
    priorityBonus?: StageHook
    /** 同じ優先度の中で最初に行動する確率。発動しない技なら undefined */
    firstInPriorityChance?: FirstInPriorityChanceHook
    /** 同じ優先度の中で最後に行動する。 */
    movesLastInPriority?: PredicateHook
    guaranteesCritical?: PredicateHook
    forcesMaxHits?: PredicateHook
    ignoresScreens?: PredicateHook
    ignoresSubstitute?: PredicateHook
    piercesProtect?: PredicateHook
    ignoresBurn?: PredicateHook
    /**
     * 防御側のとくせいを無視して技を出す。天候や場の威力補正のように場全体に効くとくせいは、
     * 防御側のフックではなく素のとくせいを読む段階に置くことで無視の対象から外す
     */
    ignoresAbilities?: IgnoresAbilitiesHook
}

/**
 * 防御側のとくせいのフック。かたやぶりの技からは 1 つも見えないので、アクセサには
 * `ctx.effectiveDefenderAbilityId` を渡す（`defender.abilityId` ではない）
 */
interface DefenderHooks {
    powerModifier?: DefenderPowerModifierHook
    /** 攻撃側の こうげき / とくこう に掛かる。防御側の特性が相手の攻撃を下げる場合に使う */
    attackModifier?: DefenderModifierHook
    defenseModifier?: ModifierHook
    damageModifier?: DefenderDamageModifierHook
    /** typeMatchup と並び、最終的な相性そのものを決めるフック。 */
    immune?: ImmuneHook
    blocksCritical?: PredicateHook
    survival?: SurvivalHook
    /** HP が満タンのときに受ける技では倒れず HP が 1 残る。満タンかは撃破判定が発ごとに見る */
    survivesAtFullHp?: PredicateHook
    /** immune に書かないのは、優先度の計算がこのファイルを import していて循環参照になるため */
    blocksPriorityMoves?: boolean
}

interface AbilityHooks {
    attacker?: AttackerHooks
    defender?: DefenderHooks
    /**
     * 地面にいない扱いになる。攻守どちらの側でも成り立つ性質なのでフックにしない。
     * じめん技が当たらないのは接地していない結果なので、defender.immune には書かず接地判定に任せる
     */
    ungrounded?: boolean
    /** 戦闘中のおもさを書き換える。攻守のどちらで持っても同じに効くので側のフックに分けない */
    weightHg?: WeightHook
    /**
     * 素早さに掛ける倍率。攻守のどちらで持っても同じに効くので側のフックに分けない。
     * 技を使う場面に限らないので、他のフックと違い戦闘状態ではなく専用の入力を受け取る。
     * 技が出る前に決まっている素早さなのでかたやぶりで無視されず、防御側でも素のとくせいを読む
     */
    speedModifier?: SpeedModifierHook
    /** まひの素早さ半減を無視する。speedModifier と同じくかたやぶりで無視されない */
    ignoresParalysis?: boolean
    /** 場の天気の効果を無くす。攻守のどちらで持っても場全体に効くので側のフックに分けない */
    negatesWeather?: boolean
    /**
     * 相手が担う役割の能力ランクを無視する。攻撃側なら防御に使う能力値、防御側なら攻撃に使う能力値。
     * 役割で決まるので、イカサマのように相手のこうげきを使う技では自分のランクも無視される
     */
    ignoresOpponentRanks?: boolean
    /** 自分のもちものの効果を無くす。メガシンカは戦闘状態より前に解決するので効かない */
    negatesItem?: boolean
    /** 自分が発動させたきのみの効果を 2 倍にする。増やし方はきのみ側が決める */
    doublesBerryEffect?: boolean
    /**
     * 爆発する技を失敗させる。攻守のどちらが持っても効くので側のフックに分けない。
     * ノーてんきと違いかたやぶりで消えるので、防御側は実効とくせいを読む
     */
    blocksExplosiveMoves?: boolean
    /**
     * 技の効果でもちものを失わない。自分で食べるきのみは無くなる。
     * かたやぶりで消えるのに DefenderHooks に置かないのは、受けるタイプの倍率に関わる特性とみなされ、倍率の計算が遅くなるため。
     * 防御側は実効とくせいを読む
     */
    preventsItemRemoval?: boolean
    /** 相手のきのみを発動させない。効くのは相手側だけなので、どちらのとくせいを渡すかは読む側が決める */
    negatesOpponentBerries?: boolean
    /** 場の全員の技に掛かる【1】威力補正。攻守のどちらで持っても場全体に効くので側のフックに分けない */
    fieldPowerModifier?: FieldPowerModifierHook
    /** フィールドで変わる戦闘中のタイプ。攻守のどちらで持っても同じに効くので側のフックに分けない */
    terrainTypes?: TerrainTypesHook
    /**
     * 場の天候で変わる姿の ID。攻守のどちらで持っても同じに変わるので側のフックに分けない。
     * タイプは辞書の姿と二重に持たないよう、ここには書かない
     */
    weatherForms?: WeatherForms
    /** 攻撃技を使う前に、持ち主が攻撃するときの姿に変わる。姿の ID は種族のデータが持つ */
    changesFormOnAttack?: boolean
    alternateForms?: AlternateForms
    /**
     * 能力ランクの変化の向きを逆にする。入力のランクは変化したあとの値なので、逆にするのは計算の中で起こす変化（シードの発動）だけ。
     * シードの発動は技より前に済んでいるので、かたやぶりで無視されず防御側でも素のとくせいを読む
     */
    invertsRankChanges?: boolean
    /**
     * 技を受けた発ごとに変わる、持ち主のぼうぎょの段階数。正が上昇、負が低下。
     * かたやぶりで消えない扱いなので、DefenderHooks に置かず、防御側でも素のとくせいを読む
     */
    defenseRankChangeOnHit?: HitRankChangeHook
    /** defenseRankChangeOnHit の段階数を、みがわりが受けた発では変えず、本体が受けた発でだけ変える。 */
    changesDefenseRankOnlyOnBodyHit?: boolean
    /** 本体が技を受けた発で、攻撃側をやけどにする。かたやぶりで消えない扱いなので、DefenderHooks に置かない */
    burnsAttackerOnBodyHit?: boolean
    /**
     * 本体が接触する技を受けた発で、攻撃側のとくせいを変える。かたやぶりで消えない扱いなので、DefenderHooks に置かない。
     * ばけのかわのように変わらないとくせいを区別しないのは、どれも攻撃側で持つときの補正が無く、変えてもダメージが同じになるため
     */
    contactAbilityChange?: ContactAbilityChange
    /** 本体が技を受けた発で変わる、場の天候。かたやぶりで消えない扱いなので、DefenderHooks に置かない */
    weatherAfterBodyHit?: WeatherId
    /** 本体が技を受けた発で変わる、場のフィールド。かたやぶりで消えない扱いなので、DefenderHooks に置かない */
    terrainAfterBodyHit?: TerrainId
    /** 技の最後の攻撃を本体が受けたあとに、持ち主のタイプを技のタイプ 1 つに変える。かたやぶりで消えない扱いなので、DefenderHooks に置かない */
    changesToMoveTypeAfterUse?: boolean
    /** 本体が接触する技を受けた発で変わる、攻撃側の素早さの段階数。かたやぶりで消えない扱いなので、DefenderHooks に置かない */
    attackerSpeedRankChangeOnContact?: number
    /** 持ち主がこの特性を得た時点で変わる、相手のこうげきの段階数。登場したときの変化は入力のランクに含まれるので、技の途中で特性が移ったときにだけ使う */
    opponentAttackRankChangeOnGain?: number
    /** 相手に能力を下げられるたびに変わる、持ち主のこうげきの段階数。 */
    attackRankChangeOnLowered?: number
    /** 相手の技で下がらない、持ち主の能力。かたやぶりで消えるのに DefenderHooks に置かない理由は preventsItemRemoval と同じ。防御側は実効とくせいを読む */
    ranksNotLoweredByMoves?: readonly (keyof Ranks)[]
    /** 持ち主が状態異常になるのを防ぐ。相手の技だけでなく、とくせいによる状態異常も防ぐので側のフックに分けない */
    preventsStatus?: StatusPreventionHook
    /** 相手の技の追加効果を受けない。かたやぶりで消えるのに DefenderHooks に置かない理由は preventsItemRemoval と同じ。防御側は実効とくせいを読む */
    blocksAddedEffects?: boolean
    /** 技以外のダメージを受けない。回復は受ける。持ち主自身の HP に効くので側のフックに分けない */
    blocksIndirectDamage?: boolean
    /** すなあらしのダメージを受けない。 */
    ignoresSandstorm?: boolean
    /** 場の天候による、ターン終わりの持ち主の HP の増減。正が回復 */
    weatherHpChange?: WeatherHpChangeHook
    /** 状態異常による、ターン終わりの持ち主の HP の増減を置き換える。置き換えなければ undefined */
    statusHpChange?: StatusHpChangeHook
    /** ターン終わりのダメージより先に、持ち主の状態異常が治る場の天候。 */
    statusCuringWeatherId?: WeatherId
    /** 持ち主に接触した相手の HP の増減。相手の最大 HP から決まる */
    contactHpChange?: ContactHpChangeHook
    /** 持ち主がきのみを食べたときに、きのみの効果に加えて回復する HP。持ち主の最大 HP から決まる。持ち主自身の HP に効くので側のフックに分けない */
    berryHpRecovery?: BerryHpRecoveryHook
}

// 倍率に関わる項目だけを判定の関数で直接調べないのは、項目を足したときに、倍率に関わるかの決め忘れを型エラーで見つけるため
const AFFECTS_DEFENSIVE_TYPE_MULTIPLIER = {
    attacker: false,
    defender: true,
    ungrounded: true,
    weightHg: false,
    speedModifier: false,
    ignoresParalysis: false,
    negatesWeather: false,
    ignoresOpponentRanks: false,
    negatesItem: false,
    doublesBerryEffect: false,
    blocksExplosiveMoves: false,
    preventsItemRemoval: false,
    negatesOpponentBerries: false,
    fieldPowerModifier: true,
    terrainTypes: false,
    weatherForms: false,
    changesFormOnAttack: false,
    alternateForms: false,
    invertsRankChanges: false,
    defenseRankChangeOnHit: false,
    changesDefenseRankOnlyOnBodyHit: false,
    burnsAttackerOnBodyHit: false,
    contactAbilityChange: false,
    weatherAfterBodyHit: false,
    terrainAfterBodyHit: false,
    changesToMoveTypeAfterUse: false,
    attackerSpeedRankChangeOnContact: false,
    opponentAttackRankChangeOnGain: false,
    attackRankChangeOnLowered: false,
    ranksNotLoweredByMoves: false,
    preventsStatus: false,
    blocksAddedEffects: false,
    blocksIndirectDamage: false,
    ignoresSandstorm: false,
    weatherHpChange: false,
    statusHpChange: false,
    statusCuringWeatherId: false,
    contactHpChange: false,
    berryHpRecovery: false,
} satisfies Record<keyof AbilityHooks, boolean>

const DEFENSIVE_TYPE_MULTIPLIER_HOOK_KEYS = (
    Object.keys(AFFECTS_DEFENSIVE_TYPE_MULTIPLIER) as (keyof AbilityHooks)[]
).filter((key) => AFFECTS_DEFENSIVE_TYPE_MULTIPLIER[key])

// ダメージ計算式の【7】ダメージ補正の表の値。同値が別のステップの補正にもあるが、掛かるステップが違うので分けて持つ
const DAMAGE_MODIFIER_THREE_QUARTERS = 3072 / 4096
const DAMAGE_MODIFIER_HALF = 2048 / 4096
const DAMAGE_MODIFIER_2X = 8192 / 4096
/** かんそうはだがほのお技に掛ける威力補正。 */
const DRY_SKIN_FIRE_MODIFIER = 1.25
/** きもったまがゴーストへの無効を無視できる技タイプ。 */
const SCRAPPY_MOVE_TYPES: MoveTypeId[] = ["Normal", "Fighting"]
const POISONED_STATUSES: StatusCondition[] = ["poison", "badly-poisoned"]
/** 強運が急所ランクに加える補正値。 */
const SUPER_LUCK_CRITICAL_STAGE = 1
/** いたずらごころが変化技の優先度に足す値。 */
const PRANKSTER_PRIORITY_BONUS = 1
/** はやてのつばさが HP が満タンのときにひこうタイプの技の優先度に足す値。 */
const GALE_WINGS_PRIORITY_BONUS = 1
/** クイックドロウが攻撃技で同じ優先度の中で最初に行動する確率。30% */
const QUICK_DRAW_CHANCE: FirstInPriorityChance = { activations: 3, outOf: 10 }
/** ピンチ特性の発動条件となる HP の分母（1/3）。 */
const PINCH_HP_DENOMINATOR = 3
/** くだけるよろいが物理技を受けた発ごとに変えるぼうぎょの段階数。 */
const WEAK_ARMOR_DEFENSE_RANK_CHANGE = -1
/** じきゅうりょくが技を受けた発ごとに変えるぼうぎょの段階数。 */
const STAMINA_DEFENSE_RANK_CHANGE = 1
export const NO_RANK_CHANGE = 0
const GOOEY_SPEED_RANK_CHANGE = -1
const INTIMIDATE_ATTACK_RANK_CHANGE = -1
const DEFIANT_ATTACK_RANK_CHANGE = 2
/** ヘビーメタルがおもさに掛ける倍率。 */
const HEAVY_METAL_WEIGHT_MULTIPLIER = 2
/** ライトメタルがおもさを割る数。 */
const LIGHT_METAL_WEIGHT_DIVISOR = 2
/** 素早さに掛ける倍率。ダメージ式の補正表と掛かる段階が違うので分けて持つ */
const SPEED_MODIFIER_2X = 8192 / 4096
const SPEED_MODIFIER_1_5X = 6144 / 4096
const SPEED_MODIFIER_HALF = 2048 / 4096
/** 戦闘中のおもさの最小値（0.1kg）。 */
const MINIMUM_WEIGHT_HG: WeightHg = 1
/** 一撃必殺技が持つ固定ダメージ種別。ちきゅうなげのような他の固定ダメージ技は無効にならない */
export const ONE_HIT_KNOCK_OUT_FIXED_DAMAGE: FixedDamageId =
    "target-remaining-hp"
/** ばけのかわが、本体が最初に受ける 1 発に通すダメージ。 */
const DISGUISE_DAMAGE_CAP = 0
/** ばけのかわが消費する最大 HP の分母。 */
const DISGUISE_HP_COST_DENOMINATOR = 8
/** あめうけざら・アイスボディがターン終わりに回復する最大 HP の割合の分母。 */
const WEATHER_HEAL_DENOMINATOR = 16
/** かんそうはだがあめで回復し、にほんばれで削られる最大 HP の割合の分母。 */
const DRY_SKIN_WEATHER_DENOMINATOR = 8
/** サンパワーがにほんばれで削る最大 HP の割合の分母。 */
const SOLAR_POWER_DENOMINATOR = 8
/** ポイズンヒールがどく・もうどくで回復する最大 HP の割合の分母。 */
const POISON_HEAL_DENOMINATOR = 8
/** たいねつの持ち主がやけどで削られる最大 HP の割合の分母。やけどの 1/16 の半分 */
const HEATPROOF_BURN_DENOMINATOR = 32
/** さめはだが接触した相手を削る最大 HP の割合の分母。 */
const ROUGH_SKIN_DENOMINATOR = 8
/** ほおぶくろがきのみを食べたときに回復する最大 HP の割合の分母。 */
const CHEEK_POUCH_HEAL_DENOMINATOR = 3

// ダメージ計算式の【1】威力補正の表の値。4096 を掛けて整数になる倍率だけが小数とちょうど一致する
const POWER_MODIFIER_1_5X = 6144 / 4096
const POWER_MODIFIER_1_4X = 5734 / 4096
const POWER_MODIFIER_1_3X = 5325 / 4096
const POWER_MODIFIER_1_33X = 5448 / 4096
const POWER_MODIFIER_1_25X = 5120 / 4096
const POWER_MODIFIER_1_2X = 4915 / 4096
const POWER_MODIFIER_1_1X = 4506 / 4096
const POWER_MODIFIER_0_75X = 3072 / 4096
const TECHNICIAN_MAX_POWER = 60
const SAND_FORCE_MOVE_TYPES: MoveTypeId[] = ["Rock", "Ground", "Steel"]
const POWER_MODIFIER_2X = 8192 / 4096
/** そうだいしょうの威力補正。ひんしになった味方の数で引く */
const SUPREME_OVERLORD_POWER_MODIFIERS = [
    1.0,
    POWER_MODIFIER_1_1X,
    POWER_MODIFIER_1_2X,
    POWER_MODIFIER_1_3X,
    POWER_MODIFIER_1_4X,
    POWER_MODIFIER_1_5X,
]
/** そうだいしょうが数えるひんしの味方の上限。これを超えても威力は上がらない */
const SUPREME_OVERLORD_MAX_FAINTED_ALLIES =
    SUPREME_OVERLORD_POWER_MODIFIERS.length - 1

// ダメージ計算式の【3】攻撃補正の表の値。同じ分数が【1】威力補正にもあるが、掛かるステップが違うので分けて持つ
const ATTACK_MODIFIER_1_5X = 6144 / 4096
const ATTACK_MODIFIER_1_3X = 5325 / 4096
const ATTACK_MODIFIER_2X = 8192 / 4096
const ATTACK_MODIFIER_HALF = 2048 / 4096
const THICK_FAT_MOVE_TYPES: MoveTypeId[] = ["Fire", "Ice"]
/** 【4】最終攻撃の表の値。【3】と同値でも、掛けるステップと丸めが異なる。 */
const ATTACK_FLOOR_MODIFIER_1_5X = 6144 / 4096
// ダメージ計算式の【5】防御補正の表の値。同値が【3】攻撃補正にもあるが、掛かるステップが違うので分けて持つ
const DEFENSE_MODIFIER_1_5X = 6144 / 4096
const DEFENSE_MODIFIER_2X = 8192 / 4096

/** 指定タイプのピンチ特性（もうか・しんりょく・げきりゅう・むしのしらせ）のフックを生成する。 */
const pinchAbilityHooks = (moveType: TypeId): AbilityHooks => ({
    attacker: {
        // 情報源の表記は「威力 1.5 倍」だが、計算式では【3】攻撃補正に乗る
        attackModifier: ({ move, attacker }) => {
            if (move.type !== moveType) return 1.0
            const maxHp = attacker.realStats.h
            return attacker.currentHp * PINCH_HP_DENOMINATOR <= maxHp
                ? ATTACK_MODIFIER_1_5X
                : 1.0
        },
    },
})

/** 指定した天候のとき素早さが 2 倍になるとくせいのフックを生成する。 */
const weatherSpeedAbilityHooks = (weatherId: WeatherId): AbilityHooks => ({
    speedModifier: (input) =>
        input.weatherId === weatherId ? SPEED_MODIFIER_2X : 1.0,
})

const skinAbilityHooks = (typeId: TypeId): AbilityHooks => ({
    attacker: {
        moveType: (move) => (move.type === "Normal" ? { typeId } : undefined),
        powerModifier: ({ moveTypeChangedByAbility }) =>
            moveTypeChangedByAbility ? POWER_MODIFIER_1_2X : 1.0,
    },
})

const piercesProtectOnContact: PredicateHook = ({ move }) =>
    move.flags?.includes("contact") === true

// 登場するたび 1 回だけなので、発動済みの入力では差し替えない。
// タイプを持たない技で差し替えるとポケモンのタイプに TYPELESS が入るので差し替えない。
// 差し替えてもタイプ一致にはならず、ダメージは変わらない
const becomesMoveType: AttackerTypesHook = ({
    move,
    types,
    liberoOrProteanUsed,
}) => {
    if (liberoOrProteanUsed || move.type === TYPELESS) return undefined
    // 元から技のタイプを持つときまで差し替えをやめると、ひこうタイプが残って接地せず、
    // フィールドの補正が掛からなくなるので、技のタイプを持たないときだけやめる
    if (
        move.failsUnless === "attacker-has-move-type" &&
        !types.includes(move.type)
    )
        return undefined
    return [move.type]
}

// 情報源の表記は「物理技の威力が2倍」だが、計算式では【3】攻撃補正の こうげき に乗る
const doubledPhysicalAttack: ModifierHook = ({ move }) =>
    move.category === "physical" ? ATTACK_MODIFIER_2X : 1.0

const alliedSpecialAttack: ModifierHook = ({
    move,
    attackerHasPlusMinusAlly,
}) =>
    move.category === "special" && attackerHasPlusMinusAlly === true
        ? ATTACK_MODIFIER_1_5X
        : 1.0

const typePowerAbilityHooks = (
    typeId: TypeId,
    modifier: number,
): AbilityHooks => ({
    attacker: {
        powerModifier: ({ move }) => (move.type === typeId ? modifier : 1.0),
    },
})

const flagPowerAbilityHooks = (
    flag: MoveFlag | readonly MoveFlag[],
    modifier: number,
): AbilityHooks => {
    const flags = typeof flag === "string" ? [flag] : flag
    return {
        attacker: {
            powerModifier: ({ move }) =>
                move.flags?.some((id) => flags.includes(id)) === true
                    ? modifier
                    : 1.0,
        },
    }
}

const reducedSuperEffectiveDamage: DefenderDamageModifierHook = (
    _ctx,
    typeEffectiveness,
) => (typeEffectiveness > 1.0 ? DAMAGE_MODIFIER_THREE_QUARTERS : 1.0)

const flagDamageModifier =
    (flag: MoveFlag, modifier: number): DefenderDamageModifierHook =>
    ({ move }) =>
        move.flags?.includes(flag) === true ? modifier : 1.0

const typeAttackModifier =
    (typeId: TypeId, modifier: number): DefenderModifierHook =>
    ({ move }) =>
        move.type === typeId ? modifier : 1.0

const preventsOnly =
    (preventedStatus: InflictedStatus): StatusPreventionHook =>
    (status) =>
        status === preventedStatus

const preventsLoweringAllRanks: AbilityHooks = {
    ranksNotLoweredByMoves: ["a", "b", "c", "d", "s"],
}

const abilityHooks = {
    "Speed-Boost": {},
    Adaptability: {
        attacker: {
            stabValue: () => 2.0,
        },
    },
    "Solid-Rock": {
        defender: {
            damageModifier: reducedSuperEffectiveDamage,
        },
    },
    Levitate: {
        ungrounded: true,
    },
    Eelevate: {
        ungrounded: true,
    },
    "Volt-Absorb": {
        defender: {
            immune: ({ move }) => move.type === "Electric",
        },
    },
    "Water-Absorb": {
        defender: {
            immune: ({ move }) => move.type === "Water",
        },
    },
    "Flash-Fire": {
        defender: {
            immune: ({ move }) => move.type === "Fire",
        },
    },
    "Lightning-Rod": {
        defender: {
            immune: ({ move }) => move.type === "Electric",
        },
    },
    "Storm-Drain": {
        defender: {
            immune: ({ move }) => move.type === "Water",
        },
    },
    "Sap-Sipper": {
        defender: {
            immune: ({ move }) => move.type === "Grass",
        },
    },
    "Dry-Skin": {
        defender: {
            immune: ({ move }) => move.type === "Water",
            powerModifier: ({ move }) =>
                move.type === "Fire" ? DRY_SKIN_FIRE_MODIFIER : 1.0,
        },
        weatherHpChange: (weatherId, maxHp) => {
            if (weatherId === "Rain")
                return Math.floor(maxHp / DRY_SKIN_WEATHER_DENOMINATOR)
            if (weatherId === "Sunny")
                return -Math.floor(maxHp / DRY_SKIN_WEATHER_DENOMINATOR)
            return 0
        },
    },
    Soundproof: {
        defender: {
            immune: ({ move }) => move.flags?.includes("sound") === true,
        },
    },
    Bulletproof: {
        defender: {
            immune: ({ move }) => move.flags?.includes("bullet") === true,
        },
    },
    "Earth-Eater": {
        defender: {
            // じめん技を無効にするが、ふゆうと違い接地判定は変えない
            immune: ({ move }) => move.type === "Ground",
        },
    },
    "Motor-Drive": {
        defender: {
            immune: ({ move }) => move.type === "Electric",
        },
    },
    Scrappy: {
        attacker: {
            typeMatchup: ({ move, matchup }) =>
                matchup === NO_EFFECT && SCRAPPY_MOVE_TYPES.includes(move.type)
                    ? 1.0
                    : matchup,
        },
    },
    "Super-Luck": {
        attacker: {
            criticalStage: () => SUPER_LUCK_CRITICAL_STAGE,
        },
    },
    "Shell-Armor": {
        defender: {
            blocksCritical: () => true,
        },
    },
    "Battle-Armor": {
        defender: {
            blocksCritical: () => true,
        },
    },
    Merciless: {
        attacker: {
            guaranteesCritical: ({ defender }) =>
                defender.status !== undefined &&
                POISONED_STATUSES.includes(defender.status),
        },
    },
    "Skill-Link": {
        attacker: {
            forcesMaxHits: () => true,
        },
    },
    Infiltrator: {
        attacker: {
            ignoresScreens: () => true,
            ignoresSubstitute: () => true,
        },
    },
    Stalwart: {
        attacker: {
            ignoresSubstitute: () => true,
        },
    },
    Multiscale: {
        defender: {
            damageModifier: ({ defender }, _typeEffectiveness, hitIndex) =>
                hitIndex === FIRST_HIT_INDEX &&
                defender.currentHp === defender.realStats.h
                    ? DAMAGE_MODIFIER_HALF
                    : 1.0,
        },
    },
    Sturdy: {
        defender: {
            immune: ({ move }) =>
                move.fixedDamage === ONE_HIT_KNOCK_OUT_FIXED_DAMAGE,
            survivesAtFullHp: () => true,
        },
    },
    Disguise: {
        defender: {
            survival: ({ defender, defenderDisguiseBroken }) =>
                defenderDisguiseBroken === true
                    ? undefined
                    : {
                          damageCap: DISGUISE_DAMAGE_CAP,
                          hpCost: Math.floor(
                              defender.realStats.h /
                                  DISGUISE_HP_COST_DENOMINATOR,
                          ),
                      },
        },
    },
    Blaze: pinchAbilityHooks("Fire"),
    Overgrow: pinchAbilityHooks("Grass"),
    Torrent: pinchAbilityHooks("Water"),
    Swarm: pinchAbilityHooks("Bug"),
    "Unseen-Fist": {
        attacker: {
            piercesProtect: piercesProtectOnContact,
        },
    },
    "Piercing-Drill": {
        attacker: {
            piercesProtect: piercesProtectOnContact,
        },
    },
    "Long-Reach": {
        attacker: {
            removesContact: () => true,
        },
    },
    "Strong-Jaw": flagPowerAbilityHooks("bite", POWER_MODIFIER_1_5X),
    "Mega-Launcher": flagPowerAbilityHooks("pulse", POWER_MODIFIER_1_5X),
    // すてみは反動技に加えて、外したときに自傷する技にも掛かる
    Reckless: flagPowerAbilityHooks(["recoil", "crash"], POWER_MODIFIER_1_2X),
    "Iron-Fist": flagPowerAbilityHooks("punch", POWER_MODIFIER_1_2X),
    "Tough-Claws": flagPowerAbilityHooks("contact", POWER_MODIFIER_1_3X),
    Sharpness: flagPowerAbilityHooks("slicing", POWER_MODIFIER_1_5X),
    "Punk-Rock": {
        ...flagPowerAbilityHooks("sound", POWER_MODIFIER_1_3X),
        defender: {
            damageModifier: flagDamageModifier("sound", DAMAGE_MODIFIER_HALF),
        },
    },
    Technician: {
        attacker: {
            powerModifier: (_ctx, { power }) =>
                power <= TECHNICIAN_MAX_POWER ? POWER_MODIFIER_1_5X : 1.0,
        },
    },
    "Sheer-Force": {
        attacker: {
            powerModifier: ({ move }) =>
                move.sheerForceEligible === true ? POWER_MODIFIER_1_3X : 1.0,
            removesAddedEffects: () => true,
        },
    },
    "Sand-Force": {
        attacker: {
            powerModifier: ({ move, weatherId }) =>
                weatherId === "Sandstorm" &&
                SAND_FORCE_MOVE_TYPES.includes(move.type)
                    ? POWER_MODIFIER_1_3X
                    : 1.0,
        },
        ignoresSandstorm: true,
    },
    "Supreme-Overlord": {
        attacker: {
            powerModifier: ({ attackerFaintedAllies }) =>
                SUPREME_OVERLORD_POWER_MODIFIERS[
                    Math.min(
                        attackerFaintedAllies,
                        SUPREME_OVERLORD_MAX_FAINTED_ALLIES,
                    )
                ] ?? 1.0,
        },
    },
    Rivalry: {
        attacker: {
            powerModifier: ({ attacker, defender }) => {
                if (
                    !isGendered(attacker.gender) ||
                    !isGendered(defender.gender)
                )
                    return 1.0
                return attacker.gender === defender.gender
                    ? POWER_MODIFIER_1_25X
                    : POWER_MODIFIER_0_75X
            },
        },
    },
    Analytic: {
        attacker: {
            powerModifier: ({ attackerMovingLast }) =>
                attackerMovingLast === true ? POWER_MODIFIER_1_3X : 1.0,
        },
    },
    Aerilate: skinAbilityHooks("Flying"),
    Pixilate: skinAbilityHooks("Fairy"),
    Refrigerate: skinAbilityHooks("Ice"),
    Dragonize: skinAbilityHooks("Dragon"),
    "Liquid-Voice": {
        attacker: {
            // スカイスキン系と違い、タイプが変わっても威力補正は乗らない
            moveType: (move) =>
                move.flags?.includes("sound") === true
                    ? { typeId: "Water" }
                    : undefined,
        },
    },
    Libero: { attacker: { types: becomesMoveType } },
    Protean: { attacker: { types: becomesMoveType } },
    Guts: {
        attacker: {
            attackModifier: ({ move, attacker }) =>
                move.category === "physical" && attacker.status !== undefined
                    ? ATTACK_MODIFIER_1_5X
                    : 1.0,
            ignoresBurn: () => true,
        },
    },
    "Huge-Power": { attacker: { attackModifier: doubledPhysicalAttack } },
    "Pure-Power": { attacker: { attackModifier: doubledPhysicalAttack } },
    "Solar-Power": {
        attacker: {
            attackModifier: ({ move, weatherId }) =>
                weatherId === "Sunny" && move.category === "special"
                    ? ATTACK_MODIFIER_1_5X
                    : 1.0,
        },
        weatherHpChange: (weatherId, maxHp) =>
            weatherId === "Sunny"
                ? -Math.floor(maxHp / SOLAR_POWER_DENOMINATOR)
                : 0,
    },
    "Thick-Fat": {
        defender: {
            attackModifier: ({ move }) =>
                THICK_FAT_MOVE_TYPES.includes(move.type)
                    ? ATTACK_MODIFIER_HALF
                    : 1.0,
        },
    },
    Heatproof: {
        defender: {
            attackModifier: typeAttackModifier("Fire", ATTACK_MODIFIER_HALF),
        },
        statusHpChange: (status, maxHp) =>
            status === "burn"
                ? -Math.floor(maxHp / HEATPROOF_BURN_DENOMINATOR)
                : undefined,
    },
    "Purifying-Salt": {
        defender: {
            attackModifier: typeAttackModifier("Ghost", ATTACK_MODIFIER_HALF),
        },
        preventsStatus: () => true,
    },
    "Water-Bubble": {
        attacker: {
            attackModifier: typeAttackModifier("Water", ATTACK_MODIFIER_2X),
        },
        defender: {
            attackModifier: typeAttackModifier("Fire", ATTACK_MODIFIER_HALF),
        },
        preventsStatus: preventsOnly("burn"),
    },
    Plus: { attacker: { attackModifier: alliedSpecialAttack } },
    Minus: { attacker: { attackModifier: alliedSpecialAttack } },
    "Marvel-Scale": {
        defender: {
            defenseModifier: ({ move, defender }) =>
                getDefenseStatKey(move) === "b" && defender.status !== undefined
                    ? DEFENSE_MODIFIER_1_5X
                    : 1.0,
        },
    },
    "Fur-Coat": {
        defender: {
            // 情報源の表記は「物理技のダメージ半減」だが、計算式では【5】防御補正の防御 2 倍に乗る
            defenseModifier: ({ move }) =>
                getDefenseStatKey(move) === "b" ? DEFENSE_MODIFIER_2X : 1.0,
        },
    },
    Filter: {
        defender: {
            damageModifier: reducedSuperEffectiveDamage,
        },
    },
    "Aura-Guard": {
        defender: {
            damageModifier: flagDamageModifier("contact", DAMAGE_MODIFIER_HALF),
        },
    },
    Fluffy: {
        defender: {
            damageModifier: ({ move }) =>
                (move.flags?.includes("contact") === true
                    ? DAMAGE_MODIFIER_HALF
                    : 1.0) * (move.type === "Fire" ? DAMAGE_MODIFIER_2X : 1.0),
        },
    },
    "Mega-Sol": {
        attacker: {
            weatherOverride: () => "Sunny",
        },
    },
    "Steely-Spirit": typePowerAbilityHooks("Steel", POWER_MODIFIER_1_5X),
    Transistor: {
        attacker: {
            attackModifier: typeAttackModifier(
                "Electric",
                ATTACK_MODIFIER_1_3X,
            ),
        },
    },
    "Dragons-Maw": {
        attacker: {
            attackModifier: typeAttackModifier("Dragon", ATTACK_MODIFIER_1_5X),
        },
    },
    "Toxic-Boost": {
        attacker: {
            powerModifier: ({ move, attacker }) =>
                move.category === "physical" &&
                attacker.status !== undefined &&
                POISONED_STATUSES.includes(attacker.status)
                    ? POWER_MODIFIER_2X
                    : 1.0,
        },
    },
    "Fire-Mane": typePowerAbilityHooks("Fire", POWER_MODIFIER_1_5X),
    Hustle: {
        attacker: {
            attackFloorModifier: ({ move }) =>
                move.category === "physical" ? ATTACK_FLOOR_MODIFIER_1_5X : 1.0,
        },
    },
    "Grass-Pelt": {
        defender: {
            // フィールドの威力補正と違い、出典に地面にいる条件はない。
            defenseModifier: ({ move, terrainId }) =>
                getDefenseStatKey(move) === "b" &&
                terrainId === GRASSY_TERRAIN_ID
                    ? DEFENSE_MODIFIER_1_5X
                    : 1.0,
        },
    },
    Stakeout: {
        attacker: {
            // 情報源の表記は「威力 2 倍」だが、計算式では【3】攻撃補正に乗る
            attackModifier: ({ defenderSwitchedIn }) =>
                defenderSwitchedIn ? ATTACK_MODIFIER_2X : 1.0,
        },
    },
    "Heavy-Metal": {
        weightHg: (weightHg) => weightHg * HEAVY_METAL_WEIGHT_MULTIPLIER,
    },
    "Light-Metal": {
        weightHg: (weightHg) =>
            Math.max(
                Math.floor(weightHg / LIGHT_METAL_WEIGHT_DIVISOR),
                MINIMUM_WEIGHT_HG,
            ),
    },
    "Swift-Swim": weatherSpeedAbilityHooks("Rain"),
    "Sand-Rush": {
        ...weatherSpeedAbilityHooks("Sandstorm"),
        ignoresSandstorm: true,
    },
    Chlorophyll: weatherSpeedAbilityHooks("Sunny"),
    "Slush-Rush": weatherSpeedAbilityHooks("Snow"),
    "Surge-Surfer": {
        // フィールドの威力補正と違い、出典に地面にいる条件はない
        speedModifier: ({ terrainId }) =>
            terrainId === "Electric-Terrain" ? SPEED_MODIFIER_2X : 1.0,
    },
    "Quick-Feet": {
        speedModifier: ({ status }) =>
            status === undefined ? 1.0 : SPEED_MODIFIER_1_5X,
        ignoresParalysis: true,
    },
    Unburden: {
        speedModifier: ({ consumedItem }) =>
            consumedItem ? SPEED_MODIFIER_2X : 1.0,
    },
    // ターン数を数えず解除済みかどうかだけを受け取るのは、計算が 1 回の場面しか持たないため
    "Slow-Start": {
        attacker: {
            attackModifier: ({ move, attacker }) =>
                move.category === "physical" && attacker.slowStartEnded !== true
                    ? ATTACK_MODIFIER_HALF
                    : 1.0,
        },
        speedModifier: ({ slowStartEnded }) =>
            slowStartEnded ? 1.0 : SPEED_MODIFIER_HALF,
    },
    "Mold-Breaker": {
        attacker: {
            ignoresAbilities: () => true,
        },
    },
    Unaware: {
        ignoresOpponentRanks: true,
    },
    "Cloud-Nine": {
        negatesWeather: true,
    },
    Klutz: {
        negatesItem: true,
    },
    Ripen: {
        doublesBerryEffect: true,
    },
    Damp: {
        blocksExplosiveMoves: true,
    },
    "Sticky-Hold": {
        preventsItemRemoval: true,
    },
    "Armor-Tail": {
        defender: { blocksPriorityMoves: true },
    },
    "Queenly-Majesty": {
        defender: { blocksPriorityMoves: true },
    },
    Unnerve: {
        negatesOpponentBerries: true,
    },
    "Fairy-Aura": {
        fieldPowerModifier: (move) =>
            move.type === "Fairy" ? POWER_MODIFIER_1_33X : 1.0,
    },
    Mimicry: {
        // フィールドの威力補正と違い、出典に地面にいる条件はない
        terrainTypes: (terrainId) => {
            const typeId = getTerrainTypeId(terrainId)
            return typeId === undefined ? undefined : [typeId]
        },
    },
    Forecast: {
        weatherForms: {
            Castform: {
                Sunny: "Sunny-Castform",
                Rain: "Rainy-Castform",
                Snow: "Snowy-Castform",
            },
        },
    },
    "Stance-Change": {
        changesFormOnAttack: true,
    },
    "Hunger-Switch": {
        alternateForms: {
            Morpeko: "Morpeko-Hangry-Mode",
            "Morpeko-Hangry-Mode": "Morpeko",
        },
    },
    Contrary: {
        invertsRankChanges: true,
    },
    "Weak-Armor": {
        defenseRankChangeOnHit: (category) =>
            category === "physical"
                ? WEAK_ARMOR_DEFENSE_RANK_CHANGE
                : NO_RANK_CHANGE,
    },
    Stamina: {
        defenseRankChangeOnHit: () => STAMINA_DEFENSE_RANK_CHANGE,
        changesDefenseRankOnlyOnBodyHit: true,
    },
    "Spicy-Spray": {
        burnsAttackerOnBodyHit: true,
    },
    Mummy: {
        contactAbilityChange: "overwrite",
    },
    "Wandering-Spirit": {
        contactAbilityChange: "swap",
    },
    "Sand-Spit": {
        weatherAfterBodyHit: "Sandstorm",
    },
    "Seed-Sower": {
        terrainAfterBodyHit: GRASSY_TERRAIN_ID,
    },
    "Color-Change": {
        changesToMoveTypeAfterUse: true,
    },
    Gooey: {
        attackerSpeedRankChangeOnContact: GOOEY_SPEED_RANK_CHANGE,
    },
    Intimidate: {
        opponentAttackRankChangeOnGain: INTIMIDATE_ATTACK_RANK_CHANGE,
    },
    Defiant: {
        attackRankChangeOnLowered: DEFIANT_ATTACK_RANK_CHANGE,
    },
    "Clear-Body": preventsLoweringAllRanks,
    "White-Smoke": preventsLoweringAllRanks,
    "Mirror-Armor": preventsLoweringAllRanks,
    "Shield-Dust": {
        ...preventsLoweringAllRanks,
        blocksAddedEffects: true,
    },
    "Big-Pecks": {
        ranksNotLoweredByMoves: ["b"],
    },
    "Water-Veil": {
        preventsStatus: preventsOnly("burn"),
    },
    "Thermal-Exchange": {
        preventsStatus: preventsOnly("burn"),
    },
    Limber: {
        preventsStatus: preventsOnly("paralysis"),
    },
    Immunity: {
        preventsStatus: preventsOnly("poison"),
    },
    "Leaf-Guard": {
        // 実効天候で見ると、技を使うときだけ晴れとして扱うメガソーラーでも防いでしまう
        preventsStatus: (_status, { fieldWeatherId }) =>
            fieldWeatherId === "Sunny",
    },
    "Magic-Guard": {
        blocksIndirectDamage: true,
    },
    "Sand-Veil": {
        ignoresSandstorm: true,
    },
    Overcoat: {
        ignoresSandstorm: true,
    },
    "Rain-Dish": {
        weatherHpChange: (weatherId, maxHp) =>
            weatherId === "Rain"
                ? Math.floor(maxHp / WEATHER_HEAL_DENOMINATOR)
                : 0,
    },
    "Ice-Body": {
        weatherHpChange: (weatherId, maxHp) =>
            weatherId === "Snow"
                ? Math.floor(maxHp / WEATHER_HEAL_DENOMINATOR)
                : 0,
    },
    "Poison-Heal": {
        statusHpChange: (status, maxHp) =>
            POISONED_STATUSES.includes(status)
                ? Math.floor(maxHp / POISON_HEAL_DENOMINATOR)
                : undefined,
    },
    Hydration: {
        statusCuringWeatherId: "Rain",
    },
    "Rough-Skin": {
        contactHpChange: (contactorMaxHp) =>
            -Math.floor(contactorMaxHp / ROUGH_SKIN_DENOMINATOR),
    },
    "Cheek-Pouch": {
        berryHpRecovery: (maxHp) =>
            Math.floor(maxHp / CHEEK_POUCH_HEAL_DENOMINATOR),
    },
    Prankster: {
        attacker: {
            priorityBonus: ({ move }) =>
                move.category === "status" ? PRANKSTER_PRIORITY_BONUS : 0,
        },
    },
    "Gale-Wings": {
        attacker: {
            // 設置技を受けて場に出る防御側でも、入力の現在の HP（場に出る前の HP）で見る
            priorityBonus: ({ move, attacker }) =>
                move.type === "Flying" &&
                attacker.currentHp === attacker.realStats.h
                    ? GALE_WINGS_PRIORITY_BONUS
                    : 0,
        },
    },
    "Quick-Draw": {
        attacker: {
            firstInPriorityChance: ({ move }) =>
                move.category === "status" ? undefined : QUICK_DRAW_CHANCE,
        },
    },
    Stall: {
        attacker: {
            movesLastInPriority: () => true,
        },
    },
} satisfies Partial<Record<AbilityId, AbilityHooks>>

const getAbilityHooks = (abilityId: AbilityId): AbilityHooks | undefined =>
    isAbilityId(abilityId)
        ? (abilityHooks as Partial<Record<AbilityId, AbilityHooks>>)[abilityId]
        : undefined

interface Ability {
    name: { ja: string; en: string }
}
type Abilities = Record<AbilityId, Ability>

/** 特性 ID に対応する特性データを取得する。 */
export const getAbility = (abilityId: AbilityId): Ability | undefined => {
    const abilities: Abilities = abilitiesJson
    // Object.prototype 由来のキー("constructor" など)をとくせいとして拾わないため
    return isAbilityId(abilityId) ? abilities[abilityId] : undefined
}

/** 指定した特性フックの補正値を取得し、該当しなければ等倍を返す。 */
const callModifier = <Context>(
    abilityId: AbilityId | undefined,
    pick: (hooks: AbilityHooks) => ((ctx: Context) => number) | undefined,
    ctx: Context,
): number => {
    if (abilityId === undefined) return 1.0
    const hooks = getAbilityHooks(abilityId)
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx) ?? 1.0
}

/** 指定した技威力補正フックを呼び、該当しなければ等倍を返す。 */
const callPowerModifier = <Context>(
    abilityId: AbilityId | undefined,
    pick: (
        hooks: AbilityHooks,
    ) => ((ctx: Context, input: PowerModifierInput) => number) | undefined,
    ctx: Context,
    input: PowerModifierInput,
): number => {
    if (abilityId === undefined) return 1.0
    const hooks = getAbilityHooks(abilityId)
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx, input) ?? 1.0
}

/** 攻撃側特性による技威力の補正値を取得する。 */
export const getAttackerPowerModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
    input: PowerModifierInput,
) => callPowerModifier(abilityId, (h) => h.attacker?.powerModifier, ctx, input)

/** 味方の はがねのせいしん による【1】威力補正。 */
export const getAllyPowerModifier = (ctx: AbilityContext): number =>
    ctx.attackerHasSteelySpiritAlly === true && ctx.move.type === "Steel"
        ? POWER_MODIFIER_1_5X
        : 1.0

const fieldPowerModifierOf = (
    abilityId: AbilityId | undefined,
    move: Move,
): number =>
    abilityId === undefined
        ? 1.0
        : (getAbilityHooks(abilityId)?.fieldPowerModifier?.(move) ?? 1.0)

/**
 * 場に出ているとくせいによる【1】威力補正を取得する。
 * 攻守と場のほかのポケモンのうち何匹が持っていても累積しないので、掛かるものを 1 つだけ選ぶ。
 * かたやぶりで消えないとくせいなので、実効防御側とくせいではなく素のとくせいを読む
 */
export const getFieldPowerModifier = (ctx: DefensiveContext): number => {
    const abilityIds: readonly (AbilityId | undefined)[] = [
        ctx.attacker.abilityId,
        ctx.defender.abilityId,
        ctx.fairyAuraOnField === true ? "Fairy-Aura" : undefined,
    ]
    const modifiers = abilityIds.map((abilityId) =>
        fieldPowerModifierOf(abilityId, ctx.move),
    )
    return modifiers.find((modifier) => modifier !== 1.0) ?? 1.0
}

export const getAttackerMoveTypeChange = (
    abilityId: AbilityId | undefined,
    move: Move,
): MoveTypeChange | undefined => {
    if (abilityId === undefined) return undefined
    return getAbilityHooks(abilityId)?.attacker?.moveType?.(move)
}

/**
 * 攻撃側のタイプを差し替える特性による、解決後のタイプを取得する。
 *
 * 発動済みかどうかをどう読むかはとくせいごとに違うので、入力をそのままフックへ渡す。
 */
export const getAttackerTypes = (
    abilityId: AbilityId | undefined,
    input: AttackerTypesInput,
): readonly TypeId[] | undefined =>
    abilityId === undefined
        ? undefined
        : getAbilityHooks(abilityId)?.attacker?.types?.(input)

/** 攻撃側特性が天候を差し替える場合、その実効天候を取得する。 */
export const getAttackerWeatherOverride = (
    abilityId: AbilityId | undefined,
): WeatherId | undefined =>
    abilityId === undefined
        ? undefined
        : getAbilityHooks(abilityId)?.attacker?.weatherOverride?.()

/** 攻撃側特性による攻撃・特攻の補正値を取得する。 */
export const getAttackerAttackModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.attacker?.attackModifier, ctx)

/** 攻撃側特性による【4】最終攻撃の独立補正を取得する。 */
export const getAttackerAttackFloorModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.attacker?.attackFloorModifier, ctx)

/** 攻撃側特性による最終ダメージの補正値を取得する。 */
export const getAttackerDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
    typeEffectiveness: number,
) =>
    abilityId === undefined
        ? 1.0
        : (getAbilityHooks(abilityId)?.attacker?.damageModifier?.(
              ctx,
              typeEffectiveness,
          ) ?? 1.0)

/** 防御側特性による技威力の補正値を取得する。 */
export const getDefenderPowerModifier = (
    abilityId: AbilityId | undefined,
    ctx: DefensiveContext,
    input: PowerModifierInput,
) => callPowerModifier(abilityId, (h) => h.defender?.powerModifier, ctx, input)

/** 防御側特性が攻撃側の攻撃・特攻に掛ける補正値を取得する。 */
export const getDefenderAttackModifier = (
    abilityId: AbilityId | undefined,
    ctx: DefensiveContext,
) => callModifier(abilityId, (h) => h.defender?.attackModifier, ctx)

/** 防御側特性による防御・特防の補正値を取得する。 */
export const getDefenderDefenseModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.defender?.defenseModifier, ctx)

/** 防御側特性による最終ダメージの補正値を取得する。 */
export const getDefenderDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: DefensiveContext,
    typeEffectiveness: number,
    hitIndex: number,
) =>
    abilityId === undefined
        ? 1.0
        : (getAbilityHooks(abilityId)?.defender?.damageModifier?.(
              ctx,
              typeEffectiveness,
              hitIndex,
          ) ?? 1.0)

/** 防御側特性による、撃破判定で本体が最初に受ける 1 発の生存効果を取得する。 */
export const getDefenderSurvival = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): Survival | undefined => {
    if (abilityId === undefined) return undefined
    return getAbilityHooks(abilityId)?.defender?.survival?.(ctx)
}

/** 防御側特性が、HP が満タンのときに受ける技を HP 1 で耐えるか判定する。 */
export const survivesAtFullHpByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.defender?.survivesAtFullHp?.(ctx) ?? false
    )
}

/** 攻撃側特性によるタイプ一致補正値を取得する。 */
export const getAttackerStabValue = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): number | undefined => {
    if (abilityId === undefined) return undefined
    return getAbilityHooks(abilityId)?.attacker?.stabValue?.(ctx)
}

/** 攻撃側特性による急所ランク補正を取得する。 */
export const getAttackerCriticalStage = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): number => {
    if (abilityId === undefined) return 0
    return getAbilityHooks(abilityId)?.attacker?.criticalStage?.(ctx) ?? 0
}

/** 攻撃側特性による技の優先度の加算を取得する。 */
export const getAttackerPriorityBonus = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): number => {
    if (abilityId === undefined) return 0
    return getAbilityHooks(abilityId)?.attacker?.priorityBonus?.(ctx) ?? 0
}

/** 攻撃側特性が同じ優先度の中で最初に行動する確率を取得する。効果が無ければ undefined。 */
export const getAttackerFirstInPriorityChance = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): FirstInPriorityChance | undefined => {
    if (abilityId === undefined) return undefined
    return getAbilityHooks(abilityId)?.attacker?.firstInPriorityChance?.(ctx)
}

/** 攻撃側特性が同じ優先度の中で最後に行動させるか判定する。 */
export const movesLastInPriorityByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.attacker?.movesLastInPriority?.(ctx) ??
        false
    )
}

/** 攻撃側特性が連続技を最大回数に固定するか判定する。 */
export const forcesMaxHitsByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.forcesMaxHits?.(ctx) ?? false
}

/** 攻撃側特性が壁のダメージ軽減を無視するか判定する。 */
export const ignoresScreensByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.ignoresScreens?.(ctx) ?? false
}

/** 攻撃側特性がみがわりを無視して本体に当てるか判定する。 */
export const ignoresSubstituteByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.attacker?.ignoresSubstitute?.(ctx) ?? false
    )
}

/** 攻撃側特性がまもるを貫通するか判定する。 */
export const piercesProtectByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.piercesProtect?.(ctx) ?? false
}

/** 攻撃側特性がやけどによる物理技の半減を無視するか判定する。 */
export const ignoresBurnByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.ignoresBurn?.(ctx) ?? false
}

/** 攻撃側特性が防御側のとくせいを無視するか判定する。 */
export const ignoresAbilitiesByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.ignoresAbilities?.() ?? false
}

/** 攻撃側特性が使う技から接触の旗を外すか判定する。 */
export const removesContactByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.attacker?.removesContact?.() ?? false
}

/** 攻撃側特性が使う技から追加効果を無くすか判定する。 */
export const removesAddedEffectsByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.attacker?.removesAddedEffects?.() ?? false
    )
}

/** 防御側特性がその技を無効化するか判定する。 */
export const isImmuneByAbility = (
    abilityId: AbilityId | undefined,
    ctx: DefensiveContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.defender?.immune?.(ctx) ?? false
}

/** 特性によって地面にいない状態になるか判定する。 */
export const isUngroundedByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.ungrounded === true
}

export const affectsDefensiveTypeMultiplierByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    const hooks = getAbilityHooks(abilityId)
    if (hooks === undefined) return false
    return DEFENSIVE_TYPE_MULTIPLIER_HOOK_KEYS.some(
        (key) => hooks[key] !== undefined,
    )
}

/** とくせいによる戦闘中のおもさを取得する。 */
export const applyWeightHgByAbility = (
    abilityId: AbilityId | undefined,
    weightHg: WeightHg,
): WeightHg => {
    if (abilityId === undefined) return weightHg
    return getAbilityHooks(abilityId)?.weightHg?.(weightHg) ?? weightHg
}

/** とくせいによるフィールド依存の戦闘中のタイプを取得する。フィールドが無ければ元のタイプのまま。 */
export const applyTerrainTypesByAbility = (
    abilityId: AbilityId | undefined,
    types: readonly TypeId[],
    terrainId: TerrainId | undefined,
): readonly TypeId[] => {
    if (abilityId === undefined || terrainId === undefined) return types
    return getAbilityHooks(abilityId)?.terrainTypes?.(terrainId) ?? types
}

export const getWeatherFormIdByAbility = (
    abilityId: AbilityId | undefined,
    pokemonId: PokemonId,
    fieldWeatherId: WeatherId | undefined,
): PokemonId | undefined => {
    if (abilityId === undefined || fieldWeatherId === undefined)
        return undefined
    const forms = getAbilityHooks(abilityId)?.weatherForms
    // Object.prototype 由来のキー("constructor" など)をポケモンとして拾わないため
    if (forms === undefined || !Object.hasOwn(forms, pokemonId))
        return undefined
    return forms[pokemonId]?.[fieldWeatherId]
}

export const changesFormOnAttackByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.changesFormOnAttack === true
}

export const getAlternateFormIdByAbility = (
    abilityId: AbilityId | undefined,
    pokemonId: PokemonId,
): PokemonId | undefined => {
    if (abilityId === undefined) return undefined
    const forms = getAbilityHooks(abilityId)?.alternateForms
    // Object.prototype 由来のキー("constructor" など)をポケモンとして拾わないため
    if (forms === undefined || !Object.hasOwn(forms, pokemonId))
        return undefined
    return forms[pokemonId]
}

/** とくせいによる素早さの倍率を取得する。 */
export const getSpeedModifierByAbility = (
    abilityId: AbilityId | undefined,
    input: SpeedModifierInput,
): number => {
    if (abilityId === undefined) return 1.0
    return getAbilityHooks(abilityId)?.speedModifier?.(input) ?? 1.0
}

/** とくせいがまひの素早さ半減を無視するか判定する。 */
export const ignoresParalysisByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.ignoresParalysis === true
}

/** とくせいが場の天気の効果を無くすか判定する。 */
export const negatesWeatherByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.negatesWeather === true
}

/** とくせいが自分のもちものの効果を無くすか判定する。 */
export const negatesItemByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.negatesItem === true
}

/** とくせいが自分の発動させたきのみの効果を 2 倍にするか判定する。 */
export const doublesBerryEffectByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.doublesBerryEffect === true
}

/** とくせいが爆発する技を失敗させるか判定する。 */
export const blocksExplosiveMovesByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.blocksExplosiveMoves === true
}

export const blocksPriorityMovesByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.defender?.blocksPriorityMoves === true
}

export const preventsItemRemovalByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.preventsItemRemoval === true
}

/** とくせいが相手のきのみの発動を止めるか判定する。 */
export const negatesOpponentBerriesByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.negatesOpponentBerries === true
}

export const negatesDefenderBerries = (ctx: AbilityContext): boolean =>
    ctx.attackerHasUnnerveAlly === true ||
    negatesOpponentBerriesByAbility(ctx.attacker.abilityId)

/** 特性が相手の担う役割の能力ランクを無視するか判定する。 */
export const ignoresOpponentRanksByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.ignoresOpponentRanks === true
}

/** とくせいが能力ランクの変化の向きを逆にするか判定する。 */
export const invertsRankChangesByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.invertsRankChanges === true
}

/** 指定した分類の技を受けた発ごとに、とくせいで変わるぼうぎょの段階数を取得する。上がれば正、下がれば負、変わらなければ 0。 */
export const getDefenseRankChangeOnHitByAbility = (
    abilityId: AbilityId | undefined,
    category: MoveCategory,
): number => {
    if (abilityId === undefined) return NO_RANK_CHANGE
    return (
        getAbilityHooks(abilityId)?.defenseRankChangeOnHit?.(category) ??
        NO_RANK_CHANGE
    )
}

/** 技を受けた発ごとのぼうぎょの変化に、みがわりが受けた発を数えないとくせいか判定する。 */
export const changesDefenseRankOnlyOnBodyHitByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.changesDefenseRankOnlyOnBodyHit === true
}

export const burnsAttackerOnBodyHitByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.burnsAttackerOnBodyHit === true
}

export const getContactAbilityChangeByAbility = (
    abilityId: AbilityId | undefined,
): ContactAbilityChange | undefined =>
    abilityId === undefined
        ? undefined
        : getAbilityHooks(abilityId)?.contactAbilityChange

export const getWeatherAfterBodyHitByAbility = (
    abilityId: AbilityId | undefined,
): WeatherId | undefined =>
    abilityId === undefined
        ? undefined
        : getAbilityHooks(abilityId)?.weatherAfterBodyHit

export const getTerrainAfterBodyHitByAbility = (
    abilityId: AbilityId | undefined,
): TerrainId | undefined =>
    abilityId === undefined
        ? undefined
        : getAbilityHooks(abilityId)?.terrainAfterBodyHit

export const changesToMoveTypeAfterUseByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.changesToMoveTypeAfterUse === true
}

export const getAttackerSpeedRankChangeOnContactByAbility = (
    abilityId: AbilityId | undefined,
): number => {
    if (abilityId === undefined) return NO_RANK_CHANGE
    return (
        getAbilityHooks(abilityId)?.attackerSpeedRankChangeOnContact ??
        NO_RANK_CHANGE
    )
}

export const getOpponentAttackRankChangeOnGainByAbility = (
    abilityId: AbilityId | undefined,
): number => {
    if (abilityId === undefined) return NO_RANK_CHANGE
    return (
        getAbilityHooks(abilityId)?.opponentAttackRankChangeOnGain ??
        NO_RANK_CHANGE
    )
}

export const getAttackRankChangeOnLoweredByAbility = (
    abilityId: AbilityId | undefined,
): number => {
    if (abilityId === undefined) return NO_RANK_CHANGE
    return (
        getAbilityHooks(abilityId)?.attackRankChangeOnLowered ?? NO_RANK_CHANGE
    )
}

export const preventsRankLoweringByAbility = (
    abilityId: AbilityId | undefined,
    rankKey: keyof Ranks,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.ranksNotLoweredByMoves?.includes(rankKey) ??
        false
    )
}

export const preventsStatusByAbility = (
    abilityId: AbilityId | undefined,
    status: InflictedStatus,
    input: StatusPreventionInput,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.preventsStatus?.(status, input) ?? false
}

export const blocksAddedEffectsByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.blocksAddedEffects === true
}

/** とくせいが技以外のダメージを受けないか判定する。 */
export const blocksIndirectDamageByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.blocksIndirectDamage === true
}

/** とくせいがすなあらしのダメージを受けないか判定する。 */
export const ignoresSandstormByAbility = (
    abilityId: AbilityId | undefined,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.ignoresSandstorm === true
}

/** とくせいによる、場の天候でのターン終わりの持ち主の HP の増減を取得する。 */
export const getWeatherHpChangeByAbility = (
    abilityId: AbilityId | undefined,
    weatherId: WeatherId,
    maxHp: number,
): number => {
    if (abilityId === undefined) return 0
    return getAbilityHooks(abilityId)?.weatherHpChange?.(weatherId, maxHp) ?? 0
}

/** とくせいが置き換える、状態異常でのターン終わりの持ち主の HP の増減を取得する。置き換えなければ undefined。 */
export const getStatusHpChangeByAbility = (
    abilityId: AbilityId | undefined,
    status: StatusCondition,
    maxHp: number,
): number | undefined => {
    if (abilityId === undefined) return undefined
    return getAbilityHooks(abilityId)?.statusHpChange?.(status, maxHp)
}

/** とくせいにより、場の天候でターン終わりに持ち主の状態異常が治るか判定する。 */
export const curesStatusAtEndOfTurnByAbility = (
    abilityId: AbilityId | undefined,
    fieldWeatherId: WeatherId | undefined,
): boolean => {
    if (abilityId === undefined || fieldWeatherId === undefined) return false
    return getAbilityHooks(abilityId)?.statusCuringWeatherId === fieldWeatherId
}

/** とくせいの持ち主に接触した相手の HP の増減を取得する。 */
export const getContactHpChangeByAbility = (
    abilityId: AbilityId | undefined,
    contactorMaxHp: number,
): number => {
    if (abilityId === undefined) return 0
    return getAbilityHooks(abilityId)?.contactHpChange?.(contactorMaxHp) ?? 0
}

/** とくせいによる、持ち主がきのみを食べたときに足す回復量を取得する。 */
export const getBerryHpRecoveryByAbility = (
    abilityId: AbilityId | undefined,
    maxHp: number,
): number => {
    if (abilityId === undefined) return 0
    return getAbilityHooks(abilityId)?.berryHpRecovery?.(maxHp) ?? 0
}

/** 防御側特性が急所を無効化するか判定する。 */
export const blocksCriticalByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return getAbilityHooks(abilityId)?.defender?.blocksCritical?.(ctx) ?? false
}

/** 攻撃側特性がその攻撃を確定急所にするか判定する。 */
export const guaranteesCriticalByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return (
        getAbilityHooks(abilityId)?.attacker?.guaranteesCritical?.(ctx) ?? false
    )
}

/** 攻撃側特性による単一タイプ相性の書き換えを適用する。 */
export const applyAttackerTypeMatchupByAbility = (
    abilityId: AbilityId | undefined,
    ctx: TypeMatchupContext,
): number => {
    if (abilityId === undefined) return ctx.matchup
    return (
        getAbilityHooks(abilityId)?.attacker?.typeMatchup?.(ctx) ?? ctx.matchup
    )
}

/** おやこあいの 2 発目に掛けるダメージ補正値。 */
const PARENTAL_BOND_SECOND_HIT_MODIFIER = 0.25

/** 特性がおやこあいか判定する。 */
export const isParentalBond = (abilityId: AbilityId | undefined) =>
    abilityId === "Parental-Bond"

/** おやこあいの 2 発目に適用するダメージ補正値を取得する。 */
export const getParentalBondSecondHitModifier = (
    abilityId: AbilityId | undefined,
) => (isParentalBond(abilityId) ? PARENTAL_BOND_SECOND_HIT_MODIFIER : 1.0)

/** スナイパーが急所時に掛ける追加ダメージ補正値。 */
const SNIPER_CRITICAL_MODIFIER = 1.5

/** スナイパーによる急所時の追加ダメージ補正値を取得する。 */
export const getSniperCriticalDamageModifier = (
    abilityId: AbilityId | undefined,
    isCritical: boolean,
) => (isCritical && abilityId === "Sniper" ? SNIPER_CRITICAL_MODIFIER : 1.0)

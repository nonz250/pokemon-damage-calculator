import {
    type AbilityId,
    blocksExplosiveMovesByAbility,
    forcesMaxHitsByAbility,
    getAllyPowerModifier,
    getAttackerAttackFloorModifier,
    getAttackerAttackModifier,
    getAttackerDamageModifier,
    getAttackerPowerModifier,
    getAttackerStabValue,
    getDefenderAttackModifier,
    getDefenderDamageModifier,
    getDefenderDefenseModifier,
    getDefenderPowerModifier,
    getDefenderSurvival,
    getFieldPowerModifier,
    getParentalBondSecondHitModifier,
    getSniperCriticalDamageModifier,
    ignoresAbilitiesByAbility,
    ignoresBurnByAbility,
    ignoresOpponentRanksByAbility,
    ignoresScreensByAbility,
    ignoresSubstituteByAbility,
    isParentalBond,
    piercesProtectByAbility,
    type Survival,
    survivesAtFullHpByAbility,
} from "@/domain/ability"
import { contextAfterHit } from "@/domain/after-hit"
import type {
    BattlePokemon,
    CombatContext,
    Ranks,
    ResolvedCombatContext,
} from "@/domain/combat-context"
import {
    loseDefenderItem,
    rankMultiplier,
    resolveBattlePokemon,
    resolveCombatContext,
} from "@/domain/combat-context"
import {
    type CriticalChance,
    type CriticalHit,
    getCriticalChance,
    getCriticalHit,
    getCriticalRate,
    resolveCriticalHit,
    validateCriticalStage,
} from "@/domain/critical"
import {
    BASE_DAMAGE_DIVISOR,
    type BattleFormat,
    FIRST_HIT_INDEX,
    LATER_HIT_INDEX,
    LEVEL_FACTOR,
    POKEMON_CHAMPIONS_LEVEL,
    roundHalfDown,
} from "@/domain/foundation"
import { isGrounded } from "@/domain/grounded"
import {
    getAttackerItemAttackModifier,
    getAttackerItemDamageModifier,
    getAttackerItemPowerModifier,
    getDefenderItemDamageModifier,
    getDefenderItemDefenseModifier,
    getDefenderKnockOutItem,
    getSteadyConsecutiveUsesByItem,
} from "@/domain/item"
import {
    type FixedDamageId,
    getAttackStatRef,
    getDefenseStatKey,
    type Move,
    type MoveCategory,
    type MoveId,
    type Power,
    SPREAD_RANGES,
    STATUS_POWER_SIDES,
} from "@/domain/move"
import type { PokemonId, PokemonReal } from "@/domain/pokemon"
import {
    getConditionalPowerModifier,
    meetsSuccessCondition,
    resolveHitPowers,
} from "@/domain/power"
import {
    type ResidualDamage,
    type ResidualDamageInput,
    type ResidualHpChange,
    resolveResidualDamage,
} from "@/domain/residual"
import {
    type DamageDistribution,
    KNOCKED_OUT_HP,
    type KnockOutDamage,
    type KnockOutItem,
    SURVIVED_HP,
    toDamageDistribution,
    toWeightedDamageDistribution,
    validateSubstituteHp,
} from "@/domain/roll"
import { getScreenModifier, type ScreenState } from "@/domain/screen"
import type { StatusCondition } from "@/domain/status-condition"
import {
    getTerrainAttackerPowerModifier,
    getTerrainDefenderPowerModifier,
    type TerrainId,
} from "@/domain/terrain"
import { type MoveTypeId, NO_EFFECT, TYPELESS } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"
import {
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherWeaken,
    type WeatherId,
} from "@/domain/weather"

/** 通常のタイプ一致技に掛けるダメージ補正。 */
const SAME_ATTACK_BONUS = 1.5
/** 急所時に掛けるダメージ補正。 */
const CRITICAL_MODIFIER = 1.5
/** やけど状態の物理技に掛けるダメージ補正。 */
const BURN_MODIFIER = 0.5
/** 【8】の下限。現行データでは到達しない【2】【4】【6】にもダメージ計算式に従って適用する。 */
const LOWER_LIMIT = 1
/** ダブルバトルで複数の相手に当たる技へ掛ける補正。 */
const SPREAD_MODIFIER = 0.75
/** 補正値を表す固定小数点数の基準値。 */
const MODIFIER_SCALE = 4096
/** フレンドガードが受ける側のダメージに掛ける補正。 */
const FRIEND_GUARD_MODIFIER = 3072 / 4096
/** てだすけを受けた技に掛ける威力補正。 */
const HELPING_HAND_MODIFIER = 1.5
/** じゅうでん状態のでんき技に掛ける【1】威力補正。 */
const CHARGED_POWER_MODIFIER = 8192 / 4096
/** ほのお威力アップ状態のほのお技に掛ける【3】攻撃補正。 */
const FIRE_BOOST_ATTACK_MODIFIER = 6144 / 4096
/** ちいさくなる状態の相手に掛けるダメージ補正。 */
const MINIMIZE_DAMAGE_MODIFIER = 8192 / 4096
/** まもるを貫通する技が受ける【7】ダメージ補正。 */
const PROTECT_PIERCE_MODIFIER = 1024 / 4096
/** きょけんとつげき後の無防備な対象へ掛けるダメージ補正。 */
const DEFENSELESS_MODIFIER = 8192 / 4096
/** ダメージ乱数のロール数。85% から 100% までの 16 通りを使用する。 */
const DAMAGE_ROLL_COUNT = 16
const BASE_DAMAGE_ADDEND = 2
/** ダメージ乱数の下限を表す百分率。 */
const DAMAGE_ROLL_MINIMUM_PERCENT = 85
/** 乱数を百分率で表すときの基準値。 */
const DAMAGE_ROLL_PERCENT_SCALE = 100
/** 連続技でない技に適用する攻撃回数の範囲。 */
const SINGLE_HIT_RANGE: NonNullable<Move["hits"]> = { min: 1, max: 1 }
/** 攻撃が当たらなかったことを表すダメージ。 */
const NO_DAMAGE = 0
/** てんねんか技が無視したランク。補正が 1.0 になる段階 */
const IGNORED_RANK = 0

/**
 * 固定ダメージなど、乱数によらないダメージを 16 通りのロールとして返す。
 */
const uniformRolls = (damage: number) =>
    Array.from({ length: DAMAGE_ROLL_COUNT }, () => damage)

/** 同じインデックスのダメージロールを加算する。 */
const sumRolls = (acc: number[], rolls: number[]) =>
    acc.map((sum, i) => sum + (rolls[i] ?? 0))

/** Object.prototype 由来のキーを規則として拾わずに取得する。 */
const lookupRule = <T>(rules: Record<string, T>, id: string): T | undefined =>
    Object.hasOwn(rules, id) ? rules[id] : undefined

/** ダメージ計算か撃破判定に影響する、防御対象の一時的な戦闘状態。 */
export interface DefenderTransientState {
    minimized?: boolean
    protected?: boolean
    /** きょけんとつげきを使った直後の状態。 */
    defenseless?: boolean
    /** みがわりを張っている状態。張ったときに減った本体の HP は defender.currentHp で渡し、省略すると本体は満タンとして数える */
    substitute?: boolean
    /**
     * みがわりの残り HP。1 以上 999 以下の整数で、substitute と一緒に渡す。省略時は張った直後の最大 HP の 1/4 の切り捨て。
     * しっぽきり・バトンタッチで受け取ったみがわりは、作った側から引き継いだ残り HP を渡す
     */
    substituteHp?: number
    /** このターンこらえるを使った状態。 */
    endured?: boolean
}

export interface CalculateDamageInput {
    moveId: MoveId
    attacker: BattlePokemon
    defender: BattlePokemon
    weatherId?: WeatherId | undefined
    /** 攻守以外の場のポケモンが天候の効果を無くすとくせいを持つ状態。攻守のノーてんきは自分で判定する */
    isWeatherNegated?: boolean
    /** 攻守以外の場のポケモンがフェアリーオーラを持つ状態。攻守のフェアリーオーラは自分で判定する */
    isFairyAuraOnField?: boolean
    terrainId?: TerrainId
    /** 場がじゅうりょく状態。ひこうタイプやふゆうなど接地しない理由があっても、場の全員が接地する */
    isGravity?: boolean
    /** 場がトリックルーム状態。行動順（calculateTurnOrder）で同じ優先度の中の素早さの比べ方だけを逆にし、素早さの値とダメージは変えない */
    isTrickRoom?: boolean
    /** 攻撃側の場がおいかぜ状態。攻撃側の素早さが 2 倍になる */
    isAttackerTailwind?: boolean
    /** 防御側の場がおいかぜ状態。防御側の素早さが 2 倍になる */
    isDefenderTailwind?: boolean
    battleFormat?: BattleFormat
    /** 対象が場に 1 体しかいない状況。まもるや相性で 1 体にしか当たらない場合は該当しない */
    isLoneTarget?: boolean
    screens?: ScreenState
    isFriendGuarded?: boolean
    /** 攻撃側が味方のてだすけを受けている状態。 */
    isHelpingHand?: boolean
    /** 攻撃側の味方にプラスかマイナスのとくせいのポケモンがいる状態。 */
    hasPlusMinusAlly?: boolean
    /** 攻撃側の味方にはがねのせいしんのポケモンがいる状態。 */
    hasSteelySpiritAlly?: boolean
    /** 攻撃側の味方にきんちょうかんのポケモンがいる状態。 */
    hasUnnerveAlly?: boolean
    isCritical?: boolean
    /** 技・とくせい・もちものに上乗せする急所ランク。整数で、負の値は段階の合計を 0 に丸める */
    criticalStage?: number
    /**
     * 撃破判定（calculateKnockOutDamage）で、1 回の使用の発ごとに急所率で急所に当たる場合を混ぜる。急所率は技・攻撃側のとくせいともちもの・criticalStage で決まる。
     * 乱数 16 個（calculateDamage）と 1 回の使用の分布（calculateDamageDistribution）は変えない。isCritical と一緒には渡せない
     */
    isCriticalByChance?: boolean
    /** 防御側がこのターン交代で場に出てきた状態。 */
    isDefenderSwitchedIn?: boolean
    defenderState?: DefenderTransientState
    /** 攻撃側が防御側より後に行動する状態。 */
    isAttackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン場の全員の中で最後に行動する状態。相手の交代で最後になった場合も含み、場に 3 体以上いるときは自分が最後でなければ立てない */
    isAttackerMovingLast?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    isAttackerDamagedThisTurn?: boolean
    /** 防御側がこのターン既に技のダメージを受けた状態。 */
    isDefenderDamagedThisTurn?: boolean
    /** 防御側のばけのかわが既に剥がれている状態。省略時は皮が残っている */
    isDefenderDisguiseBroken?: boolean
    /** 攻撃側がこのターン能力を下げられた状態。 */
    isAttackerRanksLoweredThisTurn?: boolean
    /** 攻撃側が前のターンに技を失敗した状態。動けなかった場合を含み、まもるで防がれた場合は含まない */
    isAttackerMoveFailedLastTurn?: boolean
    /** この技をこのターン他のポケモンが先に使った状態。味方でも相手でも数える */
    isMoveAlreadyUsedThisTurn?: boolean
    /** 確率で威力が 2 倍になる技の威力が、2 倍になった状態。確定数では 2 回目以降の使用も 2 倍になる。2 倍にならない技に渡すと例外になる */
    isPowerDoubled?: boolean
    /** 攻撃側がじゅうでん状態。でんきにかえる でも技の じゅうでん でも同じ状態になる */
    isAttackerCharged?: boolean
    /** 攻撃側がほのお威力アップ状態。もらいびで入り、メガシンカしても残る。いまのとくせいは見ない */
    isAttackerFireBoosted?: boolean
    /** 攻撃側のリベロ・へんげんじざいがこの登場で発動済みの状態。省略時は未発動。前に使った技のタイプのまま戦っている状態は、attacker.types を差し替えて表すのが呼び出し側の責務 */
    isAttackerLiberoOrProteanUsed?: boolean
    /**
     * 連続技の回数。省略時は最小回数、スキルリンク持ちは最高回数。
     * トリプルアクセルは 1〜3 で、省略時は 3 発とも当たるものとして 3 回。
     * ダブルのドラゴンアローは 1 か 2 で、とくせいによらず省略時は 1 回。もう片方の相手に当たらず 2 発とも防御側に当たるときは 2 を渡す。isLoneTarget のときは 2 回だけになる
     */
    hits?: number
    /** これから計算する使用が、攻撃側が同じ技を続けて使った何回目か。1 以上の整数。省略時は 1 回目。確定数は、この回数から使用ごとに 1 つずつ進めて数える。途切れたときに 1 へ戻すのは呼び出し側の責務 */
    consecutiveUses?: number
    /** 攻撃側がこの戦闘で攻撃技に当たった回数。0 以上の整数。ダメージが 0 でも数え、みがわりで防いだ分は数えない。省略時は 0 回 */
    timesHit?: number
    /** 攻撃側の手持ちでひんしになった数。0 以上の整数。省略時は 0 */
    faintedAllies?: number
    /** 攻撃側がこのターン受けたダメージ。0 以上の整数。カウンターなら物理技の分というように、その技が反応する分だけを渡す。省略時は 0 */
    damageTakenThisTurn?: number
    /** ふくろだたきに参加する手持ち。1 匹以上 6 匹以下で、使用者は状態異常でも参加するため必ず含む。ひんし・状態異常の手持ちを外すのは呼び出し側の責務。省略時は使用者だけ */
    party?: readonly PokemonId[]
    /** 攻撃側がたくわえるを使った回数。0 以上 3 以下の整数。省略時は 0 */
    stockpileCount?: number
    /** 撃破判定に入れる定数ダメージ。渡したときだけ、天候・フィールド・状態異常・もちもの・とくせいによるものも撃破判定に入る。乱数 16 個は変えない */
    residualDamage?: ResidualDamageInput
}

export interface SingleHitDamageInput {
    power: Power
    attack: number
    defense: number
    parentalBondModifier: number
    modifiers: ResolvedDamageModifiers
}

export interface ResolveCombatStatsInput {
    isCriticalHit: boolean
}

export interface ResolvedCombatStats {
    attack: number
    defense: number
}

/** 技に使用する最終攻撃・最終防御を解決する。 */
export const resolveCombatStats = (
    ctx: ResolvedCombatContext,
    { isCriticalHit }: ResolveCombatStatsInput,
): ResolvedCombatStats => {
    const { move, attacker, defender, weatherId, effectiveDefenderAbilityId } =
        ctx
    const ad = calculateAD(move, attacker, defender)
    const attackStat = getAttackStatRef(move)
    const defenseStatKey = getDefenseStatKey(move)

    // 能力ランク補正: 技が参照する能力値のランクを使う（急所時は不利ランクを無視）
    const attackRankOwner = attackStat.side === "attacker" ? attacker : defender
    // 無視するのは相手が担う役割のランク。攻撃に使う能力値は防御側から見た相手の役割なので、防御側のてんねんで消える
    const attackRankRaw = ignoresOpponentRanksByAbility(
        effectiveDefenderAbilityId,
    )
        ? IGNORED_RANK
        : attackRankOwner.ranks[attackStat.key]
    const attackRank = isCriticalHit
        ? Math.max(attackRankRaw, 0)
        : attackRankRaw
    const rankedAttack = Math.floor(ad.a * rankMultiplier(attackRank))
    // はりきりは【3】攻撃補正と別の【4】最終攻撃のステップで丸める。
    const flooredAttack = Math.floor(
        rankedAttack * getAttackerAttackFloorModifier(attacker.abilityId, ctx),
    )
    const attackModifier =
        getAttackerAttackModifier(attacker.abilityId, ctx) *
        getDefenderAttackModifier(effectiveDefenderAbilityId, ctx) *
        getAttackerItemAttackModifier(attacker.effectiveItemId, ctx) *
        // もらいびのフックに置かないのは、メガシンカでもらいびを失っても状態が残るため
        (ctx.attackerFireBoosted === true && move.type === "Fire"
            ? FIRE_BOOST_ATTACK_MODIFIER
            : 1.0)
    const attack = Math.max(
        roundHalfDown(flooredAttack * attackModifier),
        LOWER_LIMIT,
    )

    // 能力ランク補正: 技が参照する能力値のランクを使う（急所時は有利ランクを無視）
    const defenseRankRaw =
        move.ignoresDefenseRank === true ||
        ignoresOpponentRanksByAbility(attacker.abilityId)
            ? IGNORED_RANK
            : defender.ranks[defenseStatKey]
    const defenseRank = isCriticalHit
        ? Math.min(defenseRankRaw, 0)
        : defenseRankRaw
    const rankedDefense = Math.floor(ad.d * rankMultiplier(defenseRank))
    const baseDefense = weatherId
        ? getWeatherDefenseBoost(
              weatherId,
              defender.types,
              defenseStatKey,
              rankedDefense,
          )
        : rankedDefense
    const defenseModifier =
        getDefenderDefenseModifier(effectiveDefenderAbilityId, ctx) *
        getDefenderItemDefenseModifier(defender.effectiveItemId, ctx)
    const defense = Math.max(
        roundHalfDown(baseDefense * defenseModifier),
        LOWER_LIMIT,
    )

    return { attack, defense }
}

export interface ResolvePowerModifiersInput {
    /** その回の条件を反映した、補正適用前の技威力。 */
    power: Power
    terrainId?: TerrainId | undefined
    isHelpingHand?: boolean | undefined
}

export interface ResolveDamageModifiersInput
    extends ResolvePowerModifiersInput {
    battleFormat?: BattleFormat | undefined
    isLoneTarget?: boolean | undefined
    screens?: ScreenState | undefined
    isFriendGuarded?: boolean | undefined
    isCriticalHit: boolean
    typeEffectiveness: number
    defenderEffects: DamageApplicableDefenderEffects
}

/** ダメージ計算を続けられるよう解決済みの防御側効果。 */
export interface DamageApplicableDefenderEffects {
    kind: "damage"
    isDefenseless: boolean
    hitsMinimized: boolean
    protection: "none" | "pierced"
}

/** 防御側状態を、攻撃ごとの結果とダメージ補正へ解決する。 */
export type ResolvedDefenderEffects =
    | { kind: "blocked" }
    | DamageApplicableDefenderEffects

/** 防御側状態を 1 回だけ解決する。 */
export const resolveDefenderEffects = (
    ctx: ResolvedCombatContext,
    defenderState: DefenderTransientState | undefined,
): ResolvedDefenderEffects => {
    const { attacker, move } = ctx
    const protectedByMove =
        defenderState?.protected === true && move.ignoresProtect !== true
    if (protectedByMove && !piercesProtectByAbility(attacker.abilityId, ctx))
        return { kind: "blocked" }

    return {
        kind: "damage",
        isDefenseless: defenderState?.defenseless === true,
        hitsMinimized:
            defenderState?.minimized === true && move.hitsMinimized === true,
        protection: protectedByMove ? "pierced" : "none",
    }
}

/** 張った直後のみがわりの HP を、最大 HP から求める分母。 */
const SUBSTITUTE_HP_DENOMINATOR = 4

/**
 * 撃破判定で本体より先に攻撃を受けるみがわりの残り HP を解決する。
 * みがわりが無いか、音の技・すりぬけでみがわりを無視する攻撃なら undefined を返す。
 * @throws みがわりが無いのに残り HP がある、または残り HP が撃破判定で扱える範囲の外である場合。
 */
const resolveSubstituteHp = (
    ctx: ResolvedCombatContext,
    state: DefenderTransientState | undefined,
): number | undefined => {
    if (state?.substitute !== true) {
        if (state?.substituteHp !== undefined)
            throw new Error("Invalid substituteHp: no substitute")
        return undefined
    }
    const substituteHp =
        state.substituteHp === undefined
            ? Math.floor(ctx.defender.realStats.h / SUBSTITUTE_HP_DENOMINATOR)
            : state.substituteHp
    validateSubstituteHp(substituteHp)
    const bypassesSubstitute =
        ctx.move.flags?.includes("sound") === true ||
        ignoresSubstituteByAbility(ctx.attacker.abilityId, ctx)
    return bypassesSubstitute ? undefined : substituteHp
}

export interface PowerModifiers {
    attackerAbility: number
    allyAbility: number
    fieldAbility?: number
    defenderAbility: number
    attackerItem: number
    attackerTerrain: number
    defenderTerrain: number
    helpingHand?: number
    statusPower?: number
    conditionalPower?: number
    charged?: number
}

export interface FinalDamageModifiers {
    attackerAbility: number
    defenderAbility: number
    attackerItem: number
    defenderItem: number
    sniperCritical: number
    screen: number
    friendGuard: number
    minimize: number
    protectPierce: number
}

export interface ResolvedDamageModifiers {
    power: PowerModifiers
    spread: number
    weather: {
        weaken: number
        strengthen: number
    }
    defenseless: number
    critical: number
    stab: number
    typeEffectiveness: number
    burn: number
    finalDamage: FinalDamageModifiers
}

export interface ResolvedDamageState {
    modifiers: ResolvedDamageModifiers
    isSpreadHit: boolean
}

/**
 * 補正を並び順に固定小数点数へ掛け、補正ごとに四捨五入する。
 * 威力やダメージへ掛ける際の五捨五超入とは丸め規則が異なる。
 */
const combineModifiers = (orderedModifiers: readonly number[]): number => {
    const combined = orderedModifiers.reduce((modifier, value) => {
        const fixedPointValue = Math.round(value * MODIFIER_SCALE)
        return Math.round((modifier * fixedPointValue) / MODIFIER_SCALE)
    }, MODIFIER_SCALE)
    return combined / MODIFIER_SCALE
}

const combinePowerModifiers = (power: PowerModifiers): number =>
    combineModifiers([
        power.attackerAbility,
        power.allyAbility,
        power.fieldAbility ?? 1.0,
        power.defenderAbility,
        power.attackerItem,
        power.helpingHand ?? 1.0,
        power.charged ?? 1.0,
        power.statusPower ?? 1.0,
        power.defenderTerrain,
        power.attackerTerrain,
        // ライジングボルトの 2 倍は仕様では元の威力に掛かる。途中で掛けると、後の補正の丸めが変わる
        // ソーラービーム・ソーラーブレード・Gのちから・ワイドフォースの補正の順番は、実機で確かめていない
        power.conditionalPower ?? 1.0,
    ])

/** 発ごとの技威力と場の状態から、【1】威力補正だけを解決する。 */
export const resolvePowerModifiers = (
    ctx: ResolvedCombatContext,
    { power, terrainId, isHelpingHand }: ResolvePowerModifiersInput,
): PowerModifiers => {
    const {
        moveId,
        move,
        attacker,
        defender,
        effectiveDefenderAbilityId,
        attackerCharged,
        gravity,
    } = ctx
    const abilityInput = { power }
    return {
        attackerAbility: getAttackerPowerModifier(
            attacker.abilityId,
            ctx,
            abilityInput,
        ),
        allyAbility: getAllyPowerModifier(ctx),
        fieldAbility: getFieldPowerModifier(ctx),
        defenderAbility: getDefenderPowerModifier(
            effectiveDefenderAbilityId,
            ctx,
            abilityInput,
        ),
        attackerItem: getAttackerItemPowerModifier(
            attacker.effectiveItemId,
            ctx,
        ),
        attackerTerrain:
            terrainId !== undefined &&
            isGrounded(attacker, attacker.abilityId, gravity === true)
                ? getTerrainAttackerPowerModifier(terrainId, move.type)
                : 1.0,
        defenderTerrain:
            terrainId !== undefined &&
            isGrounded(defender, effectiveDefenderAbilityId, gravity === true)
                ? getTerrainDefenderPowerModifier(terrainId, moveId, move.type)
                : 1.0,
        helpingHand: isHelpingHand === true ? HELPING_HAND_MODIFIER : 1.0,
        statusPower: getStatusPowerModifier(
            move,
            attacker.status,
            defender.status,
        ),
        conditionalPower: getConditionalPowerModifier(ctx),
        charged:
            attackerCharged === true && move.type === "Electric"
                ? CHARGED_POWER_MODIFIER
                : 1.0,
    }
}

const combineFinalDamageModifiers = (
    finalDamage: FinalDamageModifiers,
): number =>
    combineModifiers([
        finalDamage.screen,
        finalDamage.attackerAbility,
        finalDamage.sniperCritical,
        finalDamage.friendGuard,
        finalDamage.defenderAbility,
        finalDamage.attackerItem,
        finalDamage.defenderItem,
        finalDamage.minimize,
        // 連鎖の中のほかの補正との前後は実機で確かめていないので、末尾に置く
        finalDamage.protectPierce,
    ])

/**
 * 技・場・ポケモンの状態から、ダメージ式の各段階で用いる補正値を解決する。
 * @returns 補正値と、複数対象補正を適用するかどうか。
 */
export const resolveDamageModifiers = (
    ctx: ResolvedCombatContext,
    {
        power,
        terrainId,
        battleFormat,
        isLoneTarget,
        screens,
        isFriendGuarded,
        isHelpingHand,
        isCriticalHit,
        typeEffectiveness,
        defenderEffects,
    }: ResolveDamageModifiersInput,
): ResolvedDamageState => {
    const { move, attacker, defender, weatherId, effectiveDefenderAbilityId } =
        ctx
    const weatherWeaken = weatherId
        ? getWeatherWeaken(weatherId, move.type)
        : 1.0
    const weatherStrengthen = weatherId
        ? getWeatherStrengthen(weatherId, move.type)
        : 1.0
    const spreadHit = isSpreadHit(move, battleFormat, isLoneTarget)
    const spread = spreadHit ? SPREAD_MODIFIER : 1.0
    const critical = isCriticalHit ? CRITICAL_MODIFIER : 1.0
    const burn =
        ctx.attacker.status === "burn" &&
        move.category === "physical" &&
        move.ignoresBurn !== true &&
        !ignoresBurnByAbility(attacker.abilityId, ctx)
            ? BURN_MODIFIER
            : 1.0
    const stab = getSameTypeAttackBonus(ctx, attacker.abilityId)
    // 急所とすりぬけは壁を貫通する。フレンドガードは同じ条件では貫通されない
    const screen =
        isCriticalHit ||
        move.ignoresScreens === true ||
        ignoresScreensByAbility(attacker.abilityId, ctx)
            ? 1.0
            : getScreenModifier(screens ?? {}, move.category, battleFormat)
    const friendGuard =
        isFriendGuarded === true &&
        !ignoresAbilitiesByAbility(attacker.abilityId)
            ? FRIEND_GUARD_MODIFIER
            : 1.0

    const modifiers: ResolvedDamageModifiers = {
        power: resolvePowerModifiers(ctx, {
            power,
            terrainId,
            isHelpingHand,
        }),
        spread,
        weather: {
            weaken: weatherWeaken,
            strengthen: weatherStrengthen,
        },
        defenseless: defenderEffects.isDefenseless ? DEFENSELESS_MODIFIER : 1.0,
        critical,
        stab,
        typeEffectiveness,
        burn,
        finalDamage: {
            attackerAbility: getAttackerDamageModifier(
                attacker.abilityId,
                ctx,
                typeEffectiveness,
            ),
            // 防御側のとくせいともちものは発ごとに変わる。ここでは 1 発目を解決し、hitRollsOf が発ごとに解決し直す
            defenderAbility: getDefenderDamageModifier(
                effectiveDefenderAbilityId,
                ctx,
                typeEffectiveness,
                FIRST_HIT_INDEX,
            ),
            attackerItem: getAttackerItemDamageModifier(
                attacker.effectiveItemId,
                ctx,
                typeEffectiveness,
            ),
            defenderItem: getDefenderItemDamageModifier(
                defender.effectiveItemId,
                ctx,
                typeEffectiveness,
                FIRST_HIT_INDEX,
            ),
            sniperCritical: getSniperCriticalDamageModifier(
                attacker.abilityId,
                isCriticalHit,
            ),
            screen,
            friendGuard,
            minimize: defenderEffects.hitsMinimized
                ? MINIMIZE_DAMAGE_MODIFIER
                : 1.0,
            protectPierce:
                defenderEffects.protection === "pierced"
                    ? PROTECT_PIERCE_MODIFIER
                    : 1.0,
        },
    }

    return { modifiers, isSpreadHit: spreadHit }
}

/** 解決済みの能力値と補正値から、1 発分のダメージロールを計算する。 */
export const calculateSingleHitRolls = ({
    power,
    attack,
    defense,
    parentalBondModifier,
    modifiers,
}: SingleHitDamageInput): number[] => {
    const powerModifier = combinePowerModifiers(modifiers.power)
    const damageModifier = combineFinalDamageModifiers(modifiers.finalDamage)
    const finalPower = Math.max(
        roundHalfDown(power * powerModifier),
        LOWER_LIMIT,
    )
    const scaledByPowerAttackDefense = Math.floor(
        (LEVEL_FACTOR * finalPower * attack) / defense,
    ) // 【1】【2】
    const baseDamage = Math.floor(
        scaledByPowerAttackDefense / BASE_DAMAGE_DIVISOR + BASE_DAMAGE_ADDEND,
    ) // 【3】
    const afterSpread = roundHalfDown(baseDamage * modifiers.spread) // 【4】
    const afterParentalBond = roundHalfDown(afterSpread * parentalBondModifier) // 【5】
    const afterWeatherWeaken = roundHalfDown(
        afterParentalBond * modifiers.weather.weaken,
    ) // 【6】
    const afterWeatherStrengthen = roundHalfDown(
        afterWeatherWeaken * modifiers.weather.strengthen,
    ) // 【7】
    const afterDefenseless = roundHalfDown(
        afterWeatherStrengthen * modifiers.defenseless,
    ) // 【8】
    const afterCritical = roundHalfDown(afterDefenseless * modifiers.critical) // 【9】

    return Array.from({ length: DAMAGE_ROLL_COUNT }, (_, i) => {
        // 比 (i + 85) / 100 は 2 進小数にできず、積が整数になる入力で切り捨てが 1 小さくなる。掛けてから割る
        const afterRandom = Math.floor(
            (afterCritical * (i + DAMAGE_ROLL_MINIMUM_PERCENT)) /
                DAMAGE_ROLL_PERCENT_SCALE,
        ) // 【10】
        const afterSameTypeAttackBonus = roundHalfDown(
            afterRandom * modifiers.stab,
        ) // 【11】
        const afterTypeEffectiveness = Math.floor(
            afterSameTypeAttackBonus * modifiers.typeEffectiveness,
        ) // 【12】
        const afterBurn = roundHalfDown(afterTypeEffectiveness * modifiers.burn) // 【13】
        const finalDamage = roundHalfDown(afterBurn * damageModifier) // 【14】
        // 【15】Z技・ダイマックス技にまもるはポケモンチャンピオンズで未実装
        if (modifiers.typeEffectiveness === NO_EFFECT) return finalDamage
        // 【16】おやこあいは合算前に発ごとの下限を適用する
        return Math.max(finalDamage, LOWER_LIMIT)
    })
}

/** 計算の入力を、戦闘ルールが共有する状態の入力に写し替える。 */
export const toCombatContext = ({
    moveId,
    attacker,
    defender,
    isDefenderSwitchedIn,
    isAttackerMovingAfterDefender,
    isAttackerMovingLast,
    isAttackerDamagedThisTurn,
    isDefenderDamagedThisTurn,
    isDefenderDisguiseBroken,
    isAttackerRanksLoweredThisTurn,
    isAttackerMoveFailedLastTurn,
    isMoveAlreadyUsedThisTurn,
    isPowerDoubled,
    isAttackerCharged,
    isAttackerFireBoosted,
    isAttackerLiberoOrProteanUsed,
    hasPlusMinusAlly,
    hasSteelySpiritAlly,
    hasUnnerveAlly,
    consecutiveUses,
    timesHit,
    faintedAllies,
    damageTakenThisTurn,
    party,
    stockpileCount,
    isWeatherNegated,
    isFairyAuraOnField,
    weatherId,
    terrainId,
    isGravity,
    isAttackerTailwind,
    isDefenderTailwind,
}: CalculateDamageInput): CombatContext => ({
    moveId,
    attacker,
    defender,
    defenderSwitchedIn: isDefenderSwitchedIn === true,
    attackerMovingAfterDefender: isAttackerMovingAfterDefender === true,
    attackerMovingLast: isAttackerMovingLast === true,
    attackerDamagedThisTurn: isAttackerDamagedThisTurn === true,
    defenderDamagedThisTurn: isDefenderDamagedThisTurn === true,
    defenderDisguiseBroken: isDefenderDisguiseBroken === true,
    attackerRanksLoweredThisTurn: isAttackerRanksLoweredThisTurn === true,
    attackerMoveFailedLastTurn: isAttackerMoveFailedLastTurn === true,
    moveAlreadyUsedThisTurn: isMoveAlreadyUsedThisTurn === true,
    powerDoubled: isPowerDoubled === true,
    attackerCharged: isAttackerCharged === true,
    attackerFireBoosted: isAttackerFireBoosted === true,
    attackerLiberoOrProteanUsed: isAttackerLiberoOrProteanUsed === true,
    attackerHasPlusMinusAlly: hasPlusMinusAlly === true,
    attackerHasSteelySpiritAlly: hasSteelySpiritAlly === true,
    attackerHasUnnerveAlly: hasUnnerveAlly === true,
    attackerConsecutiveUses: consecutiveUses,
    attackerTimesHit: timesHit,
    attackerFaintedAllies: faintedAllies,
    attackerDamageTakenThisTurn: damageTakenThisTurn,
    attackerParty: party,
    attackerStockpileCount: stockpileCount,
    weatherEffectsNegated: isWeatherNegated === true,
    fairyAuraOnField: isFairyAuraOnField === true,
    weatherId,
    terrainId,
    gravity: isGravity === true,
    attackerTailwind: isAttackerTailwind === true,
    defenderTailwind: isDefenderTailwind === true,
})

/**
 * 本体には 1 発だけ掛かる防御側の効果が掛かるとみなす発。ダメージ計算は 1 回の使用の 1 発目だけ。
 * 撃破判定はどの発に掛かるかを組み合わせごとに数えるので、掛からない発（no-hit）と掛かる発（every-hit）の乱数を別に作る
 */
type OneHitEffectOn = "first-hit" | "every-hit" | "no-hit"

/** 本体には 1 発だけ掛かる効果のフックに渡す hitIndex。フックは 1 発目かどうかだけを見る */
const effectHitIndexOf = (effectOn: OneHitEffectOn, hitIndex: number) => {
    if (effectOn === "first-hit") return hitIndex
    return effectOn === "every-hit" ? FIRST_HIT_INDEX : LATER_HIT_INDEX
}

/** 本体には 1 発だけ掛かる防御側の効果ごとの、掛かるとみなす発。 */
interface OneHitEffects {
    /** 受けた発で無くなるもちもの。半減きのみ */
    readonly item: OneHitEffectOn
    /** 本体の HP が満タンで、本体がまだ 1 発も受けていないあいだだけ掛かるとくせい。マルチスケイル */
    readonly ability: OneHitEffectOn
}

/** 乱数 16 個と 1 回の使用の分布で使う、どの効果も 1 発目だけに掛かる組。 */
const FIRST_HIT_EFFECTS: OneHitEffects = {
    item: "first-hit",
    ability: "first-hit",
}

interface PlannedHit {
    readonly combatCtx: ResolvedCombatContext
    readonly power: Power
    readonly attack: number
    readonly defense: number
    readonly modifiers: ResolvedDamageModifiers
    readonly hitIndex: number
    readonly parentalBondModifier: number
}

type HitPlan =
    | { readonly kind: "no-damage" }
    | { readonly kind: "fixed"; readonly damages: readonly number[] }
    | {
          readonly kind: "formula"
          readonly attack: number
          readonly defense: number
          readonly typeEffectiveness: number
          readonly hits: readonly PlannedHit[]
      }

const NO_DAMAGE_PLAN: HitPlan = { kind: "no-damage" }

/** 1 回の使用のすべての発を本体が受けるときの、みがわりが受ける発の数。 */
const NO_SUBSTITUTE_HITS = 0

/** 1 回の使用の発ごとの、その発を受ける時点の戦闘状態。先頭の substituteHits 発はみがわりが受ける */
const contextsByHit = (
    combatCtx: ResolvedCombatContext,
    hitCount: number,
    substituteHits: number,
): readonly ResolvedCombatContext[] => {
    const contexts = [combatCtx]
    let current = combatCtx
    for (let hitIndex = 0; hitIndex < hitCount - 1; hitIndex++) {
        current = contextAfterHit(current, hitIndex >= substituteHits)
        contexts.push(current)
    }
    return contexts
}

const survivesAtFullHp = (
    ctx: ResolvedCombatContext,
    hpBeforeHit: number,
): boolean =>
    hpBeforeHit === ctx.defender.realStats.h &&
    survivesAtFullHpByAbility(ctx.effectiveDefenderAbilityId, ctx)

const healingBerryOf = (ctx: ResolvedCombatContext) => {
    if (ctx.move.removesOnHit !== "defender-item") return undefined
    const item = getDefenderKnockOutItem(ctx.defender.effectiveItemId, ctx)
    return item?.kind === "heal-at-hp" ? item : undefined
}

const eatsHealingBerryOnFirstHit = (
    ctx: ResolvedCombatContext,
    triggerHp: number,
    hpBeforeHit: number,
    defenderState: DefenderTransientState | undefined,
    firstHitRolls: readonly number[],
): boolean => {
    const lowestHp =
        defenderState?.endured === true || survivesAtFullHp(ctx, hpBeforeHit)
            ? SURVIVED_HP
            : KNOCKED_OUT_HP
    const survivedHps = firstHitRolls
        .map((roll) => Math.max(hpBeforeHit - roll, lowestHp))
        .filter((hp) => hp !== KNOCKED_OUT_HP)
    // 食べるかが乱数で分かれるときに 1.5 倍を残すのは、2 発目の乱数を 1 発目と独立に扱うため
    return survivedHps.length > 0 && survivedHps.every((hp) => hp <= triggerHp)
}

/**
 * 乱数を作る側と途中の値を返す側で早期 return の順番を食い違わせないため、両方がこの計画を共有する。
 * substituteHits は、この使用で本体より先にみがわりが受ける発の数。
 * hpChangesBeforeUse は、撃破判定だけに入れる、この使用の前に受ける HP の増減。耐久調整が候補ごとに求めると遅くなるので、要るときだけ呼ぶ
 */
const resolveHitPlan = (
    combatCtx: ResolvedCombatContext,
    input: CalculateDamageInput,
    substituteHits: number,
    hpChangesBeforeUse: () => readonly ResidualHpChange[] = () => [],
): HitPlan => {
    const {
        battleFormat,
        isLoneTarget,
        screens,
        isFriendGuarded,
        isHelpingHand,
        isCritical,
        criticalStage,
        defenderState,
        hits,
    } = input
    const { move, attacker } = combatCtx
    const hitCount = resolveHitCount(
        combatCtx,
        hits,
        battleFormat,
        isLoneTarget,
    )
    // 変化技・固定ダメージの技・まもるでも入力の誤りで throw させるため、早期 return より前に見る
    validateCriticalStage(criticalStage)
    const hitsTwiceByParentalBond =
        isParentalBond(attacker.abilityId) && move.ignoresParentalBond !== true

    // 成否は技のカテゴリーに依らないため、変化技の判定より前に一度だけ評価する
    if (!meetsSuccessCondition(combatCtx)) return NO_DAMAGE_PLAN

    if (isExplosiveMoveBlocked(combatCtx)) return NO_DAMAGE_PLAN

    // calculateAD は物理・特殊以外で throw するため、変化技はその手前で返す
    if (move.category === "status") return NO_DAMAGE_PLAN

    // 固定ダメージ技もまもりを貫通しないため、fixedDamage の判定より手前に置く
    const defenderEffects = resolveDefenderEffects(combatCtx, defenderState)
    if (defenderEffects.kind === "blocked") return NO_DAMAGE_PLAN

    const typeEffectiveness = getFinalTypeEffectiveness(combatCtx)

    if (move.fixedDamage !== undefined) {
        // 固定ダメージはどの補正も受けないが、相性・とくせいによる無効だけは 0 になる
        if (typeEffectiveness === NO_EFFECT) return NO_DAMAGE_PLAN
        return {
            kind: "fixed",
            damages: calculateFixedDamageForHits(
                move.fixedDamage,
                {
                    attackerCurrentHp: combatCtx.attacker.currentHp,
                    defenderCurrentHp: combatCtx.defender.currentHp,
                    damageTakenThisTurn: combatCtx.attackerDamageTakenThisTurn,
                },
                hitsTwiceByParentalBond ? 2 : 1,
            ),
        }
    }

    const hitPowers = resolveHitPowers(combatCtx, hitCount)
    const [basePower] = hitPowers
    // 発が 1 つも無いのは技の失敗。持ち物やたくわえた回数が足りないときに来る
    if (basePower === undefined) return NO_DAMAGE_PLAN

    // 急所補正
    const criticalRate = getCriticalRate(combatCtx, criticalStage)
    const isCriticalHit = resolveCriticalHit(criticalRate, isCritical)
    const { attack, defense } = resolveCombatStats(combatCtx, {
        isCriticalHit,
    })
    const modifierInput = {
        power: basePower,
        terrainId: combatCtx.terrainId,
        battleFormat,
        isLoneTarget,
        screens,
        isFriendGuarded,
        isHelpingHand,
        isCriticalHit,
        typeEffectiveness,
        defenderEffects,
    }
    const { modifiers, isSpreadHit: spreadHit } = resolveDamageModifiers(
        combatCtx,
        modifierInput,
    )
    // 回数ではなく技の性質で判定する。ネズミざんが1回しか当たらなくても おやこあい は乗らない
    const isMultiHitMove = move.hits !== undefined
    const hasSecondHit =
        !isMultiHitMove && !spreadHit && hitsTwiceByParentalBond
    // 効果の無い技は当たらないので、途中の値にも発ごとの変化を出さない
    const contexts =
        typeEffectiveness === NO_EFFECT
            ? []
            : contextsByHit(
                  combatCtx,
                  hasSecondHit ? hitPowers.length + 1 : hitPowers.length,
                  substituteHits,
              )
    const contextOnHit = (hitIndex: number) => contexts[hitIndex] ?? combatCtx
    // 耐久調整は候補ごとにこの計画を作るので、戦闘状態が前の発と同じ発まで求め直すと探索が遅くなる
    const factorsByContext = new Map([
        [combatCtx, { attack, defense, modifiers }],
    ])
    const factorsOn = (hitCtx: ResolvedCombatContext) => {
        const known = factorsByContext.get(hitCtx)
        if (known !== undefined) return known
        const { modifiers: changed } = resolveDamageModifiers(hitCtx, {
            ...modifierInput,
            terrainId: hitCtx.terrainId,
        })
        const factors = {
            ...resolveCombatStats(hitCtx, { isCriticalHit }),
            modifiers: {
                ...changed,
                finalDamage: {
                    ...changed.finalDamage,
                    // 壁とフレンドガードを無視するかは技を使う時点で決まるので、すりぬけやかたやぶりが途中で無くなっても掛からない
                    screen: modifiers.finalDamage.screen,
                    friendGuard: modifiers.finalDamage.friendGuard,
                },
            },
        }
        factorsByContext.set(hitCtx, factors)
        return factors
    }
    const plannedHit = (
        power: Power,
        hitIndex: number,
        hitCtx: ResolvedCombatContext,
    ) => {
        const factors = factorsOn(hitCtx)
        return {
            ...factors,
            combatCtx: hitCtx,
            power,
            modifiers: {
                ...factors.modifiers,
                power: resolvePowerModifiers(hitCtx, {
                    power,
                    terrainId: hitCtx.terrainId,
                    isHelpingHand,
                }),
            },
            hitIndex,
        }
    }
    const formula = {
        kind: "formula",
        attack,
        defense,
        typeEffectiveness,
    } as const
    const plannedHits = hitPowers.map((power, hitIndex) => ({
        ...plannedHit(power, hitIndex, contextOnHit(hitIndex)),
        parentalBondModifier: 1.0,
    }))
    if (!hasSecondHit) return { ...formula, hits: plannedHits }

    const eatsHealingBerry = () => {
        const berry = healingBerryOf(combatCtx)
        if (berry === undefined) return false
        let hpBeforeHit = combatCtx.defender.currentHp
        for (const { hpChange } of hpChangesBeforeUse()) {
            hpBeforeHit += hpChange
            if (hpBeforeHit <= KNOCKED_OUT_HP) return false
            // 食べて回復した HP から 1 発目を受けるので、回復する前の HP で倒れるかを見ない
            if (hpBeforeHit <= berry.triggerHp) return true
        }
        // 1 発目を防ぐばけのかわは、乱数のとおりに HP が減らない
        if (
            substituteHits > NO_SUBSTITUTE_HITS ||
            getDefenderSurvival(
                combatCtx.effectiveDefenderAbilityId,
                combatCtx,
            ) !== undefined
        )
            return false
        // 急所を混ぜるときに急所の 1 発目で決めると、急所でない 1 発目のあとの 2 発目まで、食べたものとして計算する
        const firstHitPlan =
            input.isCriticalByChance === true && isCritical === true
                ? resolveHitPlan(
                      combatCtx,
                      { ...input, isCritical: false },
                      substituteHits,
                  )
                : ({ ...formula, hits: plannedHits } as const)
        const [firstHitRolls = []] = hitRollsOf(firstHitPlan, {
            ...FIRST_HIT_EFFECTS,
            ability:
                hpBeforeHit === combatCtx.defender.realStats.h
                    ? FIRST_HIT_EFFECTS.ability
                    : "no-hit",
        })
        return eatsHealingBerryOnFirstHit(
            combatCtx,
            berry.triggerHp,
            hpBeforeHit,
            defenderState,
            firstHitRolls,
        )
    }
    // basePower を使い回すと、1 発目を本体が受けて威力が上がるダメおしの 2 発目が等倍のままになる
    const ctxAfterFirstHit = contextOnHit(plannedHits.length)
    const secondHitCtx = eatsHealingBerry()
        ? loseDefenderItem(ctxAfterFirstHit)
        : ctxAfterFirstHit
    const [secondHitPower = basePower] = resolveHitPowers(
        secondHitCtx,
        hitCount,
    )
    const secondHit = {
        ...plannedHit(secondHitPower, plannedHits.length, secondHitCtx),
        parentalBondModifier: getParentalBondSecondHitModifier(
            attacker.abilityId,
        ),
    }
    return { ...formula, hits: [...plannedHits, secondHit] }
}

/** 1 発に掛かる、防御側のとくせいのダメージ補正。 */
const defenderAbilityModifierOf = (
    combatCtx: ResolvedCombatContext,
    typeEffectiveness: number,
    effectOn: OneHitEffectOn,
    hitIndex: number,
): number => {
    const { defender, effectiveDefenderAbilityId } = combatCtx
    // 入力の HP が満タンでなくても、みがわりに守られているあいだの回復で満タンになることがある
    const abilityCtx =
        effectOn === "every-hit"
            ? {
                  ...combatCtx,
                  defender: { ...defender, currentHp: defender.realStats.h },
              }
            : combatCtx
    return getDefenderDamageModifier(
        effectiveDefenderAbilityId,
        abilityCtx,
        typeEffectiveness,
        effectHitIndexOf(effectOn, hitIndex),
    )
}

/** 計画の発ごとの乱数を合算せずに返す。calculateDamage と calculateDamageDistribution が用途に応じて合算・畳み込みを行う。 */
const hitRollsOf = (plan: HitPlan, effects: OneHitEffects): number[][] => {
    if (plan.kind === "no-damage") return [uniformRolls(0)]
    if (plan.kind === "fixed") return plan.damages.map(uniformRolls)

    const { typeEffectiveness } = plan
    return plan.hits.map(
        ({
            combatCtx,
            power,
            attack,
            defense,
            modifiers,
            hitIndex,
            parentalBondModifier,
        }) =>
            calculateSingleHitRolls({
                power,
                attack,
                defense,
                parentalBondModifier,
                modifiers: {
                    ...modifiers,
                    finalDamage: {
                        ...modifiers.finalDamage,
                        // 掛からない発の補正を 1.0 に置き換えると、フィルターのようにどの発にも掛かるとくせいの補正まで消える
                        defenderAbility: defenderAbilityModifierOf(
                            combatCtx,
                            typeEffectiveness,
                            effects.ability,
                            hitIndex,
                        ),
                        defenderItem: getDefenderItemDamageModifier(
                            combatCtx.defender.effectiveItemId,
                            combatCtx,
                            typeEffectiveness,
                            effectHitIndexOf(effects.item, hitIndex),
                        ),
                    },
                },
            }),
    )
}

/** 1 回の使用の発ごとの乱数。本体には 1 発だけ掛かる効果は 1 発目に掛ける */
const resolveHits = (input: CalculateDamageInput): number[][] => {
    const combatCtx = resolveCombatContext(toCombatContext(input))
    return hitRollsOf(
        resolveHitPlan(combatCtx, input, NO_SUBSTITUTE_HITS),
        FIRST_HIT_EFFECTS,
    )
}

/**
 * 【8】最終ダメージ =
 *     1.   攻撃側のレベル * 2 / 5 + 2 -> 切り捨て
 *     2. * 最終威力 × 最終攻撃 ÷ 最終防御 -> 切り捨て
 *     3. / 50 + 2 -> 切り捨て
 *     4. × 複数対象補正 3072/4096 -> 五捨五超入
 *     5. × おやこあい補正(2発目) 1024/4096 -> 五捨五超入
 *     6. × 天気弱化 2048/4096 -> 五捨五超入
 *     7. × 天気強化 6144/4096 -> 五捨五超入
 *     8. × きょけんとつげき 8192/4096 -> 五捨五超入
 *     9. × 急所補正 6144/4096 -> 五捨五超入
 *    10. × 乱数(0.85, 0.86, …… ,0.99, 1.00 のどれか) -> 切り捨て
 *    11. × タイプ一致(STAB) 6144/4096 -> 五捨五超入
 *    12. × タイプ相性 -> 切り捨て
 *    13. × やけど補正 2048/4096 -> 五捨五超入
 *    14. × ダメージ補正値(【7】) /4096 -> 五捨五超入
 *        ふかしのこぶし・かんつうドリルの接触技がまもるを貫通したときの 1024/4096 は、壁などと同じく【7】に四捨五入で合算する
 *    15. × Z技・ダイマックス技のまもる貫通 -> ポケモンチャンピオンズに無いので掛けない
 *    16. 1 より小さければ 1 にする // タイプ相性が 0 のときは 0 のまま
 */
export const calculateDamage = (input: CalculateDamageInput): number[] =>
    resolveHits(input).reduce(sumRolls, uniformRolls(0))

/**
 * 技・両者のとくせい・防御側の接地を反映した最終タイプ相性を返す。0 は無効で、先制技が防がれる場合も 0 を返す。
 * 固定ダメージ技は 0 のときだけダメージが変わり、まもる・技の失敗など相性より前に 0 ダメージになる経路はこの値に含めない。
 * 変化技は相性を掛けないので undefined
 */
export const calculateTypeEffectiveness = (
    input: CalculateDamageInput,
): number | undefined => {
    const combatCtx = resolveCombatContext(toCombatContext(input))
    if (combatCtx.move.category === "status") return undefined
    return getFinalTypeEffectiveness(combatCtx)
}

/**
 * 技・攻撃側のとくせいともちもの・防御側のとくせいと状態・criticalStage から、急所に当たるかを返す。
 * 構成から導いた値で、isCritical と isCriticalByChance には左右されない。
 * 変化技はダメージが無く急所も無いので undefined
 */
export const calculateCriticalHit = (
    input: CalculateDamageInput,
): CriticalHit | undefined => {
    const combatCtx = resolveCombatContext(toCombatContext(input))
    validateCriticalStage(input.criticalStage)
    if (combatCtx.move.category === "status") return undefined
    return getCriticalHit(combatCtx, input.criticalStage)
}

/** ダメージ式に入れた 1 発分の値。 */
export interface DamageHitFactors {
    /** 威力の式と、ウェザーボール・だいちのはどうの 2 倍など条件付きの威力を反映した威力。 */
    readonly power: number
    /** 【1】威力補正を、掛けるたびに 4096 分率へ四捨五入して合成した値。最終威力へ丸める前の値で、4096 を掛けると整数になる */
    readonly powerModifier: number
}

/** ダメージ式に入れた値。 */
export interface DamageFormulaFactors {
    /** ランク・急所・とくせい・もちものの補正を反映した最終攻撃。とびだすハバネロやまけんきなどで発ごとに変わるときも 1 発目の値 */
    readonly attack: number
    /** ランク・急所・天候・とくせい・もちものの補正を反映した最終防御。くだけるよろいやすなはきなどで発ごとに変わるときも 1 発目の値 */
    readonly defense: number
    /** 1 回の使用の発ごとの値。おやこあいの 2 発目も含み、その 1/4 は威力ではなくダメージに掛かる。2 発目の威力は、1 発目のあとの状態で決まる。ダメおしでは 1 発目のダメージで上がり、きしかいせいでは 1 発目の反撃で減った HP で決まる */
    readonly hits: readonly DamageHitFactors[]
}

/** ダメージ計算に使った途中の値。 */
export interface DamageFactors {
    /** すがた・天候・フィールド・とくせいで変わったあとの技のタイプ。タイプを持たない技は TYPELESS */
    readonly moveType: MoveTypeId
    /** 計算に使った分類。シェルアームズは物理と特殊の強いほうで、等しければ特殊になる */
    readonly moveCategory: Exclude<MoveCategory, "status">
    /** リベロ・へんげんじざい・ぎたい・てんきやで変わったあとの攻撃側のタイプと、技のタイプが一致するか。 */
    readonly isStab: boolean
    /** タイプ一致補正。一致しなければ 1。formula が undefined の技には掛からない。ミイラなどで発ごとに変わるときも 1 発目の値 */
    readonly stab: number
    /** 技に使った天候。攻撃側がメガソーラーなら、ノーてんきがいてもにほんばれ。ほかの攻撃では、ノーてんきなどで消えていれば undefined。すなはきで途中から変わるときも、技を使う時点の値 */
    readonly weatherId: WeatherId | undefined
    /** 場のフィールド。攻守が接地しているかは見ないので、フィールドの効果を受けない技でも返す。こぼれダネで途中から変わるときも、技を使う時点の値 */
    readonly terrainId: TerrainId | undefined
    /** 固定ダメージ・技の失敗・まもるで防がれた場合など、ダメージ式を通らない技は undefined */
    readonly formula: DamageFormulaFactors | undefined
}

/**
 * ダメージ計算に使った途中の値を返す。乱数 16 個（calculateDamage）と同じ前提で求めるので、急所は isCritical と確定急所の技だけで決まる。
 * 変化技はダメージ式を通らないので undefined
 */
export const calculateDamageFactors = (
    input: CalculateDamageInput,
): DamageFactors | undefined => {
    const combatCtx = resolveCombatContext(toCombatContext(input))
    // 変化技でも calculateDamage と同じ入力の誤りで throw させるため、計画を先に解決する
    const plan = resolveHitPlan(combatCtx, input, NO_SUBSTITUTE_HITS)
    const moveCategory = combatCtx.move.category
    if (moveCategory === "status") return undefined

    return {
        moveType: combatCtx.move.type,
        moveCategory,
        isStab: isSameTypeAttack(combatCtx),
        stab: getSameTypeAttackBonus(combatCtx, combatCtx.attacker.abilityId),
        weatherId: combatCtx.weatherId,
        terrainId: combatCtx.terrainId,
        formula:
            plan.kind === "formula"
                ? {
                      attack: plan.attack,
                      defense: plan.defense,
                      hits: plan.hits.map(({ power, modifiers }) => ({
                          power,
                          powerModifier: combinePowerModifiers(modifiers.power),
                      })),
                  }
                : undefined,
    }
}

/**
 * 1 回の技で与える合計ダメージの分布を返す。
 * 発ごとに乱数は独立なので、同じ番号を合算した 16 通りでは表せない組み合わせを含む。
 */
export const calculateDamageDistribution = (
    input: CalculateDamageInput,
): DamageDistribution => toDamageDistribution(resolveHits(input))

/** 定数ダメージを入れる入力なら、撃破判定に入れる定数ダメージを受ける順に並べる。 */
const residualDamageOf = (
    combatCtx: ResolvedCombatContext,
    input: CalculateDamageInput,
): ResidualDamage | undefined => {
    if (input.residualDamage === undefined) return undefined
    // こらえる・まもるを使ったターンと交代で出てきたターンは、防御側はその行動で攻撃しない。
    // まもるは乱数の側で毎回の使用に掛かるので、撃ち続けるあいだ毎ターン使うとみなす
    const protects = input.defenderState?.protected === true
    return resolveResidualDamage(
        combatCtx,
        input.residualDamage,
        input.defender.types,
        {
            firstTurn:
                !protects &&
                input.defenderState?.endured !== true &&
                input.isDefenderSwitchedIn !== true,
            laterTurns: !protects,
        },
    )
}

/** 本体が最初に受ける発の乱数。生存効果のダメージの上限と消費に直す */
const bodyHitRollsOf = (
    hitRolls: readonly (readonly number[])[],
    { damageCap, hpCost }: Survival,
): (readonly number[])[] =>
    hitRolls.map((rolls) =>
        // 0 だけの発は変化技・まもる・相性 0 で、どれも皮は剥がれない
        Math.max(...rolls) === NO_DAMAGE
            ? rolls
            : rolls.map((roll) => Math.min(roll, damageCap) + hpCost),
    )

/** 急所を混ぜるときの、急所に当たる発の乱数と急所率。 */
interface CriticalHitRolls {
    readonly rolls: readonly (readonly number[])[]
    readonly chance: CriticalChance
}

/** 撃破判定の 1 回の使用の、本体の状態ごとに分けた発ごとの乱数。 */
interface HitRollsByBodyState {
    /** 本体には 1 発だけ掛かる効果がどれも掛からない発の乱数。 */
    readonly plain: readonly (readonly number[])[]
    /** 受けた発で無くなる持ち物が残っている発の乱数。 */
    readonly heldItem: readonly (readonly number[])[]
    /** 本体の HP が満タンで、本体がまだ 1 発も受けていないあいだの発の乱数。みがわりが受ける発にも使う */
    readonly fullHp: readonly (readonly number[])[]
    /** HP が満タンの本体が最初に受ける発で、受けた発で無くなる持ち物が残っているときの乱数。 */
    readonly fullHpHeldItem: readonly (readonly number[])[]
}

const hitRollsByBodyStateOf = (
    combatCtx: ResolvedCombatContext,
    input: CalculateDamageInput,
    substituteHits: number,
): HitRollsByBodyState => {
    const plan = resolveHitPlan(
        combatCtx,
        input,
        substituteHits,
        () => residualDamageOf(combatCtx, input)?.beforeFirstUse ?? [],
    )
    const rollsWith = (item: OneHitEffectOn, ability: OneHitEffectOn) =>
        hitRollsOf(plan, { item, ability })
    const plain = rollsWith("no-hit", "no-hit")
    const heldItem = rollsWith("every-hit", "no-hit")
    const abilityModifierOf = (effectOn: OneHitEffectOn) =>
        plan.kind === "formula"
            ? defenderAbilityModifierOf(
                  combatCtx,
                  plan.typeEffectiveness,
                  effectOn,
                  FIRST_HIT_INDEX,
              )
            : undefined
    // 耐久調整は候補ごとにこの乱数を作るので、満タンでも補正が変わらない相手の乱数まで作り直すと探索が遅くなる
    if (abilityModifierOf("no-hit") === abilityModifierOf("every-hit"))
        return { plain, heldItem, fullHp: plain, fullHpHeldItem: heldItem }
    return {
        plain,
        heldItem,
        fullHp: rollsWith("no-hit", "every-hit"),
        fullHpHeldItem: rollsWith("every-hit", "every-hit"),
    }
}

/** 本体には 1 発だけ掛かる効果をすべて使い終えたあとの、1 回の使用の発ごとの乱数。 */
export const calculateHitRollsAfterOneHitEffects = (
    input: CalculateDamageInput,
): number[][] =>
    hitRollsOf(
        resolveHitPlan(
            resolveCombatContext(toCombatContext(input)),
            input,
            NO_SUBSTITUTE_HITS,
        ),
        { item: "no-hit", ability: "no-hit" },
    )

/**
 * 発ごとの乱数を分布にする。急所を混ぜるときは、同じ番号の発の急所に当たる乱数を急所率の組み合わせ数の重みで 1 つにまとめる
 * @throws 急所に当たる乱数と当たらない乱数で 1 回の使用の発の数が違う場合。
 */
const toHitDistributions = (
    hitRolls: readonly (readonly number[])[],
    critical: CriticalHitRolls | undefined,
): DamageDistribution[] => {
    if (critical === undefined)
        return hitRolls.map((rolls) => toDamageDistribution([rolls]))
    // 足りない発を埋めると、前提が崩れたときにその発の急所を黙って落とす
    if (critical.rolls.length !== hitRolls.length)
        throw new Error(
            `Invalid critical hit rolls length: ${critical.rolls.length}`,
        )
    const { criticals, outOf } = critical.chance
    return hitRolls.map((rolls, index) =>
        toWeightedDamageDistribution([
            { rolls, weight: BigInt(outOf - criticals) },
            { rolls: critical.rolls[index] ?? [], weight: BigInt(criticals) },
        ]),
    )
}

/** 撃破判定の 1 回の使用の、みがわりが受ける発の数を 1 つに決めたときの発ごとの乱数。 */
interface KnockOutHitRolls {
    readonly rolls: HitRollsByBodyState
    /** 急所を混ぜるときの、急所に当たる発の乱数と急所率。 */
    readonly critical:
        | {
              readonly rolls: HitRollsByBodyState
              readonly chance: CriticalChance
          }
        | undefined
}

const knockOutHitRollsOf = (
    combatCtx: ResolvedCombatContext,
    input: CalculateDamageInput,
    substituteHits: number,
): KnockOutHitRolls => ({
    rolls: hitRollsByBodyStateOf(combatCtx, input, substituteHits),
    // 急所に当たる発の乱数は、1 回の使用のすべての発を急所にした入力で作る。
    // 急所に当たらない技・相手では急所にならない乱数になるが、そのときは急所率が 0 でこの乱数の重みも 0 になる
    critical:
        input.isCriticalByChance === true
            ? {
                  rolls: hitRollsByBodyStateOf(
                      combatCtx,
                      { ...input, isCritical: true },
                      substituteHits,
                  ),
                  chance: getCriticalChance(combatCtx, input.criticalStage),
              }
            : undefined,
})

/** 撃破判定の 1 回の使用の発ごとの乱数。rolls と critical は、みがわりが 1 発も受けないときの乱数 */
interface KnockOutUseRolls extends KnockOutHitRolls {
    readonly combatCtx: ResolvedCombatContext
    /** n 番目は、この使用でみがわりが n + 1 発受けるときの乱数。みがわりが受けた発の数で変わらなければ空 */
    readonly bySubstituteHits: readonly KnockOutHitRolls[]
}

/** 入力の状態で撃つ 1 回の使用の、撃破判定に使う発ごとの乱数。 */
const knockOutUseRollsOf = (input: CalculateDamageInput): KnockOutUseRolls => {
    const combatCtx = resolveCombatContext(toCombatContext(input))
    const use = knockOutHitRollsOf(combatCtx, input, NO_SUBSTITUTE_HITS)
    const variesBySubstituteHits =
        use.rolls.plain.length > SINGLE_HIT_RANGE.max &&
        (contextAfterHit(combatCtx, true) !== combatCtx ||
            healingBerryOf(combatCtx) !== undefined) &&
        resolveSubstituteHp(combatCtx, input.defenderState) !== undefined
    const bySubstituteHits = variesBySubstituteHits
        ? use.rolls.plain.map((_, hitIndex) =>
              knockOutHitRollsOf(combatCtx, input, hitIndex + 1),
          )
        : []
    return {
        ...use,
        combatCtx,
        // 1 発の技やてんねんのように変わらない入力でも渡すと、撃破判定が壊れ方ごとに分けて数えて遅くなる
        bySubstituteHits: bySubstituteHits.every((rolls) =>
            isSameHitRolls(rolls, use),
        )
            ? []
            : bySubstituteHits,
    }
}

/**
 * 本体の状態で、乱数が 1 つでも変わるか。
 * 半減きのみは、効果抜群でない技・きんちょうかん・固定ダメージ・変化技などでは変わらない。
 * 下限 1 に張り付いて片方の乱数だけ変わらないことがあるので、急所を混ぜるときは急所に当たる乱数でも見る
 */
const differsByBodyState = (
    { rolls, critical }: KnockOutHitRolls,
    state: keyof HitRollsByBodyState,
): boolean =>
    !isSameRolls(rolls[state], rolls.plain) ||
    (critical !== undefined &&
        !isSameRolls(critical.rolls[state], critical.rolls.plain))

/** 指定した状態の本体が受ける発の分布。 */
const hitsInBodyStateOf = (
    { rolls, critical }: KnockOutHitRolls,
    state: keyof HitRollsByBodyState,
): DamageDistribution[] =>
    toHitDistributions(
        rolls[state],
        critical && { rolls: critical.rolls[state], chance: critical.chance },
    )

/** 本体が最初に受ける発の分布。生存効果のダメージの上限と消費に直す */
const firstBodyHitsOf = (
    { rolls, critical }: KnockOutHitRolls,
    survival: Survival,
): DamageDistribution[] =>
    toHitDistributions(
        bodyHitRollsOf(rolls.plain, survival),
        critical && {
            rolls: bodyHitRollsOf(critical.rolls.plain, survival),
            chance: critical.chance,
        },
    )

/** 攻撃側の能力ランクを 1 つ差し替えた入力。 */
const withAttackerRank = (
    input: CalculateDamageInput,
    rankKey: keyof Ranks,
    rank: number,
): CalculateDamageInput => ({
    ...input,
    attacker: {
        ...input.attacker,
        ranks: { ...input.attacker.ranks, [rankKey]: rank },
    },
})

/** 撃破判定の使用ごとの乱数。 */
interface KnockOutUsesRolls {
    readonly first: KnockOutUseRolls
    /** 2 回目からの使用に順に使う乱数。列より後の使用は rest を使う */
    readonly later: readonly KnockOutUseRolls[]
    readonly rest: KnockOutUseRolls
}

/** 使用のどの発でも、攻撃側のもちものの補正が変わらなくなる連続使用回数。 */
const steadyConsecutiveUsesOf = ({
    combatCtx,
    rolls,
}: KnockOutUseRolls): number => {
    const steadyUses = getSteadyConsecutiveUsesByItem(combatCtx.attacker.itemId)
    // 回数で補正が変わらない持ち物でも発ごとの状態を作ると、能力ポイントの逆算が遅くなる
    if (steadyUses <= combatCtx.attackerConsecutiveUses) return steadyUses
    // 技を使う前の状態だけで決めないのは、連続技の途中でぶきようが無くなると、残りの発に補正が掛かるため
    return Math.max(
        ...contextsByHit(combatCtx, rolls.plain.length, NO_SUBSTITUTE_HITS).map(
            ({ attacker }) =>
                getSteadyConsecutiveUsesByItem(attacker.effectiveItemId),
        ),
    )
}

/**
 * 撃破判定の使用ごとの乱数を返す。
 * 力をためるときに能力が上がる技は、前の使用で上がったランクから次の使用を始める。続けて使うと補正が変わる持ち物では、連続使用回数を使用ごとに進める。
 * ランクと持ち物の補正の両方が変わらなくなった使用を rest にする
 */
const knockOutUsesRollsOf = (
    input: CalculateDamageInput,
): KnockOutUsesRolls => {
    const first = knockOutUseRollsOf(input)
    // 入力のまま撃ち続けると、交代で出てきた扱いが 2 回目以降の使用にも掛かる
    const laterInput: CalculateDamageInput =
        input.isDefenderSwitchedIn === true
            ? { ...input, isDefenderSwitchedIn: false }
            : input
    const rankKey = first.combatCtx.baseMove.chargeRaisedStat
    const steadyConsecutiveUses = steadyConsecutiveUsesOf(first)
    const firstConsecutiveUses = first.combatCtx.attackerConsecutiveUses
    // 補正が変わらない持ち物でも回数を進めると、同じ乱数を作り直して能力ポイントの逆算が遅くなる
    if (rankKey === undefined && firstConsecutiveUses >= steadyConsecutiveUses)
        return {
            first,
            later: [],
            rest: laterInput === input ? first : knockOutUseRollsOf(laterInput),
        }
    const later: KnockOutUseRolls[] = []
    const advance = (consecutiveUses: number): number =>
        consecutiveUses < steadyConsecutiveUses
            ? consecutiveUses + 1
            : consecutiveUses
    let ranks = first.combatCtx.attacker.ranks
    let consecutiveUses = advance(firstConsecutiveUses)
    for (;;) {
        const useInput = { ...laterInput, consecutiveUses }
        const next = knockOutUseRollsOf(
            rankKey === undefined
                ? useInput
                : withAttackerRank(useInput, rankKey, ranks[rankKey]),
        )
        const nextRanks = next.combatCtx.attacker.ranks
        const nextConsecutiveUses = advance(consecutiveUses)
        if (
            (rankKey === undefined || nextRanks[rankKey] === ranks[rankKey]) &&
            nextConsecutiveUses === consecutiveUses
        )
            return { first, later: dropTrailingSame(later, next), rest: next }
        later.push(next)
        ranks = nextRanks
        consecutiveUses = nextConsecutiveUses
    }
}

/** 末尾から rest と同じ乱数の使用を除く。除いた使用は rest で数えられる */
const dropTrailingSame = (
    uses: readonly KnockOutUseRolls[],
    rest: KnockOutUseRolls,
): KnockOutUseRolls[] =>
    uses.slice(0, uses.findLastIndex((use) => !isSameUseRolls(use, rest)) + 1)

/** 2 つの使用の、撃破判定に使う発ごとの乱数がすべて同じか。 */
const isSameUseRolls = (a: KnockOutUseRolls, b: KnockOutUseRolls): boolean =>
    a === b ||
    (isSameHitRolls(a, b) &&
        a.bySubstituteHits.length === b.bySubstituteHits.length &&
        a.bySubstituteHits.every((rolls, index) => {
            const other = b.bySubstituteHits[index]
            return other !== undefined && isSameHitRolls(rolls, other)
        }))

const isSameHitRolls = (a: KnockOutHitRolls, b: KnockOutHitRolls): boolean =>
    isSameRollsByBodyState(a.rolls, b.rolls) &&
    (a.critical === undefined || b.critical === undefined
        ? a.critical === b.critical
        : isSameRollsByBodyState(a.critical.rolls, b.critical.rolls))

const isSameRollsByBodyState = (
    a: HitRollsByBodyState,
    b: HitRollsByBodyState,
): boolean =>
    isSameRolls(a.plain, b.plain) &&
    isSameRolls(a.heldItem, b.heldItem) &&
    isSameRolls(a.fullHp, b.fullHp) &&
    isSameRolls(a.fullHpHeldItem, b.fullHpHeldItem)

/** 発ごとの乱数が、発の数も含めてすべて同じか。 */
export const isSameRolls = (
    a: readonly (readonly number[])[],
    b: readonly (readonly number[])[],
): boolean =>
    a.length === b.length &&
    a.every(
        (rolls, hitIndex) =>
            rolls.length === b[hitIndex]?.length &&
            rolls.every((roll, rollIndex) => roll === b[hitIndex]?.[rollIndex]),
    )

/**
 * 撃破判定に渡すダメージを、1 回の使用の発ごとに返す。
 * 乱数 16 個（calculateDamage）は変えない。生存系の防御側特性・防御側の持ち物・みがわり・こらえる・定数ダメージ・急所率で混ぜる急所は、何回の使用で倒れるかの側の情報になる。
 * メテオビームのように力をためるときに能力が上がる技は、使うたびにランクを重ねて数える。n 回目の使用は、入力のランクから n 段階上がったランクで計算し、上限か下限で止まる。
 * 攻撃側がメトロノームを持つときは、n 回目の使用に consecutiveUses + n - 1 回目の倍率を掛け、6 回目から上がらない。連続技の途中でぶきようが無くなるときは、どの使用もぶきようの状態から始め、無くなったあとの攻撃にだけ倍率を掛ける。
 * 使用ごとにダメージが変わるときの hits は、1 回目ではなく、変化が止まったあとの使用の分布になる。1 回目は firstUse、2 回目からは laterUses に入る
 * @throws isCritical と isCriticalByChance を一緒に指定した場合。
 */
export const calculateKnockOutDamage = (
    input: CalculateDamageInput,
): KnockOutDamage => {
    // 急所に当たらない相手や固定ダメージの技でも指定の誤りなので、ダメージを計算する前に見る
    if (input.isCriticalByChance === true && input.isCritical === true)
        throw new Error("Invalid isCriticalByChance: always critical")
    const { first, later, rest } = knockOutUsesRollsOf(input)
    const { combatCtx } = first
    const survival = getDefenderSurvival(
        combatCtx.effectiveDefenderAbilityId,
        combatCtx,
    )
    const substituteHp = resolveSubstituteHp(combatCtx, input.defenderState)
    const residualDamage = residualDamageOf(combatCtx, input)
    const uses = [first, ...later, rest]
    const everyRolls = uses.flatMap((use) => [use, ...use.bySubstituteHits])
    // 持ち物は 1 つなので、どれかの使用で変われば、その持ち物は半減きのみで撃破判定のフックは持たない
    const reducesHit = everyRolls.some((rolls) =>
        differsByBodyState(rolls, "heldItem"),
    )
    const item: KnockOutItem | undefined = reducesHit
        ? { kind: "reduce-hit", hits: hitsInBodyStateOf(rest, "heldItem") }
        : getDefenderKnockOutItem(combatCtx.defender.effectiveItemId, combatCtx)
    const maxHp = combatCtx.defender.realStats.h
    // 満タンでない入力の本体が満タンになるのは、定数ダメージの入力に回復があるときだけ
    const reachesFullHp =
        combatCtx.defender.currentHp === maxHp || residualDamage !== undefined
    const reducesAtFullHp =
        reachesFullHp &&
        everyRolls.some((rolls) => differsByBodyState(rolls, "fullHp"))
    const useHitsOf = (use: KnockOutHitRolls) => ({
        hits: hitsInBodyStateOf(use, "plain"),
        ...(survival !== undefined && {
            firstBodyHits: firstBodyHitsOf(use, survival),
        }),
        ...(reducesAtFullHp && {
            fullHpHits: hitsInBodyStateOf(use, "fullHp"),
        }),
        ...(reducesAtFullHp &&
            reducesHit && {
                fullHpItemHits: hitsInBodyStateOf(use, "fullHpHeldItem"),
            }),
    })
    const hitsWithItemOf = (use: KnockOutHitRolls) => ({
        ...useHitsOf(use),
        ...(reducesHit && { itemHits: hitsInBodyStateOf(use, "heldItem") }),
    })
    const variesBySubstituteHits = uses.some(
        ({ bySubstituteHits }) => bySubstituteHits.length > 0,
    )
    const bySubstituteHitsOf = (use: KnockOutUseRolls) =>
        variesBySubstituteHits && {
            // 変わらない使用でも省くと、撃破判定の検証で渡し忘れとして弾かれる
            usesBySubstituteHits: use.rolls.plain.map((_, index) =>
                hitsWithItemOf(use.bySubstituteHits[index] ?? use),
            ),
        }
    const singleUseOf = (use: KnockOutUseRolls) => ({
        ...hitsWithItemOf(use),
        ...bySubstituteHitsOf(use),
    })
    return {
        ...useHitsOf(rest),
        ...bySubstituteHitsOf(rest),
        ...(!isSameUseRolls(first, rest) && { firstUse: singleUseOf(first) }),
        ...(later.length > 0 && { laterUses: later.map(singleUseOf) }),
        ...(substituteHp !== undefined && { substituteHp }),
        ...(input.defenderState?.endured === true && { endured: true }),
        maxHp,
        ...(survivesAtFullHpByAbility(
            combatCtx.effectiveDefenderAbilityId,
            combatCtx,
        ) && { survivesAtFullHp: true }),
        ...(residualDamage !== undefined && {
            hpChanges: {
                beforeFirstUse: residualDamage.beforeFirstUse.map(
                    ({ hpChange }) => hpChange,
                ),
                betweenUses: residualDamage.betweenUses.map((changes) =>
                    changes.map(({ hpChange }) => hpChange),
                ),
            },
        }),
        ...(item !== undefined && { item }),
    }
}

/**
 * 撃破判定に入れる定数ダメージを、受ける順に出どころつきで返す。定数ダメージを入れない入力なら undefined を返す。
 * @throws 定数ダメージの入力がオブジェクトでないか、範囲の外であるか、防御側の状態と合わない場合。
 */
export const calculateResidualDamage = (
    input: CalculateDamageInput,
): ResidualDamage | undefined =>
    residualDamageOf(resolveCombatContext(toCombatContext(input)), input)

/** 技が参照する能力値から、攻撃に使う値と防御に使う値を取得する。 */
export const calculateAD = (
    move: Move,
    attacker: PokemonReal,
    defender: PokemonReal,
) => {
    if (move.category !== "physical" && move.category !== "special")
        throw new Error("Invalid move category")
    const attackStat = getAttackStatRef(move)
    const attackSource = attackStat.side === "attacker" ? attacker : defender
    return {
        a: attackSource.realStats[attackStat.key],
        d: defender.realStats[getDefenseStatKey(move)],
    }
}

/** 技・指定回数・攻撃側特性・対戦形式から、防御側に当たる回数を決定する。 */
export const resolveHitCount = (
    ctx: ResolvedCombatContext,
    hits?: number,
    battleFormat?: BattleFormat,
    isLoneTarget?: boolean,
): number => {
    const splitsHits =
        ctx.move.splitsHitsAmongFoes === true &&
        hasSeveralTargetsInDoubles(battleFormat, isLoneTarget)
    const {
        min: minByMove,
        max,
        default: defaultHits,
    } = ctx.move.hits ?? SINGLE_HIT_RANGE
    const min = splitsHits ? SINGLE_HIT_RANGE.min : minByMove
    if (
        hits !== undefined &&
        (!Number.isInteger(hits) || hits < min || hits > max)
    )
        throw new Error(`Invalid hits: ${hits}`)
    // スキルリンクは入力の hits より優先する。確定急所が isCritical を無視するのと同じ扱い
    // 発を分けるときに最高回数にしないのは、スキルリンクが発の総数を決めるだけで、相手ごとの割り振りを変えないため
    if (!splitsHits && forcesMaxHitsByAbility(ctx.attacker.abilityId, ctx))
        return max
    return hits ?? defaultHits ?? min
}

export const isExplosiveMoveBlocked = (ctx: ResolvedCombatContext): boolean =>
    ctx.move.flags?.includes("explosive") === true &&
    // かたやぶりの技には効かないので、場全体に効くとくせいでもノーてんきと違い実効とくせいを読む
    (blocksExplosiveMovesByAbility(ctx.attacker.abilityId) ||
        blocksExplosiveMovesByAbility(ctx.effectiveDefenderAbilityId))

const hasSeveralTargetsInDoubles = (
    battleFormat?: BattleFormat,
    isLoneTarget?: boolean,
): boolean => battleFormat === "doubles" && isLoneTarget !== true

/** ダブルバトルで複数対象補正を適用する技かどうかを判定する。 */
export const isSpreadHit = (
    move: Move,
    battleFormat?: BattleFormat,
    isLoneTarget?: boolean,
): boolean =>
    hasSeveralTargetsInDoubles(battleFormat, isLoneTarget) &&
    move.range !== undefined &&
    SPREAD_RANGES.includes(move.range)

/** 技の状態依存威力補正を取得する。 */
export const getStatusPowerModifier = (
    move: Move,
    attackerStatus?: StatusCondition,
    defenderStatus?: StatusCondition,
): number => {
    const rule = move.statusPower
    if (rule === undefined) return 1.0
    if (!STATUS_POWER_SIDES.includes(rule.side))
        throw new Error(`Invalid statusPower side: ${rule.side}`)
    const status = rule.side === "attacker" ? attackerStatus : defenderStatus
    if (status === undefined) return 1.0
    return rule.conditions.includes(status) ? rule.modifier : 1.0
}

/** 残り HP を半分にする固定ダメージ技の除数。 */
const HALF_REMAINING_HP_DIVISOR = 2
/** 残り HP の半分を固定ダメージとするときの下限。 */
const HALF_REMAINING_HP_MINIMUM = 1
/** 相手の残り HP が自分の残り HP 以下のときの固定ダメージ。 */
const NO_FIXED_DAMAGE = 0
/** カウンター・ミラーコートが受けたダメージに掛ける倍率。 */
const DOUBLE_DAMAGE_TAKEN_MULTIPLIER = 2
/** メタルバースト・ほうふくが受けたダメージに掛ける倍率。 */
const ONE_AND_A_HALF_DAMAGE_TAKEN_MULTIPLIER = 1.5

export interface FixedDamageContext {
    attackerCurrentHp: number
    defenderCurrentHp: number
    damageTakenThisTurn: number
}

/** 固定ダメージ種別ごとのダメージ計算規則。 */
interface FixedDamageRule {
    /** 防御側の残り HP によって、同じ技の次のヒットの値が変わるか。 */
    readonly dependsOnDefenderCurrentHp: boolean
    readonly calculate: (ctx: FixedDamageContext) => number
}

/**
 * 固定ダメージの種別ごとにダメージ計算規則を対応付ける。
 */
const fixedDamageRules = {
    level: {
        dependsOnDefenderCurrentHp: false,
        calculate: () => POKEMON_CHAMPIONS_LEVEL,
    },
    "half-remaining-hp": {
        dependsOnDefenderCurrentHp: true,
        calculate: ({ defenderCurrentHp }) =>
            Math.max(
                Math.floor(defenderCurrentHp / HALF_REMAINING_HP_DIVISOR),
                HALF_REMAINING_HP_MINIMUM,
            ),
    },
    "target-remaining-hp": {
        dependsOnDefenderCurrentHp: true,
        calculate: ({ defenderCurrentHp }) => defenderCurrentHp,
    },
    "main-remaining-hp": {
        dependsOnDefenderCurrentHp: false,
        calculate: ({ attackerCurrentHp }) => attackerCurrentHp,
    },
    // 相手の残り HP が自分以下なら技そのものが失敗する
    "hp-difference": {
        dependsOnDefenderCurrentHp: true,
        calculate: ({ attackerCurrentHp, defenderCurrentHp }) =>
            Math.max(defenderCurrentHp - attackerCurrentHp, NO_FIXED_DAMAGE),
    },
    "double-damage-taken": {
        dependsOnDefenderCurrentHp: false,
        calculate: ({ damageTakenThisTurn }) =>
            damageTakenThisTurn * DOUBLE_DAMAGE_TAKEN_MULTIPLIER,
    },
    // 端数の扱いは出典に記述が無いため切り捨てる
    "one-and-a-half-damage-taken": {
        dependsOnDefenderCurrentHp: false,
        calculate: ({ damageTakenThisTurn }) =>
            Math.floor(
                damageTakenThisTurn * ONE_AND_A_HALF_DAMAGE_TAKEN_MULTIPLIER,
            ),
    },
} satisfies Record<FixedDamageId, FixedDamageRule>

/**
 * 固定ダメージの種別と両者の残り HP からダメージを計算する。
 * @throws 未定義の固定ダメージ種別が指定された場合
 */
export const calculateFixedDamage = (
    fixedDamageId: FixedDamageId,
    ctx: FixedDamageContext,
): number => {
    const rule = lookupRule(fixedDamageRules, fixedDamageId)
    if (rule === undefined)
        throw new Error(`Invalid fixedDamage: ${fixedDamageId}`)
    return rule.calculate(ctx)
}

/**
 * 固定ダメージをヒットごとに返す。
 * 防御側の残り HP に依存しない技は、途中で倒れる見込みでも予定された全ヒットを返す。
 * 生存効果が 1 発目を防いだときも、2 発目以降が発生するためである。
 */
const calculateFixedDamageForHits = (
    fixedDamageId: FixedDamageId,
    ctx: FixedDamageContext,
    hitCount: number,
): number[] => {
    const rule = lookupRule(fixedDamageRules, fixedDamageId)
    if (rule === undefined)
        throw new Error(`Invalid fixedDamage: ${fixedDamageId}`)
    if (rule.dependsOnDefenderCurrentHp === false)
        return Array.from({ length: hitCount }, () => rule.calculate(ctx))

    // 生存効果の適用後 HP を次のヒットへ渡す状態遷移は、現行のダメージ分布では表せない。
    // 残り HP 依存の固定ダメージは従来どおり、元の HP から順に計算する。
    let defenderCurrentHp = ctx.defenderCurrentHp
    const damages: number[] = []
    for (let hit = 0; hit < hitCount && defenderCurrentHp > 0; hit++) {
        const damage = rule.calculate({
            ...ctx,
            defenderCurrentHp,
        })
        damages.push(damage)
        defenderCurrentHp -= damage
    }
    return damages
}

const isSameTypeAttack = (ctx: ResolvedCombatContext): boolean =>
    ctx.move.type !== TYPELESS && ctx.attacker.types.includes(ctx.move.type)

/** 技と攻撃側のタイプ・特性からタイプ一致補正値を取得する。 */
export const getSameTypeAttackBonus = (
    ctx: ResolvedCombatContext,
    abilityId?: AbilityId,
) => {
    if (!isSameTypeAttack(ctx)) return 1.0
    if (abilityId !== undefined) {
        const override = getAttackerStabValue(abilityId, ctx)
        if (override !== undefined) return override
    }
    return SAME_ATTACK_BONUS
}

/** こんらんで自分を攻撃するときの威力。 */
const CONFUSION_POWER = 40

/** どの補正も受けない攻撃に使う補正値。 */
const NO_MODIFIERS: ResolvedDamageModifiers = {
    power: {
        attackerAbility: 1.0,
        allyAbility: 1.0,
        defenderAbility: 1.0,
        attackerItem: 1.0,
        attackerTerrain: 1.0,
        defenderTerrain: 1.0,
    },
    spread: 1.0,
    weather: { weaken: 1.0, strengthen: 1.0 },
    defenseless: 1.0,
    critical: 1.0,
    stab: 1.0,
    typeEffectiveness: 1.0,
    burn: 1.0,
    finalDamage: {
        attackerAbility: 1.0,
        defenderAbility: 1.0,
        attackerItem: 1.0,
        defenderItem: 1.0,
        sniperCritical: 1.0,
        screen: 1.0,
        friendGuard: 1.0,
        minimize: 1.0,
        protectPierce: 1.0,
    },
}

/**
 * こんらんで自分を攻撃したときのダメージを 16 通り返す。
 * タイプを持たない威力 40 の物理攻撃で、自分のこうげきとぼうぎょをランク補正込みで使う。
 * 急所に当たらず、タイプ一致・相性・やけど・とくせい・持ち物・天候のどれも掛からない。
 */
export const calculateConfusionSelfDamage = (
    pokemon: BattlePokemon,
): number[] => {
    const { realStats, ranks } = resolveBattlePokemon("self", pokemon)
    return calculateSingleHitRolls({
        power: CONFUSION_POWER,
        attack: Math.floor(realStats.a * rankMultiplier(ranks.a)),
        defense: Math.floor(realStats.b * rankMultiplier(ranks.b)),
        parentalBondModifier: 1.0,
        modifiers: NO_MODIFIERS,
    })
}

import {
    type AbilityId,
    forcesMaxHitsByAbility,
    getAttackerAttackModifier,
    getAttackerDamageModifier,
    getAttackerPowerModifier,
    getAttackerStabValue,
    getDefenderDamageModifier,
    getDefenderDefenseModifier,
    getDefenderPowerModifier,
    getParentalBondSecondHitModifier,
    getSniperCriticalDamageModifier,
    ignoresScreensByAbility,
    isParentalBond,
    piercesProtectByAbility,
} from "@/domain/ability"
import type { CombatContext } from "@/domain/combat-context"
import { getCriticalRate, resolveCriticalHit } from "@/domain/critical"
import { type BattleFormat, POKEMON_CHAMPIONS_LEVEL } from "@/domain/foundation"
import { isGrounded } from "@/domain/grounded"
import {
    getAttackerItemAttackModifier,
    getAttackerItemDamageModifier,
    getAttackerItemPowerModifier,
    getDefenderItemDamageModifier,
    getDefenderItemDefenseModifier,
} from "@/domain/item"
import {
    type FixedDamageId,
    getMoves,
    type Move,
    type MoveId,
    type Power,
    type PowerConditionId,
    type PowerFormulaId,
    SPREAD_RANGES,
    STATUS_POWER_SIDES,
} from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import { getScreenModifier, type ScreenState } from "@/domain/screen"
import {
    getTerrainAttackerPowerModifier,
    getTerrainDefenderPowerModifier,
    type TerrainId,
} from "@/domain/terrain"
import { NO_EFFECT } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"
import {
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherWeaken,
    type WeatherId,
} from "@/domain/weather"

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

/** 通常のタイプ一致技に掛けるダメージ補正。 */
const SAME_ATTACK_BONUS = 1.5
/** 急所時に掛けるダメージ補正。 */
const CRITICAL_MODIFIER = 1.5
/** やけど状態の物理技に掛けるダメージ補正。 */
const BURN_MODIFIER = 0.5
/** 【8】の下限。現行データでは到達しない【2】【4】【6】にも pokewiki の式に従って適用する。 */
const LOWER_LIMIT = 1
/** ダブルバトルで複数の相手に当たる技へ掛ける補正。 */
const SPREAD_MODIFIER = 0.75
/** 補正値を表す固定小数点数の基準値。 */
const MODIFIER_SCALE = 4096
/** フレンドガードが受ける側のダメージに掛ける補正。 */
const FRIEND_GUARD_MODIFIER = 3072 / 4096
/** てだすけを受けた技に掛ける威力補正。 */
const HELPING_HAND_MODIFIER = 1.5
/** ちいさくなる状態の相手に掛けるダメージ補正。 */
const MINIMIZE_DAMAGE_MODIFIER = 8192 / 4096
/** まもるを貫通する技が受けるダメージ補正。 */
const PROTECT_PIERCE_MODIFIER = 1024 / 4096
/** きょけんとつげき後の無防備な対象へ掛けるダメージ補正。 */
const DEFENSELESS_MODIFIER = 8192 / 4096
/** ダメージ乱数のロール数。85% から 100% までの 16 通りを使用する。 */
const DAMAGE_ROLL_COUNT = 16
/** 連続技でない技に適用する攻撃回数の範囲。 */
const SINGLE_HIT_RANGE = { min: 1, max: 1 }

/** 五捨五超入する。小数部が 0.5 を超えるときのみ切り上げ、0.5 ちょうど以下は切り捨てる。 */
const roundHalfDown = (x: number) => {
    const floor = Math.floor(x)
    return x - floor > 0.5 ? floor + 1 : floor
}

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

/** 能力ランクから補正値を取得する。正は (2+rank)/2、負は 2/(2+|rank|)。 */
export const rankMultiplier = (rank: number): number => {
    if (rank >= 0) return (2 + rank) / 2
    return 2 / (2 + Math.abs(rank))
}

export interface Ranks {
    a?: number
    b?: number
    c?: number
    d?: number
    s?: number
}

/** ダメージ計算に影響する、防御対象の一時的な戦闘状態。 */
export interface DefenderTransientState {
    minimized?: boolean
    protected?: boolean
    /** きょけんとつげきを使った直後の状態。 */
    defenseless?: boolean
}

export interface CalculateDamageInput {
    moveId: MoveId
    attacker: PokemonReal
    defender: PokemonReal
    weatherId?: WeatherId
    terrainId?: TerrainId
    battleFormat?: BattleFormat
    /** 対象が場に 1 体しかいない状況。まもるや相性で 1 体にしか当たらない場合は該当しない */
    isLoneTarget?: boolean
    screens?: ScreenState
    isFriendGuarded?: boolean
    /** 攻撃側が味方のてだすけを受けている状態。 */
    isHelpingHand?: boolean
    isCritical?: boolean
    criticalStage?: number
    attackerStatus?: StatusCondition
    defenderStatus?: StatusCondition
    attackerRanks?: Ranks
    defenderRanks?: Ranks
    /** 攻撃側の現在 HP。省略時は最大 HP。1 以上 最大 HP 以下の整数 */
    attackerCurrentHp?: number
    /** 防御側の現在 HP。省略時は最大 HP。1 以上 最大 HP 以下の整数 */
    defenderCurrentHp?: number
    /** 防御側がこのターン交代で場に出てきた状態。 */
    isDefenderSwitchedIn?: boolean
    defenderState?: DefenderTransientState
    /** 攻撃側が防御側より後に行動する状態。 */
    isAttackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    isAttackerDamagedThisTurn?: boolean
    /** 連続技の回数。省略時は最小回数、スキルリンク持ちは最高回数 */
    hits?: number
}

export interface SingleHitDamageInput {
    power: Power
    attack: number
    defense: number
    parentalBondModifier: number
    modifiers: ResolvedDamageModifiers
}

export interface ResolveCombatStatsInput {
    weatherId?: WeatherId | undefined
    attackerRanks?: Ranks | undefined
    defenderRanks?: Ranks | undefined
    isCriticalHit: boolean
}

export interface ResolvedCombatStats {
    attack: number
    defense: number
}

/** 技に使用する最終攻撃・最終防御を解決する。 */
export const resolveCombatStats = (
    ctx: CombatContext,
    {
        weatherId,
        attackerRanks,
        defenderRanks,
        isCriticalHit,
    }: ResolveCombatStatsInput,
): ResolvedCombatStats => {
    const { move, attacker, defender } = ctx
    const ad = calculateAD(move, attacker, defender)

    // 能力ランク補正: こうげき、とくこう（急所時は不利ランクを無視）
    const attackRankRaw =
        move.category === "physical"
            ? (attackerRanks?.a ?? 0)
            : (attackerRanks?.c ?? 0)
    const attackRank = isCriticalHit
        ? Math.max(attackRankRaw, 0)
        : attackRankRaw
    const rankedAttack = Math.floor(ad.a * rankMultiplier(attackRank))
    const attackModifier =
        getAttackerAttackModifier(attacker.abilityId, ctx) *
        getAttackerItemAttackModifier(attacker.itemId, ctx)
    const attack = Math.max(
        roundHalfDown(rankedAttack * attackModifier),
        LOWER_LIMIT,
    )

    // 能力ランク補正: ぼうぎょ、とくぼう（急所時は有利ランクを無視）
    const defenseRankRaw =
        move.category === "physical"
            ? (defenderRanks?.b ?? 0)
            : (defenderRanks?.d ?? 0)
    const defenseRank = isCriticalHit
        ? Math.min(defenseRankRaw, 0)
        : defenseRankRaw
    const rankedDefense = Math.floor(ad.d * rankMultiplier(defenseRank))
    const baseDefense = weatherId
        ? getWeatherDefenseBoost(
              weatherId,
              defender.types,
              move.category,
              rankedDefense,
          )
        : rankedDefense
    const defenseModifier =
        getDefenderDefenseModifier(defender.abilityId, ctx) *
        getDefenderItemDefenseModifier(defender.itemId, ctx)
    const defense = Math.max(
        roundHalfDown(baseDefense * defenseModifier),
        LOWER_LIMIT,
    )

    return { attack, defense }
}

export interface ResolveDamageModifiersInput {
    moveId: MoveId
    weatherId?: WeatherId | undefined
    terrainId?: TerrainId | undefined
    battleFormat?: BattleFormat | undefined
    isLoneTarget?: boolean | undefined
    screens?: ScreenState | undefined
    isFriendGuarded?: boolean | undefined
    isHelpingHand?: boolean | undefined
    attackerStatus?: StatusCondition | undefined
    defenderStatus?: StatusCondition | undefined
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
    ctx: CombatContext,
    defenderState: DefenderTransientState | undefined,
): ResolvedDefenderEffects => {
    const { attacker, move } = ctx
    const protectedByMove = defenderState?.protected === true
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

export interface PowerModifiers {
    attackerAbility: number
    defenderAbility: number
    attackerItem: number
    attackerTerrain: number
    defenderTerrain: number
    helpingHand?: number
    statusPower?: number
    conditionalPower?: number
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
    protectPierce: number
    finalDamage: FinalDamageModifiers
}

export interface ResolvedDamageState {
    modifiers: ResolvedDamageModifiers
    isSpreadHit: boolean
}

/** 威力補正を既存の順序どおりに掛け合わせる。 */
const combinePowerModifiers = (power: PowerModifiers): number =>
    power.attackerAbility *
    power.defenderAbility *
    power.attackerItem *
    power.attackerTerrain *
    power.defenderTerrain *
    (power.helpingHand ?? 1.0) *
    (power.statusPower ?? 1.0) *
    (power.conditionalPower ?? 1.0)

/**
 * 最終ダメージ補正を仕様上の順序で固定小数点数へ掛け、補正ごとに四捨五入する。
 * 最終ダメージへ掛ける際の五捨五超入とは丸め規則が異なる。
 */
const combineFinalDamageModifiers = (
    finalDamage: FinalDamageModifiers,
): number => {
    const orderedModifiers = [
        finalDamage.screen,
        finalDamage.attackerAbility,
        finalDamage.sniperCritical,
        finalDamage.friendGuard,
        finalDamage.defenderAbility,
        finalDamage.attackerItem,
        finalDamage.defenderItem,
        finalDamage.minimize,
    ]
    const combined = orderedModifiers.reduce((modifier, value) => {
        const fixedPointValue = Math.round(value * MODIFIER_SCALE)
        return Math.round((modifier * fixedPointValue) / MODIFIER_SCALE)
    }, MODIFIER_SCALE)
    return combined / MODIFIER_SCALE
}

/**
 * 技・場・ポケモンの状態から、ダメージ式の各段階で用いる補正値を解決する。
 * @returns 補正値と、複数対象補正を適用するかどうか。
 */
export const resolveDamageModifiers = (
    ctx: CombatContext,
    {
        moveId,
        weatherId,
        terrainId,
        battleFormat,
        isLoneTarget,
        screens,
        isFriendGuarded,
        isHelpingHand,
        attackerStatus,
        defenderStatus,
        isCriticalHit,
        typeEffectiveness,
        defenderEffects,
    }: ResolveDamageModifiersInput,
): ResolvedDamageState => {
    const { move, attacker, defender } = ctx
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
        attackerStatus === "burn" &&
        move.category === "physical" &&
        move.ignoresBurn !== true
            ? BURN_MODIFIER
            : 1.0
    const stab = getSameTypeAttackBonus(ctx, attacker.abilityId)
    const terrainAttackerPower =
        terrainId !== undefined && isGrounded(attacker)
            ? getTerrainAttackerPowerModifier(terrainId, move.type)
            : 1.0
    const terrainDefenderPower =
        terrainId !== undefined && isGrounded(defender)
            ? getTerrainDefenderPowerModifier(terrainId, moveId, move.type)
            : 1.0
    // 急所とすりぬけは壁を貫通する。フレンドガードは同じ条件では貫通されない
    const screen =
        isCriticalHit || ignoresScreensByAbility(attacker.abilityId, ctx)
            ? 1.0
            : getScreenModifier(screens ?? {}, move.category, battleFormat)
    const friendGuard = isFriendGuarded === true ? FRIEND_GUARD_MODIFIER : 1.0

    const modifiers: ResolvedDamageModifiers = {
        power: {
            attackerAbility: getAttackerPowerModifier(attacker.abilityId, ctx),
            defenderAbility: getDefenderPowerModifier(defender.abilityId, ctx),
            attackerItem: getAttackerItemPowerModifier(attacker.itemId, ctx),
            attackerTerrain: terrainAttackerPower,
            defenderTerrain: terrainDefenderPower,
            helpingHand: isHelpingHand === true ? HELPING_HAND_MODIFIER : 1.0,
            statusPower: getStatusPowerModifier(
                move,
                attackerStatus,
                defenderStatus,
            ),
            conditionalPower: getConditionalPowerModifier(move, ctx),
        },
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
        protectPierce:
            defenderEffects.protection === "pierced"
                ? PROTECT_PIERCE_MODIFIER
                : 1.0,
        finalDamage: {
            attackerAbility: getAttackerDamageModifier(
                attacker.abilityId,
                ctx,
                typeEffectiveness,
            ),
            defenderAbility: getDefenderDamageModifier(
                defender.abilityId,
                ctx,
                typeEffectiveness,
            ),
            attackerItem: getAttackerItemDamageModifier(
                attacker.itemId,
                ctx,
                typeEffectiveness,
            ),
            defenderItem: getDefenderItemDamageModifier(
                defender.itemId,
                ctx,
                typeEffectiveness,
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
    const levelFactor = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2) // 【1】
    const finalPower = Math.max(
        roundHalfDown(power * powerModifier),
        LOWER_LIMIT,
    )
    const scaledByPowerAttackDefense = Math.floor(
        (levelFactor * finalPower * attack) / defense,
    ) // 【2】
    const baseDamage = Math.floor(scaledByPowerAttackDefense / 50 + 2) // 【3】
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
        const random = (i + 85) / 100
        const afterRandom = Math.floor(afterCritical * random) // 【10】
        const afterSameTypeAttackBonus = roundHalfDown(
            afterRandom * modifiers.stab,
        ) // 【11】
        const afterTypeEffectiveness = Math.floor(
            afterSameTypeAttackBonus * modifiers.typeEffectiveness,
        ) // 【12】
        const afterBurn = roundHalfDown(afterTypeEffectiveness * modifiers.burn) // 【13】
        const finalDamage = roundHalfDown(afterBurn * damageModifier) // 【14】
        const afterProtect = roundHalfDown(
            finalDamage * modifiers.protectPierce,
        ) // 【15】
        // 【15】Z技・ダイマックス技にまもるはポケモンチャンピオンズで未実装
        if (modifiers.typeEffectiveness === NO_EFFECT) return afterProtect
        // 【16】おやこあいは合算前に発ごとの下限を適用する
        return Math.max(afterProtect, LOWER_LIMIT)
    })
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
 *    15. × ふかしのこぶし・かんつうドリルの接触技にまもる 1024/4096 -> 五捨五超入
 *    16. 1 より小さければ 1 にする // タイプ相性が 0 のときは 0 のまま
 * @todo 連続技の乱数は現在、各発で同じインデックスのロールを合算している。
 *       正確なダメージ分布やKO確率を扱う場合は、発ごとの独立したロールの組み合わせを計算する。
 * @see https://champions.pokewiki.net/%E3%83%80%E3%83%A1%E3%83%BC%E3%82%B8%E8%A8%88%E7%AE%97%E5%BC%8F
 */
export const calculateDamage = ({
    moveId,
    attacker,
    defender,
    weatherId,
    terrainId,
    battleFormat,
    isLoneTarget,
    screens,
    isFriendGuarded,
    isHelpingHand,
    isCritical,
    criticalStage,
    attackerStatus,
    defenderStatus,
    attackerRanks,
    defenderRanks,
    attackerCurrentHp: inputAttackerCurrentHp,
    defenderCurrentHp: inputDefenderCurrentHp,
    isDefenderSwitchedIn,
    defenderState,
    isAttackerMovingAfterDefender,
    isAttackerDamagedThisTurn,
    hits,
}: CalculateDamageInput) => {
    const move = getMoves(moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${moveId}`)

    const attackerCurrentHp = resolveCurrentHp(
        attacker.realStats.h,
        inputAttackerCurrentHp,
    )
    const defenderCurrentHp = resolveCurrentHp(
        defender.realStats.h,
        inputDefenderCurrentHp,
    )
    const attackerSpeed = resolveSpeed(
        attacker.realStats.s,
        attackerRanks?.s,
        attackerStatus,
    )
    const defenderSpeed = resolveSpeed(
        defender.realStats.s,
        defenderRanks?.s,
        defenderStatus,
    )

    const combatCtx: CombatContext = {
        move,
        attacker,
        defender,
        attackerCurrentHp,
        defenderCurrentHp,
        defenderSwitchedIn: isDefenderSwitchedIn === true,
        attackerMovingAfterDefender: isAttackerMovingAfterDefender === true,
        attackerDamagedThisTurn: isAttackerDamagedThisTurn === true,
        attackerSpeed,
        defenderSpeed,
        attackerRaisedRankTotal: sumRaisedRanks(attackerRanks),
    }
    const hitCount = resolveHitCount(combatCtx, hits)

    // calculateAD は物理・特殊以外で throw するため、変化技はその手前で返す
    if (move.category === "status") return uniformRolls(0)

    // 固定ダメージ技もまもりを貫通しないため、fixedDamage の判定より手前に置く
    const defenderEffects = resolveDefenderEffects(combatCtx, defenderState)
    if (defenderEffects.kind === "blocked") return uniformRolls(0)

    const typeEffectiveness = getFinalTypeEffectiveness(combatCtx)

    if (move.fixedDamage !== undefined) {
        // 固定ダメージはどの補正も受けないが、相性・とくせいによる無効だけは 0 になる
        return uniformRolls(
            typeEffectiveness === NO_EFFECT
                ? 0
                : calculateFixedDamageForHits(
                      move.fixedDamage,
                      defenderCurrentHp,
                      isParentalBond(attacker.abilityId) ? 2 : 1,
                  ),
        )
    }

    // 急所補正
    const criticalRate = getCriticalRate(combatCtx, criticalStage)
    const isCriticalHit = resolveCriticalHit(criticalRate, isCritical)
    const { attack, defense } = resolveCombatStats(combatCtx, {
        weatherId,
        attackerRanks,
        defenderRanks,
        isCriticalHit,
    })
    const { modifiers, isSpreadHit: spreadHit } = resolveDamageModifiers(
        combatCtx,
        {
            moveId,
            weatherId,
            terrainId,
            battleFormat,
            isLoneTarget,
            screens,
            isFriendGuarded,
            isHelpingHand,
            attackerStatus,
            defenderStatus,
            isCriticalHit,
            typeEffectiveness,
            defenderEffects,
        },
    )
    const singleHitInput = {
        attack,
        defense,
        modifiers,
    }

    const basePower = resolvePower(move, combatCtx)

    const total = Array.from({ length: hitCount }, (_, i) =>
        calculateSingleHitRolls({
            ...singleHitInput,
            power: basePower + (move.powerIncrement ?? 0) * i,
            parentalBondModifier: 1.0,
        }),
    ).reduce(sumRolls, uniformRolls(0))

    // 回数ではなく技の性質で判定する。ネズミざんが1回しか当たらなくても おやこあい は乗らない
    const isMultiHitMove = move.hits !== undefined
    if (isMultiHitMove || spreadHit || !isParentalBond(attacker.abilityId))
        return total

    const secondHit = calculateSingleHitRolls({
        ...singleHitInput,
        power: basePower,
        parentalBondModifier: getParentalBondSecondHitModifier(
            attacker.abilityId,
        ),
    })
    return sumRolls(total, secondHit)
}

/** 技の分類に応じて、攻撃側の攻撃値と防御側の防御値を取得する。 */
export const calculateAD = (
    move: Move,
    attacker: PokemonReal,
    defender: PokemonReal,
) => {
    if (move.category === "physical")
        return { a: attacker.realStats.a, d: defender.realStats.b }
    else if (move.category === "special")
        return { a: attacker.realStats.c, d: defender.realStats.d }
    throw new Error("Invalid move category")
}

/** 技・指定回数・攻撃側特性から実際の攻撃回数を決定する。 */
export const resolveHitCount = (ctx: CombatContext, hits?: number): number => {
    const { min, max } = ctx.move.hits ?? SINGLE_HIT_RANGE
    if (
        hits !== undefined &&
        (!Number.isInteger(hits) || hits < min || hits > max)
    )
        throw new Error(`Invalid hits: ${hits}`)
    // スキルリンクは入力の hits より優先する。確定急所が isCritical を無視するのと同じ扱い
    if (forcesMaxHitsByAbility(ctx.attacker.abilityId, ctx)) return max
    return hits ?? min
}

/** 現在 HP として受け付ける最小値。 */
const MINIMUM_CURRENT_HP = 1

/**
 * 最大 HP と任意の現在 HP から、検証済みの現在 HP を取得する。
 * @throws 現在 HP が整数でない、または 1 から最大 HP の範囲外の場合。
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

/** ダブルバトルで複数対象補正を適用する技かどうかを判定する。 */
const PARALYSIS_SPEED_DIVISOR = 2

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

const RANK_KEYS: readonly (keyof Ranks)[] = ["a", "b", "c", "d", "s"]

export const sumRaisedRanks = (ranks?: Ranks): number =>
    RANK_KEYS.reduce((total, key) => total + Math.max(ranks?.[key] ?? 0, 0), 0)

/** ダブルバトルで複数対象補正を適用する技かどうかを判定する。 */
export const isSpreadHit = (
    move: Move,
    battleFormat?: BattleFormat,
    isLoneTarget?: boolean,
): boolean => {
    if (battleFormat !== "doubles") return false
    if (isLoneTarget === true) return false
    return move.range !== undefined && SPREAD_RANGES.includes(move.range)
}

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

/** 威力の計算式で保証する最小威力。 */
const MINIMUM_POWER = 1
const INVERSE_SPEED_POWER_FACTOR = 25
const INVERSE_SPEED_POWER_LIMIT = 150
const POWER_PER_RAISED_RANK = 20

const SPEED_RATIO_POWER_TIERS: readonly { minRatio: number; power: Power }[] = [
    { minRatio: 4, power: 150 },
    { minRatio: 3, power: 120 },
    { minRatio: 2, power: 80 },
    { minRatio: 1, power: 60 },
]
const MINIMUM_SPEED_RATIO_POWER = 40

const attackerSpeedOf = (ctx: CombatContext) =>
    ctx.attackerSpeed ?? ctx.attacker.realStats.s
const defenderSpeedOf = (ctx: CombatContext) =>
    ctx.defenderSpeed ?? ctx.defender.realStats.s

const WEIGHT_POWER_TIERS: readonly { minWeight: number; power: Power }[] = [
    { minWeight: 200, power: 120 },
    { minWeight: 100, power: 100 },
    { minWeight: 50, power: 80 },
    { minWeight: 25, power: 60 },
    { minWeight: 10, power: 40 },
]
const MINIMUM_WEIGHT_POWER = 20

// 上の 2 つと不等号の向きが逆。find は最初に一致した段階を採るので比の小さい順に並べる
const WEIGHT_RATIO_POWER_TIERS: readonly { maxRatio: number; power: Power }[] =
    [
        { maxRatio: 1 / 5, power: 120 },
        { maxRatio: 1 / 4, power: 100 },
        { maxRatio: 1 / 3, power: 80 },
        { maxRatio: 1 / 2, power: 60 },
    ]
const MINIMUM_WEIGHT_RATIO_POWER = 40

/** 技の基礎威力を戦闘状態から計算する規則。 */
type PowerFormulaRule = (power: Power, ctx: CombatContext) => Power

/** 基礎威力の式 ID と計算規則の対応表。 */
const powerFormulaRules: Record<PowerFormulaId, PowerFormulaRule> = {
    "remaining-hp-ratio": (power, { attacker, attackerCurrentHp }) => {
        const maxHp = attacker.realStats.h
        return Math.max(
            Math.floor((power * (attackerCurrentHp ?? maxHp)) / maxHp),
            MINIMUM_POWER,
        )
    },
    "inverse-speed-ratio": (_power, ctx) =>
        Math.min(
            Math.floor(
                (INVERSE_SPEED_POWER_FACTOR * defenderSpeedOf(ctx)) /
                    attackerSpeedOf(ctx),
            ) + 1,
            INVERSE_SPEED_POWER_LIMIT,
        ),
    "speed-ratio-tiers": (_power, ctx) => {
        const ratio = attackerSpeedOf(ctx) / defenderSpeedOf(ctx)
        return (
            SPEED_RATIO_POWER_TIERS.find(({ minRatio }) => ratio >= minRatio)
                ?.power ?? MINIMUM_SPEED_RATIO_POWER
        )
    },
    "target-weight-tiers": (_power, { defender }) =>
        WEIGHT_POWER_TIERS.find(({ minWeight }) => defender.weight >= minWeight)
            ?.power ?? MINIMUM_WEIGHT_POWER,
    "weight-ratio-tiers": (_power, { attacker, defender }) => {
        const ratio = defender.weight / attacker.weight
        return (
            WEIGHT_RATIO_POWER_TIERS.find(({ maxRatio }) => ratio <= maxRatio)
                ?.power ?? MINIMUM_WEIGHT_RATIO_POWER
        )
    },
    "raised-rank-total": (power, { attackerRaisedRankTotal }) =>
        power + POWER_PER_RAISED_RANK * (attackerRaisedRankTotal ?? 0),
}

/** 指定された基礎威力の式を適用する。 */
const applyPowerFormula = (
    formulaId: PowerFormulaId,
    power: Power,
    ctx: CombatContext,
): Power => {
    const rule = lookupRule(powerFormulaRules, formulaId)
    if (rule === undefined)
        throw new Error(`Invalid powerFormula: ${formulaId}`)
    return rule(power, ctx)
}

/** 条件付き威力変化を有効にするか判定する規則。 */
type PowerConditionRule = (ctx: CombatContext) => boolean

/** 威力条件 ID と判定規則の対応表。 */
const powerConditionRules: Record<PowerConditionId, PowerConditionRule> = {
    "attacker-has-no-item": ({ attacker }) => attacker.itemId === undefined,
    "defender-has-item": ({ defender }) => defender.itemId !== undefined,
    "attacker-moves-after-defender": ({ attackerMovingAfterDefender }) =>
        attackerMovingAfterDefender === true,
    "attacker-damaged-this-turn": ({ attackerDamagedThisTurn }) =>
        attackerDamagedThisTurn === true,
}

/** 指定された威力条件が戦闘状態で満たされるか判定する。 */
const isPowerConditionMet = (
    conditionId: PowerConditionId,
    ctx: CombatContext,
): boolean => {
    const rule = lookupRule(powerConditionRules, conditionId)
    if (rule === undefined)
        throw new Error(`Invalid powerCondition: ${conditionId}`)
    return rule(ctx)
}

/**
 * 基礎威力の式と条件付き変化を反映した、技の基礎威力を取得する。
 * @throws 未定義の威力式または威力条件が指定された場合。
 */
export const resolvePower = (move: Move, ctx: CombatContext): Power => {
    const base =
        move.powerFormula === undefined
            ? move.power
            : applyPowerFormula(move.powerFormula, move.power, ctx)
    const rule = move.conditionalPower
    if (rule === undefined) return base
    return isPowerConditionMet(rule.condition, ctx)
        ? base * rule.modifier
        : base
}

/** 条件を満たすと【1】の威力補正として掛かる倍率を取得する。 */
export const getConditionalPowerModifier = (
    move: Move,
    ctx: CombatContext,
): number => {
    const rule = move.conditionalPowerModifier
    if (rule === undefined) return 1.0
    return isPowerConditionMet(rule.condition, ctx) ? rule.modifier : 1.0
}

/** 残り HP を半分にする固定ダメージ技の除数。 */
const HALF_REMAINING_HP_DIVISOR = 2
/** 残り HP の半分を固定ダメージとするときの下限。 */
const HALF_REMAINING_HP_MINIMUM = 1

/** 固定ダメージ種別ごとのダメージ計算規則。 */
type FixedDamageRule = (remainingHp: number) => number

/**
 * 固定ダメージの種別ごとにダメージ計算規則を対応付ける。
 */
const fixedDamageRules: Record<FixedDamageId, FixedDamageRule> = {
    level: () => POKEMON_CHAMPIONS_LEVEL,
    "half-remaining-hp": (remainingHp) =>
        Math.max(
            Math.floor(remainingHp / HALF_REMAINING_HP_DIVISOR),
            HALF_REMAINING_HP_MINIMUM,
        ),
}

/**
 * 固定ダメージの種別と対象の残り HP からダメージを計算する。
 * @throws 未定義の固定ダメージ種別が指定された場合
 */
export const calculateFixedDamage = (
    fixedDamageId: FixedDamageId,
    remainingHp: number,
): number => {
    const rule = lookupRule(fixedDamageRules, fixedDamageId)
    if (rule === undefined)
        throw new Error(`Invalid fixedDamage: ${fixedDamageId}`)
    return rule(remainingHp)
}

/**
 * 固定ダメージをヒットごとの残り HP から再計算し、合計を返す。
 */
const calculateFixedDamageForHits = (
    fixedDamageId: FixedDamageId,
    initialRemainingHp: number,
    hitCount: number,
): number => {
    let remainingHp = initialRemainingHp
    let totalDamage = 0
    for (let hit = 0; hit < hitCount && remainingHp > 0; hit++) {
        const damage = calculateFixedDamage(fixedDamageId, remainingHp)
        totalDamage += damage
        remainingHp -= damage
    }
    return totalDamage
}

/** 技と攻撃側のタイプ・特性からタイプ一致補正値を取得する。 */
export const getSameTypeAttackBonus = (
    ctx: CombatContext,
    abilityId?: AbilityId,
) => {
    if (!ctx.attacker.types.includes(ctx.move.type)) return 1.0
    if (abilityId !== undefined) {
        const override = getAttackerStabValue(abilityId, ctx)
        if (override !== undefined) return override
    }
    return SAME_ATTACK_BONUS
}

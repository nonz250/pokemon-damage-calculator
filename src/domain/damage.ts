import {
    type AbilityContext,
    type AbilityId,
    forcesMaxHitsByAbility,
    getAttackerAttackModifier,
    getAttackerDamageModifier,
    getAttackerPowerModifier,
    getAttackerStabValue,
    getDefenderDamageModifier,
    getDefenderDefenseModifier,
    getDefenderPowerModifier,
    getFinalTypeEffectiveness,
    getParentalBondSecondHitModifier,
    getSniperCriticalDamageModifier,
    isParentalBond,
} from "@/domain/ability"
import { getCriticalRate, resolveCriticalHit } from "@/domain/critical"
import { POKEMON_CHAMPIONS_LEVEL } from "@/domain/foundation"
import { isGrounded } from "@/domain/grounded"
import {
    getAttackerItemAttackModifier,
    getAttackerItemDamageModifier,
    getAttackerItemPowerModifier,
    getDefenderItemDamageModifier,
    getDefenderItemDefenseModifier,
    isImmuneByItem,
} from "@/domain/item"
import {
    type FixedDamageId,
    getMoves,
    type Move,
    type MoveId,
    type Power,
    SPREAD_RANGES,
} from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import {
    getTerrainAttackerPowerModifier,
    getTerrainDefenderPowerModifier,
    type TerrainId,
} from "@/domain/terrain"
import { NO_EFFECT } from "@/domain/type"
import {
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherWeaken,
    type WeatherId,
} from "@/domain/weather"

export type BattleFormat = "singles" | "doubles"

export type StatusCondition =
    | "burn"
    | "poison"
    | "badly-poisoned"
    | "paralysis"
    | "sleep"
    | "freeze"

/** 通常のタイプ一致技に掛けるダメージ補正。 */
const SAME_ATTACK_BONUS = 1.5
/** 急所時に掛けるダメージ補正。 */
const CRITICAL_MODIFIER = 1.5
/** やけど状態の物理技に掛けるダメージ補正。 */
const BURN_MODIFIER = 0.5
/** 【8】の下限。現行データでは到達しない【2】【4】【6】にも pokewiki の式に従って適用する。 */
const LOWER_LIMIT = 1
const SPREAD_MODIFIER = 0.75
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

export interface CalculateDamageInput {
    moveId: MoveId
    attacker: PokemonReal
    defender: PokemonReal
    weatherId?: WeatherId
    terrainId?: TerrainId
    battleFormat?: BattleFormat
    /** 対象が場に 1 体しかいない状況。まもるや相性で 1 体にしか当たらない場合は該当しない */
    isLoneTarget?: boolean
    isCritical?: boolean
    criticalStage?: number
    attackerStatus?: StatusCondition
    attackerRanks?: Ranks
    defenderRanks?: Ranks
    /** 連続技の回数。省略時は最小回数、スキルリンク持ちは最高回数 */
    hits?: number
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
 *     8. × きょけんとつげき 8192/4096 -> 五捨五超入 // セグレイブはポケモンチャンピオンズに未内定
 *     9. × 急所補正 6144/4096 -> 五捨五超入
 *    10. × 乱数(0.85, 0.86, …… ,0.99, 1.00 のどれか) -> 切り捨て
 *    11. × タイプ一致(STAB) 6144/4096 -> 五捨五超入
 *    12. × タイプ相性 -> 切り捨て
 *    13. × やけど補正 2048/4096 -> 五捨五超入
 *    14. × ダメージ補正値(【7】) /4096 -> 五捨五超入
 *    15. × Z技・ダイマックス技にまもる 1024/4096 -> 五捨五超入 // ポケモンチャンピオンズには未実装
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
    isCritical,
    criticalStage,
    attackerStatus,
    attackerRanks,
    defenderRanks,
    hits,
}: CalculateDamageInput) => {
    const move = getMoves(moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${moveId}`)

    const abilityCtx: AbilityContext = {
        move,
        attacker,
        defender,
    }
    const hitCount = resolveHitCount(abilityCtx, hits)

    // calculateAD は物理・特殊以外で throw するため、変化技はその手前で返す
    if (move.category === "status") return uniformRolls(0)

    // ふうせんのじめん無効はここで合成する。item.ts が ability.ts に依存しているため、
    // ability.ts の getFinalTypeEffectiveness からもちもののフックを呼べない
    const typeEffectiveness = isImmuneByItem(defender.itemId, abilityCtx)
        ? NO_EFFECT
        : getFinalTypeEffectiveness(abilityCtx)

    if (move.fixedDamage !== undefined) {
        // 固定ダメージはどの補正も受けないが、相性・とくせいによる無効だけは 0 になる
        // 現在 HP の入力がまだ無いため最大 HP を残り HP とみなす
        const remainingHp = defender.realStats.h
        return uniformRolls(
            typeEffectiveness === NO_EFFECT
                ? 0
                : calculateFixedDamageForHits(
                      move.fixedDamage,
                      remainingHp,
                      isParentalBond(attacker.abilityId) ? 2 : 1,
                  ),
        )
    }

    // 補正関連
    // 天気補正
    const weatherWeaken = weatherId
        ? getWeatherWeaken(weatherId, move.type)
        : 1.0
    const weatherStrengthen = weatherId
        ? getWeatherStrengthen(weatherId, move.type)
        : 1.0
    // 複数対象補正
    const spreadHit = isSpreadHit(move, battleFormat, isLoneTarget)
    const spreadModifier = spreadHit ? SPREAD_MODIFIER : 1.0
    // 急所補正
    const criticalRate = getCriticalRate(abilityCtx, criticalStage)
    const isCriticalHit = resolveCriticalHit(criticalRate, isCritical)
    const criticalModifier = isCriticalHit ? CRITICAL_MODIFIER : 1.0
    // やけど補正（物理技のみ）
    const burnModifier =
        attackerStatus === "burn" && move.category === "physical"
            ? BURN_MODIFIER
            : 1.0
    // タイプ一致補正（てきおうりょく考慮）
    const sameTypeAttackBonus = getSameTypeAttackBonus(
        abilityCtx,
        attacker.abilityId,
    )
    // ダメージ補正値（とくせい・もちもの）
    const damageModifier =
        getAttackerDamageModifier(attacker.abilityId, abilityCtx) *
        getDefenderDamageModifier(defender.abilityId, abilityCtx) *
        getAttackerItemDamageModifier(attacker.itemId, abilityCtx) *
        getDefenderItemDamageModifier(defender.itemId, abilityCtx) *
        getSniperCriticalDamageModifier(attacker.abilityId, isCriticalHit)

    // 計算開始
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
    // 能力ランク補正: ぼうぎょ、とくぼう
    const defenseRankRaw =
        move.category === "physical"
            ? (defenderRanks?.b ?? 0)
            : (defenderRanks?.d ?? 0)
    const defenseRank = isCriticalHit
        ? Math.min(defenseRankRaw, 0)
        : defenseRankRaw
    const rankedDefense = Math.floor(ad.d * rankMultiplier(defenseRank))
    // 威力補正（とくせい・もちもの・フィールド）
    const terrainAttackerPower =
        terrainId !== undefined && isGrounded(attacker)
            ? getTerrainAttackerPowerModifier(terrainId, move.type)
            : 1.0
    const terrainDefenderPower =
        terrainId !== undefined && isGrounded(defender)
            ? getTerrainDefenderPowerModifier(terrainId, moveId, move.type)
            : 1.0
    const powerModifier =
        getAttackerPowerModifier(attacker.abilityId, abilityCtx) *
        getDefenderPowerModifier(defender.abilityId, abilityCtx) *
        getAttackerItemPowerModifier(attacker.itemId, abilityCtx) *
        terrainAttackerPower *
        terrainDefenderPower
    // 攻撃補正（とくせい・もちもの）
    const attackModifier =
        getAttackerAttackModifier(attacker.abilityId, abilityCtx) *
        getAttackerItemAttackModifier(attacker.itemId, abilityCtx)
    const a = Math.max(
        roundHalfDown(rankedAttack * attackModifier),
        LOWER_LIMIT,
    )
    // 防御補正（天候・とくせい・もちもの）
    const baseDefense = weatherId
        ? getWeatherDefenseBoost(
              weatherId,
              defender.types,
              move.category,
              rankedDefense,
          )
        : rankedDefense
    const defenseModifier =
        getDefenderDefenseModifier(defender.abilityId, abilityCtx) *
        getDefenderItemDefenseModifier(defender.itemId, abilityCtx)
    const d = Math.max(
        roundHalfDown(baseDefense * defenseModifier),
        LOWER_LIMIT,
    )

    const step1 = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2)

    /** 1 発分の威力とおやこあい補正からダメージロールを計算する。 */
    const computeHit = (power: Power, parentalBondModifier: number) => {
        const finalPower = Math.max(
            roundHalfDown(power * powerModifier),
            LOWER_LIMIT,
        )
        const step2 = Math.floor((step1 * finalPower * a) / d)
        const step3 = Math.floor(step2 / 50 + 2)
        const step4 = roundHalfDown(step3 * spreadModifier)
        const step5 = roundHalfDown(step4 * parentalBondModifier)
        const step6 = roundHalfDown(step5 * weatherWeaken)
        const step7 = roundHalfDown(step6 * weatherStrengthen)
        // きょけんとつげきはポケモンチャンピオンズで未解禁
        const step9 = roundHalfDown(step7 * criticalModifier)
        return Array.from({ length: DAMAGE_ROLL_COUNT }, (_, i) => {
            const random = (i + 85) / 100
            const step10 = Math.floor(step9 * random)
            const step11 = roundHalfDown(step10 * sameTypeAttackBonus)
            const step12 = Math.floor(step11 * typeEffectiveness)
            const step13 = roundHalfDown(step12 * burnModifier)
            const step14 = roundHalfDown(step13 * damageModifier)
            if (typeEffectiveness === 0) return step14
            // おやこあいは2発が独立したダメージ判定なので、合算前に発ごとへ適用する
            return Math.max(step14, LOWER_LIMIT)
        })
    }

    const total = Array.from({ length: hitCount }, (_, i) =>
        computeHit(move.power + (move.powerIncrement ?? 0) * i, 1.0),
    ).reduce(sumRolls, uniformRolls(0))

    // 回数ではなく技の性質で判定する。ネズミざんが1回しか当たらなくても おやこあい は乗らない
    const isMultiHitMove = move.hits !== undefined
    if (isMultiHitMove || spreadHit || !isParentalBond(attacker.abilityId))
        return total

    const secondHit = computeHit(
        move.power,
        getParentalBondSecondHitModifier(attacker.abilityId),
    )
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
export const resolveHitCount = (ctx: AbilityContext, hits?: number): number => {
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

/** 残り HP の半分を求める除数。 */
export const isSpreadHit = (
    move: Move,
    battleFormat?: BattleFormat,
    isLoneTarget?: boolean,
): boolean => {
    if (battleFormat !== "doubles") return false
    if (isLoneTarget === true) return false
    return move.range !== undefined && SPREAD_RANGES.includes(move.range)
}

const HALF_REMAINING_HP_DIVISOR = 2
/** 残り HP の半分を固定ダメージとするときの下限。 */
const HALF_REMAINING_HP_MINIMUM = 1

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
    // Object.prototype 由来のキー("constructor" など)を種別として拾わないため
    const rule = Object.hasOwn(fixedDamageRules, fixedDamageId)
        ? fixedDamageRules[fixedDamageId]
        : undefined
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
    ctx: AbilityContext,
    abilityId?: AbilityId,
) => {
    if (!ctx.attacker.types.includes(ctx.move.type)) return 1.0
    if (abilityId !== undefined) {
        const override = getAttackerStabValue(abilityId, ctx)
        if (override !== undefined) return override
    }
    return SAME_ATTACK_BONUS
}

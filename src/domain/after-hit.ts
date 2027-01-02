import {
    blocksIndirectDamageByAbility,
    changesDefenseRankOnlyOnBodyHitByAbility,
    changesToMoveTypeAfterUseByAbility,
    getAttackerSpeedRankChangeOnContactByAbility,
    getAttackRankChangeOnLoweredByAbility,
    getContactAbilityChangeByAbility,
    getContactHpChangeByAbility,
    getDefenseRankChangeOnHitByAbility,
    getOpponentAttackRankChangeOnGainByAbility,
    getTerrainAfterBodyHitByAbility,
    getWeatherAfterBodyHitByAbility,
    invertsRankChangesByAbility,
    NO_RANK_CHANGE,
    preventsItemRemovalByAbility,
    preventsRankLoweringByAbility,
    removesAddedEffectsByAbility,
} from "@/domain/ability"
import { changeBurnAfterBodyHit } from "@/domain/burn"
import {
    changeAbilitiesOnContact,
    changeAttackerHp,
    changeDefenderTypes,
    changeRank,
    changeTerrain,
    changeWeather,
    loseDefenderItem,
    markDefenderDamaged,
    type Ranks,
    type ResolvedCombatContext,
} from "@/domain/combat-context"
import {
    getContactHpChangeByItem,
    isConsumedByDamageModifier,
    isLostOnHitByItem,
    isLostOnSuperEffectiveHitByItem,
} from "@/domain/item"
import type { ChangedRank } from "@/domain/move"
import {
    changesPowerOnceDefenderDamaged,
    isPowerConditionMet,
} from "@/domain/power"
import { TYPELESS } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

const FAINTED_HP = 0

const WEAKNESS_POLICY_RANK_CHANGES: readonly ChangedRank[] = [
    { side: "defender", key: "a", stages: 2 },
    { side: "defender", key: "c", stages: 2 },
]

const isContactMove = ({ move }: ResolvedCombatContext): boolean =>
    move.flags?.includes("contact") === true

const changesStateOnEveryHit = ({ move }: ResolvedCombatContext): boolean =>
    move.stateChangeTiming === "every-hit"

const changeDefenseRank = (
    ctx: ResolvedCombatContext,
    hitsBody: boolean,
): ResolvedCombatContext => {
    const { abilityId } = ctx.defender
    const stages = getDefenseRankChangeOnHitByAbility(
        abilityId,
        ctx.move.category,
    )
    // くだけるよろいは、みがわりが受けた発でもぼうぎょを下げる（feature-coverage の 3-22）
    if (!hitsBody && changesDefenseRankOnlyOnBodyHitByAbility(abilityId))
        return ctx
    return changeRank(ctx, "defender", "b", stages)
}

const reduceAttackerHpOnContact = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => {
    const { attacker, defender } = ctx
    if (
        !isContactMove(ctx) ||
        blocksIndirectDamageByAbility(attacker.abilityId)
    )
        return ctx
    const maxHp = attacker.realStats.h
    const currentHp =
        attacker.currentHp +
        getContactHpChangeByAbility(defender.abilityId, maxHp) +
        getContactHpChangeByItem(defender.effectiveItemId, maxHp)
    // 攻撃側が倒れると次の発は出ないが、当たる回数は技を使う時点で決めるので、倒れる前の HP のまま数え続ける。
    // 残り HP を 1 にすると、実際には出ない発の威力が最大になる
    if (currentHp === attacker.currentHp || currentHp <= FAINTED_HP) return ctx
    return changeAttackerHp(ctx, currentHp)
}

const changeWeatherByAbility = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => {
    const weatherId = getWeatherAfterBodyHitByAbility(ctx.defender.abilityId)
    return weatherId === undefined ? ctx : changeWeather(ctx, weatherId)
}

const changeTerrainByAbility = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => {
    const terrainId = getTerrainAfterBodyHitByAbility(ctx.defender.abilityId)
    return terrainId === undefined ? ctx : changeTerrain(ctx, terrainId)
}

/** 相手のとくせいで攻撃側の能力ランクが変わった状態。実際に下がったときだけ、下げられたときに働くとくせいを発動させる */
const changeAttackerRankByOpponent = (
    ctx: ResolvedCombatContext,
    rankKey: keyof Ranks,
    stages: number,
): ResolvedCombatContext => {
    const changed = changeRank(ctx, "attacker", rankKey, stages)
    if (changed === ctx) return ctx
    return changeRank(
        changed,
        "attacker",
        "a",
        getAttackRankChangeOnLoweredByAbility(ctx.attacker.abilityId),
    )
}

// クリアボディのように低下を防ぐとくせいを見ないのは、素早さの低下がダメージに関わる攻撃側が、
// まけんきか、素早さで威力が決まる技を使うおやこあいだけで、どちらも低下を防がないため
const lowerAttackerSpeedOnContact = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext =>
    isContactMove(ctx)
        ? changeAttackerRankByOpponent(
              ctx,
              "s",
              getAttackerSpeedRankChangeOnContactByAbility(
                  ctx.defender.abilityId,
              ),
          )
        : ctx

const loseItemLostOnHit = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext =>
    isLostOnHitByItem(ctx.defender.effectiveItemId)
        ? loseDefenderItem(ctx)
        : ctx

const changeRankByMove = (
    ctx: ResolvedCombatContext,
    { side, key, stages }: ChangedRank,
): ResolvedCombatContext => {
    const abilityId =
        side === "attacker"
            ? ctx.attacker.abilityId
            : ctx.effectiveDefenderAbilityId
    const changedStages = invertsRankChangesByAbility(abilityId)
        ? -stages
        : stages
    if (
        side === "defender" &&
        changedStages < NO_RANK_CHANGE &&
        preventsRankLoweringByAbility(abilityId, key)
    )
        return ctx
    return changeRank(ctx, side, key, changedStages)
}

export const resetDefenderRanks = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext =>
    (Object.keys(ctx.defender.ranks) as (keyof Ranks)[]).reduce(
        (current, key) =>
            changeRank(current, "defender", key, -current.defender.ranks[key]),
        ctx,
    )

export const consumesDamageReducingItem = (
    ctx: ResolvedCombatContext,
): boolean =>
    isConsumedByDamageModifier(
        ctx.defender.effectiveItemId,
        ctx,
        getFinalTypeEffectiveness(ctx),
    )

export const isDefenderItemRemovedByMove = (
    ctx: ResolvedCombatContext,
): boolean =>
    ctx.move.removesOnHit === "defender-item" &&
    isPowerConditionMet("defender-has-removable-item", ctx) &&
    !preventsItemRemovalByAbility(ctx.effectiveDefenderAbilityId)

export const usesUpWeaknessPolicy = (ctx: ResolvedCombatContext): boolean =>
    isLostOnSuperEffectiveHitByItem(
        ctx.defender.effectiveItemId,
        getFinalTypeEffectiveness(ctx),
    ) &&
    WEAKNESS_POLICY_RANK_CHANGES.some(
        (change) => changeRankByMove(ctx, change) !== ctx,
    )

const removeTerrainByMove = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext =>
    changesStateOnEveryHit(ctx) && ctx.move.removesOnHit === "terrain"
        ? changeTerrain(ctx, undefined)
        : ctx

// 使い終わった持ち物は、本来どの技でも無くなる。はたきおとすに絞るのは、
// ほかの技では持ち物が無くなったことによる威力の変化を、feature-coverage の 3-27 で対象外と決めているため
const loseUsedUpItem = (ctx: ResolvedCombatContext): ResolvedCombatContext =>
    ctx.move.removesOnHit === "defender-item" &&
    (consumesDamageReducingItem(ctx) || usesUpWeaknessPolicy(ctx))
        ? loseDefenderItem(ctx)
        : ctx

// どの技でも状態を変えると、威力が変わらない技でも違う参照が返り、耐久調整が遅くなる
const damageDefender = (ctx: ResolvedCombatContext): ResolvedCombatContext =>
    changesPowerOnceDefenderDamaged(ctx) ? markDefenderDamaged(ctx) : ctx

const changeRanksByMove = (
    ctx: ResolvedCombatContext,
    hitsBody: boolean,
): ResolvedCombatContext => {
    if (!changesStateOnEveryHit(ctx)) return ctx
    const losesDefenderRankChange =
        ctx.move.sheerForceEligible === true &&
        removesAddedEffectsByAbility(ctx.attacker.abilityId)
    const ranked = (ctx.move.changedRanks ?? [])
        .filter(
            ({ side }) =>
                side === "attacker" || (hitsBody && !losesDefenderRankChange),
        )
        .reduce(changeRankByMove, ctx)
    return hitsBody && ctx.move.removesOnHit === "defender-ranks"
        ? resetDefenderRanks(ranked)
        : ranked
}

const changeAbilities = (ctx: ResolvedCombatContext): ResolvedCombatContext => {
    const change = getContactAbilityChangeByAbility(ctx.defender.abilityId)
    if (change === undefined || !isContactMove(ctx)) return ctx
    const changed = changeAbilitiesOnContact(ctx, change)
    if (changed.defender.abilityId === ctx.defender.abilityId) return changed
    return changeAttackerRankByOpponent(
        changed,
        "a",
        getOpponentAttackRankChangeOnGainByAbility(changed.defender.abilityId),
    )
}

/**
 * 1 発を受けたあとの戦闘状態。hitsBody は、その発をみがわりではなく本体が受けたか。
 * 変化が無ければ同じ参照を返す。違う参照を返すと、耐久調整が発ごとの補正を求め直して遅くなる
 */
export const contextAfterHit = (
    ctx: ResolvedCombatContext,
    hitsBody: boolean,
): ResolvedCombatContext => {
    // 技が変えるランクをとくせいより先にしないと、上限にいるじきゅうりょくの上昇が消え、低下だけが残る
    const ranked = changeDefenseRank(changeRanksByMove(ctx, hitsBody), hitsBody)
    // ふうせんは、みがわりが受けた発でも割れる
    if (!hitsBody) return removeTerrainByMove(loseItemLostOnHit(ranked))
    // とくせいの変化を最後にしないと、ほかの変化が当たった時点のとくせいで決まらない
    return [
        reduceAttackerHpOnContact,
        changeWeatherByAbility,
        changeTerrainByAbility,
        lowerAttackerSpeedOnContact,
        changeBurnAfterBodyHit,
        loseItemLostOnHit,
        removeTerrainByMove,
        loseUsedUpItem,
        damageDefender,
        changeAbilities,
    ].reduce((current, change) => change(current), ranked)
}

export const changeDefenderToMoveType = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => {
    const { attacker, defender, move } = ctx
    if (
        !changesToMoveTypeAfterUseByAbility(defender.abilityId) ||
        move.type === TYPELESS ||
        defender.types.includes(move.type) ||
        (move.sheerForceEligible === true &&
            removesAddedEffectsByAbility(attacker.abilityId))
    )
        return ctx
    return changeDefenderTypes(ctx, [move.type])
}

/**
 * 1 回の使用のあとの、防御側の特性による変化だけを反映した戦闘状態。
 * contextAfterHit を繰り返さないのは、ふうせんや反撃で減る HP など、確定数の前提に反映しない変化も含むため（feature-coverage の 5-7）
 */
export const contextAfterUseByDefenderAbility = (
    ctx: ResolvedCombatContext,
    hitCount: number,
): ResolvedCombatContext => {
    let current = ctx
    for (let hitIndex = 0; hitIndex < hitCount; hitIndex++)
        current = [
            changeWeatherByAbility,
            changeTerrainByAbility,
            changeBurnAfterBodyHit,
            changeAbilities,
        ].reduce(
            (changed, change) => change(changed),
            changeDefenseRank(current, true),
        )
    // 攻撃が当たるたびに変えないのは、連続技とおやこあいでも、へんしょくが最後の攻撃のあとに 1 回だけ発動するため
    return changeDefenderToMoveType(current)
}

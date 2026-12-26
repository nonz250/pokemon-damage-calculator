import {
    changesDefenseRankOnlyOnBodyHitByAbility,
    getAttackerSpeedRankChangeOnContactByAbility,
    getAttackRankChangeOnLoweredByAbility,
    getContactAbilityChangeByAbility,
    getDefenseRankChangeOnHitByAbility,
    getOpponentAttackRankChangeOnGainByAbility,
    getTerrainAfterBodyHitByAbility,
    getWeatherAfterBodyHitByAbility,
} from "@/domain/ability"
import { changeBurnAfterBodyHit } from "@/domain/burn"
import {
    changeAbilitiesOnContact,
    changeRank,
    changeTerrain,
    changeWeather,
    loseDefenderItem,
    type Ranks,
    type ResolvedCombatContext,
} from "@/domain/combat-context"
import { isLostOnHitByItem } from "@/domain/item"

const isContactMove = ({ move }: ResolvedCombatContext): boolean =>
    move.flags?.includes("contact") === true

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
    const ranked = changeDefenseRank(ctx, hitsBody)
    // ふうせんは、みがわりが受けた発でも割れる
    if (!hitsBody) return loseItemLostOnHit(ranked)
    // とくせいの変化を最後にしないと、ほかの変化が当たった時点のとくせいで決まらない
    return [
        changeWeatherByAbility,
        changeTerrainByAbility,
        lowerAttackerSpeedOnContact,
        changeBurnAfterBodyHit,
        loseItemLostOnHit,
        changeAbilities,
    ].reduce((current, change) => change(current), ranked)
}

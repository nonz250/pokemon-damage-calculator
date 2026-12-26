import {
    changesDefenseRankOnlyOnBodyHitByAbility,
    getContactAbilityChangeByAbility,
    getDefenseRankChangeOnHitByAbility,
    getTerrainAfterBodyHitByAbility,
    getWeatherAfterBodyHitByAbility,
    NO_DEFENSE_RANK_CHANGE,
} from "@/domain/ability"
import { changeBurnAfterBodyHit } from "@/domain/burn"
import {
    changeAbilitiesOnContact,
    changeDefenderRank,
    changeTerrain,
    changeWeather,
    type ResolvedCombatContext,
} from "@/domain/combat-context"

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
    if (stages === NO_DEFENSE_RANK_CHANGE) return ctx
    // くだけるよろいは、みがわりが受けた発でもぼうぎょを下げる（feature-coverage の 3-22）
    if (!hitsBody && changesDefenseRankOnlyOnBodyHitByAbility(abilityId))
        return ctx
    return changeDefenderRank(ctx, "b", stages)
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

const changeAbilities = (ctx: ResolvedCombatContext): ResolvedCombatContext => {
    const change = getContactAbilityChangeByAbility(ctx.defender.abilityId)
    if (change === undefined || !isContactMove(ctx)) return ctx
    return changeAbilitiesOnContact(ctx, change)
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
    if (!hitsBody) return ranked
    // とくせいの変化を最後にしないと、ほかの変化が当たった時点のとくせいで決まらない
    return [
        changeWeatherByAbility,
        changeTerrainByAbility,
        changeBurnAfterBodyHit,
        changeAbilities,
    ].reduce((current, change) => change(current), ranked)
}

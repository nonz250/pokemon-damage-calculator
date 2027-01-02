import { negatesDefenderBerries } from "@/domain/ability"
import {
    type BattlePokemon,
    changeDefenderStatus,
    loseDefenderItem,
    loseItem,
    type ResolvedCombatContext,
} from "@/domain/combat-context"
import type { CalculateDamageInput } from "@/domain/damage"
import { curesStatusByItem } from "@/domain/item"
import type { InflictedStatus } from "@/domain/move"
import { isDefenderThawedByMove } from "@/domain/status-infliction"

/**
 * 技で防御側の状態異常が変わったあとの戦闘状態。ctx は技を使う時点の戦闘状態で、inflictedStatus は技が起こす状態異常。
 * きのみですぐ治るときは、きのみだけが無くなる
 */
export const changeDefenderStatusByMove = (
    after: ResolvedCombatContext,
    ctx: ResolvedCombatContext,
    inflictedStatus: InflictedStatus | undefined,
): ResolvedCombatContext => {
    if (isDefenderThawedByMove(ctx))
        return changeDefenderStatus(after, undefined)
    if (inflictedStatus === undefined) return after
    return curesStatusByItem(ctx.defender.effectiveItemId, inflictedStatus) &&
        !negatesDefenderBerries(ctx)
        ? loseDefenderItem(after)
        : changeDefenderStatus(after, inflictedStatus)
}

/** ctx から after に変わった防御側を、次の使用の入力に戻す。残り HP は変えない */
export const defenderInputAfterUse = (
    defender: BattlePokemon,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): BattlePokemon => {
    const { itemId, abilityId, ranks, status, types } = after.defender
    return {
        ...(itemId === undefined ? loseItem(defender) : defender),
        abilityId,
        ranks,
        status,
        // いつも写すと、ぎたいやてんきやで変わったタイプが、フィールドや天候が変わっても残る
        types: types === ctx.defender.types ? defender.types : types,
    }
}

/** ctx から after に変わった場の天候とフィールドを、次の使用の入力に戻す */
export const fieldInputAfterUse = <
    Input extends Pick<CalculateDamageInput, "weatherId" | "terrainId">,
>(
    input: Input,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): Omit<Input, "terrainId"> & Pick<CalculateDamageInput, "terrainId"> => {
    const { terrainId: _previousTerrainId, ...withoutTerrain } = input
    const { terrainId, fieldWeatherId } = after
    // weatherId で比べると、いつも晴れとして技を使うメガソーラーの攻撃側で、場の天候の変化がわからない
    const changesWeather =
        fieldWeatherId !== undefined && fieldWeatherId !== ctx.fieldWeatherId
    return {
        ...withoutTerrain,
        ...(terrainId !== undefined && { terrainId }),
        ...(changesWeather && { weatherId: fieldWeatherId }),
    }
}

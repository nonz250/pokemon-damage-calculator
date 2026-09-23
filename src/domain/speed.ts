import {
    type AbilityId,
    getSpeedModifierByAbility,
    ignoresParalysisByAbility,
} from "@/domain/ability"
import {
    type ResolvedBattlePokemon,
    rankMultiplier,
} from "@/domain/combat-context"
import { roundHalfDown } from "@/domain/foundation"
import { getSpeedModifierByItem } from "@/domain/item"
import type { TerrainId } from "@/domain/terrain"
import type { WeatherId } from "@/domain/weather"

/** まひ状態で素早さに適用する除数。 */
const PARALYSIS_SPEED_DIVISOR = 2

/** 素早さの解決に渡す、解決済みの場の状態。 */
export interface SpeedField {
    readonly weatherId: WeatherId | undefined
    readonly terrainId: TerrainId | undefined
}

/**
 * 威力式が比べる素早さを解決する。
 * 第 2 引数は攻守どちらもそのポケモン自身の abilityId を渡す。素早さを変えるとくせいは
 * かたやぶりの対象外なので、防御側でも effectiveDefenderAbilityId は読まない（3-9）。
 */
export const resolveSpeed = (
    pokemon: ResolvedBattlePokemon,
    abilityId: AbilityId | undefined,
    field: SpeedField,
): number => {
    const ranked = Math.floor(
        pokemon.realStats.s * rankMultiplier(pokemon.ranks.s),
    )
    // とくせいともちものの倍率は掛け合わせてから一度だけ丸める。倍率ごとに丸めると 1 ずれる
    const modified = roundHalfDown(
        ranked *
            getSpeedModifierByAbility(abilityId, {
                ...field,
                status: pokemon.status,
                consumedItem: pokemon.consumedItem,
            }) *
            getSpeedModifierByItem(pokemon.effectiveItemId),
    )
    // まひの半減はランク補正と倍率を丸めたあとに掛ける。丸めが重なるので順序で 1 ずれる
    return pokemon.status === "paralysis" &&
        !ignoresParalysisByAbility(abilityId)
        ? Math.floor(modified / PARALYSIS_SPEED_DIVISOR)
        : modified
}

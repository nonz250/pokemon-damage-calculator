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
 * 第 2 引数はこの場面から見えているとくせいで、攻撃側は自分の abilityId、防御側は
 * ctx.effectiveDefenderAbilityId を渡す（isGrounded と同じ）。
 */
export const resolveSpeed = (
    pokemon: ResolvedBattlePokemon,
    visibleAbilityId: AbilityId | undefined,
    field: SpeedField,
): number => {
    const ranked = Math.floor(
        pokemon.realStats.s * rankMultiplier(pokemon.ranks.s),
    )
    const modified = roundHalfDown(
        ranked *
            getSpeedModifierByAbility(visibleAbilityId, {
                ...field,
                status: pokemon.status,
                consumedItem: pokemon.consumedItem,
            }),
    )
    // まひの半減はランク補正ととくせいの倍率を丸めたあとに掛ける。丸めが重なるので順序で 1 ずれる
    return pokemon.status === "paralysis" &&
        !ignoresParalysisByAbility(visibleAbilityId)
        ? Math.floor(modified / PARALYSIS_SPEED_DIVISOR)
        : modified
}

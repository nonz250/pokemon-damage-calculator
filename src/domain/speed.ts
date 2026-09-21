import type { AbilityId } from "@/domain/ability"
import {
    type ResolvedBattlePokemon,
    rankMultiplier,
} from "@/domain/combat-context"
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
    _visibleAbilityId: AbilityId | undefined,
    _field: SpeedField,
): number => {
    const ranked = Math.floor(
        pokemon.realStats.s * rankMultiplier(pokemon.ranks.s),
    )
    // まひの半減はランク補正を切り捨てたあとに掛ける。切り捨てが 2 回入るので順序で 1 ずれる
    return pokemon.status === "paralysis"
        ? Math.floor(ranked / PARALYSIS_SPEED_DIVISOR)
        : ranked
}

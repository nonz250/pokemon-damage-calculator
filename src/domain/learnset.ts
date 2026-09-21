import learnsetsJson from "@/data/learnsets.json"
import { deepFreeze } from "@/domain/deep-freeze"
import type { MoveId } from "@/domain/move"
import type { PokemonId } from "@/domain/pokemon"

/**
 * 種ごとの習得技。他の master の型と違って Partial なのは、習得技を持たない種があるため
 */
export type Learnsets = Readonly<Partial<Record<PokemonId, readonly MoveId[]>>>
const learnsets = deepFreeze(learnsetsJson) as unknown as Learnsets

export const getLearnset = (
    pokemonId: PokemonId,
): readonly MoveId[] | undefined =>
    // Object.prototype 由来のキー("constructor" など)を習得技として拾わないため
    Object.hasOwn(learnsetsJson, pokemonId) ? learnsets[pokemonId] : undefined

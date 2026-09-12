// タイプ・とくせい・もちものを横断するため、ability.ts に置くと item.ts 経由で循環参照になる
import { isUngroundedByAbility } from "@/domain/ability"
import { isUngroundedByItem } from "@/domain/item"
import type { PokemonReal } from "@/domain/pokemon"

export const isGrounded = (pokemon: PokemonReal): boolean =>
    !pokemon.types.includes("Flying") &&
    !isUngroundedByAbility(pokemon.abilityId) &&
    !isUngroundedByItem(pokemon.itemId)

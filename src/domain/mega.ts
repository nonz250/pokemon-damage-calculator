import megasJson from "@/data/megas.json"
import type { AbilityId } from "@/domain/ability"
import type { ItemId } from "@/domain/item"
import type { PokemonId } from "@/domain/pokemon"

/**
 * メガシンカの対応。メガストーンを鍵にする。1 つの種が複数のメガを持つ
 * （メガリザードン X / Y）ため、種を鍵にすると 1 種 1 行で表せない
 */
export interface Mega {
    pokemonId: PokemonId
    megaPokemonId: PokemonId
    abilityId: AbilityId
}

export type Megas = Record<string, Mega>

export const getMega = (itemId: ItemId): Mega | undefined => {
    const megas: Megas = megasJson
    return megas[itemId]
}

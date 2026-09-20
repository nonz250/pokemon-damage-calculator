// タイプ・とくせい・もちものを横断するため、ability.ts に置くと item.ts 経由で循環参照になる
import { type AbilityId, isUngroundedByAbility } from "@/domain/ability"
import { isUngroundedByItem } from "@/domain/item"
import type { PokemonReal } from "@/domain/pokemon"

/** 接地しているか判定する。かたやぶりの技から見る防御側は、見えているとくせいを第 2 引数で渡す */
export const isGrounded = (
    pokemon: PokemonReal,
    abilityId: AbilityId | undefined = pokemon.abilityId,
): boolean =>
    !pokemon.types.includes("Flying") &&
    !isUngroundedByAbility(abilityId) &&
    !isUngroundedByItem(pokemon.itemId)

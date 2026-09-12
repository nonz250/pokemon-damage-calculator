import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

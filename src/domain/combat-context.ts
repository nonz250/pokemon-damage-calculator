import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
    /** 攻撃側の現在 HP。省略時は最大 HP。 */
    attackerCurrentHp?: number
    /** 防御側の現在 HP。省略時は最大 HP。 */
    defenderCurrentHp?: number
    /** 防御側がこのターン交代で場に出てきた状態。 */
    defenderSwitchedIn?: boolean
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

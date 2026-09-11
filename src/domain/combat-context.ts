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
    /** 攻撃側が防御側より後に行動する状態。 */
    attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    attackerDamagedThisTurn?: boolean
    /** ランク補正とまひを反映済みの攻撃側の素早さ。 */
    attackerSpeed?: number
    /** ランク補正とまひを反映済みの防御側の素早さ。 */
    defenderSpeed?: number
    /** 攻撃側の能力ランクのうち、上昇している段階だけの合計。 */
    attackerRaisedRankTotal?: number
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

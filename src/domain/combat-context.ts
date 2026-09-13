import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

export type StatusCondition =
    | "burn"
    | "poison"
    | "badly-poisoned"
    | "paralysis"
    | "sleep"
    | "freeze"

/** 状態依存の威力補正で判定できる状態異常。 */
export const STATUS_CONDITIONS: readonly StatusCondition[] = [
    "burn",
    "poison",
    "badly-poisoned",
    "paralysis",
    "sleep",
    "freeze",
]

export interface Ranks {
    a?: number
    b?: number
    c?: number
    d?: number
    s?: number
}

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
    /** 攻撃側の現在 HP。省略時は最大 HP。 */
    attackerCurrentHp?: number | undefined
    /** 防御側の現在 HP。省略時は最大 HP。 */
    defenderCurrentHp?: number | undefined
    attackerStatus?: StatusCondition | undefined
    defenderStatus?: StatusCondition | undefined
    attackerRanks?: Ranks | undefined
    defenderRanks?: Ranks | undefined
    /** 防御側がこのターン交代で場に出てきた状態。 */
    defenderSwitchedIn?: boolean
    /** 攻撃側が防御側より後に行動する状態。 */
    attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    attackerDamagedThisTurn?: boolean
}

/** 入力の検証と派生値の解決を済ませた戦闘状態。 */
export interface ResolvedCombatContext extends CombatContext {
    attackerCurrentHp: number
    defenderCurrentHp: number
    attackerSpeed: number
    defenderSpeed: number
    attackerRaisedRankTotal: number
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

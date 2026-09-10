import movesJson from "@/data/moves.json"
import { getTypeMatchup, type TypeId } from "@/domain/type"

export type MoveId = string
export type Power = number
export type FixedDamageId = string /* "level" | "half-remaining-hp" */
export type MoveFlag = string /* "sound" | "bullet" */

export interface Move {
    name: { ja: string; en: string }
    type: TypeId
    category: string /* "physical" | "special" | "status" */
    power: Power
    fixedDamage?: FixedDamageId
    flags?: MoveFlag[]
    /** 相性判定でのみ追加参照するタイプ。タイプ一致・天候補正には効かない */
    extraMatchupTypes?: TypeId[]
    matchupOverrides?: Record<TypeId, number>
}

export type Moves = Record<string, Move>

export const getMoves = (id: MoveId) => {
    const moves: Moves = movesJson
    return moves[id]
}

export const getMoveMatchup = (move: Move, defenderTypeId: TypeId) => {
    const override = move.matchupOverrides?.[defenderTypeId]
    if (override !== undefined) return override

    return [move.type, ...(move.extraMatchupTypes ?? [])].reduce(
        (acc, typeId) => acc * getTypeMatchup(typeId, defenderTypeId),
        1.0,
    )
}

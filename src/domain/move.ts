import movesJson from "@/data/moves.json"
import type { TypeId } from "@/domain/type"
export type MoveId = string
export type Power = number

export interface Move {
    type: TypeId
    category: string /* "physical" | "special" | "status" */
    power: Power
}

export type Moves = Record<string, Move>

export const getMoves = (id: MoveId) => {
    const moves: Moves = movesJson
    const move = moves[id]
    if (move === undefined) return null
    return move
}

import movesJson from "@/data/moves.json"
export type MoveId = string
export type Power = number

export interface Move {
    power: Power
}

export type Moves = Record<string, Move>

export const getMoves = (id: MoveId) => {
    const moves: Moves = movesJson
    const move = moves[id]
    if (move === undefined) return null
    return move
}

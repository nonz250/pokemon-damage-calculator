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
    criticalStage?: number
    /** 連続技の回数の範囲。省略時は 1 回だけ当たる技として扱う */
    hits?: { min: number; max: number }
    /** 連続技で 1 回ごとに加算される威力。1 回目は power そのもの */
    powerIncrement?: Power
    /** 相性判定でのみ追加参照するタイプ。タイプ一致・天候補正には効かない */
    extraMatchupTypes?: TypeId[]
    matchupOverrides?: Record<TypeId, number>
}

export type Moves = Record<string, Move>

/** 技 ID に対応する技データを取得する。 */
export const getMoves = (id: MoveId) => {
    const moves: Moves = movesJson
    return moves[id]
}

/** 技固有の相性を反映した、防御側の単一タイプへの倍率を取得する。 */
export const getMoveMatchup = (move: Move, defenderTypeId: TypeId) => {
    const override = move.matchupOverrides?.[defenderTypeId]
    if (override !== undefined) return override

    return [move.type, ...(move.extraMatchupTypes ?? [])].reduce(
        (acc, typeId) => acc * getTypeMatchup(typeId, defenderTypeId),
        1.0,
    )
}

import type { CalculateDamageInput } from "@/domain/damage"
import { assumesRepeatedFirstUseDamage, getMoves } from "@/domain/move"

/**
 * ja: 確定数や能力ポイントが置いている前提の ID です。
 * en: The ID of the premise behind KO counts and stat points.
 */
export type DamagePremise = "first-use-repeats" | "later-uses-succeed"

/**
 * ja: 確定数や能力ポイントが置いている前提の ID を返します。前提を示す必要の無い計算では undefined を返します。
 * en: Returns the ID of the premise behind KO counts and stat points, or undefined when the calculation needs none.
 */
export const getDamagePremise = ({
    moveId,
}: CalculateDamageInput): DamagePremise | undefined => {
    const move = getMoves(moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${moveId}`)
    if (move.failsWhenRepeated === true) return "later-uses-succeed"
    return assumesRepeatedFirstUseDamage(move) ? "first-use-repeats" : undefined
}

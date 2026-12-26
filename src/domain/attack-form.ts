import { changesFormOnAttackByAbility } from "@/domain/ability"
import { getMoves, type MoveId } from "@/domain/move"
import type { AttackForm, PokemonReal } from "@/domain/pokemon"

/**
 * ja: 技を使うときに変わる姿と、その実数値を返します。姿が変わらなければ undefined を返します。
 * en: Returns the form the attacker changes into when using the move, with its real stats, or undefined when it does not change.
 */
export const getAttackForm = (
    attacker: Pick<PokemonReal, "abilityId" | "attackForm">,
    moveId: MoveId,
): AttackForm | undefined => {
    const move = getMoves(moveId)
    if (move === undefined || move.category === "status") return undefined
    return changesFormOnAttackByAbility(attacker.abilityId)
        ? attacker.attackForm
        : undefined
}

import {
    getAlternateFormIdByAbility,
    negatesOpponentBerriesByAbility,
} from "@/domain/ability"
import {
    consumesDamageReducingItem,
    isDefenderItemRemovedByMove,
} from "@/domain/after-hit"
import { changeBurnAfterBodyHit } from "@/domain/burn"
import {
    type BattlePokemon,
    consumeAttackerItem,
    loseItem,
    type ResolvedCombatContext,
    resolveBattlePokemonWithTerrain,
    resolveCombatContext,
} from "@/domain/combat-context"
import {
    type CalculateDamageInput,
    calculateHitRollsAfterOneHitEffects,
    isSameRolls,
    toCombatContext,
} from "@/domain/damage"
import { curesStatusByItem, isConsumedByPowerModifier } from "@/domain/item"
import { assumesRepeatedFirstUseDamage } from "@/domain/move"
import type { PokemonId } from "@/domain/pokemon"
import { meetsSuccessCondition } from "@/domain/power"
import {
    getDefenseChangingInflictedStatus,
    isDefenderThawedByMove,
} from "@/domain/status-infliction"

/**
 * ja: 確定数や能力ポイントが置いている前提の ID です。
 * en: The ID of the premise behind KO counts and stat points.
 */
export type DamagePremise =
    | "first-use-repeats"
    | "first-use-state-repeats"
    | "later-uses-succeed"

const NO_DAMAGE = 0

/**
 * シードを発動させ、交代で出てきた扱いを外した入力。
 * シードを発動前のままにすると、フィールドや持ち物を外したときに、シードで上がったランクまで消える
 */
const settleInput = (input: CalculateDamageInput): CalculateDamageInput => ({
    ...input,
    attacker: resolveBattlePokemonWithTerrain(
        "attacker",
        input.attacker,
        input.terrainId,
    ),
    defender: resolveBattlePokemonWithTerrain(
        "defender",
        input.defender,
        input.terrainId,
    ),
    isDefenderSwitchedIn: false,
})

const contextAfterPowerModifierItem = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext =>
    isConsumedByPowerModifier(ctx.attacker.effectiveItemId, ctx)
        ? consumeAttackerItem(ctx)
        : ctx

const contextAfterBurn = (
    ctx: ResolvedCombatContext,
    hitCount: number,
): ResolvedCombatContext => {
    let current = ctx
    for (let hitIndex = 0; hitIndex < hitCount; hitIndex++)
        current = changeBurnAfterBodyHit(current)
    return current
}

const attackerAfterUse = (
    { attacker }: CalculateDamageInput,
    after: ResolvedCombatContext,
): BattlePokemon => {
    const { status, itemId } = after.attacker
    // after.attacker をそのまま返さないのは、力をためる技で上がったランクが次の使用でもう一度上がるため
    return {
        ...(itemId === undefined ? loseItem(attacker) : attacker),
        status,
    }
}

const defenderAfterUse = (
    { defender }: CalculateDamageInput,
    ctx: ResolvedCombatContext,
): BattlePokemon => {
    if (ctx.move.removesOnHit === "defender-ranks")
        return { ...defender, ranks: {} }
    const eatsBerry = consumesDamageReducingItem(ctx)
    const status = getDefenseChangingInflictedStatus(ctx)
    const isCuredByBerry =
        status !== undefined &&
        curesStatusByItem(ctx.defender.effectiveItemId, status) &&
        !negatesOpponentBerriesByAbility(ctx.attacker.abilityId)
    const nextDefender =
        isDefenderItemRemovedByMove(ctx) || eatsBerry || isCuredByBerry
            ? loseItem(defender)
            : defender
    if (isDefenderThawedByMove(ctx)) {
        const { status: _thawedStatus, ...thawedDefender } = nextDefender
        return thawedDefender
    }
    return status === undefined || isCuredByBerry
        ? nextDefender
        : { ...nextDefender, status }
}

const inputAfterUse = (
    input: CalculateDamageInput,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): CalculateDamageInput => {
    const { terrainId: _removedTerrainId, ...withoutTerrain } = input
    return {
        ...(ctx.move.removesOnHit === "terrain" ? withoutTerrain : input),
        attacker: attackerAfterUse(input, after),
        defender: defenderAfterUse(input, ctx),
        // ほかのタイプの技でも残すのは、オーラぐるまのように次の使用がでんき技になる技に、じゅうでんの補正が掛かるため
        isAttackerCharged:
            input.isAttackerCharged === true && ctx.move.type !== "Electric",
        isAttackerMoveFailedLastTurn: false,
    }
}

const getNextAttackerFormId = ({
    baseMove,
    attacker,
}: ResolvedCombatContext): PokemonId | undefined =>
    baseMove.typeByPokemon === undefined
        ? undefined
        : getAlternateFormIdByAbility(attacker.abilityId, attacker.pokemonId)

const changeAttackerForm = (
    input: CalculateDamageInput,
    pokemonId: PokemonId,
): CalculateDamageInput => {
    // party を残すと、姿が変わった ID が party に無く、入力の検証で例外になる
    const { party: _previousFormParty, ...withoutParty } = input
    return { ...withoutParty, attacker: { ...input.attacker, pokemonId } }
}

const getPremiseAfterFirstUse = (
    input: CalculateDamageInput,
): DamagePremise | undefined => {
    const settled = settleInput(input)
    // calculateDamage の乱数で比べないのは、マルチスケイルと半減きのみが 1 発目だけに掛かることを確定数がすでに数えているため
    const rolls = calculateHitRollsAfterOneHitEffects(settled)
    const ctx = resolveCombatContext(toCombatContext(settled))
    const nextFormId = getNextAttackerFormId(ctx)
    const dealsNoDamage = rolls.flat().every((roll) => roll === NO_DAMAGE)
    // 姿が変わるときだけ 0 でも比べるのは、技が当たらなくてもターンの終わりに姿が変わるため
    if (dealsNoDamage && nextFormId === undefined) return undefined
    const sameFormInput = dealsNoDamage
        ? settled
        : inputAfterUse(
              settled,
              ctx,
              contextAfterBurn(
                  contextAfterPowerModifierItem(ctx),
                  rolls.length,
              ),
          )
    const nextInput =
        nextFormId === undefined
            ? sameFormInput
            : changeAttackerForm(sameFormInput, nextFormId)
    const nextCtx = resolveCombatContext(toCombatContext(nextInput))
    if (!meetsSuccessCondition(nextCtx)) return "later-uses-succeed"
    // 乱数で比べないのは、比べる乱数が半減きのみを除いていて、姿が変わって初めて働く半減きのみの違いが出ないため
    if (
        nextFormId !== undefined &&
        !dealsNoDamage &&
        consumesDamageReducingItem(nextCtx)
    )
        return "first-use-state-repeats"
    // 姿を変えない入力とも比べるのは、タイプの変化とやけどの半減が打ち消し合っても、姿が戻る 3 回目にはやけどの半減だけが残るため
    return [sameFormInput, nextInput].every((later) =>
        isSameRolls(rolls, calculateHitRollsAfterOneHitEffects(later)),
    )
        ? undefined
        : "first-use-state-repeats"
}

/**
 * ja: 確定数や能力ポイントが置いている前提の ID を返します。前提を示す必要の無い計算では undefined を返します。
 * en: Returns the ID of the premise behind KO counts and stat points, or undefined when the calculation needs none.
 */
export const getDamagePremise = (
    input: CalculateDamageInput,
): DamagePremise | undefined => {
    const { baseMove } = resolveCombatContext(toCombatContext(input))
    if (baseMove.failsWhenRepeated === true) return "later-uses-succeed"
    if (assumesRepeatedFirstUseDamage(baseMove)) return "first-use-repeats"
    // 1 回目のあとの状態を比べないのは、使ったポケモンがひんしになり、2 回目の使用が無いため
    if (baseMove.flags?.includes("explosive") === true) return undefined
    return getPremiseAfterFirstUse(input)
}

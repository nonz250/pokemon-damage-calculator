import {
    applyTerrainTypesByAbility,
    getAlternateFormIdByAbility,
    getAttackerTypes,
    negatesOpponentBerriesByAbility,
    ONE_HIT_KNOCK_OUT_FIXED_DAMAGE,
} from "@/domain/ability"
import {
    consumesDamageReducingItem,
    contextAfterUseByDefenderAbility,
    isDefenderItemRemovedByMove,
} from "@/domain/after-hit"
import { changeBurnAfterBodyHit } from "@/domain/burn"
import {
    type BattlePokemon,
    consumeAttackerItem,
    loseItem,
    type Ranks,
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
import type { TypeId } from "@/domain/type"

/**
 * ja: 確定数や能力ポイントが置いている前提の ID です。
 * en: The ID of the premise behind KO counts and stat points.
 */
export type DamagePremise =
    | "first-use-repeats"
    | "first-use-state-repeats"
    | "later-uses-succeed"

const NO_DAMAGE = 0
const NEXT_USE = 1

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

const attackerRanksAfterUse = (
    { attacker }: CalculateDamageInput,
    { move, attacker: { ranks } }: ResolvedCombatContext,
): Ranks => {
    const chargedKey = move.chargeRaisedStat
    // 使用前のランクに戻すのは、力をためる技で上がったランクが次の使用でもう一度上がるため
    return chargedKey === undefined
        ? ranks
        : { ...ranks, [chargedKey]: attacker.ranks?.[chargedKey] }
}

const attackerTypesAfterUse = (
    { attacker }: CalculateDamageInput,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): readonly TypeId[] => {
    // へんげんじざいとぎたいで変わったタイプは特性を失っても残る。
    // 特性が残るときに写さないのは、次の使用で決め直すためで、写すと次の技を使う前の接地まで変わる
    if (after.attacker.abilityId === ctx.attacker.abilityId)
        return attacker.types
    // ctx.attacker.types を写さないのは、てんきやで変わったタイプまで残るため
    return applyTerrainTypesByAbility(
        ctx.attacker.abilityId,
        getAttackerTypes(ctx.attacker.abilityId, {
            move: ctx.move,
            types: attacker.types,
            liberoOrProteanUsed: ctx.attackerLiberoOrProteanUsed === true,
        }) ?? attacker.types,
        ctx.terrainId,
    )
}

const attackerAfterUse = (
    input: CalculateDamageInput,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): BattlePokemon => {
    const { attacker } = input
    const { status, itemId, abilityId, realStats } = after.attacker
    return {
        ...(itemId === undefined ? loseItem(attacker) : attacker),
        status,
        abilityId,
        // 実数値も写すのは、特性が変わっても、ギルガルドがシールドフォルムに戻らないため
        realStats,
        types: attackerTypesAfterUse(input, ctx, after),
        ranks: attackerRanksAfterUse(input, after),
    }
}

const defenderAfterUse = (
    { defender }: CalculateDamageInput,
    ctx: ResolvedCombatContext,
    after: ResolvedCombatContext,
): BattlePokemon => {
    const status = getDefenseChangingInflictedStatus(ctx)
    const isCuredByBerry =
        status !== undefined &&
        curesStatusByItem(ctx.defender.effectiveItemId, status) &&
        !negatesOpponentBerriesByAbility(ctx.attacker.abilityId)
    const losesItem =
        after.defender.itemId === undefined ||
        isDefenderItemRemovedByMove(ctx) ||
        consumesDamageReducingItem(ctx) ||
        isCuredByBerry
    const nextDefender = {
        ...(losesItem ? loseItem(defender) : defender),
        abilityId: after.defender.abilityId,
        // いつも写すと、ぎたいやてんきやで変わったタイプが、フィールドや天候が変わっても残る
        types:
            after.defender.types === ctx.defender.types
                ? defender.types
                : after.defender.types,
        ranks:
            ctx.move.removesOnHit === "defender-ranks"
                ? {}
                : after.defender.ranks,
    }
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
    const { terrainId: _previousTerrainId, ...withoutTerrain } = input
    const { terrainId, fieldWeatherId } = after
    const keepsTerrain =
        terrainId !== undefined && ctx.move.removesOnHit !== "terrain"
    // weatherId で比べると、いつも晴れとして技を使うメガソーラーの攻撃側で、場の天候の変化がわからない
    const changesWeather =
        fieldWeatherId !== undefined && fieldWeatherId !== ctx.fieldWeatherId
    return {
        ...withoutTerrain,
        ...(keepsTerrain && { terrainId }),
        ...(changesWeather && { weatherId: fieldWeatherId }),
        attacker: attackerAfterUse(input, ctx, after),
        defender: defenderAfterUse(input, ctx, after),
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
    const changeForm = (next: CalculateDamageInput): CalculateDamageInput =>
        nextFormId === undefined ? next : changeAttackerForm(next, nextFormId)
    const changesRolls = (next: CalculateDamageInput): boolean =>
        !isSameRolls(rolls, calculateHitRollsAfterOneHitEffects(next))
    const dealsNoDamage = rolls.flat().every((roll) => roll === NO_DAMAGE)
    if (dealsNoDamage)
        // 姿が変わるときだけ 0 でも比べるのは、技が当たらなくてもターンの終わりに姿が変わるため
        return nextFormId !== undefined && changesRolls(changeForm(settled))
            ? "first-use-state-repeats"
            : undefined

    const itemUsedCtx = contextAfterPowerModifierItem(ctx)
    const sameFormInput = inputAfterUse(
        settled,
        ctx,
        contextAfterBurn(itemUsedCtx, rolls.length),
    )
    const nextInput = changeForm(sameFormInput)
    const nextCtx = resolveCombatContext(toCombatContext(nextInput))
    if (!meetsSuccessCondition(nextCtx)) return "later-uses-succeed"
    const nextConsumesItem = consumesDamageReducingItem(nextCtx)
    // 乱数で比べないのは、比べる乱数が半減きのみを除いていて、姿が変わって初めて働く半減きのみの違いが出ないため
    if (nextFormId !== undefined && nextConsumesItem)
        return "first-use-state-repeats"
    // 姿を変えない入力とも比べるのは、タイプの変化とやけどの半減が打ち消し合っても、姿が戻る 3 回目にはやけどの半減だけが残るため
    if ([sameFormInput, nextInput].some(changesRolls))
        return "first-use-state-repeats"

    // 防御側の特性による変化を分けて比べるのは、持ち物の消失と打ち消し合って 2 回目が同じでも、3 回目からはダメージが変わるため
    const abilityInput = changeForm(
        inputAfterUse(
            settled,
            ctx,
            contextAfterUseByDefenderAbility(itemUsedCtx, rolls.length),
        ),
    )
    const abilityCtx = resolveCombatContext(toCombatContext(abilityInput))
    if (!meetsSuccessCondition(abilityCtx)) return "later-uses-succeed"
    const startsConsumingItem =
        !nextConsumesItem && consumesDamageReducingItem(abilityCtx)
    if (startsConsumingItem || changesRolls(abilityInput))
        return "first-use-state-repeats"
    // 1 回目と同じ連続使用回数だけで比べないのは、1 回目のメトロノームの倍率が 1 倍で、ぶきようが無くなって働き始めた違いが出ないため
    const gainsItemEffect =
        ctx.attacker.effectiveItemId === undefined &&
        abilityCtx.attacker.effectiveItemId !== undefined
    const rollsOnNextUse = (next: CalculateDamageInput) =>
        calculateHitRollsAfterOneHitEffects({
            ...next,
            consecutiveUses: ctx.attackerConsecutiveUses + NEXT_USE,
        })
    return gainsItemEffect &&
        !isSameRolls(rollsOnNextUse(settled), rollsOnNextUse(abilityInput))
        ? "first-use-state-repeats"
        : undefined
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
    // へんしょくで一撃必殺の効かないタイプに変わっても比べないのは、当たった相手がひんしになり、2 回目の使用が無いため
    if (baseMove.fixedDamage === ONE_HIT_KNOCK_OUT_FIXED_DAMAGE)
        return undefined
    return getPremiseAfterFirstUse(input)
}

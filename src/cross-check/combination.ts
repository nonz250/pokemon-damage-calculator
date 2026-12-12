import megasJson from "@/data/megas.json"
import type { AbilityId } from "@/domain/ability"
import type { ItemId } from "@/domain/item"
import { getLearnset } from "@/domain/learnset"
import { getMega } from "@/domain/mega"
import { getMoves, type MoveId } from "@/domain/move"
import type { NatureId } from "@/domain/nature"
import {
    type Build,
    getPokemonAbilities,
    isPokemonId,
    type PokemonId,
} from "@/domain/pokemon"
import { pickOne, pickStatPoints, type Random } from "./random"

/** 両方の計算が知っている ID。ai-rotom に同じ日本語名があるものを集める */
export interface CommonEntries {
    readonly pokemonIds: readonly PokemonId[]
    readonly moveIds: ReadonlySet<MoveId>
    readonly abilityIds: ReadonlySet<AbilityId>
    readonly itemIds: readonly ItemId[]
    readonly natureIds: readonly NatureId[]
}

/** 突き合わせる 1 件。攻撃側の技 1 つで防御側を攻撃する */
export interface Combination {
    readonly attacker: Build
    readonly defender: Build
    readonly moveId: MoveId
}

/** 計算に出す姿。メガシンカ後の姿はメガシンカ前の種とメガストーンで作る */
interface Form {
    readonly formId: PokemonId
    readonly pokemonId: PokemonId
    readonly megaStoneId?: ItemId
    readonly abilityIds: readonly AbilityId[]
}

/** 持ち物なしを選ぶ割合。持ち物ありの組み合わせを多めに取る */
const NO_ITEM_RATIO = 0.25

interface MegaSource {
    readonly pokemonId: PokemonId
    readonly megaStoneId: ItemId
}

const megaSources: ReadonlyMap<string, MegaSource> = new Map(
    Object.entries(megasJson).flatMap(([itemId, megas]) =>
        megas.map(({ pokemonId, megaPokemonId }): [string, MegaSource] => [
            megaPokemonId,
            {
                pokemonId: pokemonId as PokemonId,
                megaStoneId: itemId as ItemId,
            },
        ]),
    ),
)

const isMegaStone = (itemId: ItemId): boolean => getMega(itemId) !== undefined

const toForm = (formId: PokemonId, common: CommonEntries): Form | undefined => {
    const abilityIds = (getPokemonAbilities(formId) ?? []).filter((id) =>
        common.abilityIds.has(id),
    )
    if (abilityIds.length === 0) return undefined
    const mega = megaSources.get(formId)
    if (mega === undefined) return { formId, pokemonId: formId, abilityIds }
    if (!common.itemIds.includes(mega.megaStoneId)) return undefined
    return {
        formId,
        pokemonId: mega.pokemonId,
        megaStoneId: mega.megaStoneId,
        abilityIds,
    }
}

/**
 * ja: 姿が使える技のうち、突き合わせる技を返します。変化技と、回数が決まらない連続技は除きます。
 * en: Returns the moves of the form to cross-check, excluding status moves and moves with a variable hit count.
 */
export const crossCheckMovesOf = (
    formId: PokemonId,
    common: CommonEntries,
): readonly MoveId[] => {
    const learnset = getLearnset(formId) ?? []
    return learnset.filter((moveId) => {
        const move = getMoves(moveId)
        if (move === undefined || !common.moveIds.has(moveId)) return false
        if (move.category === "status") return false
        // 回数の既定が両者で違う（pdc は最小回数、ai-rotom は 3 回）ので、比べても既定の差しか出ない
        if (move.hits !== undefined && move.hits.min !== move.hits.max)
            return false
        return move.hitPowerFormula === undefined
    })
}

const pickBuild = (
    random: Random,
    form: Form,
    common: CommonEntries,
    heldItemIds: readonly ItemId[],
): Build => {
    const base = {
        pokemonId: form.pokemonId,
        natureId: pickOne(random, common.natureIds),
        sp: pickStatPoints(random),
    }
    if (form.megaStoneId !== undefined) {
        const [abilityId] = getPokemonAbilities(form.pokemonId) ?? []
        if (abilityId === undefined)
            throw new Error(`Invalid pokemonId: ${form.pokemonId}`)
        return { ...base, abilityId, itemId: form.megaStoneId }
    }
    const abilityId = pickOne(random, form.abilityIds)
    if (heldItemIds.length === 0 || random() < NO_ITEM_RATIO)
        return { ...base, abilityId }
    return { ...base, abilityId, itemId: pickOne(random, heldItemIds) }
}

/**
 * ja: 両方の計算が知っている ID から、突き合わせる組み合わせを count 件選びます。同じ乱数の並びからは同じ組み合わせを返します。
 * en: Picks count combinations from the entries both calculators know. The same random sequence gives the same combinations.
 */
export const generateCombinations = (
    common: CommonEntries,
    random: Random,
    count: number,
): readonly Combination[] => {
    if (!Number.isInteger(count) || count < 0)
        throw new Error(`Invalid count: ${count}`)
    const forms = common.pokemonIds
        .filter((id) => isPokemonId(id))
        .flatMap((id) => toForm(id, common) ?? [])
    const attackers = forms.filter(
        ({ formId }) => crossCheckMovesOf(formId, common).length > 0,
    )
    if (count > 0 && attackers.length === 0)
        throw new Error("Invalid common entries: no attacker")
    const heldItemIds = common.itemIds.filter((itemId) => !isMegaStone(itemId))
    return Array.from({ length: count }, () => {
        const attackerForm = pickOne(random, attackers)
        const moveId = pickOne(
            random,
            crossCheckMovesOf(attackerForm.formId, common),
        )
        const defenderForm = pickOne(random, forms)
        return {
            attacker: pickBuild(random, attackerForm, common, heldItemIds),
            defender: pickBuild(random, defenderForm, common, heldItemIds),
            moveId,
        }
    })
}

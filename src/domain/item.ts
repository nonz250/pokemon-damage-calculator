import itemsJson from "@/data/items.json"
import {
    type AbilityContext,
    getFinalTypeEffectiveness,
} from "@/domain/ability"
import type { PokemonId } from "@/domain/pokemon"

export type ItemId = string

export type ItemContext = AbilityContext

type ModifierHook = (ctx: ItemContext) => number
type StageHook = (ctx: ItemContext) => number

interface AttackerItemHooks {
    powerModifier?: ModifierHook
    attackModifier?: ModifierHook
    damageModifier?: ModifierHook
    criticalStage?: StageHook
}

interface DefenderItemHooks {
    defenseModifier?: ModifierHook
    damageModifier?: ModifierHook
}

interface ItemHooks {
    attacker?: AttackerItemHooks
    defender?: DefenderItemHooks
}

const EXPERT_BELT_MODIFIER = 1.2
const LIFE_ORB_MODIFIER = 1.3
const LIGHT_BALL_MODIFIER = 2.0
const MUSCLE_BAND_MODIFIER = 1.1
const SCOPE_LENS_CRITICAL_STAGE = 1
const LEEK_CRITICAL_STAGE = 2
const LEEK_HOLDERS: PokemonId[] = ["Farfetchd", "Sirfetchd"]

const itemHooks: Record<ItemId, ItemHooks> = {
    "Expert-Belt": {
        attacker: {
            damageModifier: (ctx) =>
                getFinalTypeEffectiveness(ctx) > 1.0
                    ? EXPERT_BELT_MODIFIER
                    : 1.0,
        },
    },
    "Life-Orb": {
        attacker: {
            damageModifier: () => LIFE_ORB_MODIFIER,
        },
    },
    "Light-Ball": {
        attacker: {
            attackModifier: ({ attacker }) =>
                attacker.pokemonId === "Pikachu" ? LIGHT_BALL_MODIFIER : 1.0,
        },
    },
    "Muscle-Band": {
        attacker: {
            powerModifier: ({ move }) =>
                move.category === "physical" ? MUSCLE_BAND_MODIFIER : 1.0,
        },
    },
    "Scope-Lens": {
        attacker: {
            criticalStage: () => SCOPE_LENS_CRITICAL_STAGE,
        },
    },
    Leek: {
        attacker: {
            criticalStage: ({ attacker }) =>
                LEEK_HOLDERS.includes(attacker.pokemonId)
                    ? LEEK_CRITICAL_STAGE
                    : 0,
        },
    },
}

interface Item {
    name: { ja: string; en: string }
}
type Items = Record<string, Item>

export const getItem = (itemId: ItemId): Item | undefined => {
    const items: Items = itemsJson
    return items[itemId]
}

const callModifier = (
    itemId: ItemId | undefined,
    pick: (hooks: ItemHooks) => ModifierHook | undefined,
    ctx: ItemContext,
): number => {
    if (itemId === undefined) return 1.0
    const hooks = itemHooks[itemId]
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx) ?? 1.0
}

export const getAttackerItemPowerModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.attacker?.powerModifier, ctx)

export const getAttackerItemAttackModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.attacker?.attackModifier, ctx)

export const getAttackerItemDamageModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.attacker?.damageModifier, ctx)

export const getDefenderItemDefenseModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.defender?.defenseModifier, ctx)

export const getDefenderItemDamageModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.defender?.damageModifier, ctx)

export const getAttackerItemCriticalStage = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
): number => {
    if (itemId === undefined) return 0
    return itemHooks[itemId]?.attacker?.criticalStage?.(ctx) ?? 0
}

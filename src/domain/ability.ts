import abilitiesJson from "@/data/abilities.json"
import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import { getTypeEffectiveness } from "@/domain/type"

export type AbilityId = string

export interface AbilityContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
}

type ModifierHook = (ctx: AbilityContext) => number
type ValueHook = (ctx: AbilityContext) => number

interface AttackerHooks {
    powerModifier?: ModifierHook
    attackModifier?: ModifierHook
    stabValue?: ValueHook
    damageModifier?: ModifierHook
}

interface DefenderHooks {
    defenseModifier?: ModifierHook
    damageModifier?: ModifierHook
}

interface AbilityHooks {
    attacker?: AttackerHooks
    defender?: DefenderHooks
}

const abilityHooks: Record<AbilityId, AbilityHooks> = {
    "Speed-Boost": {},
    Adaptability: {
        attacker: {
            stabValue: () => 2.0,
        },
    },
    "Solid-Rock": {
        defender: {
            damageModifier: ({ move, defender }) => {
                const eff = getTypeEffectiveness(move.type, defender.types)
                return eff > 1.0 ? 0.75 : 1.0
            },
        },
    },
}

interface Ability {
    name: { ja: string; en: string }
}
type Abilities = Record<string, Ability>

export const getAbility = (abilityId: AbilityId): Ability | undefined => {
    const abilities: Abilities = abilitiesJson
    return abilities[abilityId]
}

const callModifier = (
    abilityId: AbilityId | undefined,
    pick: (hooks: AbilityHooks) => ModifierHook | undefined,
    ctx: AbilityContext,
): number => {
    if (abilityId === undefined) return 1.0
    const hooks = abilityHooks[abilityId]
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx) ?? 1.0
}

export const getAttackerPowerModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.attacker?.powerModifier, ctx)

export const getAttackerAttackModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.attacker?.attackModifier, ctx)

export const getAttackerDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.attacker?.damageModifier, ctx)

export const getDefenderDefenseModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.defender?.defenseModifier, ctx)

export const getDefenderDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.defender?.damageModifier, ctx)

export const getAttackerStabValue = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): number | undefined => {
    if (abilityId === undefined) return undefined
    return abilityHooks[abilityId]?.attacker?.stabValue?.(ctx)
}

const PARENTAL_BOND_SECOND_HIT_MODIFIER = 0.25

export const isParentalBond = (abilityId: AbilityId | undefined) =>
    abilityId === "Parental-Bond"

export const getParentalBondSecondHitModifier = (
    abilityId: AbilityId | undefined,
) => (isParentalBond(abilityId) ? PARENTAL_BOND_SECOND_HIT_MODIFIER : 1.0)

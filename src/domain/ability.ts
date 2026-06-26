import abilitiesJson from "@/data/abilities.json"
import type { Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"

export type AbilityId = string

export interface AbilityContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
}

type Modifier = (ctx: AbilityContext) => number

interface AttackerHooks {
    powerModifier?: Modifier
    attackModifier?: Modifier
    stabModifier?: Modifier
    damageModifier?: Modifier
}

interface DefenderHooks {
    defenseModifier?: Modifier
    damageModifier?: Modifier
}

interface AbilityHooks {
    attacker?: AttackerHooks
    defender?: DefenderHooks
}

const abilityHooks: Record<AbilityId, AbilityHooks> = {
    "Speed-Boost": {},
}

type Ability = Record<string, unknown>
type Abilities = Record<string, Ability>

export const getAbility = (abilityId: AbilityId) => {
    const abilities: Abilities = abilitiesJson
    const ability = abilities[abilityId]
    if (ability === undefined) return null
    return ability
}

const callHook = (
    abilityId: AbilityId | undefined,
    pick: (hooks: AbilityHooks) => Modifier | undefined,
    ctx: AbilityContext,
) => {
    if (abilityId === undefined) return 1.0
    const hooks = abilityHooks[abilityId]
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx) ?? 1.0
}

export const getAttackerPowerModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.attacker?.powerModifier, ctx)

export const getAttackerAttackModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.attacker?.attackModifier, ctx)

export const getAttackerStabModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.attacker?.stabModifier, ctx)

export const getAttackerDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.attacker?.damageModifier, ctx)

export const getDefenderDefenseModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.defender?.defenseModifier, ctx)

export const getDefenderDamageModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callHook(abilityId, (h) => h.defender?.damageModifier, ctx)

import abilitiesJson from "@/data/abilities.json"
import { getMoveMatchup, type Move } from "@/domain/move"
import type { PokemonReal } from "@/domain/pokemon"
import { NO_EFFECT, type TypeId } from "@/domain/type"

export type AbilityId = string

export interface AbilityContext {
    move: Move
    attacker: PokemonReal
    defender: PokemonReal
}

interface MatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

type ModifierHook = (ctx: AbilityContext) => number
type ValueHook = (ctx: AbilityContext) => number
// immune と typeMatchup は最終的な相性そのものを決めるフックなので、
// この中から getFinalTypeEffectiveness を呼ぶと再帰する
type ImmunityHook = (ctx: AbilityContext) => boolean
type MatchupHook = (ctx: MatchupContext) => number

interface AttackerHooks {
    powerModifier?: ModifierHook
    attackModifier?: ModifierHook
    stabValue?: ValueHook
    damageModifier?: ModifierHook
    typeMatchup?: MatchupHook
}

interface DefenderHooks {
    powerModifier?: ModifierHook
    defenseModifier?: ModifierHook
    damageModifier?: ModifierHook
    immune?: ImmunityHook
}

interface AbilityHooks {
    attacker?: AttackerHooks
    defender?: DefenderHooks
}

/** ハードロックが効果抜群の技に掛けるダメージ補正。 */
const SOLID_ROCK_MODIFIER = 0.75
/** かんそうはだがほのお技に掛ける威力補正。 */
const DRY_SKIN_FIRE_MODIFIER = 1.25
/** きもったまがゴーストへの無効を無視できる技タイプ。 */
const SCRAPPY_MOVE_TYPES: TypeId[] = ["Normal", "Fighting"]

const abilityHooks: Record<AbilityId, AbilityHooks> = {
    "Speed-Boost": {},
    Adaptability: {
        attacker: {
            stabValue: () => 2.0,
        },
    },
    "Solid-Rock": {
        defender: {
            damageModifier: (ctx) =>
                getFinalTypeEffectiveness(ctx) > 1.0
                    ? SOLID_ROCK_MODIFIER
                    : 1.0,
        },
    },
    Levitate: {
        defender: {
            immune: ({ move }) => move.type === "Ground",
        },
    },
    "Volt-Absorb": {
        defender: {
            immune: ({ move }) => move.type === "Electric",
        },
    },
    "Water-Absorb": {
        defender: {
            immune: ({ move }) => move.type === "Water",
        },
    },
    "Flash-Fire": {
        defender: {
            immune: ({ move }) => move.type === "Fire",
        },
    },
    "Lightning-Rod": {
        defender: {
            immune: ({ move }) => move.type === "Electric",
        },
    },
    "Sap-Sipper": {
        defender: {
            immune: ({ move }) => move.type === "Grass",
        },
    },
    "Dry-Skin": {
        defender: {
            immune: ({ move }) => move.type === "Water",
            powerModifier: ({ move }) =>
                move.type === "Fire" ? DRY_SKIN_FIRE_MODIFIER : 1.0,
        },
    },
    Soundproof: {
        defender: {
            immune: ({ move }) => move.flags?.includes("sound") === true,
        },
    },
    Bulletproof: {
        defender: {
            immune: ({ move }) => move.flags?.includes("bullet") === true,
        },
    },
    Scrappy: {
        attacker: {
            typeMatchup: ({ move, matchup }) =>
                matchup === NO_EFFECT && SCRAPPY_MOVE_TYPES.includes(move.type)
                    ? 1.0
                    : matchup,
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

export const getDefenderPowerModifier = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
) => callModifier(abilityId, (h) => h.defender?.powerModifier, ctx)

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

export const isImmuneByAbility = (
    abilityId: AbilityId | undefined,
    ctx: AbilityContext,
): boolean => {
    if (abilityId === undefined) return false
    return abilityHooks[abilityId]?.defender?.immune?.(ctx) ?? false
}

const applyMatchupHook = (
    abilityId: AbilityId | undefined,
    ctx: MatchupContext,
): number => {
    if (abilityId === undefined) return ctx.matchup
    return abilityHooks[abilityId]?.attacker?.typeMatchup?.(ctx) ?? ctx.matchup
}

// 相性ととくせいの両方に依存するため type.ts / move.ts には置けず、
// 別モジュールに切り出すと ability.ts と item.ts から呼べなくなる
export const getFinalTypeEffectiveness = (ctx: AbilityContext): number => {
    const { move, attacker, defender } = ctx
    if (isImmuneByAbility(defender.abilityId, ctx)) return NO_EFFECT

    // 複合タイプの片方だけが無効のとき、積を書き換えると残り半分の耐性まで消える
    return defender.types.reduce(
        (acc, defenderTypeId) =>
            acc *
            applyMatchupHook(attacker.abilityId, {
                move,
                defenderTypeId,
                matchup: getMoveMatchup(move, defenderTypeId),
            }),
        1.0,
    )
}

const PARENTAL_BOND_SECOND_HIT_MODIFIER = 0.25

export const isParentalBond = (abilityId: AbilityId | undefined) =>
    abilityId === "Parental-Bond"

export const getParentalBondSecondHitModifier = (
    abilityId: AbilityId | undefined,
) => (isParentalBond(abilityId) ? PARENTAL_BOND_SECOND_HIT_MODIFIER : 1.0)

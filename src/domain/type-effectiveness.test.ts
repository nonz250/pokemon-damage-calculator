import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { resolveCombatContext } from "@/domain/combat-context"
import type { ItemId } from "@/domain/item"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

const build = (
    pokemonId: PokemonId,
    abilityId: AbilityId,
    itemId?: ItemId,
): PokemonReal =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Serious",
        abilityId,
        ...(itemId !== undefined && { itemId }),
    }) as PokemonReal

const attacker = build("Espathra", "Speed-Boost")

const effectivenessOf = (moveId: MoveId, defender: PokemonReal) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({
            move: getMoves(moveId) as Move,
            attacker,
            defender,
        }),
    )

describe("getFinalTypeEffectiveness", () => {
    it("ふうせんによる無効を特性・技固有相性と同じ入口で解決すること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(0)
    })

    it("ふうせんはじめん以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Energy-Ball",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(4)
    })

    it("特性による無効を持ち物がなくても解決すること", () => {
        expect(
            effectivenessOf("Earthquake", build("Rhyperior", "Levitate")),
        ).toBe(0)
    })
})

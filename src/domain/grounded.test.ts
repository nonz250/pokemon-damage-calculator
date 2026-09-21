import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { isGrounded } from "@/domain/grounded"
import type { ItemId } from "@/domain/item"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"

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

describe("isGrounded", () => {
    it("ひこうタイプでもふゆうでもふうせんでもなければ接地していること", () => {
        expect(
            isGrounded(build("Espathra", "Speed-Boost"), "Speed-Boost"),
        ).toBe(true)
    })

    it("1つめのタイプがひこうなら接地していないこと", () => {
        expect(isGrounded(build("Corviknight", "Pressure"), "Pressure")).toBe(
            false,
        )
    })

    it("2つめのタイプがひこうでも接地していないこと", () => {
        expect(
            isGrounded(build("Farfetchd", "Speed-Boost"), "Speed-Boost"),
        ).toBe(false)
    })

    it("ふゆうは接地していないこと", () => {
        expect(isGrounded(build("Rhyperior", "Levitate"), "Levitate")).toBe(
            false,
        )
    })

    it("ふうせんは接地していないこと", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
                "Lightning-Rod",
            ),
        ).toBe(false)
    })

    it("接地に関係しないもちものでは接地したままであること", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Lightning-Rod", "Life-Orb"),
                "Lightning-Rod",
            ),
        ).toBe(true)
    })

    it("ぶきようでもふうせんの効果は消えて接地していること", () => {
        expect(
            isGrounded(build("Rhyperior", "Klutz", "Air-Balloon"), "Klutz"),
        ).toBe(true)
    })

    it("ぶきようは1つめのタイプがひこうなら接地していないこと", () => {
        expect(isGrounded(build("Corviknight", "Klutz"), "Klutz")).toBe(false)
    })
})

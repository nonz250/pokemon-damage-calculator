import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { isGrounded, isGroundedByState } from "@/domain/grounded"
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
            isGrounded(build("Espathra", "Speed-Boost"), "Speed-Boost", false),
        ).toBe(true)
    })

    it("1つめのタイプがひこうなら接地していないこと", () => {
        expect(
            isGrounded(build("Corviknight", "Pressure"), "Pressure", false),
        ).toBe(false)
    })

    it("2つめのタイプがひこうでも接地していないこと", () => {
        expect(
            isGrounded(build("Farfetchd", "Speed-Boost"), "Speed-Boost", false),
        ).toBe(false)
    })

    it("ふゆうは接地していないこと", () => {
        expect(
            isGrounded(build("Rhyperior", "Levitate"), "Levitate", false),
        ).toBe(false)
    })

    it("ふうせんは接地していないこと", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
                "Lightning-Rod",
                false,
            ),
        ).toBe(false)
    })

    it("接地に関係しないもちものでは接地したままであること", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Lightning-Rod", "Life-Orb"),
                "Lightning-Rod",
                false,
            ),
        ).toBe(true)
    })

    it("ぶきようでもふうせんの効果は消えて接地していること", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Klutz", "Air-Balloon"),
                "Klutz",
                false,
            ),
        ).toBe(true)
    })

    it("ぶきようは1つめのタイプがひこうなら接地していないこと", () => {
        expect(isGrounded(build("Corviknight", "Klutz"), "Klutz", false)).toBe(
            false,
        )
    })

    it("じゅうりょくならひこうタイプでも接地していること", () => {
        expect(
            isGrounded(build("Corviknight", "Pressure"), "Pressure", true),
        ).toBe(true)
    })

    it("じゅうりょくならふゆうでも接地していること", () => {
        expect(
            isGrounded(build("Rhyperior", "Levitate"), "Levitate", true),
        ).toBe(true)
    })

    it("じゅうりょくならふうせんでも接地していること", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
                "Lightning-Rod",
                true,
            ),
        ).toBe(true)
    })

    it("でんじふゆうは接地していないこと", () => {
        expect(
            isGrounded(
                { ...build("Rhyperior", "Lightning-Rod"), magnetRisen: true },
                "Lightning-Rod",
                false,
            ),
        ).toBe(false)
    })

    it("じゅうりょくならでんじふゆうでも接地していること", () => {
        expect(
            isGrounded(
                { ...build("Rhyperior", "Lightning-Rod"), magnetRisen: true },
                "Lightning-Rod",
                true,
            ),
        ).toBe(true)
    })

    it("ねをはるならひこうタイプでも接地していること", () => {
        expect(
            isGrounded(
                { ...build("Corviknight", "Pressure"), ingrained: true },
                "Pressure",
                false,
            ),
        ).toBe(true)
    })

    it("ねをはるならでんじふゆうでも接地していること", () => {
        expect(
            isGrounded(
                {
                    ...build("Rhyperior", "Lightning-Rod"),
                    ingrained: true,
                    magnetRisen: true,
                },
                "Lightning-Rod",
                false,
            ),
        ).toBe(true)
    })

    it("くろいてっきゅうならひこうタイプでも接地していること", () => {
        expect(
            isGrounded(
                build("Corviknight", "Pressure", "Iron-Ball"),
                "Pressure",
                false,
            ),
        ).toBe(true)
    })

    it("くろいてっきゅうならふゆうでも接地していること", () => {
        expect(
            isGrounded(
                build("Rhyperior", "Levitate", "Iron-Ball"),
                "Levitate",
                false,
            ),
        ).toBe(true)
    })

    it("くろいてっきゅうならでんじふゆうでも接地していること", () => {
        expect(
            isGrounded(
                {
                    ...build("Rhyperior", "Lightning-Rod", "Iron-Ball"),
                    magnetRisen: true,
                },
                "Lightning-Rod",
                false,
            ),
        ).toBe(true)
    })

    it("ぶきようならくろいてっきゅうを持つひこうタイプも接地していないこと", () => {
        expect(
            isGrounded(
                build("Corviknight", "Klutz", "Iron-Ball"),
                "Klutz",
                false,
            ),
        ).toBe(false)
    })
})

describe("isGroundedByState", () => {
    it("じゅうりょくなら状態で接地していること", () => {
        expect(isGroundedByState(build("Corviknight", "Pressure"), true)).toBe(
            true,
        )
    })

    it("ねをはるなら状態で接地していること", () => {
        expect(
            isGroundedByState(
                { ...build("Corviknight", "Pressure"), ingrained: true },
                false,
            ),
        ).toBe(true)
    })

    it("くろいてっきゅうだけでは状態で接地していないこと", () => {
        expect(
            isGroundedByState(
                build("Corviknight", "Pressure", "Iron-Ball"),
                false,
            ),
        ).toBe(false)
    })
})

import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import {
    type BattlePokemon,
    resolveCombatContext,
} from "@/domain/combat-context"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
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

const effectivenessOf = (moveId: MoveId, defender: BattlePokemon) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({
            moveId,
            attacker,
            defender,
        }),
    )

const effectivenessUnderGravity = (moveId: MoveId, defender: BattlePokemon) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({ moveId, attacker, defender, gravity: true }),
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

describe("getFinalTypeEffectiveness: じゅうりょく・ねをはる・でんじふゆう", () => {
    it("じゅうりょくならひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Corviknight", "Pressure"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならほのお・ひこうへのじしんもほのおの相性が残ること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Charizard", "Blaze"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならむし・ひこうへのじしんもむしの相性が残ること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Vivillon", "Speed-Boost"),
            ),
        ).toBe(0.5)
    })

    it("じゅうりょくならノーマル・ひこうへのじしんは等倍になること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Farfetchd", "Speed-Boost"),
            ),
        ).toBe(1)
    })

    it("ねをはるならひこう・はがねへのじしんもひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Corviknight", "Pressure"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("じゅうりょくならふゆうにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Rhyperior", "Levitate"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならうなぎのぼりにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Eelektross", "Eelevate"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならふうせんにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(2)
    })

    it("でんじふゆうにはじしんが当たらないこと", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod"),
                magnetRisen: true,
            }),
        ).toBe(0)
    })

    it("じゅうりょくならでんじふゆうにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod"),
                magnetRisen: true,
            }),
        ).toBe(2)
    })

    it("ねをはるならふうせんにもじしんが当たること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("じゅうりょくでもどしょくはじしんを無効にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Metagross", "Earth-Eater"),
            ),
        ).toBe(0)
    })

    it("じゅうりょくでもでんき技のひこうへの相性は変わらないこと", () => {
        expect(
            effectivenessUnderGravity(
                "Thunderbolt",
                build("Corviknight", "Pressure"),
            ),
        ).toBe(2)
    })
})

describe("getFinalTypeEffectiveness: くろいてっきゅう", () => {
    it("くろいてっきゅうだけで接地したひこう・はがねへのじしんは等倍になること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(1)
    })

    it("くろいてっきゅうだけで接地したむし・ひこうへのじしんも等倍になること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Vivillon", "Speed-Boost", "Iron-Ball"),
            ),
        ).toBe(1)
    })

    it("じゅうりょくならくろいてっきゅうを持つひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("ねをはるならくろいてっきゅうを持つひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Corviknight", "Pressure", "Iron-Ball"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つふゆうにはじしんが相性表どおりに当たること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Rhyperior", "Levitate", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つでんじふゆうにはじしんが相性表どおりに当たること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod", "Iron-Ball"),
                magnetRisen: true,
            }),
        ).toBe(2)
    })

    it("ぶきようならくろいてっきゅうを持つひこうタイプにじしんが当たらないこと", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Klutz", "Iron-Ball"),
            ),
        ).toBe(0)
    })

    it("くろいてっきゅうを持つひこうタイプへのでんき技の相性は変わらないこと", () => {
        expect(
            effectivenessOf(
                "Thunderbolt",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つひこうタイプでもどしょくはじしんを無効にすること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Earth-Eater", "Iron-Ball"),
            ),
        ).toBe(0)
    })
})

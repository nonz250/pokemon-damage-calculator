import { describe, expect, it } from "vitest"
import { resolveBattlePokemon } from "@/domain/combat-context"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { resolveSpeed } from "@/domain/speed"

const csPikachu = () =>
    pokemon({
        pokemonId: "Pikachu",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId: "Speed-Boost",
    }) as PokemonReal

const noField = { weatherId: undefined, terrainId: undefined }

describe("resolveSpeed", () => {
    it("ランク補正が無ければ実数値をそのまま返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", csPikachu())
        expect(resolveSpeed(attacker, undefined, noField)).toBe(156)
    })

    it("能力ランクが上がっていれば補正した値を返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: 1 },
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(234)
    })

    it("能力ランクが下がっていれば補正した値を返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: -1 },
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(104)
    })

    it("まひなら半分に切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(78)
    })

    it("ランク補正のあとにまひの半減を掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: 1 },
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(117)
    })
})

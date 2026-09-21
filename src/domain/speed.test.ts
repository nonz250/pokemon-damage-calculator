import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { resolveBattlePokemon } from "@/domain/combat-context"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { resolveSpeed } from "@/domain/speed"

const csPikachu = (abilityId: AbilityId = "Speed-Boost") =>
    pokemon({
        pokemonId: "Pikachu",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId,
    }) as PokemonReal

const hdHippowdon = (abilityId: AbilityId = "Sand-Stream") =>
    pokemon({
        pokemonId: "Hippowdon",
        sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId,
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

    it("あめのすいすいは2倍になること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Swift-Swim"),
        )
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
            }),
        ).toBe(312)
    })

    it("あめのすいすいはランク補正のあとに2倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Swift-Swim"),
            ranks: { s: 1 },
        })
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
            }),
        ).toBe(468)
    })

    it("あめのすいすいでもまひなら半分に切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Swift-Swim"),
            status: "paralysis",
        })
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
            }),
        ).toBe(156)
    })

    it("まひしたはやあしは半減を無視して1.5倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Quick-Feet"),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(234)
    })

    it("まひ以外の状態異常のはやあしも1.5倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Quick-Feet"),
            status: "burn",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(234)
    })

    it("状態異常が無いはやあしは等倍のままであること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Quick-Feet"),
        )
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(156)
    })

    it("天候が無いすいすいは等倍のままであること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Swift-Swim"),
        )
        expect(resolveSpeed(attacker, "Swift-Swim", noField)).toBe(156)
    })

    it("1.5倍で端数が出る入力を五捨五超入で切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(100)
    })

    it("ランク補正で奇数になった値にも1.5倍の五捨五超入が効くこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            ranks: { s: -2 },
            status: "paralysis",
        })
        // 67 をランク補正で 33 に切り捨ててから 1.5 倍し、49.5 を切り捨てる
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(49)
    })
})

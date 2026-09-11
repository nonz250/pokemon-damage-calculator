import { describe, expect, it } from "vitest"
import { calculateRealABCDS, calculateRealHP, pokemon } from "@/domain/pokemon"

describe("calculateRealHP", () => {
    it("HP 実数値が計算できること（クエスパトラ）", () => {
        expect(calculateRealHP(95, 32)).toBe(202)
    })
})

describe("calculateABCDS", () => {
    it("ABCDS 実数値が計算できること（クエスパトラ - 最速）", () => {
        expect(calculateRealABCDS(105, 32, 1.1)).toBe(172)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - 準速）", () => {
        expect(calculateRealABCDS(105, 32, 1.0)).toBe(157)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - おくびょう - S - 6）", () => {
        expect(calculateRealABCDS(105, 6, 1.1)).toBe(144)
    })
})

describe("pokemon", () => {
    it("クエスパトラの実数値が計算できること", () => {
        expect(
            pokemon({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            types: ["Psychic"],
            weight: 90,
            realStats: {
                h: 202,
                a: 72,
                b: 108,
                c: 121,
                d: 80,
                s: 144,
            },
            abilityId: "Speed-Boost",
        })
    })
})

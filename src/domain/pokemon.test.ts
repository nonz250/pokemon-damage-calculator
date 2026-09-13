import { describe, expect, it } from "vitest"
import pokemonsJson from "@/data/pokemons.json"
import {
    calculateRealABCDS,
    calculateRealHP,
    pokemon,
    toWeightHg,
} from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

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
            weightHg: 900,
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

    it("小数を含む体重も 0.1kg 単位の整数になること（ドサイドン）", () => {
        expect(
            pokemon({
                pokemonId: "Rhyperior",
                sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Serious",
                abilityId: "Lightning-Rod",
            })?.weightHg,
        ).toBe(2828)
    })

    it("種族データと共有するタイプの配列は書き換えられないこと", () => {
        const build = {
            pokemonId: "Espathra",
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Serious",
            abilityId: "Speed-Boost",
        } as const
        const types = pokemon(build)?.types as TypeId[]
        expect(() => types.push("Fire")).toThrow(TypeError)
        expect(pokemon(build)?.types).toStrictEqual(["Psychic"])
    })
})

describe("toWeightHg", () => {
    it("kg の体重を 0.1kg 単位の整数にすること", () => {
        expect(toWeightHg(0.1)).toBe(1)
        expect(toWeightHg(94.3)).toBe(943)
        expect(toWeightHg(282.9)).toBe(2829)
        expect(toWeightHg(999.9)).toBe(9999)
    })
})

describe("pokemons.json のデータ整合性", () => {
    it("体重は 0.1kg 刻みの正の値であること", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(
                ([, { weight }]) =>
                    weight <= 0 || toWeightHg(weight) / 10 !== weight,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })
})

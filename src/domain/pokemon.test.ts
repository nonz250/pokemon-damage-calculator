import { describe, expect, it } from "vitest"
import pokemonsJson from "@/data/pokemons.json"
import {
    calculateRealABCDS,
    calculateRealHP,
    createBuild,
    pokemon,
    type StatPoints,
    toWeightHg,
    validateStatPoints,
} from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

const zeroSp: StatPoints = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }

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

describe("能力ポイントの検証", () => {
    it("0〜32の整数で合計66以下の配分を受け入れること", () => {
        expect(() =>
            validateStatPoints({ h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }),
        ).not.toThrow()
    })

    it.each([
        ["上限超過", { ...zeroSp, a: 33 }, "Invalid sp.a: 33"],
        ["負数", { ...zeroSp, h: -1 }, "Invalid sp.h: -1"],
        ["小数", { ...zeroSp, b: 1.5 }, "Invalid sp.b: 1.5"],
        ["NaN", { ...zeroSp, c: Number.NaN }, "Invalid sp.c: NaN"],
        [
            "Infinity",
            { ...zeroSp, d: Number.POSITIVE_INFINITY },
            "Invalid sp.d: Infinity",
        ],
        [
            "合計超過",
            { h: 32, a: 32, b: 3, c: 0, d: 0, s: 0 },
            "Invalid sp total: 67",
        ],
    ])("%s を拒否すること", (_, sp, message) => {
        expect(() => validateStatPoints(sp)).toThrow(message)
    })

    it("配分の不正を未知のポケモンIDより先に報告すること", () => {
        expect(() =>
            pokemon({
                pokemonId: "Unknown" as never,
                sp: { ...zeroSp, h: 33 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp.h: 33")
    })

    it("有効な配分では未知のIDの契約を維持すること", () => {
        expect(
            pokemon({
                pokemonId: "Unknown" as never,
                sp: zeroSp,
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toBeUndefined()
    })

    it("プロトタイプ由来のポケモンIDはundefinedを返すこと", () => {
        expect(
            pokemon({
                pokemonId: "constructor" as never,
                sp: zeroSp,
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toBeUndefined()
    })
})

describe("createBuild", () => {
    it("有効な配分からBuildを返すこと", () => {
        expect(
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
        })
    })

    it("もちものを指定すればもちものも保持すること", () => {
        expect(
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
                itemId: "Air-Balloon",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
            itemId: "Air-Balloon",
        })
    })

    it("元の配分を書き換えても返り値が変わらないこと", () => {
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const actual = createBuild({
            pokemonId: "Espathra",
            sp,
            natureId: "Timid",
            abilityId: "Speed-Boost",
        })
        sp.h = 0
        expect(actual.sp.h).toBe(32)
    })

    it("32を超える能力は例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: "Espathra",
                sp: { ...zeroSp, a: 33 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp.a: 33")
    })

    it("合計が66を超える配分は例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 32, b: 3, c: 0, d: 0, s: 0 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp total: 67")
    })

    it("返したBuildから実数値が計算できること", () => {
        expect(
            pokemon(
                createBuild({
                    pokemonId: "Espathra",
                    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                    natureId: "Timid",
                    abilityId: "Speed-Boost",
                }),
            ),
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
})

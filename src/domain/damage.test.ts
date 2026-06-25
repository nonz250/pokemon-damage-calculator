import { describe, expect, it } from "vitest"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { calculateAD, calculateDamage, getSameTypeAttackBonus } from "./damage"

describe("calculateAD", () => {
    it("こうげきの AD 計算が正しいこと", () => {
        const move = getMoves("Psycho-Cut") as Move
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const main = pokemon("Espathra", sp, "Timid") as PokemonReal
        const target = pokemon("Espathra", sp, "Timid") as PokemonReal
        const { a, d } = calculateAD(move, main, target)
        expect(a).toStrictEqual(main.realStats.a)
        expect(d).toStrictEqual(main.realStats.b)
    })

    it("とくしゅの AD 計算が正しいこと", () => {
        const move = getMoves("Lumina-Crash") as Move
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const main = pokemon("Espathra", sp, "Timid") as PokemonReal
        const target = pokemon("Espathra", sp, "Timid") as PokemonReal
        const { a, d } = calculateAD(move, main, target)
        expect(a).toStrictEqual(main.realStats.c)
        expect(d).toStrictEqual(target.realStats.d)
    })
})

describe("calculateDamage", () => {
    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンの威力が計算できること", () => {
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const build = {
            pokemonId: "Espathra",
            sp: sp,
            natureId: "Timid",
        }
        const actual = calculateDamage("Lumina-Crash", build, build)
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがカバルドンにたいしてルミナコリジョンの威力が計算できること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Hippowdon",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがアーマーガアにたいしてルミナコリジョンの威力が計算できること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Corviknight",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            21, 21, 21, 21, 21, 21, 22, 22, 22, 23, 23, 23, 24, 24, 24, 24,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("getSameTypeAttackBonus", () => {
    it("タイプ一致が正しく取得できること", () => {
        const move = getMoves("Lumina-Crash") as Move
        expect(getSameTypeAttackBonus("Normal", move)).toBe(1)
        expect(getSameTypeAttackBonus("Psychic", move)).toBe(1.5)
    })
})

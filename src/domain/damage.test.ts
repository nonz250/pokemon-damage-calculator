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

    it("クエスパトラがネイティオにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Xatu",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            22, 22, 23, 23, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがハッサムにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Scizor",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            27, 27, 28, 28, 29, 29, 30, 30, 30, 30, 30, 31, 31, 32, 32, 33,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがメタグロスにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Metagross",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 15,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがバンギラスにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Tyranitar",
            sp: { h: 32, a: 27, b: 0, c: 0, d: 0, s: 7 },
            natureId: "Adamant",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Rhyperior",
            sp: { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
            natureId: "Adamant",
        }
        const actual = calculateDamage("Lumina-Crash", mainBuild, targetBuild)
        const expected = [
            51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("すなあらし下でクエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
        }
        const targetBuild = {
            pokemonId: "Rhyperior",
            sp: { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
            natureId: "Adamant",
        }
        const actual = calculateDamage(
            "Lumina-Crash",
            mainBuild,
            targetBuild,
            "Sandstorm",
        )
        const expected = [
            34, 36, 36, 36, 36, 37, 37, 37, 39, 39, 39, 39, 40, 40, 40, 42,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("イダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Basculegion",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Jolly",
        }
        const targetBuild = {
            pokemonId: "Rhyperior",
            sp: { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
            natureId: "Adamant",
        }
        const actual = calculateDamage("Wave-Crash", mainBuild, targetBuild)
        const expected = [
            300, 300, 304, 304, 312, 316, 316, 324, 324, 328, 336, 336, 340,
            340, 348, 352,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const mainBuild = {
            pokemonId: "Basculegion",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Jolly",
        }
        const targetBuild = {
            pokemonId: "Rhyperior",
            sp: { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
            natureId: "Adamant",
        }
        const actual = calculateDamage(
            "Wave-Crash",
            mainBuild,
            targetBuild,
            "Rain",
        )
        const expected = [
            444, 448, 456, 460, 468, 472, 480, 480, 484, 492, 496, 504, 508,
            516, 520, 528,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("getSameTypeAttackBonus", () => {
    it("タイプ一致が正しく取得できること", () => {
        const move = getMoves("Lumina-Crash") as Move
        expect(getSameTypeAttackBonus(["Normal"], move)).toBe(1)
        expect(getSameTypeAttackBonus(["Psychic"], move)).toBe(1.5)
    })

    it("複合タイプでいずれかが一致すればタイプ一致", () => {
        const move = getMoves("Lumina-Crash") as Move
        expect(getSameTypeAttackBonus(["Normal", "Psychic"], move)).toBe(1.5)
    })
})

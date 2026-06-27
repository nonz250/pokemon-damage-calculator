import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type { ItemId } from "@/domain/item"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon, type StatsValues } from "@/domain/pokemon"
import { calculateAD, calculateDamage, getSameTypeAttackBonus } from "./damage"

interface buildOptions {
    sp?: StatsValues
    abilityId?: AbilityId
    itemId?: ItemId
}

const myEspathra = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Espathra",
        sp: options?.sp ?? { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
        natureId: "Timid",
        abilityId: options?.abilityId ?? "Speed-Boost",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdHippowdon = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Hippowdon",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Sand-Stream",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdCorviknight = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Corviknight",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Pressure",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdXatu = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Xatu",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Synchronize",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asScizor = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Scizor",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Technician",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMetagross = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Metagross",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Clear-Body",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const myTyranitar = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Tyranitar",
        sp: options?.sp ?? { h: 32, a: 27, b: 0, c: 0, d: 0, s: 7 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Sand-Stream",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const adRhyperior = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Rhyperior",
        sp: options?.sp ?? { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Lightning-Rod",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asBasculegion = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Basculegion",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Jolly",
        abilityId: options?.abilityId ?? "Swift-Swim",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMegaKangaskhan = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Mega-Kangaskhan",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Jolly",
        abilityId: options?.abilityId ?? "Parental-Bond",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

describe("calculateAD", () => {
    it("こうげきの AD 計算が正しいこと", () => {
        const move = getMoves("Psycho-Cut") as Move
        const main = myEspathra()
        const target = myEspathra()
        const { a, d } = calculateAD(move, main, target)
        expect(a).toStrictEqual(main.realStats.a)
        expect(d).toStrictEqual(main.realStats.b)
    })

    it("とくしゅの AD 計算が正しいこと", () => {
        const move = getMoves("Lumina-Crash") as Move
        const main = myEspathra()
        const target = myEspathra()
        const { a, d } = calculateAD(move, main, target)
        expect(a).toStrictEqual(main.realStats.c)
        expect(d).toStrictEqual(target.realStats.d)
    })
})

describe("calculateDamage", () => {
    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンの威力が計算できること", () => {
        const main = myEspathra()
        const target = myEspathra()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("たつじんのおびクエスパトラがクエスパトラ(抜群でない)にたいしてルミナコリジョンは1.0倍のまま", () => {
        const main = myEspathra({ itemId: "Expert-Belt" })
        const target = myEspathra()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンのきゅうしょが計算できること", () => {
        const main = myEspathra()
        const target = myEspathra()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
            isCritical: true,
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがカバルドンにたいしてルミナコリジョンの威力が計算できること", () => {
        const main = myEspathra()
        const target = hdHippowdon()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがアーマーガアにたいしてルミナコリジョンの威力が計算できること", () => {
        const main = myEspathra()
        const target = hdCorviknight()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            21, 21, 21, 21, 21, 21, 22, 22, 22, 23, 23, 23, 24, 24, 24, 24,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがネイティオにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = hdXatu()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            22, 22, 23, 23, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがハッサムにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = asScizor()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            27, 27, 28, 28, 29, 29, 30, 30, 30, 30, 30, 31, 31, 32, 32, 33,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがメタグロスにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = asMetagross()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 15,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがバンギラスにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = myTyranitar()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
        })
        const expected = [
            51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("すなあらし下でクエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const main = myEspathra()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
            weatherId: "Sandstorm",
        })
        const expected = [
            34, 36, 36, 36, 36, 37, 37, 37, 39, 39, 39, 39, 40, 40, 40, 42,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどイダイトウがドサイドンにたいしてウェーブタックルは半減すること", () => {
        const main = asBasculegion()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
            mainStatus: "burn",
        })
        const expected = [
            150, 150, 152, 152, 156, 158, 158, 162, 162, 164, 168, 168, 170,
            170, 174, 176,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどクエスパトラがクエスパトラにたいしてルミナコリジョン(特殊)は半減しないこと", () => {
        const main = myEspathra()
        const target = myEspathra()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            main,
            target,
            mainStatus: "burn",
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("イダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const main = asBasculegion()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
        })
        const expected = [
            300, 300, 304, 304, 312, 316, 316, 324, 324, 328, 336, 336, 340,
            340, 348, 352,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const main = asBasculegion()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
            weatherId: "Rain",
        })
        const expected = [
            444, 448, 456, 460, 468, 472, 480, 480, 484, 492, 496, 504, 508,
            516, 520, 528,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("てきおうりょくイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const main = asBasculegion({ abilityId: "Adaptability" })
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
        })
        const expected = [
            400, 400, 408, 408, 416, 424, 424, 432, 432, 440, 448, 448, 456,
            456, 464, 472,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でてきおうりょくイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const main = asBasculegion({ abilityId: "Adaptability" })
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
            weatherId: "Rain",
        })
        const expected = [
            592, 600, 608, 616, 624, 632, 640, 640, 648, 656, 664, 672, 680,
            688, 696, 704,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でてきおうりょくイダイトウがハードロックドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const main = asBasculegion({ abilityId: "Adaptability" })
        const target = adRhyperior({ abilityId: "Solid-Rock" })
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
            weatherId: "Rain",
        })
        const expected = [
            444, 450, 456, 462, 468, 474, 480, 480, 486, 492, 498, 504, 510,
            516, 522, 528,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("おやこあいメガガルーラがドサイドンにたいしてねこだましは2発合算されること", () => {
        const main = asMegaKangaskhan()
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Fake-Out",
            main,
            target,
        })
        const expected = [
            16, 16, 17, 17, 17, 17, 18, 18, 18, 18, 18, 18, 18, 18, 18, 19,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("いのちのたまイダイトウがドサイドンにたいしてウェーブタックルは1.3倍されること", () => {
        const main = asBasculegion({ itemId: "Life-Orb" })
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
        })
        const expected = [
            390, 390, 395, 395, 406, 411, 411, 421, 421, 426, 437, 437, 442,
            442, 452, 458,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("たつじんのおびイダイトウがドサイドン(抜群)にたいしてウェーブタックルは1.2倍されること", () => {
        const main = asBasculegion({ itemId: "Expert-Belt" })
        const target = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            main,
            target,
        })
        const expected = [
            360, 360, 365, 365, 374, 379, 379, 389, 389, 394, 403, 403, 408,
            408, 418, 422,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("getSameTypeAttackBonus", () => {
    it("タイプ一致が正しく取得できること", () => {
        const move = getMoves("Lumina-Crash") as Move
        const psychicPokemon = myEspathra()
        const normalPokemon = {
            ...psychicPokemon,
            types: ["Normal"],
        }
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: normalPokemon,
                defender: psychicPokemon,
            }),
        ).toBe(1)
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: psychicPokemon,
                defender: psychicPokemon,
            }),
        ).toBe(1.5)
    })

    it("複合タイプでいずれかが一致すればタイプ一致", () => {
        const move = getMoves("Lumina-Crash") as Move
        const base = myEspathra()
        const dualType = {
            ...base,
            types: ["Normal", "Psychic"],
        }
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: dualType,
                defender: base,
            }),
        ).toBe(1.5)
    })

    it("てきおうりょくならタイプ一致は2.0倍", () => {
        const move = getMoves("Wave-Crash") as Move
        const main = asBasculegion()
        const ctx = { move, attacker: main, defender: main }
        expect(getSameTypeAttackBonus(ctx, "Adaptability")).toBe(2.0)
    })

    it("てきおうりょくでもタイプ一致しない技は1.0倍", () => {
        const move = getMoves("Giga-Impact") as Move
        const main = asBasculegion()
        const ctx = { move, attacker: main, defender: main }
        expect(getSameTypeAttackBonus(ctx, "Adaptability")).toBe(1.0)
    })
})

import { describe, expect, it } from "vitest"
import { getAttackerItemDamageModifier, getItem } from "@/domain/item"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"

const move = getMoves("Lumina-Crash") as Move
const waterMove = getMoves("Wave-Crash") as Move

const main = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal

const targetEspathra = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal

const targetHippowdon = pokemon({
    pokemonId: "Hippowdon",
    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
    natureId: "Impish",
    abilityId: "Sand-Stream",
}) as PokemonReal

describe("getItem", () => {
    it("登録されているもちものが取得できること", () => {
        expect(getItem("Expert-Belt")).toStrictEqual({})
    })

    it("存在しないもちものはundefinedを返すこと", () => {
        expect(getItem("Unknown")).toBe(undefined)
    })
})

describe("getAttackerItemDamageModifier", () => {
    it("たつじんのおびは効果は抜群のとき1.2倍", () => {
        expect(
            getAttackerItemDamageModifier("Expert-Belt", {
                move: waterMove,
                attacker: main,
                defender: targetHippowdon,
            }),
        ).toBe(1.2)
    })

    it("たつじんのおびは効果が抜群でないとき1.0倍", () => {
        expect(
            getAttackerItemDamageModifier("Expert-Belt", {
                move,
                attacker: main,
                defender: targetEspathra,
            }),
        ).toBe(1.0)
    })

    it("いのちのたまは常に1.3倍", () => {
        expect(
            getAttackerItemDamageModifier("Life-Orb", {
                move,
                attacker: main,
                defender: targetEspathra,
            }),
        ).toBe(1.3)
    })

    it("itemIdがundefinedのときは1.0倍", () => {
        expect(
            getAttackerItemDamageModifier(undefined, {
                move,
                attacker: main,
                defender: targetEspathra,
            }),
        ).toBe(1.0)
    })
})

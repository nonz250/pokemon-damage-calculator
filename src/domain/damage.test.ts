import { describe, expect, it } from "vitest"
import { getMoves, type Move } from "@/domain/move"
import { type Pokemon, pokemon } from "@/domain/pokemon"
import { calculateAD, calculateDamage } from "./damage"

describe("calculateAD", () => {
    it("こうげきの AD 計算が正しいこと", () => {
        const move = getMoves("Psycho-Cut") as Move
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const main = pokemon("Espathra", sp, "Timid") as Pokemon
        const target = pokemon("Espathra", sp, "Timid") as Pokemon
        const ad = calculateAD(move, main, target)
        expect(ad).toBe(72 / 108)
    })

    it("とくしゅの AD 計算が正しいこと", () => {
        const move = getMoves("Lumina-Crash") as Move
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const main = pokemon("Espathra", sp, "Timid") as Pokemon
        const target = pokemon("Espathra", sp, "Timid") as Pokemon
        const ad = calculateAD(move, main, target)
        expect(ad).toBe(121 / 80)
    })
})

describe("calculateDamage", () => {
    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンの威力が計算できること", () => {
        // const pokemon
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const build = {
            pokemonId: "Espathra",
            sp: sp,
            natureId: "Timid",
        }
        for (let i = 0; i < 100; i++) {
            const actual = calculateDamage("Lumina-Crash", build, build)
            // 46～55
            expect(46 <= actual && actual <= 55).toBe(true)
        }
    })
})

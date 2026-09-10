import { describe, expect, it } from "vitest"
import {
    getAbility,
    getAttackerAttackModifier,
    getAttackerPowerModifier,
    getAttackerStabValue,
    getDefenderDefenseModifier,
} from "@/domain/ability"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"

const move = getMoves("Lumina-Crash") as Move
const main = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal
const ctx = { move, attacker: main, defender: main }

describe("getAbility", () => {
    it("登録されているとくせいが取得できること", () => {
        expect(getAbility("Speed-Boost")).toStrictEqual({
            name: { ja: "かそく", en: "Speed Boost" },
        })
    })

    it("存在しないとくせいはundefinedを返すこと", () => {
        expect(getAbility("Unknown")).toBe(undefined)
    })
})

describe("ability modifiers", () => {
    it("abilityIdがundefinedのときは1.0を返すこと", () => {
        expect(getAttackerPowerModifier(undefined, ctx)).toBe(1.0)
        expect(getAttackerAttackModifier(undefined, ctx)).toBe(1.0)
        expect(getDefenderDefenseModifier(undefined, ctx)).toBe(1.0)
    })

    it("該当ステップのフックを持たないとくせいは1.0を返すこと", () => {
        expect(getAttackerPowerModifier("Speed-Boost", ctx)).toBe(1.0)
        expect(getAttackerAttackModifier("Speed-Boost", ctx)).toBe(1.0)
        expect(getDefenderDefenseModifier("Speed-Boost", ctx)).toBe(1.0)
    })

    it("未登録のabilityIdは1.0を返すこと", () => {
        expect(getAttackerPowerModifier("Unknown", ctx)).toBe(1.0)
    })
})

describe("getAttackerStabValue", () => {
    it("てきおうりょくは2.0を返すこと", () => {
        expect(getAttackerStabValue("Adaptability", ctx)).toBe(2.0)
    })

    it("stabValueを持たないとくせいはundefinedを返すこと", () => {
        expect(getAttackerStabValue("Speed-Boost", ctx)).toBe(undefined)
    })

    it("abilityIdがundefinedのときはundefinedを返すこと", () => {
        expect(getAttackerStabValue(undefined, ctx)).toBe(undefined)
    })
})

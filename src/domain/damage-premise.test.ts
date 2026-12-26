import { describe, expect, it } from "vitest"
import type { CalculateDamageInput } from "@/domain/damage"
import { getDamagePremise } from "@/domain/damage-premise"
import type { MoveId } from "@/domain/move"
import {
    type Build,
    MINIMUM_STAT_POINT,
    type PokemonReal,
    pokemon,
} from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const real = (
    pokemonId: Build["pokemonId"],
    abilityId: Build["abilityId"],
    itemId?: Build["itemId"],
): PokemonReal => {
    const built = pokemon({
        pokemonId,
        sp: {
            h: MINIMUM_STAT_POINT,
            a: MINIMUM_STAT_POINT,
            b: MINIMUM_STAT_POINT,
            c: MINIMUM_STAT_POINT,
            d: MINIMUM_STAT_POINT,
            s: MINIMUM_STAT_POINT,
        },
        natureId: "Hardy",
        abilityId,
        ...(itemId !== undefined && { itemId }),
    })
    if (built === undefined) throw new Error(`No ${pokemonId}`)
    return built
}

const garchomp = real("Garchomp", "Rough-Skin")
const dragonite = real("Dragonite", "Inner-Focus")

const premiseOf = (
    moveId: MoveId,
    input: Partial<Omit<CalculateDamageInput, "moveId">> = {},
) =>
    getDamagePremise({
        moveId,
        attacker: garchomp,
        defender: dragonite,
        ...input,
    })

describe("getDamagePremise", () => {
    it("使うたびにダメージが変わる技では first-use-repeats を返すこと", () => {
        expect(premiseOf("Draco-Meteor")).toBe("first-use-repeats")
    })

    it.each<MoveId>([
        "Burn-Up",
        "Double-Shock",
        "Fling",
        "Spit-Up",
        "Steel-Roller",
        "Fake-Out",
        "First-Impression",
    ])("続けて使うと2回目が失敗する%sでは、1回目のダメージが0でも later-uses-succeed を返すこと", (moveId) => {
        expect(premiseOf(moveId, { defenderState: { protected: true } })).toBe(
            "later-uses-succeed",
        )
    })

    it.each<MoveId>([
        "Explosion",
        "Gigaton-Hammer",
        "Giga-Impact",
        "Sucker-Punch",
        "Counter",
        "Last-Resort",
    ])("使ったことでは次の使用が失敗しない%sでは undefined を返すこと", (moveId) => {
        expect(premiseOf(moveId)).toBeUndefined()
    })

    it("使ってもダメージが変わらない技では undefined を返すこと", () => {
        expect(premiseOf("Earthquake")).toBeUndefined()
    })

    it("未登録の技は拒否すること", () => {
        expect(() => premiseOf(uncheckedId<MoveId>("Unknown"))).toThrow(
            "Invalid moveId: Unknown",
        )
    })
})

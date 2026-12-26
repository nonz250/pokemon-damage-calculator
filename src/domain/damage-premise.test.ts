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

    describe("はたきおとす", () => {
        it.each<[string, PokemonReal]>([
            ["たべのこしを持つ", real("Dragonite", "Inner-Focus", "Leftovers")],
            [
                "対応しないメガストーンを持つ",
                real("Dragonite", "Inner-Focus", "Garchompite"),
            ],
            ["半減きのみを持つ", real("Gengar", "Cursed-Body", "Colbur-Berry")],
            [
                "ぶきようでたべのこしを持つ",
                real("Dragonite", "Klutz", "Leftovers"),
            ],
        ])("%s相手では、1.5倍が消えるので first-use-state-repeats を返すこと", (_name, defender) => {
            expect(premiseOf("Knock-Off", { defender })).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, PokemonReal]>([
            ["持ち物が無い", dragonite],
            [
                "自分のメガストーンを持つ",
                real("Dragonite", "Inner-Focus", "Dragoninite"),
            ],
            [
                "メガシンカ後に自分のメガストーンを持つ",
                real("Mega-Dragonite", "Multiscale", "Dragoninite"),
            ],
            [
                "ねんちゃくでたべのこしを持つ",
                real("Dragonite", "Sticky-Hold", "Leftovers"),
            ],
        ])("%s相手では undefined を返すこと", (_name, defender) => {
            expect(premiseOf("Knock-Off", { defender })).toBeUndefined()
        })

        it("シードが発動して持ち物が無くなった相手では undefined を返すこと", () => {
            const defender = real("Dragonite", "Inner-Focus", "Grassy-Seed")
            expect(
                premiseOf("Knock-Off", {
                    defender,
                    terrainId: "Grassy-Terrain",
                }),
            ).toBeUndefined()
            expect(premiseOf("Knock-Off", { defender })).toBe(
                "first-use-state-repeats",
            )
        })

        it("まもるで防がれると undefined を返すこと", () => {
            expect(
                premiseOf("Knock-Off", {
                    defender: real("Dragonite", "Inner-Focus", "Leftovers"),
                    defenderState: { protected: true },
                }),
            ).toBeUndefined()
        })

        it("みがわりのある相手でも first-use-state-repeats を返すこと", () => {
            expect(
                premiseOf("Knock-Off", {
                    defender: real("Dragonite", "Inner-Focus", "Leftovers"),
                    defenderState: { substitute: true },
                }),
            ).toBe("first-use-state-repeats")
        })
    })

    describe("確定数が1回目だけに数えている効果", () => {
        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "マルチスケイル",
                "Earthquake",
                { defender: real("Tyranitar", "Multiscale") },
            ],
            [
                "半減きのみ",
                "Earthquake",
                {
                    defender: real("Tyranitar", "Sand-Stream", "Shuca-Berry"),
                },
            ],
            [
                "ばけのかわ",
                "Earthquake",
                { defender: real("Mimikyu", "Disguise") },
            ],
            [
                "交代で出てきた相手へのはりこみ",
                "Earthquake",
                {
                    attacker: real("Garchomp", "Stakeout"),
                    defender: real("Tyranitar", "Sand-Stream"),
                    isDefenderSwitchedIn: true,
                },
            ],
        ])("%sだけでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBeUndefined()
        })
    })
})

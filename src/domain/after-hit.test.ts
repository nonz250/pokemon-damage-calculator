import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { contextAfterHit } from "@/domain/after-hit"
import {
    type CombatContext,
    type Ranks,
    resolveCombatContext,
} from "@/domain/combat-context"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"

const pokemonWith = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId,
    }) as PokemonReal

/** 接触しないロックブラストを、ダメージに関わる効果の無いとくせいどうしで使う戦闘状態 */
const contextOf = (overrides: Partial<CombatContext> = {}) =>
    resolveCombatContext({
        moveId: "Rock-Blast",
        attacker: pokemonWith("Excadrill", "Stench"),
        defender: pokemonWith("Sandaconda", "Stench"),
        ...overrides,
    })

describe("contextAfterHit", () => {
    it("何も変わらない相手では、渡した状態をそのまま返すこと", () => {
        const ctx = contextOf()
        expect(contextAfterHit(ctx, true)).toBe(ctx)
        expect(contextAfterHit(ctx, false)).toBe(ctx)
    })

    describe("すなはき", () => {
        const sandSpit = pokemonWith("Sandaconda", "Sand-Spit")

        it("本体が受けると、場と技に使う天候がすなあらしになること", () => {
            const after = contextAfterHit(
                contextOf({ defender: sandSpit, weatherId: "Rain" }),
                true,
            )
            expect(after.fieldWeatherId).toBe("Sandstorm")
            expect(after.weatherId).toBe("Sandstorm")
        })

        it("攻撃側がメガソーラーなら、場の天候だけが変わり、技には晴れを使い続けること", () => {
            const after = contextAfterHit(
                contextOf({
                    attacker: pokemonWith("Excadrill", "Mega-Sol"),
                    defender: sandSpit,
                }),
                true,
            )
            expect(after.fieldWeatherId).toBe("Sandstorm")
            expect(after.weatherId).toBe("Sunny")
        })

        it("かたやぶりの攻撃でも発動すること", () => {
            const after = contextAfterHit(
                contextOf({
                    attacker: pokemonWith("Excadrill", "Mold-Breaker"),
                    defender: sandSpit,
                }),
                true,
            )
            expect(after.fieldWeatherId).toBe("Sandstorm")
        })

        it.each<[string, Partial<CombatContext>]>([
            ["はじめからすなあらしの", { weatherId: "Sandstorm" }],
            [
                "攻撃側のノーてんきで天候の効果が消えている",
                { attacker: pokemonWith("Excadrill", "Cloud-Nine") },
            ],
            [
                "場のほかのポケモンが天候の効果を消している",
                { weatherEffectsNegated: true },
            ],
        ])("%sときは、渡した状態をそのまま返すこと", (_name, overrides) => {
            const ctx = contextOf({ defender: sandSpit, ...overrides })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("みがわりが受けた発では、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({ defender: sandSpit })
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })
    })

    describe("こぼれダネ", () => {
        const seedSower = pokemonWith("Arboliva", "Seed-Sower")

        it("本体が受けると、グラスフィールドになること", () => {
            expect(
                contextAfterHit(contextOf({ defender: seedSower }), true)
                    .terrainId,
            ).toBe("Grassy-Terrain")
        })

        it("両者のグラスシードが発動し、ぼうぎょが1段階上がってシードが無くなること", () => {
            const after = contextAfterHit(
                contextOf({
                    attacker: {
                        ...pokemonWith("Excadrill", "Stench"),
                        itemId: "Grassy-Seed",
                    },
                    defender: { ...seedSower, itemId: "Grassy-Seed" },
                }),
                true,
            )
            for (const { ranks, itemId, consumedItem } of [
                after.attacker,
                after.defender,
            ]) {
                expect(ranks.b).toBe(1)
                expect(itemId).toBeUndefined()
                expect(consumedItem).toBe(true)
            }
        })

        it("はじめからグラスフィールドのときは、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({
                defender: seedSower,
                terrainId: "Grassy-Terrain",
            })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("みがわりが受けた発では、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({ defender: seedSower })
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })
    })

    describe("ぬめぬめ", () => {
        const LOWEST_RANK = -6
        const HIGHEST_RANK = 6
        const contactOnGooey = (
            attackerAbilityId: AbilityId,
            ranks: Ranks = {},
        ) =>
            contextOf({
                moveId: "Dual-Wingbeat",
                attacker: {
                    ...pokemonWith("Farfetchd", attackerAbilityId),
                    ranks,
                },
                defender: pokemonWith("Goodra", "Gooey"),
            })

        it.each<[string, AbilityId, Ranks, Ranks]>([
            [
                "まけんきでなければ、素早さが1段階下がるだけである",
                "Stench",
                {},
                { a: 0, s: -1 },
            ],
            [
                "まけんきなら、素早さが1段階下がり、こうげきが2段階上がる",
                "Defiant",
                {},
                { a: 2, s: -1 },
            ],
            [
                "まけんきで上がるこうげきは、+6で止まる",
                "Defiant",
                { a: HIGHEST_RANK - 1 },
                { a: HIGHEST_RANK, s: -1 },
            ],
            [
                "素早さがちょうど-6まで下がっても、まけんきが発動する",
                "Defiant",
                { s: LOWEST_RANK + 1 },
                { a: 2, s: LOWEST_RANK },
            ],
        ])("%sこと", (_name, abilityId, ranks, expected) => {
            const after = contextAfterHit(
                contactOnGooey(abilityId, ranks),
                true,
            )
            expect(after.attacker.ranks).toMatchObject(expected)
        })

        it("素早さがはじめから-6なら、まけんきも発動せず、渡した状態をそのまま返すこと", () => {
            const ctx = contactOnGooey("Defiant", { s: LOWEST_RANK })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("接触しない技では、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({
                attacker: pokemonWith("Excadrill", "Defiant"),
                defender: pokemonWith("Goodra", "Gooey"),
            })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("えんかくの攻撃側は接触しないので、渡した状態をそのまま返すこと", () => {
            const ctx = contactOnGooey("Long-Reach")
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("みがわりが受けた発では、渡した状態をそのまま返すこと", () => {
            const ctx = contactOnGooey("Defiant")
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })
    })

    describe("ふうせん", () => {
        const balloonHeatran = (abilityId: AbilityId = "Flash-Fire") => ({
            ...pokemonWith("Heatran", abilityId),
            itemId: "Air-Balloon" as const,
        })

        it.each([
            ["本体", true],
            ["みがわり", false],
        ])("%sが受けると、割れて無くなること", (_name, hitsBody) => {
            const { defender } = contextAfterHit(
                contextOf({ defender: balloonHeatran() }),
                hitsBody,
            )
            expect(defender.itemId).toBeUndefined()
            expect(defender.effectiveItemId).toBeUndefined()
            expect(defender.consumedItem).toBe(true)
        })

        it("ぶきようの持ち主のふうせんは割れず、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({ defender: balloonHeatran("Klutz") })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("攻撃側のふうせんは割れず、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({
                attacker: {
                    ...pokemonWith("Excadrill", "Stench"),
                    itemId: "Air-Balloon",
                },
            })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })
    })

    describe("さまようたましいで移ったいかく", () => {
        const swapped = () =>
            contextAfterHit(
                contextOf({
                    moveId: "Dual-Wingbeat",
                    attacker: pokemonWith("Salamence", "Intimidate"),
                    defender: pokemonWith("Runerigus", "Wandering-Spirit"),
                }),
                true,
            )

        it("移った時点で、攻撃側のこうげきを1段階下げること", () => {
            const after = swapped()
            expect(after.defender.abilityId).toBe("Intimidate")
            expect(after.attacker.ranks.a).toBe(-1)
        })

        it("移ったあとに受けた発では、もう一度こうげきを下げないこと", () => {
            const after = swapped()
            expect(contextAfterHit(after, true)).toBe(after)
        })

        it("ミイラは防御側のとくせいが変わらないので、こうげきを下げないこと", () => {
            const after = contextAfterHit(
                contextOf({
                    moveId: "Dual-Wingbeat",
                    attacker: pokemonWith("Salamence", "Intimidate"),
                    defender: pokemonWith("Cofagrigus", "Mummy"),
                }),
                true,
            )
            expect(after.attacker.ranks.a).toBe(0)
        })
    })
})

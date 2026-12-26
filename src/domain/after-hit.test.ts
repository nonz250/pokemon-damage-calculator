import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { contextAfterHit } from "@/domain/after-hit"
import {
    type CombatContext,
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
})

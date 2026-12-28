import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import {
    contextAfterHit,
    contextAfterUseByDefenderAbility,
} from "@/domain/after-hit"
import {
    type BattlePokemon,
    type CombatContext,
    type Ranks,
    resolveCombatContext,
} from "@/domain/combat-context"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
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

    describe("さめはだとゴツゴツメット", () => {
        // 最大 HP は 180。さめはだで 22、ゴツゴツメットで 30 減る
        const kangaskhan = (
            currentHp: number,
            abilityId: AbilityId = "Parental-Bond",
        ) => ({ ...pokemonWith("Mega-Kangaskhan", abilityId), currentHp })
        const roughSkin = pokemonWith("Garchomp", "Rough-Skin")
        const hpAfterReversal = (overrides: Partial<CombatContext>) =>
            contextAfterHit(
                contextOf({ moveId: "Reversal", ...overrides }),
                true,
            ).attacker.currentHp

        it.each<[string, BattlePokemon, number]>([
            ["さめはだ", roughSkin, 78],
            [
                "ゴツゴツメット",
                {
                    ...pokemonWith("Garchomp", "Stench"),
                    itemId: "Rocky-Helmet",
                },
                70,
            ],
            [
                "さめはだとゴツゴツメットの両方",
                { ...roughSkin, itemId: "Rocky-Helmet" },
                48,
            ],
        ])("%sは、接触した攻撃側の残りHPを減らすこと", (_name, defender, expected) => {
            expect(
                hpAfterReversal({ attacker: kangaskhan(100), defender }),
            ).toBe(expected)
        })

        it("残りHPがちょうど1になる発では、HPが減ること", () => {
            expect(
                hpAfterReversal({
                    attacker: kangaskhan(23),
                    defender: roughSkin,
                }),
            ).toBe(1)
        })

        it.each([
            ["ちょうど0", 22],
            ["0より下", 1],
        ])("残りHPが%sになる発では、渡した状態をそのまま返すこと", (_name, currentHp) => {
            const ctx = contextOf({
                moveId: "Reversal",
                attacker: kangaskhan(currentHp),
                defender: roughSkin,
            })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it.each<[string, Partial<CombatContext>]>([
            [
                "マジックガードの攻撃側",
                {
                    moveId: "Reversal",
                    attacker: kangaskhan(100, "Magic-Guard"),
                },
            ],
            [
                "えんかくの攻撃側",
                {
                    moveId: "Reversal",
                    attacker: kangaskhan(100, "Long-Reach"),
                },
            ],
            ["接触しない技", { attacker: kangaskhan(100) }],
        ])("%sは、残りHPが減らず、渡した状態がそのまま返ること", (_name, overrides) => {
            const ctx = contextOf({
                defender: { ...roughSkin, itemId: "Rocky-Helmet" },
                ...overrides,
            })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("みがわりが受けた発では、渡した状態をそのまま返すこと", () => {
            const ctx = contextOf({
                moveId: "Reversal",
                attacker: kangaskhan(100),
                defender: { ...roughSkin, itemId: "Rocky-Helmet" },
            })
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })
    })

    describe("技が起こす変化", () => {
        const contextWithMove = (
            moveId: MoveId,
            defender: BattlePokemon,
            overrides: Partial<CombatContext> = {},
        ) =>
            contextOf({
                moveId,
                attacker: pokemonWith("Mega-Kangaskhan", "Parental-Bond"),
                defender,
                ...overrides,
            })
        const goodra = pokemonWith("Goodra", "Stench")

        it.each<AbilityId>([
            "Clear-Body",
            "White-Smoke",
            "Mirror-Armor",
            "Shield-Dust",
            "Big-Pecks",
        ])("%sの相手は、Gのちからでぼうぎょが下がらず、渡した状態がそのまま返ること", (abilityId) => {
            const ctx = contextWithMove(
                "Grav-Apple",
                pokemonWith("Goodra", abilityId),
            )
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it.each<[string, MoveId, AbilityId, Ranks]>([
            [
                "Gのちからはぼうぎょを1段階下げる",
                "Grav-Apple",
                "Stench",
                { b: -1 },
            ],
            [
                "アシッドボムはとくぼうを2段階下げる",
                "Acid-Spray",
                "Stench",
                { d: -2 },
            ],
            [
                "はとむねの相手でも、りんごさんはとくぼうを下げる",
                "Apple-Acid",
                "Big-Pecks",
                { d: -1 },
            ],
            [
                "あまのじゃくの相手では、Gのちからでぼうぎょが上がる",
                "Grav-Apple",
                "Contrary",
                { b: 1 },
            ],
        ])("%sこと", (_name, moveId, abilityId, expected) => {
            const after = contextAfterHit(
                contextWithMove(moveId, pokemonWith("Goodra", abilityId)),
                true,
            )
            expect(after.defender.ranks).toMatchObject(expected)
        })

        it("相手の能力を下げる技は、みがわりが受けた発では、渡した状態をそのまま返すこと", () => {
            const ctx = contextWithMove("Grav-Apple", goodra)
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })

        it.each<[string, MoveId, number, number]>([
            [
                "ぼうぎょが+6のとき、Gのちからで下がってから上がり+6に戻る",
                "Grav-Apple",
                6,
                6,
            ],
            ["クリアスモッグで0に戻ってから上がり+1になる", "Clear-Smog", 2, 1],
        ])("じきゅうりょくの相手は、%sこと", (_name, moveId, before, expected) => {
            const after = contextAfterHit(
                contextWithMove(moveId, {
                    ...pokemonWith("Archaludon", "Stamina"),
                    ranks: { b: before },
                }),
                true,
            )
            expect(after.defender.ranks.b).toBe(expected)
        })

        it("自分の能力を変える技は、みがわりが受けた発でもランクを変えること", () => {
            const after = contextAfterHit(
                contextWithMove("Draco-Meteor", goodra),
                false,
            )
            expect(after.attacker.ranks.c).toBe(-2)
        })

        it("自分の複数の能力を変える技は、どの能力も変えること", () => {
            const after = contextAfterHit(
                contextWithMove("Superpower", goodra),
                true,
            )
            expect(after.attacker.ranks).toMatchObject({ a: -1, b: -1 })
        })

        it("連続技のスケイルショットは、途中の発では自分のぼうぎょを変えないこと", () => {
            const ctx = contextWithMove("Scale-Shot", goodra)
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it("クリアスモッグは、相手のランクをすべて0に戻すこと", () => {
            const after = contextAfterHit(
                contextWithMove("Clear-Smog", {
                    ...goodra,
                    ranks: { a: 1, b: -2, c: 3, d: 2, s: -1 },
                }),
                true,
            )
            expect(after.defender.ranks).toStrictEqual({
                a: 0,
                b: 0,
                c: 0,
                d: 0,
                s: 0,
            })
        })

        it("クリアスモッグは、みがわりが受けた発では相手のランクを戻さないこと", () => {
            const ctx = contextWithMove("Clear-Smog", {
                ...goodra,
                ranks: { d: 2 },
            })
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })

        it.each([
            ["本体", true],
            ["みがわり", false],
        ])("アイススピナーは、%sが受けた発でフィールドを無くすこと", (_name, hitsBody) => {
            const after = contextAfterHit(
                contextWithMove("Ice-Spinner", goodra, {
                    terrainId: "Grassy-Terrain",
                }),
                hitsBody,
            )
            expect(after.terrainId).toBeUndefined()
        })

        it.each<[string, ItemId]>([
            ["たべのこし", "Leftovers"],
            ["とつげきチョッキ", "Assault-Vest"],
            ["オボンのみ", "Sitrus-Berry"],
        ])("はたきおとすは、相手の%sを無くさず、渡した状態をそのまま返すこと", (_name, itemId) => {
            const ctx = contextWithMove("Knock-Off", { ...goodra, itemId })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        const metagrossWithColbur = (
            abilityId: AbilityId = "Clear-Body",
        ): BattlePokemon => ({
            ...pokemonWith("Metagross", abilityId),
            itemId: "Colbur-Berry",
        })

        it.each<[string, AbilityId]>([
            ["クリアボディ", "Clear-Body"],
            ["ねんちゃく", "Sticky-Hold"],
        ])("はたきおとすを受けた%sの相手は、食べたナモのみが無くなること", (_name, abilityId) => {
            const { defender } = contextAfterHit(
                contextWithMove("Knock-Off", metagrossWithColbur(abilityId)),
                true,
            )
            expect(defender.itemId).toBeUndefined()
            expect(defender.effectiveItemId).toBeUndefined()
            expect(defender.consumedItem).toBe(true)
        })

        const metagrossWithPolicy: BattlePokemon = {
            ...pokemonWith("Metagross", "Clear-Body"),
            itemId: "Weakness-Policy",
        }

        it("はたきおとすを効果抜群で受けた相手は、じゃくてんほけんが無くなり、能力は上がらないこと", () => {
            const { defender } = contextAfterHit(
                contextWithMove("Knock-Off", metagrossWithPolicy),
                true,
            )
            expect(defender.effectiveItemId).toBeUndefined()
            expect(defender.consumedItem).toBe(true)
            expect(defender.ranks).toMatchObject({ a: 0, c: 0 })
        })

        it.each<[string, BattlePokemon]>([
            ["ナモのみを食べる", metagrossWithColbur()],
            ["じゃくてんほけんが働く", metagrossWithPolicy],
        ])("はたきおとすのほかのあくタイプの技では、%s相手でも、渡した状態をそのまま返すこと", (_name, defender) => {
            const ctx = contextWithMove("Night-Slash", defender)
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it.each<[string, BattlePokemon, boolean]>([
            [
                "ねんちゃくの相手",
                {
                    ...pokemonWith("Gardevoir", "Sticky-Hold"),
                    itemId: "Leftovers",
                },
                true,
            ],
            ["持ち物の無い相手", goodra, true],
            [
                "自分のメガストーンを持つ相手",
                {
                    ...pokemonWith("Gardevoir", "Stench"),
                    itemId: "Gardevoirite",
                },
                true,
            ],
            [
                "効果抜群でなく、じゃくてんほけんが働かない相手",
                { ...goodra, itemId: "Weakness-Policy" },
                true,
            ],
            ["みがわりが受けた1発目", metagrossWithColbur(), false],
            [
                "じゃくてんほけんを持つ相手のみがわりが受けた1発目",
                metagrossWithPolicy,
                false,
            ],
        ])("はたきおとすは、%sでは、渡した状態をそのまま返すこと", (_name, defender, hitsBody) => {
            const ctx = contextWithMove("Knock-Off", defender)
            expect(contextAfterHit(ctx, hitsBody)).toBe(ctx)
        })

        it("ダメおしは、本体が受けると、相手がこのターンにダメージを受けた状態になること", () => {
            const ctx = contextWithMove("Assurance", goodra)
            expect(contextAfterHit(ctx, true)).toStrictEqual({
                ...ctx,
                defenderDamagedThisTurn: true,
            })
        })

        it("ダメおしは、みがわりが受けると、渡した状態をそのまま返すこと", () => {
            const ctx = contextWithMove("Assurance", goodra)
            expect(contextAfterHit(ctx, false)).toBe(ctx)
        })

        it("ダメおしは、相手がすでにダメージを受けていると、渡した状態をそのまま返すこと", () => {
            const ctx = contextWithMove("Assurance", goodra, {
                defenderDamagedThisTurn: true,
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

describe("contextAfterUseByDefenderAbility", () => {
    const SINGLE_HIT = 1
    const TWO_HITS = 2
    const kecleon = pokemonWith("Kecleon", "Color-Change")

    it("何も変わらない相手では、渡した状態をそのまま返すこと", () => {
        const ctx = contextOf()
        expect(contextAfterUseByDefenderAbility(ctx, TWO_HITS)).toBe(ctx)
    })

    it("じきゅうりょくは、当たった回数だけぼうぎょを上げること", () => {
        const ctx = contextOf({ defender: pokemonWith("Mudsdale", "Stamina") })
        expect(
            contextAfterUseByDefenderAbility(ctx, TWO_HITS).defender.ranks.b,
        ).toBe(TWO_HITS)
    })

    it.each<[string, Partial<CombatContext>]>([
        [
            "ふうせん",
            {
                defender: {
                    ...pokemonWith("Sandaconda", "Stench"),
                    itemId: "Air-Balloon",
                },
            },
        ],
        [
            "さめはだの反撃",
            {
                moveId: "Dragon-Claw",
                defender: pokemonWith("Garchomp", "Rough-Skin"),
            },
        ],
        [
            "ぬめぬめ",
            {
                moveId: "Dragon-Claw",
                defender: pokemonWith("Goodra", "Gooey"),
            },
        ],
    ])("%sによる変化は反映せず、渡した状態をそのまま返すこと", (_name, overrides) => {
        const ctx = contextOf(overrides)
        expect(contextAfterUseByDefenderAbility(ctx, SINGLE_HIT)).toBe(ctx)
    })

    describe("へんしょく", () => {
        it.each<[string, Partial<CombatContext>, number, string]>([
            [
                "1発の技",
                { moveId: "Dragon-Claw", defender: kecleon },
                SINGLE_HIT,
                "Dragon",
            ],
            [
                "連続技",
                { moveId: "Scale-Shot", defender: kecleon },
                TWO_HITS,
                "Dragon",
            ],
            [
                "おやこあいの技",
                {
                    moveId: "Dragon-Claw",
                    attacker: pokemonWith("Excadrill", "Parental-Bond"),
                    defender: kecleon,
                },
                TWO_HITS,
                "Dragon",
            ],
            [
                "複合タイプの相手が受けた技",
                {
                    moveId: "Dragon-Claw",
                    defender: pokemonWith("Skarmory", "Color-Change"),
                },
                SINGLE_HIT,
                "Dragon",
            ],
            [
                "フェアリースキンでタイプが変わった技",
                {
                    moveId: "Body-Slam",
                    attacker: pokemonWith("Excadrill", "Pixilate"),
                    defender: kecleon,
                },
                SINGLE_HIT,
                "Fairy",
            ],
            [
                "かたやぶりの技",
                {
                    moveId: "Dragon-Claw",
                    attacker: pokemonWith("Excadrill", "Mold-Breaker"),
                    defender: kecleon,
                },
                SINGLE_HIT,
                "Dragon",
            ],
        ])("%sのあとに、技のタイプ1つになること", (_name, overrides, hitCount, expected) => {
            expect(
                contextAfterUseByDefenderAbility(contextOf(overrides), hitCount)
                    .defender.types,
            ).toStrictEqual([expected])
        })

        it("途中の攻撃では、相手のタイプを変えないこと", () => {
            const ctx = contextOf({ moveId: "Scale-Shot", defender: kecleon })
            expect(contextAfterHit(ctx, true)).toBe(ctx)
        })

        it.each<[string, Partial<CombatContext>]>([
            [
                "技のタイプを片方に持つ複合タイプの相手",
                {
                    moveId: "Air-Slash",
                    defender: pokemonWith("Skarmory", "Color-Change"),
                },
            ],
            [
                "タイプを持たないわるあがき",
                { moveId: "Struggle", defender: kecleon },
            ],
            [
                "ちからずくで追加効果が無くなる技",
                {
                    moveId: "Fire-Punch",
                    attacker: pokemonWith("Excadrill", "Sheer-Force"),
                    defender: kecleon,
                },
            ],
        ])("%sでは、渡した状態をそのまま返すこと", (_name, overrides) => {
            const ctx = contextOf(overrides)
            expect(contextAfterUseByDefenderAbility(ctx, SINGLE_HIT)).toBe(ctx)
        })

        it("ちからずくでも、追加効果の無い技のあとはタイプが変わること", () => {
            const ctx = contextOf({
                moveId: "Dragon-Claw",
                attacker: pokemonWith("Excadrill", "Sheer-Force"),
                defender: kecleon,
            })
            expect(
                contextAfterUseByDefenderAbility(ctx, SINGLE_HIT).defender
                    .types,
            ).toStrictEqual(["Dragon"])
        })
    })
})

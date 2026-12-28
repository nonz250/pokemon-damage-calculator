import { describe, expect, it } from "vitest"
import { type CalculateDamageInput, calculateDamage } from "@/domain/damage"
import { type DamagePremise, getDamagePremise } from "@/domain/damage-premise"
import type { MoveId } from "@/domain/move"
import {
    type Build,
    MINIMUM_STAT_POINT,
    type PokemonReal,
    pokemon,
} from "@/domain/pokemon"
import { STATUS_CONDITIONS } from "@/domain/status-condition"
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
const scovillain = real("Mega-Scovillain", "Spicy-Spray")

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

const MOVES_FAILING_WHEN_REPEATED: readonly MoveId[] = [
    "Burn-Up",
    "Double-Shock",
    "Fling",
    "Spit-Up",
    "Steel-Roller",
    "Fake-Out",
    "First-Impression",
]

describe("getDamagePremise", () => {
    it("使うたびにダメージが変わる技では first-use-repeats を返すこと", () => {
        expect(premiseOf("Draco-Meteor")).toBe("first-use-repeats")
    })

    it.each(
        MOVES_FAILING_WHEN_REPEATED,
    )("続けて使うと2回目が失敗する%sでは、1回目のダメージが0でも later-uses-succeed を返すこと", (moveId) => {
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
                "ねんちゃくでも食べて無くなる半減きのみを持つ",
                real("Gengar", "Sticky-Hold", "Colbur-Berry"),
            ],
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

        it("1.5倍の消失がくだけるよろいのぼうぎょの低下と打ち消し合う相手でも、first-use-state-repeats を返すこと", () => {
            const defender = real("Skarmory", "Weak-Armor", "Leftovers")
            const { itemId: _knockedOffItemId, ...withoutItem } = defender
            const loweredDefense = -1
            const rollsOn = (target: CalculateDamageInput["defender"]) =>
                calculateDamage({
                    moveId: "Knock-Off",
                    attacker: garchomp,
                    defender: target,
                })
            expect(
                rollsOn({ ...withoutItem, ranks: { b: loweredDefense } }),
            ).toStrictEqual(rollsOn(defender))
            expect(premiseOf("Knock-Off", { defender })).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, PokemonReal, DamagePremise | undefined]>([
            [
                "たべのこしを持つ",
                real("Metagross", "Clear-Body", "Leftovers"),
                "first-use-state-repeats",
            ],
            [
                "ナモのみを持つ",
                real("Metagross", "Clear-Body", "Colbur-Berry"),
                "first-use-state-repeats",
            ],
            [
                "オボンのみを持つ",
                real("Metagross", "Clear-Body", "Sitrus-Berry"),
                "first-use-state-repeats",
            ],
            [
                "じゃくてんほけんを持つ",
                real("Metagross", "Clear-Body", "Weakness-Policy"),
                "first-use-state-repeats",
            ],
            ["持ち物が無い", real("Metagross", "Clear-Body"), undefined],
            [
                "ねんちゃくでたべのこしを持つ",
                real("Metagross", "Sticky-Hold", "Leftovers"),
                undefined,
            ],
        ])("おやこあいの攻撃側でも、%s相手での前提はおやこあいでないときと同じであること", (_name, defender, expected) => {
            for (const abilityId of ["Parental-Bond", "Trace"] as const)
                expect(
                    premiseOf("Knock-Off", {
                        attacker: real("Gardevoir", abilityId),
                        defender,
                    }),
                ).toBe(expected)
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

    describe("とびだすハバネロの相手への攻撃", () => {
        const premiseOnScovillain = (
            moveId: MoveId,
            input: Partial<Omit<CalculateDamageInput, "moveId">> = {},
        ) => premiseOf(moveId, { defender: scovillain, ...input })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            ["物理技", "Dragon-Claw", {}],
            ["接触しない物理技", "Rock-Slide", {}],
            [
                "かたやぶりの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Mold-Breaker") },
            ],
            [
                "こんじょうの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Guts") },
            ],
            ["からげんき", "Facade", {}],
            ["2発目から半減する連続技", "Dual-Wingbeat", {}],
            [
                "2発目からやけどのままになるラムのみの連続技",
                "Dual-Wingbeat",
                { attacker: real("Garchomp", "Rough-Skin", "Lum-Berry") },
            ],
            [
                "ラムのみを使って威力が上がるアクロバット",
                "Acrobatics",
                { attacker: real("Garchomp", "Rough-Skin", "Lum-Berry") },
            ],
            [
                "晴れでないときのリーフガードの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Leaf-Guard") },
            ],
            [
                "ミストフィールドで接地していないポケモンの物理技",
                "Rock-Slide",
                {
                    attacker: real("Aerodactyl", "Pressure"),
                    terrainId: "Misty-Terrain",
                },
            ],
        ])("%sでは first-use-state-repeats を返すこと", (_name, moveId, input) => {
            expect(premiseOnScovillain(moveId, input)).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            ["特殊技", "Dragon-Pulse", {}],
            ["固定ダメージの技", "Seismic-Toss", {}],
            [
                "使うたびのとくこうの上昇を確定数が数えている技",
                "Meteor-Beam",
                {},
            ],
            [
                "ほのおタイプの物理技",
                "Rock-Slide",
                { attacker: real("Arcanine", "Intimidate") },
            ],
            [
                "へんげんじざいでほのおタイプになる物理技",
                "Fire-Punch",
                { attacker: real("Garchomp", "Protean") },
            ],
            [
                "まひの攻撃側の物理技",
                "Dragon-Claw",
                { attacker: { ...garchomp, status: "paralysis" } },
            ],
            [
                "すでにやけどの攻撃側の物理技",
                "Dragon-Claw",
                { attacker: { ...garchomp, status: "burn" } },
            ],
            [
                "みずのベールの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Water-Veil") },
            ],
            [
                "すいほうの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Water-Bubble") },
            ],
            [
                "ねつこうかんの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Thermal-Exchange") },
            ],
            [
                "きよめのしおの物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Purifying-Salt") },
            ],
            [
                "晴れのリーフガードの物理技",
                "Dragon-Claw",
                {
                    attacker: real("Garchomp", "Leaf-Guard"),
                    weatherId: "Sunny",
                },
            ],
            [
                "ミストフィールドで接地しているポケモンの物理技",
                "Rock-Slide",
                { terrainId: "Misty-Terrain" },
            ],
            [
                "ラムのみですぐ治る1発の物理技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Rough-Skin", "Lum-Berry") },
            ],
            [
                "まもるで防がれる物理技",
                "Dragon-Claw",
                { defenderState: { protected: true } },
            ],
            [
                "サイコフィールドで防がれる先制技",
                "Quick-Attack",
                { terrainId: "Psychic-Terrain" },
            ],
        ])("%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOnScovillain(moveId, input)).toBeUndefined()
        })

        it.each<MoveId>([
            "Draco-Meteor",
            "Superpower",
        ])("使うたびにダメージが変わる%sでは、やけどになっても first-use-repeats を返すこと", (moveId) => {
            expect(premiseOnScovillain(moveId)).toBe("first-use-repeats")
        })
    })

    describe("1回目で無くなる補正や状態", () => {
        const raisedSpDef = 1
        const loweredSpDef = -1
        const raisedDefense = 1

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "前のターンに失敗したじだんだ",
                "Stomping-Tantrum",
                {
                    defender: real("Tyranitar", "Sand-Stream"),
                    isAttackerMoveFailedLastTurn: true,
                },
            ],
            [
                "前のターンに失敗したやけっぱち",
                "Temper-Flare",
                { isAttackerMoveFailedLastTurn: true },
            ],
            [
                "じゅうでん状態のでんき技",
                "Thunderbolt",
                { isAttackerCharged: true },
            ],
            [
                "ノーマルジュエルを持つノーマル技",
                "Body-Slam",
                { attacker: real("Garchomp", "Rough-Skin", "Normal-Gem") },
            ],
            [
                "とくぼうが上がった相手へのクリアスモッグ",
                "Clear-Smog",
                { defender: { ...dragonite, ranks: { d: raisedSpDef } } },
            ],
            [
                "とくぼうが下がった相手へのクリアスモッグ",
                "Clear-Smog",
                { defender: { ...dragonite, ranks: { d: loweredSpDef } } },
            ],
            [
                "サイコシードでとくぼうが上がった相手へのクリアスモッグ",
                "Clear-Smog",
                {
                    defender: real("Dragonite", "Inner-Focus", "Psychic-Seed"),
                    terrainId: "Psychic-Terrain",
                },
            ],
            [
                "くさのけがわが働く相手へのアイススピナー",
                "Ice-Spinner",
                {
                    defender: real("Dragonite", "Grass-Pelt"),
                    terrainId: "Grassy-Terrain",
                },
            ],
            [
                "ぎたいで相性が変わった相手へのアイススピナー",
                "Ice-Spinner",
                {
                    defender: real("Dragonite", "Mimicry"),
                    terrainId: "Misty-Terrain",
                },
            ],
            [
                "ぎたいでタイプ一致が変わった攻撃側のアイススピナー",
                "Ice-Spinner",
                {
                    attacker: real("Glaceon", "Mimicry"),
                    terrainId: "Grassy-Terrain",
                },
            ],
        ])("%sでは first-use-state-repeats を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBe("first-use-state-repeats")
        })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "前のターンに失敗していないじだんだ",
                "Stomping-Tantrum",
                { defender: real("Tyranitar", "Sand-Stream") },
            ],
            ["前のターンに失敗していないやけっぱち", "Temper-Flare", {}],
            [
                "前のターンに失敗したほかの技",
                "Dragon-Claw",
                { isAttackerMoveFailedLastTurn: true },
            ],
            ["じゅうでん状態でないでんき技", "Thunderbolt", {}],
            [
                "じゅうでん状態のでんきタイプでない技",
                "Dragon-Claw",
                { isAttackerCharged: true },
            ],
            [
                "ノーマルジュエルを持つほかのタイプの技",
                "Dragon-Claw",
                { attacker: real("Garchomp", "Rough-Skin", "Normal-Gem") },
            ],
            [
                "ぶきようでノーマルジュエルを持つノーマル技",
                "Body-Slam",
                { attacker: real("Garchomp", "Klutz", "Normal-Gem") },
            ],
            [
                "シルクのスカーフを持つノーマル技",
                "Body-Slam",
                { attacker: real("Garchomp", "Rough-Skin", "Silk-Scarf") },
            ],
            ["ランクが変わっていない相手へのクリアスモッグ", "Clear-Smog", {}],
            [
                "ぼうぎょだけが上がった相手へのクリアスモッグ",
                "Clear-Smog",
                { defender: { ...dragonite, ranks: { b: raisedDefense } } },
            ],
            [
                "てんねんの攻撃側のクリアスモッグ",
                "Clear-Smog",
                {
                    attacker: real("Garchomp", "Unaware"),
                    defender: { ...dragonite, ranks: { d: raisedSpDef } },
                },
            ],
            [
                "はがねタイプの相手へのクリアスモッグ",
                "Clear-Smog",
                {
                    defender: {
                        ...real("Metagross", "Clear-Body"),
                        ranks: { d: raisedSpDef },
                    },
                },
            ],
            ["フィールドが無いときのアイススピナー", "Ice-Spinner", {}],
            [
                "フィールドで補正が変わらない相手へのアイススピナー",
                "Ice-Spinner",
                { terrainId: "Grassy-Terrain" },
            ],
            [
                "グラスシードが発動した相手へのアイススピナー",
                "Ice-Spinner",
                {
                    defender: real("Dragonite", "Inner-Focus", "Grassy-Seed"),
                    terrainId: "Grassy-Terrain",
                },
            ],
        ])("%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBeUndefined()
        })
    })

    describe("姿でタイプが変わるオーラぐるま", () => {
        const morpeko = real("Morpeko", "Hunger-Switch")
        const milotic = real("Milotic", "Competitive")
        const premiseOfMorpeko = (
            input: Partial<Omit<CalculateDamageInput, "moveId">>,
            moveId: MoveId = "Aura-Wheel",
        ) => premiseOf(moveId, { attacker: morpeko, ...input })

        it.each<[string, Partial<CalculateDamageInput>]>([
            [
                "でんきが2倍であくが等倍のミロカロスへの攻撃",
                { defender: milotic },
            ],
            [
                "はらぺこもようのモルペコのミロカロスへの攻撃",
                {
                    attacker: real("Morpeko-Hangry-Mode", "Hunger-Switch"),
                    defender: milotic,
                },
            ],
            [
                "でんきが効かないカバルドンへの攻撃",
                { defender: real("Hippowdon", "Sand-Stream") },
            ],
            [
                "ちくでんででんきが効かないサンダースへの攻撃",
                { defender: real("Jolteon", "Volt-Absorb") },
            ],
            [
                "はらぺこもようのモルペコが使ってもじゅうでん状態が残り、でんきの使用で威力が上がるカビゴンへの攻撃",
                {
                    attacker: real("Morpeko-Hangry-Mode", "Hunger-Switch"),
                    defender: real("Snorlax", "Immunity"),
                    isAttackerCharged: true,
                },
            ],
            [
                "でんきが半減であくが等倍になり、やけどの半減と打ち消し合うメガスコヴィランへの攻撃",
                { defender: scovillain },
            ],
            [
                "2回目のあくタイプで初めてナモのみが働くヤドランへの攻撃",
                { defender: real("Slowbro", "Own-Tempo", "Colbur-Berry") },
            ],
            [
                "はらぺこもようのモルペコの、2回目のでんきタイプで初めてソクノのみが働くヤドランへの攻撃",
                {
                    attacker: real("Morpeko-Hangry-Mode", "Hunger-Switch"),
                    defender: real("Slowbro", "Own-Tempo", "Wacan-Berry"),
                },
            ],
            [
                "partyに姿が変わったあとのIDが無い攻撃",
                { defender: milotic, party: ["Morpeko"] },
            ],
        ])("%sでは first-use-state-repeats を返すこと", (_name, input) => {
            expect(premiseOfMorpeko(input)).toBe("first-use-state-repeats")
        })

        it.each<[string, Partial<CalculateDamageInput>]>([
            [
                "どちらのタイプも等倍のカビゴンへの攻撃",
                { defender: real("Snorlax", "Immunity") },
            ],
            [
                "どちらのタイプも等倍のサーナイトへの攻撃",
                { defender: real("Gardevoir", "Synchronize") },
            ],
            [
                "はらぺこスイッチでないモルペコの攻撃",
                {
                    attacker: real("Morpeko", "Static"),
                    defender: milotic,
                },
            ],
            [
                "1回目のでんきタイプでソクノのみが働くヤドランへの攻撃",
                { defender: real("Slowbro", "Own-Tempo", "Wacan-Berry") },
            ],
            [
                "はらぺこもようのモルペコの、1回目のあくタイプでナモのみが働くヤドランへの攻撃",
                {
                    attacker: real("Morpeko-Hangry-Mode", "Hunger-Switch"),
                    defender: real("Slowbro", "Own-Tempo", "Colbur-Berry"),
                },
            ],
            [
                "ぶきようでナモのみが働かないヤドランへの攻撃",
                { defender: real("Slowbro", "Klutz", "Colbur-Berry") },
            ],
            [
                "きんちょうかんで姿が変わらず、ナモのみも使わせないモルペコのヤドランへの攻撃",
                {
                    attacker: real("Morpeko", "Unnerve"),
                    defender: real("Slowbro", "Own-Tempo", "Colbur-Berry"),
                },
            ],
            [
                "ナモのみを持つヤドランがまもるで防ぐ攻撃",
                {
                    defender: real("Slowbro", "Own-Tempo", "Colbur-Berry"),
                    defenderState: { protected: true },
                },
            ],
            [
                "まもるで防がれる攻撃",
                { defender: milotic, defenderState: { protected: true } },
            ],
        ])("%sでは undefined を返すこと", (_name, input) => {
            expect(premiseOfMorpeko(input)).toBeUndefined()
        })

        it("タイプが姿で変わらない技では undefined を返すこと", () => {
            expect(
                premiseOfMorpeko(
                    { defender: real("Arcanine", "Intimidate") },
                    "Earthquake",
                ),
            ).toBeUndefined()
        })

        it("partyの全員で攻撃するふくろだたきでは undefined を返すこと", () => {
            expect(
                premiseOfMorpeko(
                    { defender: milotic, party: ["Morpeko", "Garchomp"] },
                    "Beat-Up",
                ),
            ).toBeUndefined()
        })
    })

    describe("状態異常にする技の、ふしぎなうろこの相手への攻撃", () => {
        const pikachu = real("Pikachu", "Static")
        const glimmora = real("Glimmora", "Toxic-Debris")
        const miloticWith = (itemId?: Build["itemId"]) =>
            real("Milotic", "Marvel-Scale", itemId)
        const milotic = miloticWith()
        const premiseOnMilotic = (
            moveId: MoveId,
            input: Partial<Omit<CalculateDamageInput, "moveId">> = {},
        ) =>
            premiseOf(moveId, {
                attacker: pikachu,
                defender: milotic,
                ...input,
            })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            ["まひにするほっぺすりすり", "Nuzzle", {}],
            ["どくにするキラースピン", "Mortal-Spin", { attacker: glimmora }],
            [
                "ソクノのみが働く相手へのほっぺすりすり",
                "Nuzzle",
                { defender: miloticWith("Wacan-Berry") },
            ],
            [
                "まひを治さないモモンのみを持つ相手へのほっぺすりすり",
                "Nuzzle",
                { defender: miloticWith("Pecha-Berry") },
            ],
            [
                "きんちょうかんの攻撃側の、ラムのみを食べられない相手へのほっぺすりすり",
                "Nuzzle",
                {
                    attacker: real("Pikachu", "Unnerve"),
                    defender: miloticWith("Lum-Berry"),
                },
            ],
            [
                "みがわりのある相手へのほっぺすりすり",
                "Nuzzle",
                { defenderState: { substitute: true } },
            ],
            [
                "ミストフィールドで接地していない相手へのほっぺすりすり",
                "Nuzzle",
                {
                    defender: { ...milotic, magnetRisen: true },
                    terrainId: "Misty-Terrain",
                },
            ],
        ])("%sでは first-use-state-repeats を返すこと", (_name, moveId, input) => {
            expect(premiseOnMilotic(moveId, input)).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "ラムのみでまひがすぐ治る相手へのほっぺすりすり",
                "Nuzzle",
                { defender: miloticWith("Lum-Berry") },
            ],
            [
                "クラボのみでまひがすぐ治る相手へのほっぺすりすり",
                "Nuzzle",
                { defender: miloticWith("Cheri-Berry") },
            ],
            [
                "モモンのみでどくがすぐ治る相手へのキラースピン",
                "Mortal-Spin",
                { attacker: glimmora, defender: miloticWith("Pecha-Berry") },
            ],
            [
                "ぼうぎょの変わらないかちきの相手へのほっぺすりすり",
                "Nuzzle",
                { defender: real("Milotic", "Competitive") },
            ],
            [
                "まひにならないでんきタイプの相手へのほっぺすりすり",
                "Nuzzle",
                { defender: real("Raichu", "Marvel-Scale") },
            ],
            [
                "どくにならないどくタイプの相手へのキラースピン",
                "Mortal-Spin",
                {
                    attacker: glimmora,
                    defender: real("Toxapex", "Marvel-Scale"),
                },
            ],
            [
                "ミストフィールドで接地している相手へのほっぺすりすり",
                "Nuzzle",
                { terrainId: "Misty-Terrain" },
            ],
            [
                "追加効果が無くなるちからずくの攻撃側のほっぺすりすり",
                "Nuzzle",
                { attacker: real("Pikachu", "Sheer-Force") },
            ],
            [
                "ふしぎなうろこを無視するかたやぶりの攻撃側のほっぺすりすり",
                "Nuzzle",
                { attacker: real("Pikachu", "Mold-Breaker") },
            ],
            ["とくぼうで受けるでんじほう", "Zap-Cannon", {}],
            ["とくぼうで受けるれんごく", "Inferno", {}],
            [
                "ひとでなしの攻撃側の、かちきの相手へのキラースピン",
                "Mortal-Spin",
                {
                    attacker: real("Glimmora", "Merciless"),
                    defender: real("Milotic", "Competitive"),
                },
            ],
            [
                "まもるで防がれるほっぺすりすり",
                "Nuzzle",
                { defenderState: { protected: true } },
            ],
            ["必ずは状態異常にしない10まんボルト", "Thunderbolt", {}],
        ])("%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOnMilotic(moveId, input)).toBeUndefined()
        })

        it.each(
            STATUS_CONDITIONS,
        )("すでに状態異常が%sの相手では undefined を返すこと", (status) => {
            expect(
                premiseOnMilotic("Nuzzle", {
                    defender: { ...milotic, status },
                }),
            ).toBeUndefined()
        })
    })

    describe("こおりを解く技の、ふしぎなうろこの相手への攻撃", () => {
        const arcanine = real("Arcanine", "Intimidate")
        const frozenMilotic: CalculateDamageInput["defender"] = {
            ...real("Milotic", "Marvel-Scale"),
            status: "freeze",
        }
        const premiseOnFrozenMilotic = (
            moveId: MoveId,
            input: Partial<Omit<CalculateDamageInput, "moveId">> = {},
        ) =>
            premiseOf(moveId, {
                attacker: arcanine,
                defender: frozenMilotic,
                ...input,
            })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            ["ほのおタイプの物理技のフレアドライブ", "Flare-Blitz", {}],
            [
                "ほのおタイプに変わるパルデアケンタロス(ほのお)のレイジングブル",
                "Raging-Bull",
                { attacker: real("Paldean-Tauros-Blaze-Breed", "Intimidate") },
            ],
            [
                "オッカのみを持つ相手へのフレアドライブ",
                "Flare-Blitz",
                {
                    defender: {
                        ...real("Milotic", "Marvel-Scale", "Occa-Berry"),
                        status: "freeze",
                    },
                },
            ],
            [
                "みがわりのある相手へのフレアドライブ",
                "Flare-Blitz",
                { defenderState: { substitute: true } },
            ],
        ])("%sでは first-use-state-repeats を返すこと", (_name, moveId, input) => {
            expect(premiseOnFrozenMilotic(moveId, input)).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "状態異常の無い相手へのフレアドライブ",
                "Flare-Blitz",
                { defender: real("Milotic", "Marvel-Scale") },
            ],
            [
                "ぼうぎょの変わらないかちきの相手へのフレアドライブ",
                "Flare-Blitz",
                {
                    defender: {
                        ...real("Milotic", "Competitive"),
                        status: "freeze",
                    },
                },
            ],
            ["こおりを解かない物理技のしんそく", "Extreme-Speed", {}],
            [
                "ぼうぎょで受けるがこおりを解かないサイコショック",
                "Psyshock",
                {},
            ],
            [
                "ほのおタイプに変わらない通常のケンタロスのレイジングブル",
                "Raging-Bull",
                { attacker: real("Tauros", "Intimidate") },
            ],
            ["とくぼうで受けるかえんほうしゃ", "Flamethrower", {}],
            ["とくぼうで受けるねっとう", "Scald", {}],
            ["とくぼうで受けるねっさのだいち", "Scorching-Sands", {}],
            ["とくぼうで受けるシャカシャカほう", "Matcha-Gotcha", {}],
            [
                "ふしぎなうろこを無視するかたやぶりの攻撃側のフレアドライブ",
                "Flare-Blitz",
                { attacker: real("Arcanine", "Mold-Breaker") },
            ],
            [
                "まもるで防がれるフレアドライブ",
                "Flare-Blitz",
                { defenderState: { protected: true } },
            ],
        ])("%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOnFrozenMilotic(moveId, input)).toBeUndefined()
        })

        it.each(
            STATUS_CONDITIONS.filter((status) => status !== "freeze"),
        )("状態異常がこおりでなく%sの相手では undefined を返すこと", (status) => {
            expect(
                premiseOnFrozenMilotic("Flare-Blitz", {
                    defender: { ...frozenMilotic, status },
                }),
            ).toBeUndefined()
        })

        it("使うたびにダメージが変わるほのおのムチでは first-use-repeats を返すこと", () => {
            expect(premiseOnFrozenMilotic("Fire-Lash")).toBe(
                "first-use-repeats",
            )
        })

        it("続けて使うと2回目が失敗するもえつきるでは later-uses-succeed を返すこと", () => {
            expect(premiseOnFrozenMilotic("Burn-Up")).toBe("later-uses-succeed")
        })
    })

    describe("使ったポケモンがひんしになる技", () => {
        const withNormalGem = real("Garchomp", "Rough-Skin", "Normal-Gem")

        it.each<[string, MoveId, Partial<CalculateDamageInput>]>([
            [
                "ノーマルジュエルを持つだいばくはつ",
                "Explosion",
                { attacker: withNormalGem },
            ],
            [
                "ノーマルジュエルを持つじばく",
                "Self-Destruct",
                { attacker: withNormalGem },
            ],
            [
                "とびだすハバネロの相手へのだいばくはつ",
                "Explosion",
                { defender: scovillain },
            ],
            [
                "とびだすハバネロの相手へのじばく",
                "Self-Destruct",
                { defender: scovillain },
            ],
            [
                "とびだすハバネロの相手へのミストバースト",
                "Misty-Explosion",
                { defender: scovillain },
            ],
            [
                "とびだすハバネロの相手へのいのちがけ",
                "Final-Gambit",
                { defender: scovillain },
            ],
        ])("%sでは、2回目の使用が無いので undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBeUndefined()
        })
    })

    describe("防御側の持ち物が無くなると失敗するポルターガイスト", () => {
        const gengar = (itemId: Build["itemId"]) =>
            real("Gengar", "Cursed-Body", itemId)

        it.each<[string, Partial<CalculateDamageInput>]>([
            ["半減きのみが働く相手", { defender: gengar("Kasib-Berry") }],
            [
                "半減きのみが働くねんちゃくの相手",
                { defender: real("Gengar", "Sticky-Hold", "Kasib-Berry") },
            ],
            [
                "半減きのみが働き、みがわりのある相手",
                {
                    defender: gengar("Kasib-Berry"),
                    defenderState: { substitute: true },
                },
            ],
        ])("%sでは later-uses-succeed を返すこと", (_name, input) => {
            expect(premiseOf("Poltergeist", input)).toBe("later-uses-succeed")
        })

        it("成否の条件を持たない技では、同じ半減きのみが働いても undefined を返すこと", () => {
            expect(
                premiseOf("Shadow-Claw", { defender: gengar("Kasib-Berry") }),
            ).toBeUndefined()
        })

        it.each<[string, Partial<CalculateDamageInput>]>([
            ["無くならない持ち物を持つ相手", { defender: gengar("Leftovers") }],
            [
                "タイプの合わない半減きのみを持つ相手",
                { defender: gengar("Occa-Berry") },
            ],
            [
                "効果抜群にならず半減きのみが働かない相手",
                {
                    defender: real("Dragonite", "Inner-Focus", "Kasib-Berry"),
                },
            ],
            [
                "攻撃側のきんちょうかんで半減きのみが働かない相手",
                {
                    attacker: real("Garchomp", "Unnerve"),
                    defender: gengar("Kasib-Berry"),
                },
            ],
            [
                "半減きのみを持ち、まもるで防ぐ相手",
                {
                    defender: gengar("Kasib-Berry"),
                    defenderState: { protected: true },
                },
            ],
            ["持ち物が無くて1回目から失敗する相手", {}],
        ])("%sでは undefined を返すこと", (_name, input) => {
            expect(premiseOf("Poltergeist", input)).toBeUndefined()
        })
    })

    describe("ねむり状態で使ういびき", () => {
        it.each<[string, Partial<CalculateDamageInput>]>([
            ["攻撃側の状態を変えない相手", {}],
            ["とびだすハバネロの相手", { defender: scovillain }],
        ])("%sでは、2回目もねむり状態で使えるので undefined を返すこと", (_name, input) => {
            expect(
                premiseOf("Snore", {
                    attacker: { ...garchomp, status: "sleep" },
                    ...input,
                }),
            ).toBeUndefined()
        })
    })

    describe("メトロノームを持つ攻撃側", () => {
        const attacker = real("Garchomp", "Rough-Skin", "Metronome")

        it.each(
            MOVES_FAILING_WHEN_REPEATED,
        )("続けて使うと2回目が失敗する%sでは later-uses-succeed を返すこと", (moveId) => {
            expect(premiseOf(moveId, { attacker })).toBe("later-uses-succeed")
        })

        it("使うたびにダメージが変わるりゅうせいぐんでは first-use-repeats を返すこと", () => {
            expect(premiseOf("Draco-Meteor", { attacker })).toBe(
                "first-use-repeats",
            )
        })

        it("倍率が上がるだけのじしんでは undefined を返すこと", () => {
            const defender = real("Snorlax", "Immunity")
            expect(
                premiseOf("Earthquake", { attacker, defender }),
            ).toBeUndefined()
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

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
                "攻撃側の味方のきんちょうかんで、ラムのみを食べられない相手へのほっぺすりすり",
                "Nuzzle",
                {
                    defender: miloticWith("Lum-Berry"),
                    hasUnnerveAlly: true,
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
                "攻撃側の味方のきんちょうかんで半減きのみが働かない相手",
                {
                    defender: gengar("Kasib-Berry"),
                    hasUnnerveAlly: true,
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

    describe("確率で威力が2倍になるきまぐレーザー", () => {
        const attacker = real("Hydrapple", "Regenerator")

        it.each([
            false,
            true,
        ])("2倍の指定が%sのとき、使ってもダメージが変わらない相手では undefined を返すこと", (isPowerDoubled) => {
            expect(
                premiseOf("Fickle-Beam", {
                    attacker,
                    defender: garchomp,
                    isPowerDoubled,
                }),
            ).toBeUndefined()
        })

        it.each([
            false,
            true,
        ])("2倍の指定が%sのとき、へんしょくの相手では first-use-state-repeats を返すこと", (isPowerDoubled) => {
            expect(
                premiseOf("Fickle-Beam", {
                    attacker,
                    defender: real("Kecleon", "Color-Change"),
                    isPowerDoubled,
                }),
            ).toBe("first-use-state-repeats")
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

    describe("ぶきようでメトロノームを持つ攻撃側", () => {
        const SINGLE_HIT = 1
        const SECOND_CONSECUTIVE_USE = 2
        const attacker = real("Lopunny", "Klutz", "Metronome")
        const cofagrigus = real("Cofagrigus", "Mummy")
        const runerigus = real("Runerigus", "Wandering-Spirit")

        it.each<
            [string, MoveId, Partial<Omit<CalculateDamageInput, "moveId">>]
        >([
            [
                "ミイラの相手への連続技のトリプルアクセル",
                "Triple-Axel",
                { defender: cofagrigus },
            ],
            [
                "さまようたましいの相手への連続技のトリプルアクセル",
                "Triple-Axel",
                { defender: runerigus },
            ],
            [
                "ミイラの相手への1発だけのトリプルアクセル",
                "Triple-Axel",
                { defender: cofagrigus, hits: SINGLE_HIT },
            ],
            [
                "ミイラの相手への1回だけ当たるれいとうパンチ",
                "Ice-Punch",
                { defender: cofagrigus },
            ],
            [
                "さまようたましいの相手への1回だけ当たるれいとうパンチ",
                "Ice-Punch",
                { defender: runerigus },
            ],
            [
                "ミイラの相手へ2回目から数えるれいとうパンチ",
                "Ice-Punch",
                {
                    defender: cofagrigus,
                    consecutiveUses: SECOND_CONSECUTIVE_USE,
                },
            ],
        ])("%sでは、2回目からメトロノームが働くので first-use-state-repeats を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, { attacker, ...input })).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<
            [string, MoveId, Partial<Omit<CalculateDamageInput, "moveId">>]
        >([
            [
                "接触しないのでぶきようが無くならないいわなだれ",
                "Rock-Slide",
                { defender: cofagrigus },
            ],
            [
                "ミイラでもさまようたましいでもない相手へのれいとうパンチ",
                "Ice-Punch",
                { defender: real("Cofagrigus", "Pressure") },
            ],
            [
                "効果が無く、ミイラが働かないダブルアタック",
                "Double-Hit",
                { defender: cofagrigus },
            ],
            [
                "まもるで防がれ、ミイラが働かないれいとうパンチ",
                "Ice-Punch",
                { defender: cofagrigus, defenderState: { protected: true } },
            ],
            [
                "ぶきようでないので、倍率が上がるだけのれいとうパンチ",
                "Ice-Punch",
                {
                    attacker: real("Lopunny", "Limber", "Metronome"),
                    defender: cofagrigus,
                },
            ],
            [
                "ぶきようが無くなっても、持ち物がダメージに関わらないれいとうパンチ",
                "Ice-Punch",
                {
                    attacker: real("Lopunny", "Klutz", "Leftovers"),
                    defender: cofagrigus,
                },
            ],
        ])("%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, { attacker, ...input })).toBeUndefined()
        })

        it("りゅうせいぐんとねこだましでは、技だけで決まる前提を返すこと", () => {
            expect(
                premiseOf("Draco-Meteor", { attacker, defender: cofagrigus }),
            ).toBe("first-use-repeats")
            expect(
                premiseOf("Fake-Out", { attacker, defender: cofagrigus }),
            ).toBe("later-uses-succeed")
        })
    })

    describe("攻撃を受けると変わる防御側の特性", () => {
        const RAISED_RANK = 1
        const LOWERED_RANK = -1
        const HIGHEST_RANK = 6
        const LOWEST_RANK = -6
        const RANK_BEFORE_HIGHEST = 5
        const RANK_BEFORE_LOWEST = -5

        const kecleon = real("Kecleon", "Color-Change")
        const cofagrigus = real("Cofagrigus", "Mummy")
        const runerigus = real("Runerigus", "Wandering-Spirit")
        const arboliva = real("Arboliva", "Seed-Sower")
        const sandaconda = real("Sandaconda", "Sand-Spit")
        const mudsdale = real("Mudsdale", "Stamina")
        const skarmory = real("Skarmory", "Weak-Armor")
        const mawile = real("Mega-Mawile", "Huge-Power")
        const venusaur = real("Venusaur", "Overgrow")
        const milotic = real("Milotic", "Competitive")
        const arcanine = real("Arcanine", "Intimidate")
        const snorlax = real("Snorlax", "Thick-Fat")
        const gardevoir = real("Gardevoir", "Synchronize")

        type PremiseInput = Partial<Omit<CalculateDamageInput, "moveId">>
        const damageRange = (moveId: MoveId, input: PremiseInput): string => {
            const rolls = calculateDamage({
                moveId,
                attacker: garchomp,
                defender: dragonite,
                ...input,
            })
            return `${Math.min(...rolls)}〜${Math.max(...rolls)}`
        }

        it.each<[string, MoveId, PremiseInput, PremiseInput, string, string]>([
            [
                "へんしょくでドラゴンタイプになり、効果抜群になるドラゴンクロー",
                "Dragon-Claw",
                { defender: kecleon },
                { defender: { ...kecleon, types: ["Dragon"] } },
                "76〜90",
                "152〜180",
            ],
            [
                "へんしょくでほのおタイプになり、半減するほのおのパンチ",
                "Fire-Punch",
                { defender: kecleon },
                { defender: { ...kecleon, types: ["Fire"] } },
                "48〜57",
                "24〜28",
            ],
            [
                "ミイラで攻撃側のちからもちが無くなるかみくだく",
                "Crunch",
                { attacker: mawile, defender: cofagrigus },
                { attacker: { ...mawile, abilityId: "Mummy" } },
                "92〜110",
                "46〜56",
            ],
            [
                "さまようたましいで攻撃側のちからもちが無くなるかみくだく",
                "Crunch",
                { attacker: mawile, defender: runerigus },
                {
                    attacker: { ...mawile, abilityId: "Wandering-Spirit" },
                    defender: { ...runerigus, abilityId: "Huge-Power" },
                },
                "92〜110",
                "46〜56",
            ],
            [
                "さまようたましいで相手にあついしぼうが移るれいとうパンチ",
                "Ice-Punch",
                { attacker: snorlax, defender: runerigus },
                {
                    attacker: { ...snorlax, abilityId: "Wandering-Spirit" },
                    defender: { ...runerigus, abilityId: "Thick-Fat" },
                },
                "46〜56",
                "24〜30",
            ],
            [
                "さまようたましいで相手に移ったいかくがこうげきを下げるかみくだく",
                "Crunch",
                { attacker: arcanine, defender: runerigus },
                {
                    attacker: {
                        ...arcanine,
                        abilityId: "Wandering-Spirit",
                        ranks: { a: LOWERED_RANK },
                    },
                    defender: { ...runerigus, abilityId: "Intimidate" },
                },
                "48〜58",
                "34〜40",
            ],
            [
                "こぼれダネのグラスフィールドで威力が上がるエナジーボール",
                "Energy-Ball",
                { attacker: venusaur, defender: arboliva },
                { terrainId: "Grassy-Terrain" },
                "24〜28",
                "30〜36",
            ],
            [
                "こぼれダネのグラスフィールドで半減するじしん",
                "Earthquake",
                { defender: arboliva },
                { terrainId: "Grassy-Terrain" },
                "39〜46",
                "20〜24",
            ],
            [
                "こぼれダネでグラスシードが発動するドラゴンクロー",
                "Dragon-Claw",
                { defender: real("Arboliva", "Seed-Sower", "Grassy-Seed") },
                {
                    defender: { ...arboliva, ranks: { b: RAISED_RANK } },
                    terrainId: "Grassy-Terrain",
                },
                "63〜75",
                "42〜51",
            ],
            [
                "すなはきのすなあらしで威力が下がるソーラービーム",
                "Solar-Beam",
                { attacker: venusaur, defender: sandaconda },
                { weatherId: "Sandstorm" },
                "182〜216",
                "92〜110",
            ],
            [
                "すなはきで雨の補正が無くなるなみのり",
                "Surf",
                {
                    attacker: milotic,
                    defender: sandaconda,
                    weatherId: "Rain",
                },
                { weatherId: "Sandstorm" },
                "204〜242",
                "134〜162",
            ],
            [
                "じきゅうりょくでぼうぎょが上がるじしん",
                "Earthquake",
                { defender: mudsdale },
                { defender: { ...mudsdale, ranks: { b: RAISED_RANK } } },
                "72〜85",
                "48〜57",
            ],
            [
                "じきゅうりょくでぼうぎょが上がるサイコショック",
                "Psyshock",
                { attacker: gardevoir, defender: mudsdale },
                { defender: { ...mudsdale, ranks: { b: RAISED_RANK } } },
                "55〜66",
                "37〜45",
            ],
            [
                "じきゅうりょくでぼうぎょが+5から+6に上がるじしん",
                "Earthquake",
                {
                    defender: {
                        ...mudsdale,
                        ranks: { b: RANK_BEFORE_HIGHEST },
                    },
                },
                { defender: { ...mudsdale, ranks: { b: HIGHEST_RANK } } },
                "21〜25",
                "18〜22",
            ],
            [
                "くだけるよろいでぼうぎょが下がるドラゴンクロー",
                "Dragon-Claw",
                { defender: skarmory },
                { defender: { ...skarmory, ranks: { b: LOWERED_RANK } } },
                "21〜26",
                "32〜38",
            ],
            [
                "くだけるよろいでぼうぎょが-5から-6に下がるドラゴンクロー",
                "Dragon-Claw",
                {
                    defender: { ...skarmory, ranks: { b: RANK_BEFORE_LOWEST } },
                },
                { defender: { ...skarmory, ranks: { b: LOWEST_RANK } } },
                "75〜89",
                "84〜100",
            ],
        ])("%sでは、2回目のダメージが変わるので first-use-state-repeats を返すこと", (_name, moveId, first, change, firstRange, secondRange) => {
            expect(damageRange(moveId, first)).toBe(firstRange)
            expect(damageRange(moveId, { ...first, ...change })).toBe(
                secondRange,
            )
            expect(premiseOf(moveId, first)).toBe("first-use-state-repeats")
        })

        it.each<[string, MoveId, PremiseInput]>([
            [
                "へんしょくでじめんタイプになっても等倍のじしん",
                "Earthquake",
                { defender: kecleon },
            ],
            [
                "へんしょくの相手がすでに技のタイプを持つのしかかり",
                "Body-Slam",
                { defender: kecleon },
            ],
            [
                "タイプを持たず、へんしょくが働かないわるあがき",
                "Struggle",
                { defender: kecleon },
            ],
            [
                "ちからずくで追加効果が無くなり、へんしょくが働かないほのおのパンチ",
                "Fire-Punch",
                {
                    attacker: real("Garchomp", "Sheer-Force"),
                    defender: kecleon,
                },
            ],
            [
                "ミイラで無くなる特性がダメージに関わらないかみくだく",
                "Crunch",
                { defender: cofagrigus },
            ],
            [
                "接触しないのでミイラが働かないいわなだれ",
                "Rock-Slide",
                { attacker: mawile, defender: cofagrigus },
            ],
            [
                "えんかくの攻撃側でミイラが働かないかみくだく",
                "Crunch",
                {
                    attacker: real("Garchomp", "Long-Reach"),
                    defender: cofagrigus,
                },
            ],
            [
                "さまようたましいで入れ替わる特性がダメージに関わらないかみくだく",
                "Crunch",
                { defender: runerigus },
            ],
            [
                "接触しないのでさまようたましいが働かないいわなだれ",
                "Rock-Slide",
                { attacker: mawile, defender: runerigus },
            ],
            [
                "こぼれダネのグラスフィールドで補正が変わらないドラゴンクロー",
                "Dragon-Claw",
                { defender: arboliva },
            ],
            [
                "はじめからグラスフィールドで、こぼれダネの相手へのじしん",
                "Earthquake",
                { defender: arboliva, terrainId: "Grassy-Terrain" },
            ],
            [
                "こぼれダネのグラスフィールドを消すアイススピナー",
                "Ice-Spinner",
                { defender: arboliva },
            ],
            [
                "すなはきのすなあらしで補正が変わらないじしん",
                "Earthquake",
                { defender: sandaconda },
            ],
            [
                "はじめからすなあらしで、すなはきの相手へのソーラービーム",
                "Solar-Beam",
                {
                    attacker: venusaur,
                    defender: sandaconda,
                    weatherId: "Sandstorm",
                },
            ],
            [
                "ノーてんきの攻撃側の、すなはきの相手へのソーラービーム",
                "Solar-Beam",
                {
                    attacker: real("Venusaur", "Cloud-Nine"),
                    defender: sandaconda,
                },
            ],
            [
                "メガソーラーの攻撃側が晴れとして使う、すなはきの相手へのソーラービーム",
                "Solar-Beam",
                {
                    attacker: real("Venusaur", "Mega-Sol"),
                    defender: sandaconda,
                },
            ],
            [
                "とくぼうで受けるので、じきゅうりょくが関わらないりゅうのはどう",
                "Dragon-Pulse",
                { defender: mudsdale },
            ],
            [
                "じきゅうりょくのぼうぎょがすでに+6のじしん",
                "Earthquake",
                { defender: { ...mudsdale, ranks: { b: HIGHEST_RANK } } },
            ],
            [
                "じきゅうりょくの上昇を急所で無視するじしん",
                "Earthquake",
                { defender: mudsdale, isCritical: true },
            ],
            [
                "じきゅうりょくの上昇をてんねんで無視するじしん",
                "Earthquake",
                {
                    attacker: real("Garchomp", "Unaware"),
                    defender: mudsdale,
                },
            ],
            [
                "じきゅうりょくの上昇を無視するせいなるつるぎ",
                "Sacred-Sword",
                { defender: mudsdale },
            ],
            [
                "使うたびのとくこうの上昇を確定数が数えている、じきゅうりょくの相手へのメテオビーム",
                "Meteor-Beam",
                { defender: mudsdale },
            ],
            [
                "特殊技なのでくだけるよろいが働かないかえんほうしゃ",
                "Flamethrower",
                { defender: skarmory },
            ],
            [
                "ぼうぎょで受ける特殊技でもくだけるよろいが働かないサイコショック",
                "Psyshock",
                { defender: skarmory },
            ],
            [
                "くだけるよろいのぼうぎょがすでに-6のドラゴンクロー",
                "Dragon-Claw",
                { defender: { ...skarmory, ranks: { b: LOWEST_RANK } } },
            ],
        ])("%sでは、2回目のダメージが変わらないので undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBeUndefined()
        })

        it.each<[string, MoveId, PremiseInput]>([
            ["へんしょく", "Dragon-Claw", { defender: kecleon }],
            ["ミイラ", "Crunch", { attacker: mawile, defender: cofagrigus }],
            [
                "さまようたましい",
                "Crunch",
                { attacker: mawile, defender: runerigus },
            ],
            ["こぼれダネ", "Earthquake", { defender: arboliva }],
            [
                "すなはき",
                "Solar-Beam",
                { attacker: venusaur, defender: sandaconda },
            ],
            ["じきゅうりょく", "Earthquake", { defender: mudsdale }],
            ["くだけるよろい", "Dragon-Claw", { defender: skarmory }],
        ])("%sの相手がまもるで防いで1回目のダメージが0なら undefined を返すこと", (_name, moveId, input) => {
            expect(
                premiseOf(moveId, {
                    ...input,
                    defenderState: { protected: true },
                }),
            ).toBeUndefined()
        })

        it.each<[string, MoveId, PremiseInput]>([
            [
                "へんしょくのカクレオンへのシャドークロー",
                "Shadow-Claw",
                { defender: kecleon },
            ],
            [
                "ミイラのデスカーンへののしかかり",
                "Body-Slam",
                { attacker: mawile, defender: cofagrigus },
            ],
            [
                "くだけるよろいのエアームドへのじしん",
                "Earthquake",
                { defender: skarmory },
            ],
        ])("効果の無い%sでは undefined を返すこと", (_name, moveId, input) => {
            expect(damageRange(moveId, input)).toBe("0〜0")
            expect(premiseOf(moveId, input)).toBeUndefined()
        })

        it("みがわりのある相手でも、本体に当たったあとの状態で first-use-state-repeats を返すこと", () => {
            expect(
                premiseOf("Earthquake", {
                    defender: mudsdale,
                    defenderState: { substitute: true },
                }),
            ).toBe("first-use-state-repeats")
        })

        it("当たるたびにぼうぎょが変わる連続技でも first-use-state-repeats を返すこと", () => {
            expect(premiseOf("Dual-Wingbeat", { defender: mudsdale })).toBe(
                "first-use-state-repeats",
            )
        })

        it.each<[string, PokemonReal]>([
            ["へんしょく", kecleon],
            ["ミイラ", cofagrigus],
            ["さまようたましい", runerigus],
            ["こぼれダネ", arboliva],
            ["すなはき", sandaconda],
            ["じきゅうりょく", mudsdale],
            ["くだけるよろい", skarmory],
        ])("%sの相手でも、技だけで決まる前提は変わらないこと", (_name, defender) => {
            expect(premiseOf("Draco-Meteor", { defender })).toBe(
                "first-use-repeats",
            )
            expect(premiseOf("Burn-Up", { defender })).toBe(
                "later-uses-succeed",
            )
            expect(premiseOf("Explosion", { defender })).toBeUndefined()
        })

        it("一撃必殺のぜったいれいどでは、へんしょくの相手がこおりタイプになっても2回目の使用が無いので undefined を返すこと", () => {
            const input = { attacker: milotic, defender: kecleon }
            const remainingHp = kecleon.realStats.h
            expect(damageRange("Sheer-Cold", input)).toBe(
                `${remainingHp}〜${remainingHp}`,
            )
            expect(premiseOf("Sheer-Cold", input)).toBeUndefined()
        })

        it.each<[string, MoveId, PremiseInput, DamagePremise | undefined]>([
            [
                "こぼれダネで発動したグラスシードが無くなり、2回目が失敗するポルターガイスト",
                "Poltergeist",
                { defender: real("Metagross", "Seed-Sower", "Grassy-Seed") },
                "later-uses-succeed",
            ],
            [
                "ミイラで攻撃側のきんちょうかんが無くなり、2回目で初めてナモのみが働くかみくだく",
                "Crunch",
                {
                    attacker: real("Tyranitar", "Unnerve"),
                    defender: real("Cofagrigus", "Mummy", "Colbur-Berry"),
                },
                "first-use-state-repeats",
            ],
            [
                "ミイラで攻撃側のきんちょうかんが無くなっても、味方のきんちょうかんが残ってナモのみが働かないかみくだく",
                "Crunch",
                {
                    attacker: real("Tyranitar", "Unnerve"),
                    defender: real("Cofagrigus", "Mummy", "Colbur-Berry"),
                    hasUnnerveAlly: true,
                },
                undefined,
            ],
            [
                "1回目でナモのみが無くなるだけの、ミイラの相手へのかみくだく",
                "Crunch",
                { defender: real("Cofagrigus", "Mummy", "Colbur-Berry") },
                undefined,
            ],
        ])("防御側の特性の変化が重なる%sでは、決まった順番で前提を選ぶこと", (_name, moveId, input, expected) => {
            expect(premiseOf(moveId, input)).toBe(expected)
        })

        it("ミイラでバトルスイッチを失っても、ブレードフォルムのままなので undefined を返すこと", () => {
            expect(
                premiseOf("Shadow-Claw", {
                    attacker: real("Aegislash-Shield-Forme", "Stance-Change"),
                    defender: cofagrigus,
                }),
            ).toBeUndefined()
        })

        it("ミイラでへんげんじざいを失っても、変わったタイプが残るので undefined を返すこと", () => {
            expect(
                premiseOf("Brick-Break", {
                    attacker: real("Greninja", "Protean"),
                    defender: real("Umbreon", "Mummy"),
                }),
            ).toBeUndefined()
        })

        it.each<[string, MoveId, string]>([
            [
                "フィールドのタイプと一致するかみなりパンチ",
                "Thunder-Punch",
                "34〜42",
            ],
            ["元のタイプと一致するアイアンヘッド", "Iron-Head", "19〜23"],
        ])("ミイラでぎたいを失っても、フィールドで変わったタイプが残るので、%sでは undefined を返すこと", (_name, moveId, range) => {
            const input: PremiseInput = {
                attacker: real("Galarian-Stunfisk", "Mimicry"),
                defender: cofagrigus,
                terrainId: "Electric-Terrain",
            }
            expect(damageRange(moveId, input)).toBe(range)
            expect(premiseOf(moveId, input)).toBeUndefined()
        })

        it("へんげんじざいを失わない攻撃側では、次の技のタイプを元のタイプの接地で決めるので undefined を返すこと", () => {
            expect(
                premiseOf("Terrain-Pulse", {
                    attacker: real("Dragonite", "Protean"),
                    defender: real("Snorlax", "Oblivious"),
                    terrainId: "Grassy-Terrain",
                }),
            ).toBeUndefined()
        })

        it.each<[string, MoveId, PremiseInput]>([
            [
                "わるいてぐせで、攻撃側のりゅうのキバが盗まれること",
                "Dragon-Claw",
                {
                    attacker: real("Garchomp", "Rough-Skin", "Dragon-Fang"),
                    defender: real("Dragonite", "Pickpocket"),
                },
            ],
            [
                "マジシャンで、攻撃側が持ち物を持ち、アクロバットの威力が下がること",
                "Acrobatics",
                {
                    attacker: real("Garchomp", "Magician"),
                    defender: real("Dragonite", "Inner-Focus", "Leftovers"),
                },
            ],
            [
                "ふうせんが割れて、相手がミストフィールドで接地すること",
                "Dragon-Claw",
                {
                    defender: real("Tyranitar", "Sand-Stream", "Air-Balloon"),
                    terrainId: "Misty-Terrain",
                },
            ],
        ])("%sは反映せず、undefined を返すこと", (_name, moveId, input) => {
            expect(premiseOf(moveId, input)).toBeUndefined()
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

import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type { BattlePokemon } from "@/domain/combat-context"
import {
    type CombinedAttack,
    type CombinedAttackInput,
    calculateCombinedAttack,
} from "@/domain/combined-attack"
import { type CalculateDamageInput, calculateDamage } from "@/domain/damage"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
import {
    MAXIMUM_STAT_POINT,
    MINIMUM_STAT_POINT,
    type PokemonId,
    type PokemonReal,
    pokemon,
} from "@/domain/pokemon"

const ROLL_COUNT = 16
const PAIR_COUNT = ROLL_COUNT * ROLL_COUNT

const real = (
    pokemonId: PokemonId,
    abilityId: AbilityId,
    {
        itemId,
        h = MINIMUM_STAT_POINT,
        a = MINIMUM_STAT_POINT,
    }: { itemId?: ItemId; h?: number; a?: number } = {},
): PokemonReal => {
    const built = pokemon({
        pokemonId,
        sp: {
            h,
            a,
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

const garchomp = real("Garchomp", "Sand-Veil")
const charizard = real("Charizard", "Blaze")
const weavile = real("Weavile", "Pressure")
const bulkyMetagross = (itemId?: ItemId) =>
    real("Metagross", "Clear-Body", {
        h: MAXIMUM_STAT_POINT,
        ...(itemId !== undefined && { itemId }),
    })

const earthquake: CombinedAttack = { moveId: "Earthquake", attacker: garchomp }
const heatWave: CombinedAttack = { moveId: "Heat-Wave", attacker: charizard }
const knockOff: CombinedAttack = { moveId: "Knock-Off", attacker: weavile }
const stoneEdge: CombinedAttack = { moveId: "Stone-Edge", attacker: garchomp }

type Target = Omit<CombinedAttackInput, "attacks">

const resultOf = (
    target: Target,
    first: CombinedAttack,
    second: CombinedAttack,
) => calculateCombinedAttack({ ...target, attacks: [first, second] })

type Bounds = readonly [min: number, max: number]

const boundsOf = ({
    minDamage,
    maxDamage,
}: {
    minDamage: number
    maxDamage: number
}): Bounds => [minDamage, maxDamage]

/** 1 匹だけの計算をダブルバトルで行ったときの範囲 */
const singleBounds = (
    input: Omit<CalculateDamageInput, "battleFormat">,
): Bounds => {
    const rolls = calculateDamage({ ...input, battleFormat: "doubles" })
    return [Math.min(...rolls), Math.max(...rolls)]
}

describe("calculateCombinedAttack", () => {
    it.each<
        [
            string,
            CombinedAttack,
            CombinedAttack,
            BattlePokemon,
            Bounds,
            Bounds,
            number,
        ]
    >([
        [
            "持ち物の無い相手へのじしんとねっぷう",
            earthquake,
            heatWave,
            bulkyMetagross(),
            [84, 102],
            [96, 114],
            227,
        ],
        [
            "オボンのみの相手へのじしんとねっぷう",
            earthquake,
            heatWave,
            bulkyMetagross("Sitrus-Berry"),
            [84, 102],
            [96, 114],
            131,
        ],
        [
            "オボンのみの相手へのねっぷうとじしん",
            heatWave,
            earthquake,
            bulkyMetagross("Sitrus-Berry"),
            [96, 114],
            [84, 102],
            0,
        ],
        [
            "シュカのみの相手へのじしんとねっぷう",
            earthquake,
            heatWave,
            bulkyMetagross("Shuca-Berry"),
            [42, 51],
            [96, 114],
            0,
        ],
        [
            "シュカのみの相手へのはたきおとすとじしん",
            knockOff,
            earthquake,
            bulkyMetagross("Shuca-Berry"),
            [102, 122],
            [84, 102],
            255,
        ],
        [
            "マルチスケイルの相手へのストーンエッジとねっぷう",
            stoneEdge,
            heatWave,
            real("Dragonite", "Multiscale"),
            [50, 59],
            [21, 25],
            0,
        ],
    ])("%sで、1匹ずつのダメージと倒せる確率を返すこと", (_name, first, second, defender, firstBounds, secondBounds, knockOutPairs) => {
        const result = resultOf({ defender }, first, second)
        expect(result.attacks.map(boundsOf)).toStrictEqual([
            firstBounds,
            secondBounds,
        ])
        expect(boundsOf(result.total)).toStrictEqual([
            firstBounds[0] + secondBounds[0],
            firstBounds[1] + secondBounds[1],
        ])
        expect(result.knockOutProbability).toBe(knockOutPairs / PAIR_COUNT)
    })

    it("ダメージの割合は最大HPに対する値にすること", () => {
        const defender = bulkyMetagross()
        const { attacks, total } = resultOf(
            { defender: { ...defender, currentHp: 100 } },
            earthquake,
            heatWave,
        )
        const maxHp = defender.realStats.h
        expect(attacks[0].minDamageRatio).toBe(84 / maxHp)
        expect(attacks[1].maxDamageRatio).toBe(114 / maxHp)
        expect(total.minDamageRatio).toBe(180 / maxHp)
        expect(total.maxDamageRatio).toBe(216 / maxHp)
    })

    it("1匹目の乱数で残りHPが変わると、残りHPで威力が変わる技の範囲と合計を、残りHPごとに求めること", () => {
        const { attacks, total } = resultOf(
            { defender: garchomp },
            { moveId: "Round", attacker: real("Sylveon", "Cute-Charm") },
            { moveId: "Hard-Press", attacker: real("Metagross", "Clear-Body") },
        )
        expect(attacks.map(boundsOf)).toStrictEqual([
            [28, 34],
            [63, 76],
        ])
        expect(boundsOf(total)).toStrictEqual([92, 109])
    })

    describe("みがわりとダメージの範囲", () => {
        const dragonite = real("Dragonite", "Multiscale")
        const rockBlast: CombinedAttack = {
            moveId: "Rock-Blast",
            attacker: garchomp,
            hits: 4,
        }
        // みがわりの HP は 41 で、半減した 1 発は 13〜16 なので、4 発ともマルチスケイルで半減する
        const halvedRockBlast: Bounds = [52, 64]
        const protect: CombinedAttack = {
            moveId: "Protect",
            attacker: weavile,
        }

        it("みがわりが途中で壊れる連続技では、みがわりが受けた攻撃を反映し、合計と矛盾しないこと", () => {
            const { attacks, total } = resultOf(
                {
                    defender: dragonite,
                    defenderState: { substitute: true },
                },
                rockBlast,
                {
                    moveId: "Hard-Press",
                    attacker: real("Metagross", "Clear-Body"),
                },
            )
            const [first, second] = attacks
            expect(boundsOf(first)).toStrictEqual(halvedRockBlast)
            expect(total.minDamage).toBeGreaterThanOrEqual(
                first.minDamage + second.minDamage,
            )
            expect(total.maxDamage).toBeLessThanOrEqual(
                first.maxDamage + second.maxDamage,
            )
        })

        it("1匹目がみがわりに触れないとき、2匹目と合計の範囲がみがわりの受けた攻撃を反映すること", () => {
            const { attacks, total } = resultOf(
                {
                    defender: dragonite,
                    defenderState: { substitute: true },
                },
                protect,
                rockBlast,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(halvedRockBlast)
            expect(boundsOf(total)).toStrictEqual(halvedRockBlast)
        })

        it("1匹目がみがわりのHPを減らしたとき、2匹目と合計の範囲が残りのみがわりの受けた攻撃を反映すること", () => {
            const { attacks, total } = resultOf(
                {
                    defender: dragonite,
                    defenderState: { substitute: true },
                },
                {
                    moveId: "Rock-Slide",
                    attacker: real("Sylveon", "Cute-Charm"),
                },
                rockBlast,
            )
            // みがわりの残り HP は 22〜25 で、ロックブラストは 2 発目で壊す。本体への 1 発目までの 3 発が 13〜16、4 発目が 26〜32 になる
            expect(attacks.map(boundsOf)).toStrictEqual([
                [16, 19],
                [65, 80],
            ])
            expect(boundsOf(total)).toStrictEqual([81, 99])
        })

        it("みがわりがすべての攻撃を受けるとき、合計が1匹ずつの範囲の和になること", () => {
            const sturdySubstituteHp = 999
            const target = {
                defender: dragonite,
                defenderState: {
                    substitute: true,
                    substituteHp: sturdySubstituteHp,
                },
            }
            const { attacks, total } = resultOf(target, rockBlast, heatWave)
            const second = singleBounds({ ...target, ...heatWave })
            expect(attacks.map(boundsOf)).toStrictEqual([
                halvedRockBlast,
                second,
            ])
            expect(boundsOf(total)).toStrictEqual([
                halvedRockBlast[0] + second[0],
                halvedRockBlast[1] + second[1],
            ])
        })

        it.each<[string, CombinedAttack, BattlePokemon]>([
            ["マルチスケイルの相手への連続技", rockBlast, dragonite],
            [
                "オボンのみの相手への連続技",
                rockBlast,
                bulkyMetagross("Sitrus-Berry"),
            ],
            [
                "途中で倒れる相手への連続技",
                rockBlast,
                { ...dragonite, currentHp: 1 },
            ],
            [
                "おやこあいの攻撃側の技",
                {
                    ...stoneEdge,
                    attacker: real("Garchomp", "Parental-Bond"),
                },
                dragonite,
            ],
            ["効果の無い相手への技", earthquake, real("Gengar", "Levitate")],
        ])("みがわりが無ければ、%sの範囲が何匹目でも1匹だけの計算と同じになること", (_name, attack, defender) => {
            const expected = singleBounds({ defender, ...attack })
            expect(
                boundsOf(resultOf({ defender }, attack, heatWave).attacks[0]),
            ).toStrictEqual(expected)
            expect(
                boundsOf(resultOf({ defender }, protect, attack).attacks[1]),
            ).toStrictEqual(expected)
        })
    })

    it("attacksが2つでなければ拒否すること", () => {
        const attacksOf = (attacks: unknown) => () =>
            calculateCombinedAttack({
                defender: garchomp,
                attacks: attacks as CombinedAttackInput["attacks"],
            })
        expect(attacksOf([earthquake])).toThrow("Invalid attacks length: 1")
        expect(attacksOf([earthquake, heatWave, knockOff])).toThrow(
            "Invalid attacks length: 3",
        )
        expect(attacksOf(undefined)).toThrow(
            "Invalid attacks length: undefined",
        )
    })

    it("2匹目の入力の誤りは、1匹目だけで必ず倒せる相手でも拒否すること", () => {
        expect(() =>
            resultOf(
                { defender: { ...bulkyMetagross(), currentHp: 1 } },
                earthquake,
                { ...heatWave, consecutiveUses: 0 },
            ),
        ).toThrow("Invalid consecutiveUses: 0")
    })

    describe("倒せる確率", () => {
        const noDamage: CombinedAttack = {
            moveId: "Thunderbolt",
            attacker: real("Raichu", "Static"),
        }
        const groundTarget = real("Garchomp", "Rough-Skin")
        const pikachu = real("Pikachu", "Static", { itemId: "Focus-Sash" })

        it("満タンの相手はきあいのタスキでHP1で耐え、2匹目の攻撃で倒れること", () => {
            const result = resultOf({ defender: pikachu }, earthquake, heatWave)
            expect(boundsOf(result.attacks[0])).toStrictEqual([212, 252])
            expect(result.knockOutProbability).toBe(1)
        })

        it("きあいのタスキで耐えた相手は、2匹目のダメージが0なら倒れないこと", () => {
            const lightningRod = {
                ...pikachu,
                abilityId: "Lightning-Rod",
            } as const
            expect(
                resultOf({ defender: lightningRod }, earthquake, noDamage)
                    .knockOutProbability,
            ).toBe(0)
            const damaged = {
                ...lightningRod,
                currentHp: lightningRod.realStats.h - 1,
            }
            expect(
                resultOf({ defender: damaged }, earthquake, noDamage)
                    .knockOutProbability,
            ).toBe(1)
        })

        it("1匹目だけで倒れる組み合わせを含めること", () => {
            const currentHp = 31
            const defender = { ...groundTarget, currentHp }
            const round: CombinedAttack = {
                moveId: "Round",
                attacker: real("Sylveon", "Cute-Charm"),
            }
            const { attacks, knockOutProbability } = resultOf(
                { defender },
                round,
                noDamage,
            )
            const knockOutRolls = calculateDamage({
                ...round,
                defender,
                battleFormat: "doubles",
            }).filter((roll) => roll >= currentHp)
            expect(boundsOf(attacks[1])).toStrictEqual([0, 0])
            expect(knockOutRolls.length).toBeGreaterThan(0)
            expect(knockOutRolls.length).toBeLessThan(ROLL_COUNT)
            expect(knockOutProbability).toBe(knockOutRolls.length / ROLL_COUNT)
        })

        it("こらえる相手は、2匹目の攻撃でも倒れないこと", () => {
            expect(
                resultOf(
                    {
                        defender: pikachu,
                        defenderState: { endured: true },
                    },
                    earthquake,
                    earthquake,
                ).knockOutProbability,
            ).toBe(0)
        })

        it("まもる相手には、2匹ともダメージを与えないこと", () => {
            const { total, knockOutProbability } = resultOf(
                { defender: pikachu, defenderState: { protected: true } },
                earthquake,
                heatWave,
            )
            expect(boundsOf(total)).toStrictEqual([0, 0])
            expect(knockOutProbability).toBe(0)
        })

        it("1匹目の攻撃でみがわりが壊れると、2匹目の攻撃が本体に当たること", () => {
            const target = {
                defender: pikachu,
                defenderState: { substitute: true },
            }
            expect(
                resultOf(target, earthquake, noDamage).knockOutProbability,
            ).toBe(0)
            expect(
                resultOf(
                    { ...target, defender: { ...pikachu, currentHp: 1 } },
                    earthquake,
                    heatWave,
                ).knockOutProbability,
            ).toBe(1)
        })

        it("1匹目の攻撃でみがわりが残ると、2匹目の攻撃もみがわりに当たること", () => {
            const sturdySubstituteHp = 999
            expect(
                resultOf(
                    {
                        defender: { ...pikachu, currentHp: 1 },
                        defenderState: {
                            substitute: true,
                            substituteHp: sturdySubstituteHp,
                        },
                    },
                    earthquake,
                    heatWave,
                ).knockOutProbability,
            ).toBe(0)
        })

        it("連続技の途中でみがわりが壊れても、2匹目で必ず倒せるなら確率が1になること", () => {
            expect(
                resultOf(
                    {
                        defender: {
                            ...real("Mudsdale", "Stamina"),
                            currentHp: 1,
                        },
                        defenderState: { substitute: true, substituteHp: 20 },
                    },
                    {
                        moveId: "Rock-Blast",
                        attacker: real("Rhyperior", "Solid-Rock"),
                        hits: 5,
                    },
                    {
                        moveId: "Hyper-Voice",
                        attacker: real("Sylveon", "Cute-Charm"),
                    },
                ).knockOutProbability,
            ).toBe(1)
        })

        it("きあいのハチマキは2回とも耐えることがあり、はたきおとすのあとは耐えないこと", () => {
            const focusBandOdds = 10
            const defender = {
                ...pikachu,
                itemId: "Focus-Band",
                currentHp: 1,
            } as const
            expect(
                resultOf({ defender }, earthquake, earthquake)
                    .knockOutProbability,
            ).toBe(1 - 1 / focusBandOdds ** 2)
            expect(
                resultOf({ defender }, knockOff, earthquake)
                    .knockOutProbability,
            ).toBe(1)
        })

        it("ばけのかわは1匹目の攻撃で剥がれ、2匹目の攻撃は本体に当たること", () => {
            const mimikyu = real("Mimikyu", "Disguise")
            const ironHead: CombinedAttack = {
                moveId: "Iron-Head",
                attacker: real("Metagross", "Clear-Body", {
                    a: MAXIMUM_STAT_POINT,
                }),
            }
            const [min] = singleBounds({ ...ironHead, defender: mimikyu })
            expect(min).toBeGreaterThanOrEqual(mimikyu.realStats.h)
            expect(
                resultOf({ defender: mimikyu }, ironHead, noDamage)
                    .knockOutProbability,
            ).toBe(0)
            expect(
                resultOf({ defender: mimikyu }, ironHead, ironHead)
                    .knockOutProbability,
            ).toBe(1)
        })
    })

    describe("1匹目の攻撃のあとの状態の引き継ぎ", () => {
        const neutral = (pokemonId: PokemonId, itemId?: ItemId) =>
            real(pokemonId, "Pressure", {
                h: MAXIMUM_STAT_POINT,
                ...(itemId !== undefined && { itemId }),
            })
        const withoutItem = (holder: PokemonReal): BattlePokemon => {
            const { itemId: _lostItemId, ...rest } = holder
            return { ...rest, consumedItem: true }
        }
        const hex: CombinedAttack = {
            moveId: "Hex",
            attacker: real("Gengar", "Cursed-Body"),
        }
        const nuzzle: CombinedAttack = {
            moveId: "Nuzzle",
            attacker: real("Raichu", "Static"),
        }
        const inferno: CombinedAttack = {
            moveId: "Inferno",
            attacker: charizard,
        }
        const thunderbolt: CombinedAttack = {
            moveId: "Thunderbolt",
            attacker: real("Raichu", "Static"),
        }
        const iceSpinner: CombinedAttack = {
            moveId: "Ice-Spinner",
            attacker: weavile,
        }
        const bodySlam: CombinedAttack = {
            moveId: "Body-Slam",
            attacker: real("Snorlax", "Immunity"),
        }
        const hippowdon = neutral("Hippowdon")
        const slowbro = neutral("Slowbro")
        const farigiraf = real("Farigiraf", "Cud-Chew")

        it("ちからずくの攻撃側のアシッドボムでは、とくぼうが下がらないこと", () => {
            const acidSpray = {
                moveId: "Acid-Spray",
                attacker: real("Conkeldurr", "Sheer-Force"),
            } as const
            const { attacks } = resultOf(
                { defender: slowbro },
                acidSpray,
                heatWave,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ defender: slowbro, ...heatWave }),
            )
        })

        it.each<
            [string, CombinedAttack, CombinedAttack, Target, Partial<Target>]
        >([
            [
                "アシッドボムで下がるとくぼう",
                { moveId: "Acid-Spray", attacker: hex.attacker },
                heatWave,
                { defender: slowbro },
                { defender: { ...slowbro, ranks: { d: -2 } } },
            ],
            [
                "クリアスモッグで戻るランク",
                { moveId: "Clear-Smog", attacker: hex.attacker },
                earthquake,
                { defender: { ...slowbro, ranks: { b: 2 } } },
                { defender: slowbro },
            ],
            [
                "くだけるよろいで下がるぼうぎょ",
                stoneEdge,
                bodySlam,
                { defender: real("Garbodor", "Weak-Armor") },
                {
                    defender: {
                        ...real("Garbodor", "Weak-Armor"),
                        ranks: { b: -1 },
                    },
                },
            ],
            [
                "連続技の回数だけ、じきゅうりょくで上がるぼうぎょ",
                {
                    moveId: "Rock-Blast",
                    attacker: real("Rhyperior", "Solid-Rock"),
                    hits: 3,
                },
                bodySlam,
                { defender: real("Mudsdale", "Stamina") },
                {
                    defender: {
                        ...real("Mudsdale", "Stamina"),
                        ranks: { b: 3 },
                    },
                },
            ],
            [
                "すなはきで変わる天候",
                bodySlam,
                { moveId: "Weather-Ball", attacker: charizard },
                { defender: real("Sandaconda", "Sand-Spit") },
                { weatherId: "Sandstorm" },
            ],
            [
                "こぼれダネで変わるフィールド",
                bodySlam,
                {
                    moveId: "Energy-Ball",
                    attacker: real("Venusaur", "Overgrow"),
                },
                { defender: real("Arboliva", "Seed-Sower") },
                { terrainId: "Grassy-Terrain" },
            ],
            [
                "サイコファングで壊れる壁",
                { moveId: "Psychic-Fangs", attacker: weavile },
                earthquake,
                { defender: hippowdon, screens: { isReflect: true } },
                { screens: {} },
            ],
            [
                "ほっぺすりすりのまひ",
                nuzzle,
                hex,
                { defender: slowbro },
                { defender: { ...slowbro, status: "paralysis" } },
            ],
            [
                "キラースピンのどく",
                { moveId: "Mortal-Spin", attacker: hex.attacker },
                hex,
                { defender: slowbro },
                { defender: { ...slowbro, status: "poison" } },
            ],
            [
                "れんごくのやけど",
                inferno,
                hex,
                { defender: slowbro },
                { defender: { ...slowbro, status: "burn" } },
            ],
            [
                "ほのおタイプの技で解けるこおり",
                heatWave,
                hex,
                { defender: { ...slowbro, status: "freeze" } },
                { defender: slowbro },
            ],
            [
                "ラムのみで治るまひ",
                nuzzle,
                knockOff,
                { defender: neutral("Slowbro", "Lum-Berry") },
                { defender: withoutItem(neutral("Slowbro", "Lum-Berry")) },
            ],
            [
                "はたきおとすで無くなる持ち物",
                knockOff,
                knockOff,
                { defender: neutral("Hippowdon", "Leftovers") },
                { defender: withoutItem(neutral("Hippowdon", "Leftovers")) },
            ],
            [
                "使って無くなる半減きのみ",
                earthquake,
                knockOff,
                { defender: bulkyMetagross("Shuca-Berry") },
                { defender: withoutItem(bulkyMetagross("Shuca-Berry")) },
            ],
            [
                "割れるふうせん",
                bodySlam,
                earthquake,
                { defender: bulkyMetagross("Air-Balloon") },
                { defender: withoutItem(bulkyMetagross("Air-Balloon")) },
            ],
            [
                "使い終えるじゃくてんほけん",
                earthquake,
                knockOff,
                { defender: bulkyMetagross("Weakness-Policy") },
                { defender: withoutItem(bulkyMetagross("Weakness-Policy")) },
            ],
            [
                "へんしょくで変わるタイプ",
                earthquake,
                { moveId: "Energy-Ball", attacker: charizard },
                { defender: real("Snorlax", "Color-Change") },
                {
                    defender: {
                        ...real("Snorlax", "Color-Change"),
                        types: ["Ground"],
                    },
                },
            ],
            [
                "さまようたましいで入れ替わる特性",
                { moveId: "Body-Slam", attacker: real("Persian", "Fur-Coat") },
                earthquake,
                { defender: real("Hippowdon", "Wandering-Spirit") },
                { defender: real("Hippowdon", "Fur-Coat") },
            ],
            [
                "ダメおしの2倍になる、このターンに受けたダメージ",
                bodySlam,
                { moveId: "Assurance", attacker: weavile },
                { defender: hippowdon },
                { isDefenderDamagedThisTurn: true },
            ],
        ])("%sを2匹目の計算に引き継ぐこと", (_name, first, second, target, changed) => {
            const { attacks } = resultOf(target, first, second)
            const expected = singleBounds({ ...target, ...changed, ...second })
            expect(expected).not.toStrictEqual(
                singleBounds({ ...target, ...second }),
            )
            expect(boundsOf(attacks[1])).toStrictEqual(expected)
        })

        it.each<[string, CombinedAttack, CombinedAttack, Target]>([
            [
                "ほのおタイプでない技を受けた相手のこおり",
                earthquake,
                hex,
                { defender: { ...slowbro, status: "freeze" } },
            ],
            [
                "じゅうなんの相手の状態異常",
                nuzzle,
                hex,
                { defender: real("Ditto", "Limber") },
            ],
            [
                "りんぷんの相手の状態異常",
                inferno,
                hex,
                { defender: real("Vivillon", "Shield-Dust") },
            ],
            [
                "ねんちゃくの相手の持ち物",
                knockOff,
                knockOff,
                {
                    defender: real("Goodra", "Sticky-Hold", {
                        itemId: "Leftovers",
                    }),
                },
            ],
            [
                "効果抜群でない技を受けた相手のじゃくてんほけん",
                bodySlam,
                knockOff,
                { defender: bulkyMetagross("Weakness-Policy") },
            ],
            [
                "交代で出てきた扱い",
                bodySlam,
                {
                    moveId: "Night-Slash",
                    attacker: real("Weavile", "Stakeout"),
                },
                { defender: hippowdon, isDefenderSwitchedIn: true },
            ],
        ])("%sは、1匹目の攻撃のあとも変わらないこと", (_name, first, second, target) => {
            const { attacks } = resultOf(target, first, second)
            expect(boundsOf(attacks[0])).not.toStrictEqual([0, 0])
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ ...target, ...second }),
            )
        })

        it.each<[string, CombinedAttack]>([
            ["アイススピナー", iceSpinner],
            [
                "アイアンローラー",
                {
                    moveId: "Steel-Roller",
                    attacker: real("Metagross", "Clear-Body"),
                },
            ],
        ])("%sで消えるフィールドを2匹目の計算に引き継ぐこと", (_name, first) => {
            const { attacks } = resultOf(
                { defender: farigiraf, terrainId: "Electric-Terrain" },
                first,
                thunderbolt,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ defender: farigiraf, ...thunderbolt }),
            )
        })

        it("1匹目がフィールドを消しても、防御側が持つシードは消える前に発動していること", () => {
            const defender = neutral("Hippowdon", "Electric-Seed")
            const { attacks } = resultOf(
                { defender, terrainId: "Electric-Terrain" },
                iceSpinner,
                bodySlam,
            )
            const boosted = { ...withoutItem(defender), ranks: { b: 1 } }
            const expected = singleBounds({ defender: boosted, ...bodySlam })
            expect(expected).not.toStrictEqual(
                singleBounds({ defender, ...bodySlam }),
            )
            expect(boundsOf(attacks[1])).toStrictEqual(expected)
        })

        it("1匹目がフィールドを消しても、2匹目が持つシードは消える前に発動していること", () => {
            const { attacks } = resultOf(
                {
                    defender: hippowdon,
                    terrainId: "Electric-Terrain",
                },
                iceSpinner,
                {
                    moveId: "Acrobatics",
                    attacker: real("Talonflame", "Flame-Body", {
                        itemId: "Electric-Seed",
                    }),
                },
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({
                    defender: hippowdon,
                    moveId: "Acrobatics",
                    attacker: real("Talonflame", "Flame-Body"),
                }),
            )
        })

        it.each<[string, CombinedAttack, Target, CombinedAttack]>([
            [
                "半減きのみ",
                earthquake,
                {
                    defender: real("Charizard", "Blaze", {
                        itemId: "Charti-Berry",
                    }),
                },
                stoneEdge,
            ],
            [
                "ふうせん",
                earthquake,
                { defender: bulkyMetagross("Air-Balloon") },
                earthquake,
            ],
            [
                "マルチスケイル",
                earthquake,
                { defender: real("Dragonite", "Multiscale") },
                stoneEdge,
            ],
            [
                "壁",
                {
                    moveId: "Brick-Break",
                    attacker: weavile,
                },
                {
                    defender: real("Gengar", "Cursed-Body"),
                    screens: { isReflect: true },
                },
                knockOff,
            ],
        ])("1匹目の技が効果なしなら、%sが残ること", (_name, first, target, second) => {
            const { attacks } = resultOf(target, first, second)
            expect(boundsOf(attacks[0])).toStrictEqual([0, 0])
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ ...target, ...second }),
            )
        })

        it("みがわりが1匹目の攻撃を防ぐと、追加効果で状態異常にならないこと", () => {
            const target = {
                defender: slowbro,
                defenderState: { substitute: true },
            }
            expect(
                boundsOf(resultOf(target, nuzzle, hex).attacks[1]),
            ).toStrictEqual(singleBounds({ ...target, ...hex }))
        })
    })
    describe("味方どうしの効果", () => {
        const gardevoir = real("Gardevoir", "Synchronize")
        const moonblast: CombinedAttack = {
            moveId: "Moonblast",
            attacker: gardevoir,
        }
        const plusAttack: CombinedAttack = {
            moveId: "Thunderbolt",
            attacker: real("Raichu", "Plus"),
        }
        const sunnyHeatWave = {
            defender: bulkyMetagross(),
            weatherId: "Sunny",
        } as const satisfies Target

        const allyEffects: [
            AbilityId,
            CombinedAttack,
            Target,
            Partial<CalculateDamageInput>,
        ][] = [
            [
                "Fairy-Aura",
                moonblast,
                { defender: garchomp },
                { isFairyAuraOnField: true },
            ],
            [
                "Steely-Spirit",
                { moveId: "Iron-Head", attacker: gardevoir },
                { defender: garchomp },
                { hasSteelySpiritAlly: true },
            ],
            [
                "Plus",
                plusAttack,
                { defender: bulkyMetagross() },
                { hasPlusMinusAlly: true },
            ],
            [
                "Minus",
                plusAttack,
                { defender: bulkyMetagross() },
                { hasPlusMinusAlly: true },
            ],
            ["Cloud-Nine", heatWave, sunnyHeatWave, { isWeatherNegated: true }],
            [
                "Unnerve",
                heatWave,
                { defender: bulkyMetagross("Occa-Berry") },
                { hasUnnerveAlly: true },
            ],
        ]

        /** 防御側の状態を変えない、味方の攻撃 */
        const allyAttack = (abilityId: AbilityId): CombinedAttack => ({
            moveId: "Protect",
            attacker: real("Persian", abilityId),
        })

        it.each(
            allyEffects,
        )("2匹目が%sを持つと、1匹目が1匹だけの計算に味方の効果を渡した結果と同じになること", (abilityId, attack, target, effect) => {
            const { attacks } = resultOf(target, attack, allyAttack(abilityId))
            const expected = singleBounds({ ...target, ...attack, ...effect })
            expect(expected).not.toStrictEqual(
                singleBounds({ ...target, ...attack }),
            )
            expect(boundsOf(attacks[0])).toStrictEqual(expected)
        })

        it.each(
            allyEffects,
        )("1匹目が%sを持つと、2匹目が1匹だけの計算に味方の効果を渡した結果と同じになること", (abilityId, attack, target, effect) => {
            const { attacks } = resultOf(target, allyAttack(abilityId), attack)
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ ...target, ...attack, ...effect }),
            )
        })

        it("フェアリーオーラの味方がいると、サーナイトのムーンフォースが198〜234になること", () => {
            expect(
                boundsOf(
                    resultOf(
                        { defender: garchomp },
                        moonblast,
                        allyAttack("Pressure"),
                    ).attacks[0],
                ),
            ).toStrictEqual([150, 176])
            expect(
                boundsOf(
                    resultOf(
                        { defender: garchomp },
                        moonblast,
                        allyAttack("Fairy-Aura"),
                    ).attacks[0],
                ),
            ).toStrictEqual([198, 234])
        })

        it("効果の無い味方でも、利用者が指定した味方の効果を残すこと", () => {
            const { attacks } = resultOf(
                { defender: garchomp, isFairyAuraOnField: true },
                moonblast,
                allyAttack("Pressure"),
            )
            expect(boundsOf(attacks[0])).toStrictEqual([198, 234])
        })

        it("1匹目がミイラの相手に接触してフェアリーオーラを失うと、2匹目には効かないこと", () => {
            const defender = real("Cofagrigus", "Mummy")
            const { attacks } = resultOf(
                { defender },
                { ...knockOff, attacker: real("Weavile", "Fairy-Aura") },
                moonblast,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ defender, ...moonblast }),
            )
        })

        it.each<[string, MoveId, BattlePokemon, boolean]>([
            ["じばくで倒れる", "Self-Destruct", bulkyMetagross(), false],
            [
                "効果の無い相手へのじばくで倒れる",
                "Self-Destruct",
                real("Gengar", "Cursed-Body"),
                false,
            ],
            [
                "しめりけの相手へのじばくに失敗する",
                "Self-Destruct",
                real("Politoed", "Damp"),
                true,
            ],
            ["いのちがけで倒れる", "Final-Gambit", bulkyMetagross(), false],
            [
                "効果の無い相手へのいのちがけに失敗する",
                "Final-Gambit",
                real("Gengar", "Cursed-Body"),
                true,
            ],
        ])("1匹目が%sとき、倒れた場合だけ2匹目にフェアリーオーラが効かないこと", (_name, moveId, defender, isFairyAuraOnField) => {
            const { attacks } = resultOf(
                { defender },
                { moveId, attacker: real("Persian", "Fairy-Aura") },
                moonblast,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({ defender, ...moonblast, isFairyAuraOnField }),
            )
        })

        it.each<[string, MoveId, BattlePokemon, boolean]>([
            ["とんぼがえりで交代する", "U-turn", bulkyMetagross(), false],
            [
                "ボルトチェンジで交代する",
                "Volt-Switch",
                bulkyMetagross(),
                false,
            ],
            ["クイックターンで交代する", "Flip-Turn", bulkyMetagross(), false],
            [
                "効果の無い相手へのボルトチェンジで交代しない",
                "Volt-Switch",
                garchomp,
                true,
            ],
        ])("1匹目が%sとき、交代した場合だけ2匹目にフェアリーオーラが効かないこと", (_name, moveId, defender, isFairyAuraOnField) => {
            const { attacks } = resultOf(
                { defender },
                { moveId, attacker: real("Persian", "Fairy-Aura") },
                moonblast,
            )
            expect(boundsOf(attacks[1])).toStrictEqual(
                singleBounds({
                    defender,
                    ...moonblast,
                    isFairyAuraOnField,
                }),
            )
        })

        it("2匹ともりんしょうを使うと、2匹目の威力だけが2倍になること", () => {
            const round: CombinedAttack = {
                moveId: "Round",
                attacker: real("Sylveon", "Cute-Charm"),
            }
            const { attacks } = resultOf({ defender: garchomp }, round, round)
            expect(attacks.map(boundsOf)).toStrictEqual([
                [28, 34],
                [56, 67],
            ])
        })
    })
    describe("前提", () => {
        const snorlax = real("Snorlax", "Immunity")
        const bodySlam: CombinedAttack = {
            moveId: "Body-Slam",
            attacker: snorlax,
        }
        const premisesOf = (first: CombinedAttack, target: Target) =>
            resultOf(target, first, earthquake).premises

        it("引き継がないものが無ければ空の配列を返すこと", () => {
            expect(premisesOf(earthquake, { defender: snorlax })).toStrictEqual(
                [],
            )
        })

        it.each<[string, CombinedAttack, BattlePokemon]>([
            ["確率で起きる追加効果を持つ技", bodySlam, snorlax],
            ["変化技", { moveId: "Protect", attacker: snorlax }, snorlax],
            [
                "ちからずくの攻撃側が使う変化技",
                {
                    moveId: "Protect",
                    attacker: real("Conkeldurr", "Sheer-Force"),
                },
                snorlax,
            ],
        ])("1匹目が%sなら added-effects-excluded を返すこと", (_name, first, defender) => {
            expect(premisesOf(first, { defender })).toStrictEqual([
                "added-effects-excluded",
            ])
        })

        it.each<[string, CombinedAttack, BattlePokemon]>([
            [
                "必ず能力を下げる技",
                { moveId: "Acid-Spray", attacker: snorlax },
                snorlax,
            ],
            [
                "必ず状態異常にする技",
                { moveId: "Nuzzle", attacker: snorlax },
                snorlax,
            ],
            [
                "ちからずくの攻撃側の技",
                {
                    ...bodySlam,
                    attacker: real("Conkeldurr", "Sheer-Force"),
                },
                snorlax,
            ],
            ["りんぷんの相手への技", bodySlam, real("Vivillon", "Shield-Dust")],
            ["効果の無い相手への技", bodySlam, real("Gengar", "Cursed-Body")],
        ])("1匹目が%sなら added-effects-excluded を返さないこと", (_name, first, defender) => {
            expect(premisesOf(first, { defender })).toStrictEqual([])
        })

        it.each<AbilityId>([
            "Water-Compaction",
            "Justified",
            "Thermal-Exchange",
            "Rattled",
            "Anger-Point",
            "Defiant",
            "Competitive",
            "Weak-Armor",
            "Emergency-Exit",
        ])("防御側の特性が%sなら defender-reactions-excluded を返すこと", (abilityId) => {
            expect(
                premisesOf(earthquake, {
                    defender: real("Snorlax", abilityId),
                }),
            ).toStrictEqual(["defender-reactions-excluded"])
        })

        it.each<ItemId>([
            "White-Herb",
            "Weakness-Policy",
            "Eject-Button",
        ])("防御側の持ち物が%sなら defender-reactions-excluded を返し、ぶきようなら返さないこと", (itemId) => {
            expect(
                premisesOf(earthquake, {
                    defender: real("Snorlax", "Immunity", { itemId }),
                }),
            ).toStrictEqual(["defender-reactions-excluded"])
            expect(
                premisesOf(earthquake, {
                    defender: real("Snorlax", "Klutz", { itemId }),
                }),
            ).toStrictEqual([])
        })

        it("1匹目の攻撃をみがわりがすべて受けるなら added-effects-excluded を返さないこと", () => {
            expect(
                premisesOf(bodySlam, {
                    defender: bulkyMetagross(),
                    defenderState: { substitute: true },
                }),
            ).toStrictEqual([])
        })

        it("みがわりがあっても本体に当たる音の技なら added-effects-excluded を返すこと", () => {
            expect(
                premisesOf(
                    { moveId: "Bug-Buzz", attacker: snorlax },
                    {
                        defender: bulkyMetagross(),
                        defenderState: { substitute: true },
                    },
                ),
            ).toStrictEqual(["added-effects-excluded"])
        })

        it("1匹目の攻撃をみがわりがすべて受けるなら defender-reactions-excluded を返さないこと", () => {
            expect(
                premisesOf(earthquake, {
                    defender: real("Snorlax", "Justified"),
                    defenderState: { substitute: true },
                }),
            ).toStrictEqual([])
        })

        it.each<ItemId>([
            "Sitrus-Berry",
            "Oran-Berry",
        ])("1匹目がはたきおとすで、防御側が%sを食べられるなら berry-before-item-removal を返すこと", (itemId) => {
            const defender = real("Snorlax", "Immunity", { itemId })
            expect(premisesOf(knockOff, { defender })).toStrictEqual([
                "berry-before-item-removal",
            ])
            expect(premisesOf(earthquake, { defender })).toStrictEqual([])
        })

        it.each<[string, CombinedAttack, BattlePokemon]>([
            [
                "きんちょうかんの攻撃側",
                { ...knockOff, attacker: real("Weavile", "Unnerve") },
                real("Snorlax", "Immunity", { itemId: "Sitrus-Berry" }),
            ],
            [
                "ねんちゃくの相手",
                knockOff,
                real("Snorlax", "Sticky-Hold", { itemId: "Sitrus-Berry" }),
            ],
            [
                "回復のきのみでない持ち物の相手",
                knockOff,
                real("Snorlax", "Immunity", { itemId: "Leftovers" }),
            ],
        ])("%sでは berry-before-item-removal を返さないこと", (_name, first, defender) => {
            expect(premisesOf(first, { defender })).toStrictEqual([])
        })

        it.each<MoveId>([
            "Feint",
            "Phantom-Force",
        ])("まもる相手への1匹目が%sなら protection-remains を返すこと", (moveId) => {
            const defender = bulkyMetagross()
            const first = { moveId, attacker: snorlax }
            expect(
                premisesOf(first, {
                    defender,
                    defenderState: { protected: true },
                }),
            ).toStrictEqual(["protection-remains"])
            expect(premisesOf(first, { defender })).toStrictEqual([])
        })

        it("まもるを解かないみらいよちでは protection-remains を返さないこと", () => {
            expect(
                premisesOf(
                    { moveId: "Future-Sight", attacker: snorlax },
                    {
                        defender: garchomp,
                        defenderState: { protected: true },
                    },
                ),
            ).toStrictEqual([])
        })

        it("当てはまる前提をすべて返すこと", () => {
            expect(
                premisesOf(bodySlam, { defender: real("Snorlax", "Rattled") }),
            ).toStrictEqual([
                "added-effects-excluded",
                "defender-reactions-excluded",
            ])
        })
    })
})

import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type { CalculateDamageInput } from "@/domain/damage"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
import { type PokemonReal, pokemon, type StatsValues } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import { calculateTurnOrder } from "@/domain/turn-order"

interface buildOptions {
    sp?: StatsValues
    abilityId?: AbilityId
    itemId?: ItemId
}

const csPikachu = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Pikachu",
        sp: options?.sp ?? { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId: options?.abilityId ?? "Speed-Boost",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdHippowdon = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Hippowdon",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Sand-Stream",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdCorviknight = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Corviknight",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Pressure",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const first = (input: CalculateDamageInput, defenderMoveId: MoveId) =>
    calculateTurnOrder(input, defenderMoveId)
        .attackerMovingBeforeDefenderProbability

describe("calculateTurnOrder: 素早さと優先度", () => {
    it("素早さの高い攻撃側が先に動くこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon(),
                },
                "Zen-Headbutt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 67,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("素早さの低い攻撃側は後に動くこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 67,
            defenderSpeed: 156,
            attackerMovingBeforeDefenderProbability: 0,
        })
    })

    it("素早さが1だけ高くても先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: csPikachu({
                        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 31 },
                    }),
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it("同速なら1/2で先に動くこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 156,
            attackerMovingBeforeDefenderProbability: 1 / 2,
        })
    })

    it("優先度の高い技は遅くても先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Quick-Attack",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it("防御側の技の優先度が高ければ速くても後に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon(),
                },
                "Quick-Attack",
            ),
        ).toBe(0)
    })

    it("優先度がマイナスの技は速くても後に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Trick-Room",
                    attacker: csPikachu(),
                    defender: hdHippowdon(),
                },
                "Zen-Headbutt",
            ),
        ).toBe(0)
    })

    it("優先度が同じなら素早さで決まること", () => {
        expect(
            first(
                {
                    moveId: "Quick-Attack",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                },
                "Quick-Attack",
            ),
        ).toBe(0)
    })
})

describe("calculateTurnOrder: 優先度の値", () => {
    it("両側の技の優先度を返すこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Quick-Attack",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                },
                "Trick-Room",
            ),
        ).toMatchObject({ attackerPriority: 1, defenderPriority: -7 })
    })

    it("条件を満たした条件付きの優先度を足して返すこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                    terrainId: "Grassy-Terrain",
                },
                "Thunderbolt",
            ),
        ).toMatchObject({ attackerPriority: 1, defenderPriority: 0 })
    })

    it("とくせいの加算を足して返すこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: hdHippowdon(),
                    defender: csPikachu({ abilityId: "Prankster" }),
                },
                "Thunder-Wave",
            ),
        ).toMatchObject({ attackerPriority: 0, defenderPriority: 1 })
    })
})

describe("calculateTurnOrder: トリックルーム・おいかぜ・まひ", () => {
    it("トリックルームでは遅い側が先に動き素早さの値は変わらないこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                    isTrickRoom: true,
                },
                "Thunderbolt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 67,
            defenderSpeed: 156,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("トリックルームでも優先度の高い技が先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Quick-Attack",
                    attacker: csPikachu(),
                    defender: hdHippowdon(),
                    isTrickRoom: true,
                },
                "Zen-Headbutt",
            ),
        ).toBe(1)
    })

    it("トリックルームでも同速は1/2であること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: csPikachu(),
                    isTrickRoom: true,
                },
                "Thunderbolt",
            ),
        ).toBe(1 / 2)
    })

    it("トリックルームではおいかぜで速くなった側が後に動くこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon(),
                    defender: hdCorviknight(),
                    isTrickRoom: true,
                    isAttackerTailwind: true,
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 134,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 0,
        })
    })

    it("攻撃側のおいかぜは攻撃側の素早さを2倍にすること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon(),
                    defender: hdCorviknight(),
                    isAttackerTailwind: true,
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 134,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("防御側のおいかぜは防御側の素早さだけを2倍にすること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdCorviknight(),
                    isDefenderTailwind: true,
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 174,
            attackerMovingBeforeDefenderProbability: 0,
        })
    })

    it("両側のおいかぜはどちらの素早さも2倍にすること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdCorviknight(),
                    isAttackerTailwind: true,
                    isDefenderTailwind: true,
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 312,
            defenderSpeed: 174,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("おいかぜとこだわりスカーフの倍率を掛け合わせてから丸めた素早さで比べること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ itemId: "Choice-Scarf" }),
                    defender: csPikachu(),
                    isAttackerTailwind: true,
                },
                "Thunderbolt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 201,
            defenderSpeed: 156,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("おいかぜはランク補正で切り捨てた素早さに掛けること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: { ...hdHippowdon(), ranks: { s: -1 } },
                    defender: hdCorviknight(),
                    isAttackerTailwind: true,
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 88,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("まひした攻撃側は素早さが半分になり後に動くこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: { ...csPikachu(), status: "paralysis" },
                    defender: hdCorviknight(),
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 78,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 0,
        })
    })

    it("はやあしはまひでも素早さが半分にならないこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: {
                        ...csPikachu({ abilityId: "Quick-Feet" }),
                        status: "paralysis",
                    },
                    defender: hdCorviknight(),
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 234,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })
})

describe("calculateTurnOrder: 素早さの解決", () => {
    it("行動順の素早さにはメガソーラーの晴れを使わないこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: csPikachu({ abilityId: "Mega-Sol" }),
                    defender: hdHippowdon({ abilityId: "Chlorophyll" }),
                },
                "Zen-Headbutt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 67,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("ノーてんきで消えた天候では素早さが変わらないこと", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ abilityId: "Swift-Swim" }),
                    defender: hdCorviknight({ abilityId: "Cloud-Nine" }),
                    weatherId: "Rain",
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 67,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 0,
        })
    })

    it("フィールドで発動したシードで道具が無くなったかるわざの素早さで比べること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({
                        abilityId: "Unburden",
                        itemId: "Grassy-Seed",
                    }),
                    defender: hdCorviknight(),
                    terrainId: "Grassy-Terrain",
                },
                "Brave-Bird",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 134,
            defenderSpeed: 87,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("防御側の天候で素早さが変わるとくせいも数えること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon({ abilityId: "Swift-Swim" }),
                    weatherId: "Rain",
                },
                "Zen-Headbutt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 134,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("防御側の天候の素早さの補正も天候の打ち消しで消えること", () => {
        expect(
            calculateTurnOrder(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon({ abilityId: "Swift-Swim" }),
                    weatherId: "Rain",
                    isWeatherNegated: true,
                },
                "Zen-Headbutt",
            ),
        ).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 156,
            defenderSpeed: 67,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })
})

describe("calculateTurnOrder: 入力の検証", () => {
    const thunderboltInput: CalculateDamageInput = {
        moveId: "Thunderbolt",
        attacker: csPikachu(),
        defender: hdHippowdon(),
    }

    it.each([
        "Unknown",
        "constructor",
    ] as const)("未登録の防御側の技%sは例外になること", (id) => {
        expect(() =>
            calculateTurnOrder(thunderboltInput, uncheckedId(id)),
        ).toThrow(`Invalid defenderMoveId: ${id}`)
    })

    it("計算の入力の誤りはほかの計算と同じ例外になること", () => {
        expect(() =>
            calculateTurnOrder(
                {
                    ...thunderboltInput,
                    attacker: { ...csPikachu(), ranks: { s: 7 } },
                },
                "Zen-Headbutt",
            ),
        ).toThrow("Invalid attackerRanks.s: 7")
    })

    it("防御側のポケモンの誤りは防御側の名前で例外になること", () => {
        expect(() =>
            calculateTurnOrder(
                {
                    ...thunderboltInput,
                    defender: { ...hdHippowdon(), ranks: { s: -7 } },
                },
                "Zen-Headbutt",
            ),
        ).toThrow("Invalid defenderRanks.s: -7")
    })

    it("計算の入力は防御側の技より先に見ること", () => {
        expect(() =>
            calculateTurnOrder(
                {
                    ...thunderboltInput,
                    attacker: { ...csPikachu(), ranks: { s: 7 } },
                },
                uncheckedId("Unknown"),
            ),
        ).toThrow("Invalid attackerRanks.s: 7")
    })

    it("行動順に効かない入力の誤りも例外になること", () => {
        expect(() =>
            calculateTurnOrder(
                { ...thunderboltInput, consecutiveUses: 0 },
                "Zen-Headbutt",
            ),
        ).toThrow("Invalid consecutiveUses: 0")
    })

    it("交代・まもる・こらえるの入力があっても行動順の結果を変えないこと", () => {
        expect(
            calculateTurnOrder(
                {
                    ...thunderboltInput,
                    isDefenderSwitchedIn: true,
                    defenderState: {
                        protected: true,
                        endured: true,
                        substitute: true,
                        substituteHp: 10,
                    },
                },
                "Zen-Headbutt",
            ),
        ).toStrictEqual(calculateTurnOrder(thunderboltInput, "Zen-Headbutt"))
    })

    it("ダブルの入力（battleFormat）を渡しても行動順の結果を変えないこと", () => {
        expect(
            calculateTurnOrder(
                { ...thunderboltInput, battleFormat: "doubles" },
                "Zen-Headbutt",
            ),
        ).toStrictEqual(calculateTurnOrder(thunderboltInput, "Zen-Headbutt"))
    })
})

describe("calculateTurnOrder: グラススライダー", () => {
    it("グラスフィールドで地面にいればグラススライダーの優先度が1上がること", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                    terrainId: "Grassy-Terrain",
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it("グラスフィールドが無ければグラススライダーの優先度は上がらないこと", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("ほかのフィールドではグラススライダーの優先度は上がらないこと", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdHippowdon(),
                    defender: csPikachu(),
                    terrainId: "Electric-Terrain",
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("地面にいなければグラススライダーの優先度は上がらないこと", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdCorviknight(),
                    defender: csPikachu(),
                    terrainId: "Grassy-Terrain",
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("じゅうりょくで地面にいればグラススライダーの優先度が上がること", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdCorviknight(),
                    defender: csPikachu(),
                    terrainId: "Grassy-Terrain",
                    isGravity: true,
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it("防御側のグラススライダーも数えること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon(),
                    terrainId: "Grassy-Terrain",
                },
                "Grassy-Glide",
            ),
        ).toBe(0)
    })

    it("リベロの攻撃側のグラススライダーは技を出す前のタイプで地面にいるかを見ること", () => {
        expect(
            first(
                {
                    moveId: "Grassy-Glide",
                    attacker: hdCorviknight({ abilityId: "Libero" }),
                    defender: csPikachu(),
                    terrainId: "Grassy-Terrain",
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("へんげんじざいの防御側のグラススライダーも技を出す前のタイプで地面にいるかを見ること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdCorviknight({ abilityId: "Protean" }),
                    terrainId: "Grassy-Terrain",
                },
                "Grassy-Glide",
            ),
        ).toBe(1)
    })

    it("じゅうりょくで地面にいる防御側のグラススライダーも優先度が上がること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdCorviknight(),
                    terrainId: "Grassy-Terrain",
                    isGravity: true,
                },
                "Grassy-Glide",
            ),
        ).toBe(0)
    })
})

describe("calculateTurnOrder: いたずらごころ・はやてのつばさ", () => {
    it("いたずらごころは変化技の優先度を1上げること", () => {
        expect(
            first(
                {
                    moveId: "Thunder-Wave",
                    attacker: hdHippowdon({ abilityId: "Prankster" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it.each([
        "Zen-Headbutt",
        "Thunderbolt",
    ] as const)("いたずらごころは攻撃技%sの優先度を上げないこと", (moveId) => {
        expect(
            first(
                {
                    moveId,
                    attacker: hdHippowdon({ abilityId: "Prankster" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("いたずらごころは技の優先度に1を足すこと", () => {
        expect(
            first(
                {
                    moveId: "Baby-Doll-Eyes",
                    attacker: hdHippowdon({ abilityId: "Prankster" }),
                    defender: csPikachu(),
                },
                "Quick-Attack",
            ),
        ).toBe(1)
    })

    it("防御側のいたずらごころも数えること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon({ abilityId: "Prankster" }),
                },
                "Thunder-Wave",
            ),
        ).toBe(0)
    })

    it("かたやぶりの攻撃側でも防御側のいたずらごころは消えないこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ abilityId: "Mold-Breaker" }),
                    defender: hdHippowdon({ abilityId: "Prankster" }),
                },
                "Thunder-Wave",
            ),
        ).toBe(0)
    })

    it.each([
        "Brave-Bird",
        "Tailwind",
    ] as const)("はやてのつばさはHPが満タンなら%sの優先度を1上げること", (moveId) => {
        expect(
            first(
                {
                    moveId,
                    attacker: hdHippowdon({ abilityId: "Gale-Wings" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(1)
    })

    it("はやてのつばさはHPが満タンでなければ優先度を上げないこと", () => {
        expect(
            first(
                {
                    moveId: "Brave-Bird",
                    attacker: {
                        ...hdHippowdon({ abilityId: "Gale-Wings" }),
                        currentHp: 214,
                    },
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("はやてのつばさはひこう技でなければ優先度を上げないこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ abilityId: "Gale-Wings" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })
})

describe("calculateTurnOrder: せんせいのツメ・クイックドロウ・あとだし", () => {
    it("遅い攻撃側のせんせいのツメは同じ優先度で1/5で先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ itemId: "Quick-Claw" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(1 / 5)
    })

    it("防御側のせんせいのツメも数えること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu(),
                    defender: hdHippowdon({ itemId: "Quick-Claw" }),
                },
                "Zen-Headbutt",
            ),
        ).toBe(4 / 5)
    })

    it("せんせいのツメは変化技でも発動すること", () => {
        expect(
            first(
                {
                    moveId: "Swords-Dance",
                    attacker: hdHippowdon({ itemId: "Quick-Claw" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(1 / 5)
    })

    it("せんせいのツメは優先度の違う技との順番を変えないこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ itemId: "Quick-Claw" }),
                    defender: csPikachu(),
                },
                "Quick-Attack",
            ),
        ).toBe(0)
    })

    it("ぶきようではせんせいのツメが発動しないこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({
                        abilityId: "Klutz",
                        itemId: "Quick-Claw",
                    }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("クイックドロウは攻撃技で3/10で先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ abilityId: "Quick-Draw" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(3 / 10)
    })

    it("クイックドロウは変化技では発動しないこと", () => {
        expect(
            first(
                {
                    moveId: "Swords-Dance",
                    attacker: hdHippowdon({ abilityId: "Quick-Draw" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("クイックドロウとせんせいのツメはどちらかが発動すれば先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({
                        abilityId: "Quick-Draw",
                        itemId: "Quick-Claw",
                    }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(11 / 25)
    })

    it("両方でせんせいのツメが発動すれば素早さ順になること", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ itemId: "Quick-Claw" }),
                    defender: csPikachu({ itemId: "Quick-Claw" }),
                },
                "Thunderbolt",
            ),
        ).toBe(4 / 25)
    })

    it("せんせいのツメが発動しなければ同速の1/2が確率に加わること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ itemId: "Quick-Claw" }),
                    defender: csPikachu(),
                },
                "Thunderbolt",
            ),
        ).toBe(3 / 5)
    })

    it("トリックルームでもせんせいのツメが発動すれば先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ itemId: "Quick-Claw" }),
                    defender: hdHippowdon(),
                    isTrickRoom: true,
                },
                "Zen-Headbutt",
            ),
        ).toBe(1 / 5)
    })

    it("トリックルームで両方のせんせいのツメが発動すれば遅い側が先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ itemId: "Quick-Claw" }),
                    defender: hdHippowdon({ itemId: "Quick-Claw" }),
                    isTrickRoom: true,
                },
                "Zen-Headbutt",
            ),
        ).toBe(4 / 25)
    })

    it("あとだしは速くても同じ優先度の中で最後に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ abilityId: "Stall" }),
                    defender: hdHippowdon(),
                },
                "Zen-Headbutt",
            ),
        ).toBe(0)
    })

    it("あとだしは優先度の違う技との順番を変えないこと", () => {
        expect(
            first(
                {
                    moveId: "Quick-Attack",
                    attacker: csPikachu({ abilityId: "Stall" }),
                    defender: hdHippowdon(),
                },
                "Zen-Headbutt",
            ),
        ).toBe(1)
    })

    it("あとだし同士は素早さ順であること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ abilityId: "Stall" }),
                    defender: hdHippowdon({ abilityId: "Stall" }),
                },
                "Zen-Headbutt",
            ),
        ).toBe(1)
    })

    it("トリックルームではあとだし同士の素早さ順が逆になること", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({ abilityId: "Stall" }),
                    defender: hdHippowdon({ abilityId: "Stall" }),
                    isTrickRoom: true,
                },
                "Zen-Headbutt",
            ),
        ).toBe(0)
    })

    it("トリックルームでもあとだしは最後に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon({ abilityId: "Stall" }),
                    defender: csPikachu(),
                    isTrickRoom: true,
                },
                "Thunderbolt",
            ),
        ).toBe(0)
    })

    it("あとだしでもせんせいのツメが発動すれば先に動くこと", () => {
        expect(
            first(
                {
                    moveId: "Thunderbolt",
                    attacker: csPikachu({
                        abilityId: "Stall",
                        itemId: "Quick-Claw",
                    }),
                    defender: hdHippowdon(),
                },
                "Zen-Headbutt",
            ),
        ).toBe(1 / 5)
    })

    it("防御側のあとだしとせんせいのツメも数えること", () => {
        expect(
            first(
                {
                    moveId: "Zen-Headbutt",
                    attacker: hdHippowdon(),
                    defender: csPikachu({
                        abilityId: "Stall",
                        itemId: "Quick-Claw",
                    }),
                },
                "Thunderbolt",
            ),
        ).toBe(4 / 5)
    })
})

describe("calculateTurnOrder: 防がれる先制技", () => {
    const AQUA_JET_PRIORITY = 1
    const SUCKER_PUNCH_PRIORITY = 1

    it("テイルアーマーの相手への先制技も優先度と先に動く確率が変わらないこと", () => {
        const turnOrderAgainst = (abilityId: AbilityId) =>
            calculateTurnOrder(
                {
                    moveId: "Aqua-Jet",
                    attacker: hdHippowdon(),
                    defender: csPikachu({ abilityId }),
                },
                "Thunderbolt",
            )
        const actual = turnOrderAgainst("Armor-Tail")

        expect(actual.attackerPriority).toBe(AQUA_JET_PRIORITY)
        expect(actual).toStrictEqual(turnOrderAgainst("Static"))
    })

    it("サイコフィールドで接地した相手への先制技も優先度と先に動く確率が変わらないこと", () => {
        const input: CalculateDamageInput = {
            moveId: "Sucker-Punch",
            attacker: hdHippowdon(),
            defender: csPikachu(),
        }
        const actual = calculateTurnOrder(
            { ...input, terrainId: "Psychic-Terrain" },
            "Thunderbolt",
        )

        expect(actual.attackerPriority).toBe(SUCKER_PUNCH_PRIORITY)
        expect(actual).toStrictEqual(calculateTurnOrder(input, "Thunderbolt"))
    })
})

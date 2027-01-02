import { describe, expect, it } from "vitest"
import abilitiesJson from "@/data/abilities.json"
import {
    type AbilityId,
    applyTerrainTypesByAbility,
    applyWeightHgByAbility,
    blocksCriticalByAbility,
    blocksExplosiveMovesByAbility,
    blocksIndirectDamageByAbility,
    blocksPriorityMovesByAbility,
    burnsAttackerOnBodyHitByAbility,
    changesDefenseRankOnlyOnBodyHitByAbility,
    changesToMoveTypeAfterUseByAbility,
    curesStatusAtEndOfTurnByAbility,
    doublesBerryEffectByAbility,
    forcesMaxHitsByAbility,
    getAbility,
    getAllyPowerModifier,
    getAlternateFormIdByAbility,
    getAttackerAttackFloorModifier,
    getAttackerAttackModifier,
    getAttackerCriticalStage,
    getAttackerFirstInPriorityChance,
    getAttackerMoveTypeChange,
    getAttackerPowerModifier,
    getAttackerPriorityBonus,
    getAttackerSpeedRankChangeOnContactByAbility,
    getAttackerStabValue,
    getAttackerTypes,
    getAttackerWeatherOverride,
    getAttackRankChangeOnLoweredByAbility,
    getBerryHpRecoveryByAbility,
    getContactAbilityChangeByAbility,
    getContactHpChangeByAbility,
    getDefenderAttackModifier,
    getDefenderDamageModifier,
    getDefenderDefenseModifier,
    getDefenderPowerModifier,
    getDefenderSurvival,
    getDefenseRankChangeOnHitByAbility,
    getFieldPowerModifier,
    getOpponentAttackRankChangeOnGainByAbility,
    getSniperCriticalDamageModifier,
    getSpeedModifierByAbility,
    getStatusHpChangeByAbility,
    getTerrainAfterBodyHitByAbility,
    getWeatherAfterBodyHitByAbility,
    getWeatherFormIdByAbility,
    getWeatherHpChangeByAbility,
    guaranteesCriticalByAbility,
    ignoresAbilitiesByAbility,
    ignoresBurnByAbility,
    ignoresOpponentRanksByAbility,
    ignoresParalysisByAbility,
    ignoresSandstormByAbility,
    ignoresScreensByAbility,
    ignoresSubstituteByAbility,
    invertsRankChangesByAbility,
    isImmuneByAbility,
    isUngroundedByAbility,
    movesLastInPriorityByAbility,
    negatesDefenderBerries,
    negatesItemByAbility,
    negatesOpponentBerriesByAbility,
    negatesWeatherByAbility,
    piercesProtectByAbility,
    preventsRankLoweringByAbility,
    preventsStatusByAbility,
    removesAddedEffectsByAbility,
    removesContactByAbility,
    type StatusPreventionInput,
    survivesAtFullHpByAbility,
} from "@/domain/ability"
import { resolveCombatContext } from "@/domain/combat-context"
import { FIRST_HIT_INDEX } from "@/domain/foundation"
import type { Gender } from "@/domain/gender"
import {
    getMoves,
    type InflictedStatus,
    type Move,
    type MoveCategory,
    type MoveId,
} from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import type { StatusCondition } from "@/domain/status-condition"
import { uncheckedId } from "@/domain/test-helper"
import type { TypeId } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

const main = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal
const ctx = resolveCombatContext({
    moveId: "Lumina-Crash",
    attacker: main,
    defender: main,
})

const getMovePowerModifier = (
    abilityId: AbilityId | undefined,
    context: ReturnType<typeof resolveCombatContext>,
) => getAttackerPowerModifier(abilityId, context, { power: context.move.power })

const build = (pokemonId: PokemonId, abilityId: AbilityId): PokemonReal =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Serious",
        abilityId,
    }) as PokemonReal

const scrappyEspathra = build("Espathra", "Scrappy")

const effectivenessOf = (
    moveId: MoveId,
    attacker: PokemonReal,
    defender: PokemonReal,
) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({
            moveId,
            attacker,
            defender,
        }),
    )

describe("getAbility", () => {
    it("登録されているとくせいが取得できること", () => {
        expect(getAbility("Speed-Boost")).toStrictEqual({
            name: { ja: "かそく", en: "Speed Boost" },
        })
    })

    it("存在しないとくせいはundefinedを返すこと", () => {
        expect(getAbility(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のとくせいはundefinedを返すこと", () => {
        expect(getAbility(uncheckedId("constructor"))).toBe(undefined)
    })
})

describe("ability modifiers", () => {
    it("abilityIdがundefinedのときは1.0を返すこと", () => {
        expect(getAttackerPowerModifier(undefined, ctx, { power: 80 })).toBe(
            1.0,
        )
        expect(getAttackerAttackModifier(undefined, ctx)).toBe(1.0)
        expect(getAttackerAttackFloorModifier(undefined, ctx)).toBe(1.0)
        expect(getDefenderPowerModifier(undefined, ctx, { power: 80 })).toBe(
            1.0,
        )
        expect(getDefenderAttackModifier(undefined, ctx)).toBe(1.0)
        expect(getDefenderDefenseModifier(undefined, ctx)).toBe(1.0)
    })

    it("プロトタイプ由来のabilityIdも1.0を返すこと", () => {
        expect(
            getAttackerPowerModifier(uncheckedId("constructor"), ctx, {
                power: 80,
            }),
        ).toBe(1.0)
    })

    it("該当ステップのフックを持たないとくせいは1.0を返すこと", () => {
        expect(
            getAttackerPowerModifier("Speed-Boost", ctx, { power: 80 }),
        ).toBe(1.0)
        expect(getAttackerAttackModifier("Speed-Boost", ctx)).toBe(1.0)
        expect(getAttackerAttackFloorModifier("Speed-Boost", ctx)).toBe(1.0)
        expect(
            getDefenderPowerModifier("Speed-Boost", ctx, { power: 80 }),
        ).toBe(1.0)
        expect(getDefenderAttackModifier("Speed-Boost", ctx)).toBe(1.0)
        expect(getDefenderDefenseModifier("Speed-Boost", ctx)).toBe(1.0)
    })

    it("未登録のabilityIdは1.0を返すこと", () => {
        expect(
            getAttackerPowerModifier(uncheckedId("Unknown"), ctx, {
                power: 80,
            }),
        ).toBe(1.0)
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

describe("getDefenderPowerModifier", () => {
    it("かんそうはだはほのお技の威力を1.25倍にすること", () => {
        expect(
            getDefenderPowerModifier(
                "Dry-Skin",
                resolveCombatContext({
                    moveId: "Flamethrower",
                    attacker: main,
                    defender: build("Corviknight", "Dry-Skin"),
                }),
                { power: 90 },
            ),
        ).toBe(1.25)
    })

    it("かんそうはだはほのお以外の技の威力を変えないこと", () => {
        expect(
            getDefenderPowerModifier(
                "Dry-Skin",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: main,
                    defender: build("Corviknight", "Dry-Skin"),
                }),
                { power: 120 },
            ),
        ).toBe(1.0)
    })
})

describe("isImmuneByAbility", () => {
    const ctxOf = (moveId: MoveId) =>
        resolveCombatContext({ moveId, attacker: main, defender: main })

    it("無効化フックを持たないとくせいは false を返すこと", () => {
        expect(isImmuneByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("abilityIdがundefinedのときは false を返すこと", () => {
        expect(isImmuneByAbility(undefined, ctx)).toBe(false)
    })

    it("未登録のabilityIdは false を返すこと", () => {
        expect(isImmuneByAbility(uncheckedId("Unknown"), ctx)).toBe(false)
    })

    it("defenderフックはあるが無効化フックを持たないとくせいは false を返すこと", () => {
        expect(isImmuneByAbility("Solid-Rock", ctx)).toBe(false)
    })

    it("よびみずはみず技に対して true を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Storm-Drain",
                resolveCombatContext({
                    moveId: "Surf",
                    attacker: main,
                    defender: build("Tatsugiri-Curly-Form", "Storm-Drain"),
                }),
            ),
        ).toBe(true)
    })

    it("よびみずはみず以外の技に対して false を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Storm-Drain",
                resolveCombatContext({
                    moveId: "Thunderbolt",
                    attacker: main,
                    defender: build("Tatsugiri-Curly-Form", "Storm-Drain"),
                }),
            ),
        ).toBe(false)
    })

    it("どしょくはじめん技に対して true を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Earth-Eater",
                resolveCombatContext({
                    moveId: "Earthquake",
                    attacker: main,
                    defender: build("Metagross", "Earth-Eater"),
                }),
            ),
        ).toBe(true)
    })

    it("どしょくはじめん以外の技に対して false を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Earth-Eater",
                resolveCombatContext({
                    moveId: "Body-Slam",
                    attacker: main,
                    defender: build("Metagross", "Earth-Eater"),
                }),
            ),
        ).toBe(false)
    })

    it("でんきエンジンはでんき技に対して true を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Motor-Drive",
                resolveCombatContext({
                    moveId: "Thunderbolt",
                    attacker: main,
                    defender: build("Metagross", "Motor-Drive"),
                }),
            ),
        ).toBe(true)
    })

    it("でんきエンジンはでんき以外の技に対して false を返すこと", () => {
        expect(
            isImmuneByAbility(
                "Motor-Drive",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: build("Metagross", "Motor-Drive"),
                }),
            ),
        ).toBe(false)
    })

    it("がんじょうは一撃必殺技を無効にすること", () => {
        expect(isImmuneByAbility("Sturdy", ctxOf("Fissure"))).toBe(true)
    })

    it("がんじょうは一撃必殺でない固定ダメージ技を無効にしないこと", () => {
        expect(isImmuneByAbility("Sturdy", ctxOf("Seismic-Toss"))).toBe(false)
    })

    it("がんじょうはふつうの攻撃技を無効にしないこと", () => {
        expect(isImmuneByAbility("Sturdy", ctxOf("Zen-Headbutt"))).toBe(false)
    })
})

describe("getFinalTypeEffectiveness: とくせいによる無効化", () => {
    it("ふゆうはじめん技を無効にすること", () => {
        expect(
            effectivenessOf("Earthquake", main, build("Rhyperior", "Levitate")),
        ).toBe(0)
    })

    it("ふゆうはじめん以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Rhyperior", "Levitate"),
            ),
        ).toBe(1.0)
    })

    it("ちくでんはでんき技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Thunderbolt",
                main,
                build("Corviknight", "Volt-Absorb"),
            ),
        ).toBe(0)
    })

    it("ちくでんはでんき以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Corviknight", "Volt-Absorb"),
            ),
        ).toBe(0.5)
    })

    it("ひらいしんはでんき技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Thunderbolt",
                main,
                build("Corviknight", "Lightning-Rod"),
            ),
        ).toBe(0)
    })

    it("ひらいしんはでんき以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Corviknight", "Lightning-Rod"),
            ),
        ).toBe(0.5)
    })

    it("ちょすいはみず技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Wave-Crash",
                main,
                build("Rhyperior", "Water-Absorb"),
            ),
        ).toBe(0)
    })

    it("ちょすいはみず以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Rhyperior", "Water-Absorb"),
            ),
        ).toBe(1.0)
    })

    it("もらいびはほのお技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Flamethrower",
                main,
                build("Corviknight", "Flash-Fire"),
            ),
        ).toBe(0)
    })

    it("もらいびはほのお以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Corviknight", "Flash-Fire"),
            ),
        ).toBe(0.5)
    })

    it("そうしょくはくさ技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Energy-Ball",
                main,
                build("Rhyperior", "Sap-Sipper"),
            ),
        ).toBe(0)
    })

    it("そうしょくはくさ以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Rhyperior", "Sap-Sipper"),
            ),
        ).toBe(1.0)
    })

    it("かんそうはだはみず技を無効にすること", () => {
        expect(
            effectivenessOf("Wave-Crash", main, build("Rhyperior", "Dry-Skin")),
        ).toBe(0)
    })

    it("かんそうはだはほのお技を無効にはしないこと", () => {
        expect(
            effectivenessOf(
                "Flamethrower",
                main,
                build("Rhyperior", "Dry-Skin"),
            ),
        ).toBe(0.5)
    })

    it("ぼうおんは音の技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Hyper-Voice",
                main,
                build("Espathra", "Soundproof"),
            ),
        ).toBe(0)
    })

    it("ぼうおんは音でない技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Espathra", "Soundproof"),
            ),
        ).toBe(0.5)
    })

    it("ぼうおんは弾の技を無効にしないこと", () => {
        expect(
            effectivenessOf(
                "Shadow-Ball",
                main,
                build("Espathra", "Soundproof"),
            ),
        ).toBe(2.0)
    })

    it("ぼうだんは弾の技を無効にすること", () => {
        expect(
            effectivenessOf(
                "Shadow-Ball",
                main,
                build("Metagross", "Bulletproof"),
            ),
        ).toBe(0)
    })

    it("ぼうだんは弾でない技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Lumina-Crash",
                main,
                build("Metagross", "Bulletproof"),
            ),
        ).toBe(0.25)
    })

    it("ぼうだんは音の技を無効にしないこと", () => {
        expect(
            effectivenessOf(
                "Hyper-Voice",
                main,
                build("Metagross", "Bulletproof"),
            ),
        ).toBe(0.5)
    })
})

describe("getFinalTypeEffectiveness: きもったま", () => {
    const basculegion = build("Basculegion", "Swift-Swim")

    it("ノーマル技のゴーストへの無効を等倍にすること", () => {
        expect(
            effectivenessOf("Hyper-Voice", scrappyEspathra, basculegion),
        ).toBe(1.0)
    })

    it("きもったまでなければゴーストには無効のままであること", () => {
        expect(effectivenessOf("Hyper-Voice", main, basculegion)).toBe(0)
    })

    it("かくとう技のゴーストへの無効も等倍にすること", () => {
        expect(
            effectivenessOf("Seismic-Toss", scrappyEspathra, basculegion),
        ).toBe(1.0)
    })

    it("ゴースト以外のタイプの耐性は残ること", () => {
        expect(
            effectivenessOf("Hyper-Voice", scrappyEspathra, {
                ...basculegion,
                types: ["Ghost", "Steel"],
            }),
        ).toBe(0.5)
    })

    it("ノーマル・かくとう以外の技の無効には効かないこと", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                scrappyEspathra,
                build("Corviknight", "Pressure"),
            ),
        ).toBe(0)
    })

    it("とくせいによる無効は貫通しないこと", () => {
        expect(
            effectivenessOf(
                "Hyper-Voice",
                scrappyEspathra,
                build("Basculegion", "Soundproof"),
            ),
        ).toBe(0)
    })
})

describe("getFinalTypeEffectiveness: 技固有のタイプ相性", () => {
    it("フリーズドライはみずタイプに抜群であること", () => {
        expect(
            effectivenessOf(
                "Freeze-Dry",
                main,
                build("Basculegion", "Swift-Swim"),
            ),
        ).toBe(2.0)
    })

    it("フリーズドライはみず・じめんの複合に4倍であること", () => {
        expect(
            effectivenessOf("Freeze-Dry", main, {
                ...build("Hippowdon", "Sand-Stream"),
                types: ["Water", "Ground"],
            }),
        ).toBe(4.0)
    })

    it("フリーズドライの上書きはみず以外のタイプに影響しないこと", () => {
        expect(
            effectivenessOf("Freeze-Dry", main, build("Scizor", "Technician")),
        ).toBe(0.5)
    })

    it("フリーズドライはちょすいに無効化されないこと", () => {
        expect(
            effectivenessOf(
                "Freeze-Dry",
                main,
                build("Basculegion", "Water-Absorb"),
            ),
        ).toBe(2.0)
    })

    it("フライングプレスはかくとうとひこうの相性を掛け合わせること", () => {
        expect(
            effectivenessOf(
                "Flying-Press",
                main,
                build("Tyranitar", "Sand-Stream"),
            ),
        ).toBe(2.0)
    })

    it("フライングプレスはくさ・かくとうに4倍であること", () => {
        expect(
            effectivenessOf("Flying-Press", main, {
                ...build("Hippowdon", "Sand-Stream"),
                types: ["Grass", "Fighting"],
            }),
        ).toBe(4.0)
    })

    it("フライングプレスはゴーストに無効であること", () => {
        expect(
            effectivenessOf(
                "Flying-Press",
                main,
                build("Basculegion", "Swift-Swim"),
            ),
        ).toBe(0)
    })
})

describe("getDefenderDamageModifier", () => {
    it("ハードロックは書き換え後の相性が抜群のとき0.75倍であること", () => {
        const tyranitar = build("Tyranitar", "Solid-Rock")
        expect(
            getDefenderDamageModifier(
                "Solid-Rock",
                resolveCombatContext({
                    moveId: "Flying-Press",
                    attacker: main,
                    defender: tyranitar,
                }),
                2,
                FIRST_HIT_INDEX,
            ),
        ).toBe(0.75)
    })

    it("ハードロックは技固有の相性で抜群になった場合も0.75倍であること", () => {
        const basculegion = build("Basculegion", "Solid-Rock")
        expect(
            getDefenderDamageModifier(
                "Solid-Rock",
                resolveCombatContext({
                    moveId: "Freeze-Dry",
                    attacker: main,
                    defender: basculegion,
                }),
                2,
                FIRST_HIT_INDEX,
            ),
        ).toBe(0.75)
    })

    it("ハードロックは抜群でないとき1.0倍であること", () => {
        const rhyperior = build("Rhyperior", "Solid-Rock")
        expect(
            getDefenderDamageModifier(
                "Solid-Rock",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: rhyperior,
                }),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderSurvival", () => {
    const survivalCtx = (currentHp?: number, disguiseBroken?: boolean) =>
        resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: main,
            defender: {
                ...main,
                ...(currentHp !== undefined && { currentHp }),
            },
            ...(disguiseBroken === true && { defenderDisguiseBroken: true }),
        })

    it("がんじょうは本体が最初に受ける発の生存効果を持たないこと", () => {
        expect(getDefenderSurvival("Sturdy", survivalCtx())).toBe(undefined)
    })

    it("ばけのかわは1発目のダメージを0にして最大HPの1/8を消費すること", () => {
        expect(getDefenderSurvival("Disguise", survivalCtx())).toStrictEqual({
            damageCap: 0,
            hpCost: 25,
        })
    })

    it("ばけのかわは皮が剥がれていれば効かないこと", () => {
        expect(
            getDefenderSurvival("Disguise", survivalCtx(undefined, true)),
        ).toBe(undefined)
    })

    it("生存効果を持たないとくせいはundefinedになること", () => {
        expect(getDefenderSurvival("Speed-Boost", survivalCtx())).toBe(
            undefined,
        )
    })
})

describe("survivesAtFullHpByAbility", () => {
    it("がんじょうは満タンで耐えること", () => {
        expect(survivesAtFullHpByAbility("Sturdy", ctx)).toBe(true)
    })

    it("がんじょうは満タンかを撃破判定に任せHPが減っていても立つこと", () => {
        expect(
            survivesAtFullHpByAbility(
                "Sturdy",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: { ...main, currentHp: 201 },
                }),
            ),
        ).toBe(true)
    })

    it("ばけのかわは満タンで耐えないこと", () => {
        expect(survivesAtFullHpByAbility("Disguise", ctx)).toBe(false)
    })

    it("abilityIdがundefinedのときは耐えないこと", () => {
        expect(survivesAtFullHpByAbility(undefined, ctx)).toBe(false)
    })

    it("存在しないとくせいは耐えないこと", () => {
        expect(survivesAtFullHpByAbility(uncheckedId("Unknown"), ctx)).toBe(
            false,
        )
    })
})

describe("getAttackerCriticalStage", () => {
    it("きょううんは急所ランクを1上げること", () => {
        expect(getAttackerCriticalStage("Super-Luck", ctx)).toBe(1)
    })

    it("急所ランクのフックを持たないとくせいは0を返すこと", () => {
        expect(getAttackerCriticalStage("Speed-Boost", ctx)).toBe(0)
    })

    it("abilityIdがundefinedのときは0を返すこと", () => {
        expect(getAttackerCriticalStage(undefined, ctx)).toBe(0)
    })

    it("未登録のabilityIdは0を返すこと", () => {
        expect(getAttackerCriticalStage(uncheckedId("Unknown"), ctx)).toBe(0)
    })
})

describe("getAttackerPriorityBonus", () => {
    const ctxOf = (moveId: MoveId, attackerCurrentHp?: number) =>
        resolveCombatContext({
            moveId,
            attacker: { ...main, currentHp: attackerCurrentHp },
            defender: main,
        })

    it("いたずらごころは変化技の優先度に1を足すこと", () => {
        expect(
            getAttackerPriorityBonus("Prankster", ctxOf("Thunder-Wave")),
        ).toBe(1)
    })

    it("いたずらごころは攻撃技の優先度に足さないこと", () => {
        expect(
            getAttackerPriorityBonus("Prankster", ctxOf("Lumina-Crash")),
        ).toBe(0)
    })

    it("はやてのつばさはHPが満タンならひこう技の優先度に1を足すこと", () => {
        expect(
            getAttackerPriorityBonus("Gale-Wings", ctxOf("Brave-Bird")),
        ).toBe(1)
    })

    it("はやてのつばさはHPが満タンでなければ優先度に足さないこと", () => {
        expect(
            getAttackerPriorityBonus("Gale-Wings", ctxOf("Brave-Bird", 201)),
        ).toBe(0)
    })

    it.each([
        "Speed-Boost",
        undefined,
    ] as const)("優先度のフックを持たないとくせい%sは優先度に足さないこと", (abilityId) => {
        expect(getAttackerPriorityBonus(abilityId, ctx)).toBe(0)
    })
})

describe("getAttackerFirstInPriorityChance", () => {
    const ctxOf = (moveId: MoveId) =>
        resolveCombatContext({ moveId, attacker: main, defender: main })

    it("クイックドロウは攻撃技で3/10の確率を返すこと", () => {
        expect(
            getAttackerFirstInPriorityChance(
                "Quick-Draw",
                ctxOf("Lumina-Crash"),
            ),
        ).toStrictEqual({ activations: 3, outOf: 10 })
    })

    it("クイックドロウは変化技では確率を返さないこと", () => {
        expect(
            getAttackerFirstInPriorityChance(
                "Quick-Draw",
                ctxOf("Swords-Dance"),
            ),
        ).toBeUndefined()
    })

    it.each([
        "Speed-Boost",
        undefined,
    ] as const)("同じ優先度の中で最初に行動するフックを持たないとくせい%sは確率を返さないこと", (abilityId) => {
        expect(getAttackerFirstInPriorityChance(abilityId, ctx)).toBeUndefined()
    })
})

describe("movesLastInPriorityByAbility", () => {
    it("あとだしは同じ優先度の中で最後に動くこと", () => {
        expect(movesLastInPriorityByAbility("Stall", ctx)).toBe(true)
    })

    it.each([
        "Speed-Boost",
        undefined,
    ] as const)("同じ優先度の中で最後に行動するフックを持たないとくせい%sはfalseを返すこと", (abilityId) => {
        expect(movesLastInPriorityByAbility(abilityId, ctx)).toBe(false)
    })
})

describe("blocksCriticalByAbility", () => {
    it("シェルアーマーは急所を無効にすること", () => {
        expect(blocksCriticalByAbility("Shell-Armor", ctx)).toBe(true)
    })

    it("カブトアーマーは急所を無効にすること", () => {
        expect(blocksCriticalByAbility("Battle-Armor", ctx)).toBe(true)
    })

    it("急所無効のフックを持たないとくせいはfalseを返すこと", () => {
        expect(blocksCriticalByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("defenderフックはあるが急所無効を持たないとくせいはfalseを返すこと", () => {
        expect(blocksCriticalByAbility("Solid-Rock", ctx)).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(blocksCriticalByAbility(undefined, ctx)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(blocksCriticalByAbility(uncheckedId("Unknown"), ctx)).toBe(false)
    })
})

describe("guaranteesCriticalByAbility", () => {
    const defenderStatusCtx = (status?: StatusCondition) =>
        resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: main,
            defender: { ...main, status },
        })

    it("ひとでなしはどく状態の相手に対してtrueを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(
                "Merciless",
                defenderStatusCtx("poison"),
            ),
        ).toBe(true)
    })

    it("ひとでなしはもうどく状態の相手に対してもtrueを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(
                "Merciless",
                defenderStatusCtx("badly-poisoned"),
            ),
        ).toBe(true)
    })

    it("ひとでなしはやけど状態の相手に対してfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility("Merciless", defenderStatusCtx("burn")),
        ).toBe(false)
    })

    it("ひとでなしは状態異常が無い相手に対してfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility("Merciless", defenderStatusCtx()),
        ).toBe(false)
    })

    it("ひとでなしは攻撃側の状態異常を読まないこと", () => {
        expect(
            guaranteesCriticalByAbility(
                "Merciless",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: { ...main, status: "poison" },
                    defender: main,
                }),
            ),
        ).toBe(false)
    })

    it("attackerフックはあるがguaranteesCriticalを持たないとくせいはfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(
                "Super-Luck",
                defenderStatusCtx("poison"),
            ),
        ).toBe(false)
    })

    it("guaranteesCriticalのフックを持たないとくせいはfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(
                "Speed-Boost",
                defenderStatusCtx("poison"),
            ),
        ).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(undefined, defenderStatusCtx("poison")),
        ).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(
            guaranteesCriticalByAbility(
                uncheckedId("Unknown"),
                defenderStatusCtx("poison"),
            ),
        ).toBe(false)
    })
})

describe("getSniperCriticalDamageModifier", () => {
    it("スナイパーは急所のとき1.5倍になること", () => {
        expect(getSniperCriticalDamageModifier("Sniper", true)).toBe(1.5)
    })

    it("スナイパーは非急所のとき1.0倍であること", () => {
        expect(getSniperCriticalDamageModifier("Sniper", false)).toBe(1.0)
    })

    it("スナイパー以外のとくせいは急所でも1.0倍であること", () => {
        expect(getSniperCriticalDamageModifier("Speed-Boost", true)).toBe(1.0)
    })

    it("abilityIdがundefinedのときは1.0倍であること", () => {
        expect(getSniperCriticalDamageModifier(undefined, true)).toBe(1.0)
    })

    it("未登録のabilityIdは1.0倍であること", () => {
        expect(
            getSniperCriticalDamageModifier(uncheckedId("Unknown"), true),
        ).toBe(1.0)
    })
})

describe("forcesMaxHitsByAbility", () => {
    it("スキルリンクは連続技を最高回数にすること", () => {
        expect(forcesMaxHitsByAbility("Skill-Link", ctx)).toBe(true)
    })

    it("abilityIdがundefinedのときはfalseになること", () => {
        expect(forcesMaxHitsByAbility(undefined, ctx)).toBe(false)
    })

    it("フックを持たないとくせいはfalseになること", () => {
        expect(forcesMaxHitsByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("attackerフックはあるがforcesMaxHitsを持たないとくせいはfalseになること", () => {
        expect(forcesMaxHitsByAbility("Adaptability", ctx)).toBe(false)
    })

    it("未登録のabilityIdはfalseになること", () => {
        expect(forcesMaxHitsByAbility(uncheckedId("Unknown"), ctx)).toBe(false)
    })
})

describe("isUngroundedByAbility", () => {
    it("ふゆうは true を返すこと", () => {
        expect(isUngroundedByAbility("Levitate")).toBe(true)
    })

    it("うなぎのぼりも true を返すこと", () => {
        expect(isUngroundedByAbility("Eelevate")).toBe(true)
    })

    it("どしょくはじめん技を無効にしても false を返すこと", () => {
        expect(isUngroundedByAbility("Earth-Eater")).toBe(false)
    })

    it("接地フラグを持たないとくせいは false を返すこと", () => {
        expect(isUngroundedByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときは false を返すこと", () => {
        expect(isUngroundedByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdは false を返すこと", () => {
        expect(isUngroundedByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("ignoresAbilitiesByAbility", () => {
    it("かたやぶりは防御側のとくせいを無視すること", () => {
        expect(ignoresAbilitiesByAbility("Mold-Breaker")).toBe(true)
    })

    it("無視しないとくせいはfalseを返すこと", () => {
        expect(ignoresAbilitiesByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(ignoresAbilitiesByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(ignoresAbilitiesByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("removesContactByAbility", () => {
    it("えんかくは接触の旗を外すこと", () => {
        expect(removesContactByAbility("Long-Reach")).toBe(true)
    })

    it("接触を外さないとくせいは false を返すこと", () => {
        expect(removesContactByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときは false を返すこと", () => {
        expect(removesContactByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdは false を返すこと", () => {
        expect(removesContactByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("removesAddedEffectsByAbility", () => {
    it("ちからずくは追加効果を無くすこと", () => {
        expect(removesAddedEffectsByAbility("Sheer-Force")).toBe(true)
    })

    it("旗を持たないとくせいはfalseを返すこと", () => {
        expect(removesAddedEffectsByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(removesAddedEffectsByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(removesAddedEffectsByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("ignoresOpponentRanksByAbility", () => {
    it("てんねんは相手の役割のランクを無視すること", () => {
        expect(ignoresOpponentRanksByAbility("Unaware")).toBe(true)
    })

    it("ランクを無視しないとくせいはfalseを返すこと", () => {
        expect(ignoresOpponentRanksByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(ignoresOpponentRanksByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(ignoresOpponentRanksByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("applyWeightHgByAbility", () => {
    it("ヘビーメタルはおもさを2倍にすること", () => {
        expect(applyWeightHgByAbility("Heavy-Metal", 750)).toBe(1500)
    })

    it("ヘビーメタルは重いポケモンでも上限なく2倍にすること", () => {
        expect(applyWeightHgByAbility("Heavy-Metal", 5500)).toBe(11000)
    })

    it("ライトメタルはおもさを半分にすること", () => {
        expect(applyWeightHgByAbility("Light-Metal", 750)).toBe(375)
    })

    it("ライトメタルは割り切れるおもさも半分にすること", () => {
        expect(applyWeightHgByAbility("Light-Metal", 3000)).toBe(1500)
    })

    it("ライトメタルの半分は0.1kg単位で切り捨てること", () => {
        expect(applyWeightHgByAbility("Light-Metal", 3)).toBe(1)
    })

    it("ライトメタルでも0.1kgを下回らないこと", () => {
        expect(applyWeightHgByAbility("Light-Metal", 1)).toBe(1)
    })

    it("おもさを変えないとくせいはそのままの値を返すこと", () => {
        expect(applyWeightHgByAbility("Speed-Boost", 750)).toBe(750)
    })

    it("abilityIdがundefinedのときはそのままの値を返すこと", () => {
        expect(applyWeightHgByAbility(undefined, 750)).toBe(750)
    })

    it("未登録のabilityIdはそのままの値を返すこと", () => {
        expect(applyWeightHgByAbility(uncheckedId("Unknown"), 750)).toBe(750)
    })
})

describe("applyTerrainTypesByAbility", () => {
    it("ぎたいはエレキフィールドででんきタイプになること", () => {
        expect(
            applyTerrainTypesByAbility(
                "Mimicry",
                ["Ground"],
                "Electric-Terrain",
            ),
        ).toStrictEqual(["Electric"])
    })

    it("ぎたいはグラスフィールドでくさタイプになること", () => {
        expect(
            applyTerrainTypesByAbility("Mimicry", ["Ground"], "Grassy-Terrain"),
        ).toStrictEqual(["Grass"])
    })

    it("ぎたいはミストフィールドでフェアリータイプになること", () => {
        expect(
            applyTerrainTypesByAbility("Mimicry", ["Ground"], "Misty-Terrain"),
        ).toStrictEqual(["Fairy"])
    })

    it("ぎたいはサイコフィールドでエスパータイプになること", () => {
        expect(
            applyTerrainTypesByAbility(
                "Mimicry",
                ["Ground"],
                "Psychic-Terrain",
            ),
        ).toStrictEqual(["Psychic"])
    })

    it("フィールドが無ければ元のタイプのままであること", () => {
        expect(
            applyTerrainTypesByAbility("Mimicry", ["Ground"], undefined),
        ).toStrictEqual(["Ground"])
    })

    it("フィールドのタイプを変える旗を持たないとくせいは元のタイプのままであること", () => {
        expect(
            applyTerrainTypesByAbility(
                "Speed-Boost",
                ["Ground"],
                "Electric-Terrain",
            ),
        ).toStrictEqual(["Ground"])
    })

    it("abilityIdがundefinedのときは元のタイプのままであること", () => {
        expect(
            applyTerrainTypesByAbility(
                undefined,
                ["Ground"],
                "Electric-Terrain",
            ),
        ).toStrictEqual(["Ground"])
    })

    it("未登録のabilityIdは元のタイプのままであること", () => {
        expect(
            applyTerrainTypesByAbility(
                uncheckedId("Unknown"),
                ["Ground"],
                "Electric-Terrain",
            ),
        ).toStrictEqual(["Ground"])
    })
})

describe("getWeatherFormIdByAbility", () => {
    it.each([
        ["Sunny", "Sunny-Castform"],
        ["Rain", "Rainy-Castform"],
        ["Snow", "Snowy-Castform"],
    ] as const)("てんきやのポワルンは天候が%sなら%sになること", (weatherId, formId) => {
        expect(
            getWeatherFormIdByAbility("Forecast", "Castform", weatherId),
        ).toBe(formId)
    })

    it.each([
        "Sandstorm",
        undefined,
    ] as const)("てんきやのポワルンは天候が%sなら姿を変えないこと", (weatherId) => {
        expect(
            getWeatherFormIdByAbility("Forecast", "Castform", weatherId),
        ).toBe(undefined)
    })

    it.each<[string, AbilityId | undefined]>([
        ["てんきやでないとくせい", "Speed-Boost"],
        ["とくせいなし", undefined],
        ["未登録のとくせい", uncheckedId("Unknown")],
    ])("%sのポワルンは晴れでも姿を変えないこと", (_name, abilityId) => {
        expect(getWeatherFormIdByAbility(abilityId, "Castform", "Sunny")).toBe(
            undefined,
        )
    })

    it.each<[string, PokemonId]>([
        ["ポワルンでないポケモン", "Espathra"],
        ["天候の姿の名前で指定したポワルン", "Rainy-Castform"],
        ["プロトタイプ由来のキー", uncheckedId("constructor")],
    ])("%sはてんきやを持っていても晴れで姿を変えないこと", (_name, pokemonId) => {
        expect(getWeatherFormIdByAbility("Forecast", pokemonId, "Sunny")).toBe(
            undefined,
        )
    })
})

describe("getAlternateFormIdByAbility", () => {
    it.each<[PokemonId, PokemonId]>([
        ["Morpeko", "Morpeko-Hangry-Mode"],
        ["Morpeko-Hangry-Mode", "Morpeko"],
    ])("はらぺこスイッチの%sは%sになること", (pokemonId, formId) => {
        expect(getAlternateFormIdByAbility("Hunger-Switch", pokemonId)).toBe(
            formId,
        )
    })

    it.each<[string, AbilityId | undefined]>([
        ["はらぺこスイッチでないとくせい", "Speed-Boost"],
        ["とくせいなし", undefined],
        ["未登録のとくせい", uncheckedId("Unknown")],
    ])("%sのモルペコは姿を変えないこと", (_name, abilityId) => {
        expect(getAlternateFormIdByAbility(abilityId, "Morpeko")).toBe(
            undefined,
        )
    })

    it.each<[string, PokemonId]>([
        ["モルペコでないポケモン", "Espathra"],
        ["プロトタイプ由来のキー", uncheckedId("constructor")],
    ])("%sははらぺこスイッチを持っていても姿を変えないこと", (_name, pokemonId) => {
        expect(getAlternateFormIdByAbility("Hunger-Switch", pokemonId)).toBe(
            undefined,
        )
    })
})

describe("negatesWeatherByAbility", () => {
    it("ノーてんきは天気の効果を無くすこと", () => {
        expect(negatesWeatherByAbility("Cloud-Nine")).toBe(true)
    })

    it("天気を変えるとくせいは天気の効果を無くさないこと", () => {
        expect(negatesWeatherByAbility("Mega-Sol")).toBe(false)
    })

    it("天気の旗を持たないとくせいはfalseを返すこと", () => {
        expect(negatesWeatherByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(negatesWeatherByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(negatesWeatherByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("negatesItemByAbility", () => {
    it("ぶきようはもちものの効果を無くすこと", () => {
        expect(negatesItemByAbility("Klutz")).toBe(true)
    })

    it("もちものの旗を持たないとくせいはfalseを返すこと", () => {
        expect(negatesItemByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(negatesItemByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(negatesItemByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("doublesBerryEffectByAbility", () => {
    it("じゅくせいはきのみの効果を2倍にすること", () => {
        expect(doublesBerryEffectByAbility("Ripen")).toBe(true)
    })

    it("きのみの旗を持たないとくせいはfalseを返すこと", () => {
        expect(doublesBerryEffectByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(doublesBerryEffectByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(doublesBerryEffectByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("blocksExplosiveMovesByAbility", () => {
    it("しめりけは爆発する技を失敗させること", () => {
        expect(blocksExplosiveMovesByAbility("Damp")).toBe(true)
    })

    it("爆発する技の旗を持たないとくせいはfalseを返すこと", () => {
        expect(blocksExplosiveMovesByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(blocksExplosiveMovesByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(blocksExplosiveMovesByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("blocksPriorityMovesByAbility", () => {
    it("テイルアーマーは先制技を防ぐこと", () => {
        expect(blocksPriorityMovesByAbility("Armor-Tail")).toBe(true)
    })

    it("じょおうのいげんは先制技を防ぐこと", () => {
        expect(blocksPriorityMovesByAbility("Queenly-Majesty")).toBe(true)
    })

    it("先制技を防ぐ旗を持たないとくせいはfalseを返すこと", () => {
        expect(blocksPriorityMovesByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(blocksPriorityMovesByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(blocksPriorityMovesByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("negatesOpponentBerriesByAbility", () => {
    it("きんちょうかんは相手のきのみの発動を止めること", () => {
        expect(negatesOpponentBerriesByAbility("Unnerve")).toBe(true)
    })

    it("きのみを止める旗を持たないとくせいはfalseを返すこと", () => {
        expect(negatesOpponentBerriesByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(negatesOpponentBerriesByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(negatesOpponentBerriesByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("negatesDefenderBerries", () => {
    const negatesBerriesOn = (
        attackerAbilityId: AbilityId,
        unnerveAlly: { attackerHasUnnerveAlly?: boolean } = {},
    ) =>
        negatesDefenderBerries(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: build("Espathra", attackerAbilityId),
                defender: build("Espathra", "Speed-Boost"),
                ...unnerveAlly,
            }),
        )

    it.each<[string, AbilityId, { attackerHasUnnerveAlly?: boolean }]>([
        ["攻撃側だけ", "Unnerve", {}],
        ["攻撃側の味方だけ", "Speed-Boost", { attackerHasUnnerveAlly: true }],
        ["攻撃側と味方の両方", "Unnerve", { attackerHasUnnerveAlly: true }],
    ])("%sがきんちょうかんなら、防御側のきのみの発動を止めること", (_name, abilityId, unnerveAlly) => {
        expect(negatesBerriesOn(abilityId, unnerveAlly)).toBe(true)
    })

    it.each<[string, { attackerHasUnnerveAlly?: boolean }]>([
        ["省略", {}],
        ["falseに", { attackerHasUnnerveAlly: false }],
    ])("攻撃側がきんちょうかんでなく、味方の指定を%sすると、防御側のきのみの発動を止めないこと", (_name, unnerveAlly) => {
        expect(negatesBerriesOn("Speed-Boost", unnerveAlly)).toBe(false)
    })
})

describe("invertsRankChangesByAbility", () => {
    it("あまのじゃくは能力ランクの変化の向きを逆にすること", () => {
        expect(invertsRankChangesByAbility("Contrary")).toBe(true)
    })

    it("ランクの変化の旗を持たないとくせいはfalseを返すこと", () => {
        expect(invertsRankChangesByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(invertsRankChangesByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(invertsRankChangesByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("getDefenseRankChangeOnHitByAbility", () => {
    it("くだけるよろいは物理技を受けた発ごとにぼうぎょを1段階下げること", () => {
        expect(
            getDefenseRankChangeOnHitByAbility("Weak-Armor", "physical"),
        ).toBe(-1)
    })

    it("くだけるよろいは特殊技ではぼうぎょを変えないこと", () => {
        expect(
            getDefenseRankChangeOnHitByAbility("Weak-Armor", "special"),
        ).toBe(0)
    })

    it.each<MoveCategory>([
        "physical",
        "special",
    ])("じきゅうりょくは%sの技を受けた発ごとにぼうぎょを1段階上げること", (category) => {
        expect(getDefenseRankChangeOnHitByAbility("Stamina", category)).toBe(1)
    })

    it("ぼうぎょを変えないとくせいは0を返すこと", () => {
        expect(getDefenseRankChangeOnHitByAbility("Stench", "physical")).toBe(0)
    })

    it("abilityIdがundefinedのときは0を返すこと", () => {
        expect(getDefenseRankChangeOnHitByAbility(undefined, "physical")).toBe(
            0,
        )
    })

    it("未登録のabilityIdは0を返すこと", () => {
        expect(
            getDefenseRankChangeOnHitByAbility(
                uncheckedId("Unknown"),
                "physical",
            ),
        ).toBe(0)
    })
})

describe("changesDefenseRankOnlyOnBodyHitByAbility", () => {
    it("じきゅうりょくは、本体が受けた発でだけぼうぎょを変えること", () => {
        expect(changesDefenseRankOnlyOnBodyHitByAbility("Stamina")).toBe(true)
    })

    it("くだけるよろいは、みがわりが受けた発でもぼうぎょを変えること", () => {
        expect(changesDefenseRankOnlyOnBodyHitByAbility("Weak-Armor")).toBe(
            false,
        )
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(changesDefenseRankOnlyOnBodyHitByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(
            changesDefenseRankOnlyOnBodyHitByAbility(uncheckedId("Unknown")),
        ).toBe(false)
    })
})

describe("burnsAttackerOnBodyHitByAbility", () => {
    it("とびだすハバネロは、本体が受けた発で攻撃側をやけどにすること", () => {
        expect(burnsAttackerOnBodyHitByAbility("Spicy-Spray")).toBe(true)
    })

    it("攻撃側をやけどにしないとくせいはfalseを返すこと", () => {
        expect(burnsAttackerOnBodyHitByAbility("Stench")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(burnsAttackerOnBodyHitByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(burnsAttackerOnBodyHitByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("getWeatherAfterBodyHitByAbility", () => {
    it("すなはきは、本体が受けた発で天候をすなあらしにすること", () => {
        expect(getWeatherAfterBodyHitByAbility("Sand-Spit")).toBe("Sandstorm")
    })

    it("天候を変えないとくせいはundefinedを返すこと", () => {
        expect(getWeatherAfterBodyHitByAbility("Stench")).toBeUndefined()
    })

    it("abilityIdがundefinedのときはundefinedを返すこと", () => {
        expect(getWeatherAfterBodyHitByAbility(undefined)).toBeUndefined()
    })

    it("未登録のabilityIdはundefinedを返すこと", () => {
        expect(
            getWeatherAfterBodyHitByAbility(uncheckedId("Unknown")),
        ).toBeUndefined()
    })
})

describe("getTerrainAfterBodyHitByAbility", () => {
    it("こぼれダネは、本体が受けた発でグラスフィールドにすること", () => {
        expect(getTerrainAfterBodyHitByAbility("Seed-Sower")).toBe(
            "Grassy-Terrain",
        )
    })

    it("フィールドを変えないとくせいはundefinedを返すこと", () => {
        expect(getTerrainAfterBodyHitByAbility("Stench")).toBeUndefined()
    })

    it("abilityIdがundefinedのときはundefinedを返すこと", () => {
        expect(getTerrainAfterBodyHitByAbility(undefined)).toBeUndefined()
    })

    it("未登録のabilityIdはundefinedを返すこと", () => {
        expect(
            getTerrainAfterBodyHitByAbility(uncheckedId("Unknown")),
        ).toBeUndefined()
    })
})

describe("changesToMoveTypeAfterUseByAbility", () => {
    it("へんしょくは、技を受けたあとに技のタイプに変わること", () => {
        expect(changesToMoveTypeAfterUseByAbility("Color-Change")).toBe(true)
    })

    it("技のタイプに変わらないとくせいはfalseを返すこと", () => {
        expect(changesToMoveTypeAfterUseByAbility("Stench")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(changesToMoveTypeAfterUseByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(changesToMoveTypeAfterUseByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("getAttackerSpeedRankChangeOnContactByAbility", () => {
    it("ぬめぬめは、接触した攻撃側の素早さを1段階下げること", () => {
        expect(getAttackerSpeedRankChangeOnContactByAbility("Gooey")).toBe(-1)
    })

    it("接触した攻撃側の素早さを変えないとくせいは0を返すこと", () => {
        expect(getAttackerSpeedRankChangeOnContactByAbility("Stench")).toBe(0)
    })

    it("abilityIdがundefinedのときは0を返すこと", () => {
        expect(getAttackerSpeedRankChangeOnContactByAbility(undefined)).toBe(0)
    })

    it("未登録のabilityIdは0を返すこと", () => {
        expect(
            getAttackerSpeedRankChangeOnContactByAbility(
                uncheckedId("Unknown"),
            ),
        ).toBe(0)
    })
})

describe("getOpponentAttackRankChangeOnGainByAbility", () => {
    it("いかくは、得た時点で相手のこうげきを1段階下げること", () => {
        expect(getOpponentAttackRankChangeOnGainByAbility("Intimidate")).toBe(
            -1,
        )
    })

    it("相手のこうげきを変えないとくせいは0を返すこと", () => {
        expect(getOpponentAttackRankChangeOnGainByAbility("Stench")).toBe(0)
    })

    it("abilityIdがundefinedのときは0を返すこと", () => {
        expect(getOpponentAttackRankChangeOnGainByAbility(undefined)).toBe(0)
    })

    it("未登録のabilityIdは0を返すこと", () => {
        expect(
            getOpponentAttackRankChangeOnGainByAbility(uncheckedId("Unknown")),
        ).toBe(0)
    })
})

describe("getAttackRankChangeOnLoweredByAbility", () => {
    it("まけんきは、能力を下げられるたびにこうげきを2段階上げること", () => {
        expect(getAttackRankChangeOnLoweredByAbility("Defiant")).toBe(2)
    })

    it("能力を下げられてもこうげきが変わらないとくせいは0を返すこと", () => {
        expect(getAttackRankChangeOnLoweredByAbility("Stench")).toBe(0)
    })

    it("abilityIdがundefinedのときは0を返すこと", () => {
        expect(getAttackRankChangeOnLoweredByAbility(undefined)).toBe(0)
    })

    it("未登録のabilityIdは0を返すこと", () => {
        expect(
            getAttackRankChangeOnLoweredByAbility(uncheckedId("Unknown")),
        ).toBe(0)
    })
})

describe("preventsRankLoweringByAbility", () => {
    it.each<AbilityId>([
        "Clear-Body",
        "White-Smoke",
        "Mirror-Armor",
        "Shield-Dust",
    ])("%sは、どの能力も下がらないこと", (abilityId) => {
        for (const rankKey of ["a", "b", "c", "d", "s"] as const)
            expect(preventsRankLoweringByAbility(abilityId, rankKey)).toBe(true)
    })

    it.each([
        ["b", true],
        ["a", false],
        ["c", false],
        ["d", false],
        ["s", false],
    ] as const)("はとむねが%sの低下を防ぐかは%sであること", (rankKey, expected) => {
        expect(preventsRankLoweringByAbility("Big-Pecks", rankKey)).toBe(
            expected,
        )
    })

    it("能力の低下を防がないとくせいはfalseを返すこと", () => {
        expect(preventsRankLoweringByAbility("Stench", "b")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(preventsRankLoweringByAbility(undefined, "b")).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(preventsRankLoweringByAbility(uncheckedId("Unknown"), "b")).toBe(
            false,
        )
    })
})

describe("getContactAbilityChangeByAbility", () => {
    it("ミイラは接触した攻撃側のとくせいを上書きすること", () => {
        expect(getContactAbilityChangeByAbility("Mummy")).toBe("overwrite")
    })

    it("さまようたましいは接触した攻撃側ととくせいを入れ替えること", () => {
        expect(getContactAbilityChangeByAbility("Wandering-Spirit")).toBe(
            "swap",
        )
    })

    it("接触した攻撃側のとくせいを変えないとくせいはundefinedを返すこと", () => {
        expect(getContactAbilityChangeByAbility("Stench")).toBeUndefined()
    })

    it("abilityIdがundefinedのときはundefinedを返すこと", () => {
        expect(getContactAbilityChangeByAbility(undefined)).toBeUndefined()
    })

    it("未登録のabilityIdはundefinedを返すこと", () => {
        expect(
            getContactAbilityChangeByAbility(uncheckedId("Unknown")),
        ).toBeUndefined()
    })
})

describe("preventsStatusByAbility", () => {
    const noWeather = { fieldWeatherId: undefined }
    const inflictedStatuses: readonly InflictedStatus[] = [
        "burn",
        "paralysis",
        "poison",
    ]
    const preventedStatusesOf = (
        abilityId: AbilityId | undefined,
        input: StatusPreventionInput = noWeather,
    ) =>
        inflictedStatuses.filter((status) =>
            preventsStatusByAbility(abilityId, status, input),
        )

    it.each<[AbilityId, InflictedStatus]>([
        ["Water-Veil", "burn"],
        ["Water-Bubble", "burn"],
        ["Thermal-Exchange", "burn"],
        ["Limber", "paralysis"],
        ["Immunity", "poison"],
    ])("%sは天候によらず%sだけを防ぐこと", (abilityId, status) => {
        expect(preventedStatusesOf(abilityId)).toStrictEqual([status])
    })

    it("きよめのしおは天候によらずどの状態異常も防ぐこと", () => {
        expect(preventedStatusesOf("Purifying-Salt")).toStrictEqual(
            inflictedStatuses,
        )
    })

    it("リーフガードは場の天候がにほんばれのときだけ、どの状態異常も防ぐこと", () => {
        expect(
            preventedStatusesOf("Leaf-Guard", { fieldWeatherId: "Sunny" }),
        ).toStrictEqual(inflictedStatuses)
        expect(
            preventedStatusesOf("Leaf-Guard", { fieldWeatherId: "Rain" }),
        ).toStrictEqual([])
        expect(preventedStatusesOf("Leaf-Guard")).toStrictEqual([])
    })

    it("状態異常を防がないとくせいはfalseを返すこと", () => {
        expect(preventedStatusesOf("Guts")).toStrictEqual([])
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(preventedStatusesOf(undefined)).toStrictEqual([])
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(preventedStatusesOf(uncheckedId("Unknown"))).toStrictEqual([])
    })
})

describe("blocksIndirectDamageByAbility", () => {
    it("マジックガードは技以外のダメージを受けないこと", () => {
        expect(blocksIndirectDamageByAbility("Magic-Guard")).toBe(true)
    })

    it("旗を持たないとくせいはfalseを返すこと", () => {
        expect(blocksIndirectDamageByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(blocksIndirectDamageByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(blocksIndirectDamageByAbility(uncheckedId("Unknown"))).toBe(
            false,
        )
    })
})

describe("ignoresSandstormByAbility", () => {
    it.each([
        "Sand-Veil",
        "Sand-Rush",
        "Sand-Force",
        "Overcoat",
    ] as const)("%sはすなあらしのダメージを受けないこと", (abilityId) => {
        expect(ignoresSandstormByAbility(abilityId)).toBe(true)
    })

    it("マジックガードはすなあらしの旗を持たないこと", () => {
        expect(ignoresSandstormByAbility("Magic-Guard")).toBe(false)
    })

    it("旗を持たないとくせいはfalseを返すこと", () => {
        expect(ignoresSandstormByAbility("Speed-Boost")).toBe(false)
    })

    it("abilityIdがundefinedのときはfalseを返すこと", () => {
        expect(ignoresSandstormByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdはfalseを返すこと", () => {
        expect(ignoresSandstormByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("getWeatherHpChangeByAbility", () => {
    it("あめうけざらはあめで最大HPの1/16回復すること", () => {
        expect(getWeatherHpChangeByAbility("Rain-Dish", "Rain", 112)).toBe(7)
    })

    it("あめうけざらの回復は切り捨てること", () => {
        expect(getWeatherHpChangeByAbility("Rain-Dish", "Rain", 202)).toBe(12)
    })

    it("あめうけざらはあめ以外で回復しないこと", () => {
        expect(getWeatherHpChangeByAbility("Rain-Dish", "Sunny", 112)).toBe(0)
    })

    it("アイスボディはゆきで最大HPの1/16回復すること", () => {
        expect(getWeatherHpChangeByAbility("Ice-Body", "Snow", 112)).toBe(7)
    })

    it("アイスボディはゆき以外で回復しないこと", () => {
        expect(getWeatherHpChangeByAbility("Ice-Body", "Rain", 112)).toBe(0)
    })

    it("かんそうはだはあめで最大HPの1/8回復すること", () => {
        expect(getWeatherHpChangeByAbility("Dry-Skin", "Rain", 112)).toBe(14)
    })

    it("かんそうはだはにほんばれで最大HPの1/8削られること", () => {
        expect(getWeatherHpChangeByAbility("Dry-Skin", "Sunny", 202)).toBe(-25)
    })

    it("かんそうはだはすなあらしで増減しないこと", () => {
        expect(getWeatherHpChangeByAbility("Dry-Skin", "Sandstorm", 112)).toBe(
            0,
        )
    })

    it("サンパワーはにほんばれで最大HPの1/8削られること", () => {
        expect(getWeatherHpChangeByAbility("Solar-Power", "Sunny", 112)).toBe(
            -14,
        )
    })

    it("サンパワーはあめで増減しないこと", () => {
        expect(getWeatherHpChangeByAbility("Solar-Power", "Rain", 112)).toBe(0)
    })

    it("フックを持たないとくせいは増減しないこと", () => {
        expect(getWeatherHpChangeByAbility("Speed-Boost", "Rain", 112)).toBe(0)
    })

    it("abilityIdがundefinedのときは増減しないこと", () => {
        expect(getWeatherHpChangeByAbility(undefined, "Rain", 112)).toBe(0)
    })

    it("未登録のabilityIdは増減しないこと", () => {
        expect(
            getWeatherHpChangeByAbility(uncheckedId("Unknown"), "Rain", 112),
        ).toBe(0)
    })
})

describe("getStatusHpChangeByAbility", () => {
    it("ポイズンヒールはどくで最大HPの1/8回復すること", () => {
        expect(getStatusHpChangeByAbility("Poison-Heal", "poison", 112)).toBe(
            14,
        )
    })

    it("ポイズンヒールはもうどくでも同じだけ回復すること", () => {
        expect(
            getStatusHpChangeByAbility("Poison-Heal", "badly-poisoned", 112),
        ).toBe(14)
    })

    it("ポイズンヒールはやけどを置き換えないこと", () => {
        expect(getStatusHpChangeByAbility("Poison-Heal", "burn", 112)).toBe(
            undefined,
        )
    })

    it("たいねつはやけどを最大HPの1/32にすること", () => {
        expect(getStatusHpChangeByAbility("Heatproof", "burn", 112)).toBe(-3)
    })

    it("たいねつのやけどは切り捨てること", () => {
        expect(getStatusHpChangeByAbility("Heatproof", "burn", 202)).toBe(-6)
    })

    it("たいねつはどくを置き換えないこと", () => {
        expect(getStatusHpChangeByAbility("Heatproof", "poison", 112)).toBe(
            undefined,
        )
    })

    it("フックを持たないとくせいは置き換えないこと", () => {
        expect(getStatusHpChangeByAbility("Speed-Boost", "poison", 112)).toBe(
            undefined,
        )
    })

    it("abilityIdがundefinedのときは置き換えないこと", () => {
        expect(getStatusHpChangeByAbility(undefined, "poison", 112)).toBe(
            undefined,
        )
    })

    it("未登録のabilityIdは置き換えないこと", () => {
        expect(
            getStatusHpChangeByAbility(uncheckedId("Unknown"), "poison", 112),
        ).toBe(undefined)
    })
})

describe("curesStatusAtEndOfTurnByAbility", () => {
    it("うるおいボディはあめで状態異常が治ること", () => {
        expect(curesStatusAtEndOfTurnByAbility("Hydration", "Rain")).toBe(true)
    })

    it.each([
        ["にほんばれ", "Sunny"],
        ["すなあらし", "Sandstorm"],
        ["ゆき", "Snow"],
    ] as const)("うるおいボディは%sで状態異常が治らないこと", (_, weatherId) => {
        expect(curesStatusAtEndOfTurnByAbility("Hydration", weatherId)).toBe(
            false,
        )
    })

    it("うるおいボディは天候が無いと状態異常が治らないこと", () => {
        expect(curesStatusAtEndOfTurnByAbility("Hydration", undefined)).toBe(
            false,
        )
    })

    it("フックを持たないとくせいはあめで状態異常が治らないこと", () => {
        expect(curesStatusAtEndOfTurnByAbility("Speed-Boost", "Rain")).toBe(
            false,
        )
    })

    it("フックを持たないとくせいは天候が無くても状態異常が治らないこと", () => {
        expect(curesStatusAtEndOfTurnByAbility("Speed-Boost", undefined)).toBe(
            false,
        )
    })

    it("abilityIdがundefinedのときは状態異常が治らないこと", () => {
        expect(curesStatusAtEndOfTurnByAbility(undefined, "Rain")).toBe(false)
    })

    it("abilityIdも天候もundefinedのときは状態異常が治らないこと", () => {
        expect(curesStatusAtEndOfTurnByAbility(undefined, undefined)).toBe(
            false,
        )
    })

    it("未登録のabilityIdは状態異常が治らないこと", () => {
        expect(
            curesStatusAtEndOfTurnByAbility(uncheckedId("Unknown"), "Rain"),
        ).toBe(false)
    })
})

describe("getContactHpChangeByAbility", () => {
    it("さめはだは接触した相手を最大HPの1/8削ること", () => {
        expect(getContactHpChangeByAbility("Rough-Skin", 112)).toBe(-14)
    })

    it("さめはだの量は切り捨てること", () => {
        expect(getContactHpChangeByAbility("Rough-Skin", 202)).toBe(-25)
    })

    it("フックを持たないとくせいは増減しないこと", () => {
        expect(getContactHpChangeByAbility("Speed-Boost", 112)).toBe(0)
    })

    it("abilityIdがundefinedのときは増減しないこと", () => {
        expect(getContactHpChangeByAbility(undefined, 112)).toBe(0)
    })

    it("未登録のabilityIdは増減しないこと", () => {
        expect(getContactHpChangeByAbility(uncheckedId("Unknown"), 112)).toBe(0)
    })
})

describe("getBerryHpRecoveryByAbility", () => {
    it("ほおぶくろはきのみを食べたとき最大HPの1/3回復すること", () => {
        expect(getBerryHpRecoveryByAbility("Cheek-Pouch", 215)).toBe(71)
    })

    it("ほおぶくろの回復は切り捨てること", () => {
        expect(getBerryHpRecoveryByAbility("Cheek-Pouch", 112)).toBe(37)
    })

    it("フックを持たないとくせいは足さないこと", () => {
        expect(getBerryHpRecoveryByAbility("Speed-Boost", 215)).toBe(0)
    })

    it("abilityIdがundefinedのときは足さないこと", () => {
        expect(getBerryHpRecoveryByAbility(undefined, 215)).toBe(0)
    })

    it("未登録のabilityIdは足さないこと", () => {
        expect(getBerryHpRecoveryByAbility(uncheckedId("Unknown"), 215)).toBe(0)
    })
})

describe("getSpeedModifierByAbility", () => {
    const baseInput = {
        weatherId: undefined,
        terrainId: undefined,
        status: undefined,
        consumedItem: false,
        slowStartEnded: false,
    }

    it("スロースタートは0.5倍になること", () => {
        expect(getSpeedModifierByAbility("Slow-Start", baseInput)).toBe(0.5)
    })

    it("解除されたスロースタートは等倍になること", () => {
        expect(
            getSpeedModifierByAbility("Slow-Start", {
                ...baseInput,
                slowStartEnded: true,
            }),
        ).toBe(1.0)
    })

    it("あめのすいすいは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Swift-Swim", {
                ...baseInput,
                weatherId: "Rain",
            }),
        ).toBe(2.0)
    })

    it("天気が無いすいすいは等倍のままであること", () => {
        expect(getSpeedModifierByAbility("Swift-Swim", baseInput)).toBe(1.0)
    })

    it("にほんばれのすいすいは等倍のままであること", () => {
        expect(
            getSpeedModifierByAbility("Swift-Swim", {
                ...baseInput,
                weatherId: "Sunny",
            }),
        ).toBe(1.0)
    })

    it("すなあらしのすなかきは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Sand-Rush", {
                ...baseInput,
                weatherId: "Sandstorm",
            }),
        ).toBe(2.0)
    })

    it("にほんばれのようりょくそは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Chlorophyll", {
                ...baseInput,
                weatherId: "Sunny",
            }),
        ).toBe(2.0)
    })

    it("ゆきのゆきかきは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Slush-Rush", {
                ...baseInput,
                weatherId: "Snow",
            }),
        ).toBe(2.0)
    })

    it("エレキフィールドのサーフテールは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Surge-Surfer", {
                ...baseInput,
                terrainId: "Electric-Terrain",
            }),
        ).toBe(2.0)
    })

    it("グラスフィールドのサーフテールは等倍のままであること", () => {
        expect(
            getSpeedModifierByAbility("Surge-Surfer", {
                ...baseInput,
                terrainId: "Grassy-Terrain",
            }),
        ).toBe(1.0)
    })

    it("状態異常のはやあしは1.5倍になること", () => {
        expect(
            getSpeedModifierByAbility("Quick-Feet", {
                ...baseInput,
                status: "paralysis",
            }),
        ).toBe(1.5)
    })

    it("まひ以外の状態異常でもはやあしは1.5倍になること", () => {
        expect(
            getSpeedModifierByAbility("Quick-Feet", {
                ...baseInput,
                status: "burn",
            }),
        ).toBe(1.5)
    })

    it("状態異常が無いはやあしは等倍のままであること", () => {
        expect(getSpeedModifierByAbility("Quick-Feet", baseInput)).toBe(1.0)
    })

    it("道具が無くなったかるわざは2倍になること", () => {
        expect(
            getSpeedModifierByAbility("Unburden", {
                ...baseInput,
                consumedItem: true,
            }),
        ).toBe(2.0)
    })

    it("道具が無くなっていないかるわざは等倍のままであること", () => {
        expect(getSpeedModifierByAbility("Unburden", baseInput)).toBe(1.0)
    })

    it("abilityIdがundefinedのときは等倍を返すこと", () => {
        expect(getSpeedModifierByAbility(undefined, baseInput)).toBe(1.0)
    })

    it("素早さのフックを持たないとくせいは等倍を返すこと", () => {
        expect(
            getSpeedModifierByAbility("Speed-Boost", {
                ...baseInput,
                weatherId: "Rain",
            }),
        ).toBe(1.0)
    })

    it("未登録のabilityIdは等倍を返すこと", () => {
        expect(
            getSpeedModifierByAbility(uncheckedId("Unknown"), baseInput),
        ).toBe(1.0)
    })
})

describe("ignoresParalysisByAbility", () => {
    it("はやあしはまひの半減を無視すること", () => {
        expect(ignoresParalysisByAbility("Quick-Feet")).toBe(true)
    })

    it("素早さの旗を持たないとくせいは無視しないこと", () => {
        expect(ignoresParalysisByAbility("Swift-Swim")).toBe(false)
    })

    it("abilityIdがundefinedのときは無視しないこと", () => {
        expect(ignoresParalysisByAbility(undefined)).toBe(false)
    })

    it("未登録のabilityIdは無視しないこと", () => {
        expect(ignoresParalysisByAbility(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("ignoresScreensByAbility", () => {
    it("すりぬけは壁を無視すること", () => {
        expect(ignoresScreensByAbility("Infiltrator", ctx)).toBe(true)
    })

    it("すじがねいりは壁を無視しないこと", () => {
        expect(ignoresScreensByAbility("Stalwart", ctx)).toBe(false)
    })

    it("abilityIdがundefinedのときは無視しないこと", () => {
        expect(ignoresScreensByAbility(undefined, ctx)).toBe(false)
    })

    it("フックを持たないとくせいは無視しないこと", () => {
        expect(ignoresScreensByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("別のフックを持つとくせいは無視しないこと", () => {
        expect(ignoresScreensByAbility("Skill-Link", ctx)).toBe(false)
    })

    it("存在しないとくせいは無視しないこと", () => {
        expect(ignoresScreensByAbility(uncheckedId("Unknown"), ctx)).toBe(false)
    })
})

describe("ignoresSubstituteByAbility", () => {
    it("すりぬけはみがわりを無視すること", () => {
        expect(ignoresSubstituteByAbility("Infiltrator", ctx)).toBe(true)
    })

    it("すじがねいりはみがわりを無視すること", () => {
        expect(ignoresSubstituteByAbility("Stalwart", ctx)).toBe(true)
    })

    it("abilityIdがundefinedのときは無視しないこと", () => {
        expect(ignoresSubstituteByAbility(undefined, ctx)).toBe(false)
    })

    it("フックを持たないとくせいは無視しないこと", () => {
        expect(ignoresSubstituteByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("別のフックを持つとくせいは無視しないこと", () => {
        expect(ignoresSubstituteByAbility("Skill-Link", ctx)).toBe(false)
    })

    it("存在しないとくせいは無視しないこと", () => {
        expect(ignoresSubstituteByAbility(uncheckedId("Unknown"), ctx)).toBe(
            false,
        )
    })
})

describe("getDefenderDamageModifier: マルチスケイル", () => {
    it("現在 HP の省略時は満タン扱いで0.5倍になること", () => {
        expect(
            getDefenderDamageModifier("Multiscale", ctx, 1, FIRST_HIT_INDEX),
        ).toBe(0.5)
    })

    it("最大 HP を明示しても0.5倍になること", () => {
        expect(
            getDefenderDamageModifier(
                "Multiscale",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: { ...main, currentHp: 202 },
                }),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(0.5)
    })

    it("満タンでも2発目には掛からず1.0倍になること", () => {
        const SECOND_HIT_INDEX = FIRST_HIT_INDEX + 1
        expect(
            getDefenderDamageModifier("Multiscale", ctx, 1, SECOND_HIT_INDEX),
        ).toBe(1.0)
    })

    it("最大 HP より 1 少ないと1.0倍になること", () => {
        expect(
            getDefenderDamageModifier(
                "Multiscale",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: { ...main, currentHp: 201 },
                }),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerAttackModifier: スロースタート", () => {
    const ctxOf = (moveId: MoveId) =>
        resolveCombatContext({ moveId, attacker: main, defender: main })

    it("スロースタートは物理技を0.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Slow-Start", ctxOf("Psycho-Cut")),
        ).toBe(2048 / 4096)
    })

    it("スロースタートは特殊技を1.0倍にすること", () => {
        expect(
            getAttackerAttackModifier("Slow-Start", ctxOf("Lumina-Crash")),
        ).toBe(1.0)
    })

    it("解除されたスロースタートは物理技を1.0倍にすること", () => {
        expect(
            getAttackerAttackModifier(
                "Slow-Start",
                resolveCombatContext({
                    moveId: "Psycho-Cut",
                    attacker: { ...main, slowStartEnded: true },
                    defender: main,
                }),
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerAttackModifier: タイプで決まるとくせい", () => {
    const ctxOf = (moveId: MoveId) =>
        resolveCombatContext({ moveId, attacker: main, defender: main })

    it("トランジスタはでんき技を1.3倍にすること", () => {
        expect(
            getAttackerAttackModifier("Transistor", ctxOf("Thunderbolt")),
        ).toBe(5325 / 4096)
    })

    it("トランジスタは物理のでんき技も1.3倍にすること", () => {
        expect(
            getAttackerAttackModifier("Transistor", ctxOf("Wild-Charge")),
        ).toBe(5325 / 4096)
    })

    it("トランジスタはでんき以外の技を1.0倍にすること", () => {
        expect(
            getAttackerAttackModifier("Transistor", ctxOf("Flamethrower")),
        ).toBe(1.0)
    })

    it("りゅうのあぎとはドラゴン技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Dragons-Maw", ctxOf("Dragon-Pulse")),
        ).toBe(6144 / 4096)
    })

    it("りゅうのあぎとは物理のドラゴン技も1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Dragons-Maw", ctxOf("Dragon-Claw")),
        ).toBe(6144 / 4096)
    })

    it("りゅうのあぎとはドラゴン以外の技を1.0倍にすること", () => {
        expect(
            getAttackerAttackModifier("Dragons-Maw", ctxOf("Flamethrower")),
        ).toBe(1.0)
    })
})

describe("getAttackerAttackModifier: ピンチ特性", () => {
    const ctxOf = (moveId: MoveId, attackerCurrentHp?: number) =>
        resolveCombatContext({
            moveId,
            attacker: { ...main, currentHp: attackerCurrentHp },
            defender: main,
        })

    it("もうかはHPが最大の1/3以下のほのお技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Blaze", ctxOf("Flamethrower", 67)),
        ).toBe(1.5)
    })

    it("もうかはHPが最大の1/3を超えると1.0倍であること", () => {
        expect(
            getAttackerAttackModifier("Blaze", ctxOf("Flamethrower", 68)),
        ).toBe(1.0)
    })

    it("もうかは現在 HP の省略時は1.0倍であること", () => {
        expect(getAttackerAttackModifier("Blaze", ctxOf("Flamethrower"))).toBe(
            1.0,
        )
    })

    it("もうかはほのお以外の技を1.5倍にしないこと", () => {
        expect(
            getAttackerAttackModifier("Blaze", ctxOf("Lumina-Crash", 67)),
        ).toBe(1.0)
    })

    it("しんりょくはHPが最大の1/3以下のくさ技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Overgrow", ctxOf("Energy-Ball", 67)),
        ).toBe(1.5)
    })

    it("しんりょくはHPが最大の1/3を超えると1.0倍であること", () => {
        expect(
            getAttackerAttackModifier("Overgrow", ctxOf("Energy-Ball", 68)),
        ).toBe(1.0)
    })

    it("しんりょくは現在 HP の省略時は1.0倍であること", () => {
        expect(
            getAttackerAttackModifier("Overgrow", ctxOf("Energy-Ball")),
        ).toBe(1.0)
    })

    it("げきりゅうはHPが最大の1/3以下のみず技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Torrent", ctxOf("Wave-Crash", 67)),
        ).toBe(1.5)
    })

    it("げきりゅうはHPが最大の1/3を超えると1.0倍であること", () => {
        expect(
            getAttackerAttackModifier("Torrent", ctxOf("Wave-Crash", 68)),
        ).toBe(1.0)
    })

    it("げきりゅうは現在 HP の省略時は1.0倍であること", () => {
        expect(getAttackerAttackModifier("Torrent", ctxOf("Wave-Crash"))).toBe(
            1.0,
        )
    })

    it("むしのしらせはHPが最大の1/3以下のむし技を1.5倍にすること", () => {
        expect(getAttackerAttackModifier("Swarm", ctxOf("Bug-Buzz", 67))).toBe(
            1.5,
        )
    })

    it("むしのしらせはHPが最大の1/3を超えると1.0倍であること", () => {
        expect(getAttackerAttackModifier("Swarm", ctxOf("Bug-Buzz", 68))).toBe(
            1.0,
        )
    })

    it("むしのしらせは現在 HP の省略時は1.0倍であること", () => {
        expect(getAttackerAttackModifier("Swarm", ctxOf("Bug-Buzz"))).toBe(1.0)
    })
})

describe("piercesProtectByAbility", () => {
    const contactCtx = resolveCombatContext({
        moveId: "Dragon-Claw",
        attacker: main,
        defender: main,
    })

    it("ふかしのこぶしは接触技でまもりを貫通すること", () => {
        expect(piercesProtectByAbility("Unseen-Fist", contactCtx)).toBe(true)
    })

    it("ふかしのこぶしは非接触技ではまもりを貫通しないこと", () => {
        expect(piercesProtectByAbility("Unseen-Fist", ctx)).toBe(false)
    })

    it("かんつうドリルは接触技でまもりを貫通すること", () => {
        expect(piercesProtectByAbility("Piercing-Drill", contactCtx)).toBe(true)
    })

    it("かんつうドリルは非接触技ではまもりを貫通しないこと", () => {
        expect(piercesProtectByAbility("Piercing-Drill", ctx)).toBe(false)
    })

    it("abilityIdがundefinedのときは貫通しないこと", () => {
        expect(piercesProtectByAbility(undefined, contactCtx)).toBe(false)
    })

    it("フックを持たないとくせいは貫通しないこと", () => {
        expect(piercesProtectByAbility("Speed-Boost", contactCtx)).toBe(false)
    })

    it("別のフックを持つとくせいは貫通しないこと", () => {
        expect(piercesProtectByAbility("Infiltrator", contactCtx)).toBe(false)
    })

    it("存在しないとくせいは貫通しないこと", () => {
        expect(
            piercesProtectByAbility(uncheckedId("Unknown"), contactCtx),
        ).toBe(false)
    })
})

const moveCtx = (
    moveId: MoveId,
    weatherId?: "Sunny" | "Rain" | "Sandstorm" | "Snow",
) =>
    resolveCombatContext({
        moveId,
        attacker: main,
        defender: main,
        ...(weatherId !== undefined && { weatherId }),
    })

describe("getAttackerPowerModifier: 技の性質で決まるとくせい", () => {
    it("がんじょうあごは噛む技を1.5倍にすること", () => {
        expect(getMovePowerModifier("Strong-Jaw", moveCtx("Crunch"))).toBe(
            6144 / 4096,
        )
    })

    it("がんじょうあごは噛まない技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Strong-Jaw", moveCtx("Dragon-Claw"))).toBe(
            1.0,
        )
    })

    it("メガランチャーは波動技を1.5倍にすること", () => {
        expect(
            getMovePowerModifier("Mega-Launcher", moveCtx("Aura-Sphere")),
        ).toBe(6144 / 4096)
    })

    it("メガランチャーは波動でない弾の技を1.0倍にすること", () => {
        expect(
            getMovePowerModifier("Mega-Launcher", moveCtx("Shadow-Ball")),
        ).toBe(1.0)
    })

    it("きれあじは切る技を1.5倍にすること", () => {
        expect(getMovePowerModifier("Sharpness", moveCtx("Psycho-Cut"))).toBe(
            6144 / 4096,
        )
    })

    it("きれあじは切らない接触技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Sharpness", moveCtx("Body-Slam"))).toBe(
            1.0,
        )
    })

    it("てつのこぶしはパンチ技を1.2倍にすること", () => {
        expect(getMovePowerModifier("Iron-Fist", moveCtx("Drain-Punch"))).toBe(
            4915 / 4096,
        )
    })

    it("てつのこぶしはパンチでない接触技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Iron-Fist", moveCtx("Dragon-Claw"))).toBe(
            1.0,
        )
    })

    it("すてみは反動技を1.2倍にすること", () => {
        expect(getMovePowerModifier("Reckless", moveCtx("Wave-Crash"))).toBe(
            4915 / 4096,
        )
    })

    it("すてみは反動の無い接触技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Reckless", moveCtx("Dragon-Claw"))).toBe(
            1.0,
        )
    })

    it("すてみは外したときに自傷する技も1.2倍にすること", () => {
        expect(
            getMovePowerModifier("Reckless", moveCtx("High-Jump-Kick")),
        ).toBe(4915 / 4096)
    })

    it("かたいツメは接触技を1.3倍にすること", () => {
        expect(
            getMovePowerModifier("Tough-Claws", moveCtx("Dragon-Claw")),
        ).toBe(5325 / 4096)
    })

    it("かたいツメは非接触技を1.0倍にすること", () => {
        expect(
            getMovePowerModifier("Tough-Claws", moveCtx("Flamethrower")),
        ).toBe(1.0)
    })

    it("パンクロックは音技を1.3倍にすること", () => {
        expect(getMovePowerModifier("Punk-Rock", moveCtx("Hyper-Voice"))).toBe(
            5325 / 4096,
        )
    })

    it("パンクロックは音でない技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Punk-Rock", moveCtx("Lumina-Crash"))).toBe(
            1.0,
        )
    })
})

describe("getAttackerPowerModifier: どくぼうそう", () => {
    const TOXIC_BOOST_POWER_MODIFIER = 8192 / 4096
    const ctxOf = (moveId: MoveId, status?: StatusCondition) =>
        resolveCombatContext({
            moveId,
            attacker: { ...main, ...(status !== undefined && { status }) },
            defender: main,
        })

    it("どく状態のどくぼうそうは物理技を2倍にすること", () => {
        expect(
            getMovePowerModifier("Toxic-Boost", ctxOf("Psycho-Cut", "poison")),
        ).toBe(TOXIC_BOOST_POWER_MODIFIER)
    })

    it("もうどく状態のどくぼうそうも物理技を2倍にすること", () => {
        expect(
            getMovePowerModifier(
                "Toxic-Boost",
                ctxOf("Psycho-Cut", "badly-poisoned"),
            ),
        ).toBe(TOXIC_BOOST_POWER_MODIFIER)
    })

    it("どく状態のどくぼうそうは特殊技を1.0倍にすること", () => {
        expect(
            getMovePowerModifier(
                "Toxic-Boost",
                ctxOf("Lumina-Crash", "poison"),
            ),
        ).toBe(1.0)
    })

    it("どく以外の状態異常のどくぼうそうは1.0倍にすること", () => {
        expect(
            getMovePowerModifier("Toxic-Boost", ctxOf("Psycho-Cut", "burn")),
        ).toBe(1.0)
    })

    it("状態異常でないどくぼうそうは1.0倍にすること", () => {
        expect(getMovePowerModifier("Toxic-Boost", ctxOf("Psycho-Cut"))).toBe(
            1.0,
        )
    })
})

describe("getAttackerPowerModifier: テクニシャン", () => {
    it("威力60の技を1.5倍にすること", () => {
        expect(
            getAttackerPowerModifier("Technician", moveCtx("Storm-Throw"), {
                power: 60,
            }),
        ).toBe(6144 / 4096)
    })

    it("威力60を超える技を1.0倍にすること", () => {
        expect(
            getAttackerPowerModifier("Technician", moveCtx("Psycho-Cut"), {
                power: 70,
            }),
        ).toBe(1.0)
    })

    it("その回の威力が60なら1.5倍にすること", () => {
        expect(
            getAttackerPowerModifier("Technician", moveCtx("Triple-Axel"), {
                power: 60,
            }),
        ).toBe(6144 / 4096)
    })

    it("その回の威力が61なら1.0倍であること", () => {
        expect(
            getAttackerPowerModifier("Technician", moveCtx("Triple-Axel"), {
                power: 61,
            }),
        ).toBe(1.0)
    })
})

describe("getAttackerPowerModifier: ちからずく", () => {
    it("追加効果のある技を1.3倍にすること", () => {
        expect(
            getMovePowerModifier("Sheer-Force", moveCtx("Flamethrower")),
        ).toBe(5325 / 4096)
    })

    it("追加効果の無い技を1.0倍にすること", () => {
        expect(
            getMovePowerModifier("Sheer-Force", moveCtx("Hyper-Voice")),
        ).toBe(1.0)
    })

    it("自分の能力が上がる技も1.3倍にすること", () => {
        expect(
            getMovePowerModifier("Sheer-Force", moveCtx("Flame-Charge")),
        ).toBe(5325 / 4096)
    })

    it("対象外のバインド技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Sheer-Force", moveCtx("Fire-Spin"))).toBe(
            1.0,
        )
    })
})

describe("getAttackerPowerModifier: すなのちから", () => {
    it("すなあらしのじめん技を1.3倍にすること", () => {
        expect(
            getAttackerPowerModifier(
                "Sand-Force",
                moveCtx("Earthquake", "Sandstorm"),
                { power: 100 },
            ),
        ).toBe(5325 / 4096)
    })

    it("すなあらしのいわ技も1.3倍にすること", () => {
        expect(
            getAttackerPowerModifier(
                "Sand-Force",
                {
                    ...ctx,
                    move: { ...(getMoves("Earthquake") as Move), type: "Rock" },
                    weatherId: "Sandstorm",
                },
                { power: 100 },
            ),
        ).toBe(5325 / 4096)
    })

    it("すなあらしのはがね技も1.3倍にすること", () => {
        expect(
            getAttackerPowerModifier(
                "Sand-Force",
                moveCtx("Heavy-Slam", "Sandstorm"),
                { power: 120 },
            ),
        ).toBe(5325 / 4096)
    })

    it("すなあらしでも対象外のタイプの技は1.0倍であること", () => {
        expect(
            getAttackerPowerModifier(
                "Sand-Force",
                moveCtx("Flamethrower", "Sandstorm"),
                { power: 90 },
            ),
        ).toBe(1.0)
    })

    it("天候が無ければ1.0倍であること", () => {
        expect(
            getAttackerPowerModifier("Sand-Force", moveCtx("Earthquake"), {
                power: 100,
            }),
        ).toBe(1.0)
    })

    it("すなあらし以外の天候では1.0倍であること", () => {
        expect(
            getAttackerPowerModifier(
                "Sand-Force",
                moveCtx("Earthquake", "Snow"),
                { power: 100 },
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerMoveTypeChange", () => {
    it.each([
        ["Aerilate", "Flying"],
        ["Pixilate", "Fairy"],
        ["Refrigerate", "Ice"],
        ["Dragonize", "Dragon"],
    ] as const)("%sはノーマル技を%sタイプに変えること", (abilityId, typeId) => {
        expect(
            getAttackerMoveTypeChange(
                abilityId,
                getMoves("Hyper-Voice") as Move,
            ),
        ).toStrictEqual({ typeId })
    })

    it("ノーマル以外の技と未登録の特性では変換しないこと", () => {
        expect(
            getAttackerMoveTypeChange(
                "Aerilate",
                getMoves("Flamethrower") as Move,
            ),
        ).toBeUndefined()
        expect(
            getAttackerMoveTypeChange(
                uncheckedId("Unknown"),
                getMoves("Hyper-Voice") as Move,
            ),
        ).toBeUndefined()
    })

    it("うるおいボイスは音の技をみずタイプに変えること", () => {
        expect(
            getAttackerMoveTypeChange(
                "Liquid-Voice",
                getMoves("Hyper-Voice") as Move,
            ),
        ).toStrictEqual({ typeId: "Water" })
    })

    it("うるおいボイスはノーマル以外の音の技もみずタイプに変えること", () => {
        expect(
            getAttackerMoveTypeChange(
                "Liquid-Voice",
                getMoves("Bug-Buzz") as Move,
            ),
        ).toStrictEqual({ typeId: "Water" })
    })

    it("うるおいボイスは音でない技のタイプを変えないこと", () => {
        expect(
            getAttackerMoveTypeChange(
                "Liquid-Voice",
                getMoves("Flamethrower") as Move,
            ),
        ).toBeUndefined()
    })
})

describe("getAttackerAttackModifier: 攻撃を上げるとくせい", () => {
    const statusCtx = (moveId: MoveId, status: StatusCondition) =>
        resolveCombatContext({
            moveId,
            attacker: { ...main, status },
            defender: main,
        })
    const plusMinusAllyCtx = (moveId: MoveId) =>
        resolveCombatContext({
            moveId,
            attacker: main,
            defender: main,
            attackerHasPlusMinusAlly: true,
        })

    it("やけどのこんじょうは物理技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Guts", statusCtx("Dragon-Claw", "burn")),
        ).toBe(6144 / 4096)
    })

    it("どくのこんじょうも物理技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier(
                "Guts",
                statusCtx("Dragon-Claw", "poison"),
            ),
        ).toBe(6144 / 4096)
    })

    it("状態異常でないこんじょうは1.0倍であること", () => {
        expect(getAttackerAttackModifier("Guts", moveCtx("Dragon-Claw"))).toBe(
            1.0,
        )
    })

    it("こんじょうは特殊技を1.5倍にしないこと", () => {
        expect(
            getAttackerAttackModifier(
                "Guts",
                statusCtx("Lumina-Crash", "burn"),
            ),
        ).toBe(1.0)
    })

    it("ちからもちは物理技を2倍にすること", () => {
        expect(
            getAttackerAttackModifier("Huge-Power", moveCtx("Dragon-Claw")),
        ).toBe(8192 / 4096)
    })

    it("ちからもちは特殊技を2倍にしないこと", () => {
        expect(getAttackerAttackModifier("Huge-Power", ctx)).toBe(1.0)
    })

    it("ヨガパワーも物理技を2倍にすること", () => {
        expect(
            getAttackerAttackModifier("Pure-Power", moveCtx("Dragon-Claw")),
        ).toBe(8192 / 4096)
    })

    it("にほんばれのサンパワーは特殊技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier(
                "Solar-Power",
                moveCtx("Lumina-Crash", "Sunny"),
            ),
        ).toBe(6144 / 4096)
    })

    it("サンパワーは天候が無いと1.0倍であること", () => {
        expect(getAttackerAttackModifier("Solar-Power", ctx)).toBe(1.0)
    })

    it("あめのサンパワーは1.0倍であること", () => {
        expect(
            getAttackerAttackModifier(
                "Solar-Power",
                moveCtx("Lumina-Crash", "Rain"),
            ),
        ).toBe(1.0)
    })

    it("にほんばれのサンパワーは物理技を1.5倍にしないこと", () => {
        expect(
            getAttackerAttackModifier(
                "Solar-Power",
                moveCtx("Dragon-Claw", "Sunny"),
            ),
        ).toBe(1.0)
    })

    it("味方がいるプラスは特殊技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier("Plus", plusMinusAllyCtx("Lumina-Crash")),
        ).toBe(6144 / 4096)
    })

    it("味方がいるプラスは物理技を1.5倍にしないこと", () => {
        expect(
            getAttackerAttackModifier("Plus", plusMinusAllyCtx("Dragon-Claw")),
        ).toBe(1.0)
    })

    it("味方がいるマイナスも特殊技を1.5倍にすること", () => {
        expect(
            getAttackerAttackModifier(
                "Minus",
                plusMinusAllyCtx("Lumina-Crash"),
            ),
        ).toBe(6144 / 4096)
    })

    it("味方がいるマイナスは物理技を1.5倍にしないこと", () => {
        expect(
            getAttackerAttackModifier("Minus", plusMinusAllyCtx("Dragon-Claw")),
        ).toBe(1.0)
    })
})

describe("ignoresBurnByAbility", () => {
    it("こんじょうはやけどの半減を無視すること", () => {
        expect(ignoresBurnByAbility("Guts", ctx)).toBe(true)
    })

    it("abilityIdがundefinedのときは無視しないこと", () => {
        expect(ignoresBurnByAbility(undefined, ctx)).toBe(false)
    })

    it("フックを持たないとくせいは無視しないこと", () => {
        expect(ignoresBurnByAbility("Speed-Boost", ctx)).toBe(false)
    })

    it("attackerフックはあるがignoresBurnを持たないとくせいは無視しないこと", () => {
        expect(ignoresBurnByAbility("Huge-Power", ctx)).toBe(false)
    })

    it("未登録のabilityIdは無視しないこと", () => {
        expect(ignoresBurnByAbility(uncheckedId("Unknown"), ctx)).toBe(false)
    })
})

describe("getAttackerPowerModifier: はがねのせいしん", () => {
    const steelCtx = resolveCombatContext({
        moveId: "Heavy-Slam",
        attacker: main,
        defender: main,
    })

    it("はがねのせいしんははがね技を1.5倍にすること", () => {
        expect(getMovePowerModifier("Steely-Spirit", steelCtx)).toBe(
            6144 / 4096,
        )
    })

    it("はがねのせいしんははがね以外の技を1.5倍にしないこと", () => {
        expect(getMovePowerModifier("Steely-Spirit", ctx)).toBe(1.0)
    })
})

describe("getAttackerPowerModifier: ほのおのたてがみ", () => {
    const FIRE_MANE_POWER_MODIFIER = 6144 / 4096
    const NO_POWER_MODIFIER = 1
    const ctxOf = (moveId: MoveId) =>
        resolveCombatContext({ moveId, attacker: main, defender: main })

    it("ほのおのたてがみはほのお技を1.5倍にすること", () => {
        expect(getMovePowerModifier("Fire-Mane", ctxOf("Flamethrower"))).toBe(
            FIRE_MANE_POWER_MODIFIER,
        )
    })

    it("ほのおのたてがみは物理のほのお技も1.5倍にすること", () => {
        expect(getMovePowerModifier("Fire-Mane", ctxOf("Flame-Charge"))).toBe(
            FIRE_MANE_POWER_MODIFIER,
        )
    })

    it("ほのおのたてがみはほのお以外の技を1.0倍にすること", () => {
        expect(getMovePowerModifier("Fire-Mane", ctxOf("Hyper-Voice"))).toBe(
            NO_POWER_MODIFIER,
        )
    })
})

describe("getAttackerPowerModifier: そうだいしょう", () => {
    const faintedAlliesCtx = (attackerFaintedAllies: number) =>
        resolveCombatContext({
            moveId: "Zen-Headbutt",
            attacker: main,
            defender: main,
            attackerFaintedAllies,
        })

    it("ひんしの味方がいなければ1.0倍であること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(0)),
        ).toBe(1.0)
    })

    it("ひんしの味方1匹で1.1倍にすること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(1)),
        ).toBe(4506 / 4096)
    })

    it("ひんしの味方2匹で1.2倍にすること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(2)),
        ).toBe(4915 / 4096)
    })

    it("ひんしの味方3匹で1.3倍にすること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(3)),
        ).toBe(5325 / 4096)
    })

    it("ひんしの味方4匹で1.4倍にすること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(4)),
        ).toBe(5734 / 4096)
    })

    it("ひんしの味方5匹で1.5倍にすること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(5)),
        ).toBe(6144 / 4096)
    })

    it("ひんしの味方6匹でも1.5倍で頭打ちになること", () => {
        expect(
            getMovePowerModifier("Supreme-Overlord", faintedAlliesCtx(6)),
        ).toBe(6144 / 4096)
    })
})

describe("getAttackerPowerModifier: とうそうしん", () => {
    const genderedCtx = (attackerGender?: Gender, defenderGender?: Gender) =>
        resolveCombatContext({
            moveId: "Zen-Headbutt",
            attacker: { ...main, gender: attackerGender },
            defender: { ...main, gender: defenderGender },
        })

    it("同性の相手には1.25倍にすること", () => {
        expect(
            getMovePowerModifier("Rivalry", genderedCtx("male", "male")),
        ).toBe(5120 / 4096)
    })

    it("雌どうしでも1.25倍にすること", () => {
        expect(
            getMovePowerModifier("Rivalry", genderedCtx("female", "female")),
        ).toBe(5120 / 4096)
    })

    it("異性の相手には0.75倍にすること", () => {
        expect(
            getMovePowerModifier("Rivalry", genderedCtx("male", "female")),
        ).toBe(3072 / 4096)
    })

    it("相手が無性別なら1.0倍であること", () => {
        expect(
            getMovePowerModifier("Rivalry", genderedCtx("male", "genderless")),
        ).toBe(1.0)
    })

    it("自分が無性別なら1.0倍であること", () => {
        expect(
            getMovePowerModifier(
                "Rivalry",
                genderedCtx("genderless", "female"),
            ),
        ).toBe(1.0)
    })

    it("性別の入力が無ければ1.0倍であること", () => {
        expect(getMovePowerModifier("Rivalry", genderedCtx())).toBe(1.0)
    })
})

describe("getAttackerPowerModifier: アナライズ", () => {
    const movingLastCtx = (attackerMovingLast: boolean) =>
        resolveCombatContext({
            moveId: "Zen-Headbutt",
            attacker: main,
            defender: main,
            attackerMovingLast,
        })

    it("最後に行動するなら1.3倍にすること", () => {
        expect(getMovePowerModifier("Analytic", movingLastCtx(true))).toBe(
            5325 / 4096,
        )
    })

    it("最後に行動しなければ1.0倍であること", () => {
        expect(getMovePowerModifier("Analytic", movingLastCtx(false))).toBe(1.0)
    })
})

describe("getAllyPowerModifier", () => {
    const steelCtx = resolveCombatContext({
        moveId: "Heavy-Slam",
        attacker: main,
        defender: main,
    })

    it("味方のはがねのせいしんははがね技を1.5倍にすること", () => {
        expect(
            getAllyPowerModifier({
                ...steelCtx,
                attackerHasSteelySpiritAlly: true,
            }),
        ).toBe(6144 / 4096)
    })

    it("味方のはがねのせいしんははがね以外の技を1.5倍にしないこと", () => {
        expect(
            getAllyPowerModifier({
                ...ctx,
                attackerHasSteelySpiritAlly: true,
            }),
        ).toBe(1.0)
    })

    it("味方がいなければはがね技を1.5倍にしないこと", () => {
        expect(
            getAllyPowerModifier({
                ...steelCtx,
                attackerHasSteelySpiritAlly: false,
            }),
        ).toBe(1.0)
    })
})

describe("getFieldPowerModifier", () => {
    it("攻撃側のフェアリーオーラはフェアリー技を5448/4096倍にすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dazzling-Gleam",
            attacker: build("Espathra", "Fairy-Aura"),
            defender: build("Espathra", "Speed-Boost"),
        })
        expect(getFieldPowerModifier(ctx)).toBe(5448 / 4096)
    })

    it("防御側のフェアリーオーラもフェアリー技を5448/4096倍にすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dazzling-Gleam",
            attacker: build("Espathra", "Speed-Boost"),
            defender: build("Espathra", "Fairy-Aura"),
        })
        expect(getFieldPowerModifier(ctx)).toBe(5448 / 4096)
    })

    it("両方がフェアリーオーラでも5448/4096倍のままであること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dazzling-Gleam",
            attacker: build("Espathra", "Fairy-Aura"),
            defender: build("Espathra", "Fairy-Aura"),
        })
        expect(getFieldPowerModifier(ctx)).toBe(5448 / 4096)
    })

    it("フェアリー技でなければ1.0倍であること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: build("Espathra", "Fairy-Aura"),
            defender: build("Espathra", "Speed-Boost"),
        })
        expect(getFieldPowerModifier(ctx)).toBe(1.0)
    })

    it("どちらも持たなければ1.0倍であること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dazzling-Gleam",
            attacker: build("Espathra", "Speed-Boost"),
            defender: build("Espathra", "Speed-Boost"),
        })
        expect(getFieldPowerModifier(ctx)).toBe(1.0)
    })

    describe("場のほかのポケモンのフェアリーオーラ", () => {
        const FAIRY_AURA_MODIFIER = 5448 / 4096
        const NO_MODIFIER = 1
        const fieldPowerModifierOf = (
            moveId: MoveId,
            fairyAuraOnField: boolean,
        ) =>
            getFieldPowerModifier(
                resolveCombatContext({
                    moveId,
                    attacker: build("Espathra", "Speed-Boost"),
                    defender: build("Espathra", "Speed-Boost"),
                    fairyAuraOnField,
                }),
            )

        it("フェアリー技を5448/4096倍にすること", () => {
            expect(fieldPowerModifierOf("Dazzling-Gleam", true)).toBe(
                FAIRY_AURA_MODIFIER,
            )
        })

        it("フェアリー技でなければ1.0倍であること", () => {
            expect(fieldPowerModifierOf("Lumina-Crash", true)).toBe(NO_MODIFIER)
        })

        it("falseならフェアリー技も1.0倍であること", () => {
            expect(fieldPowerModifierOf("Dazzling-Gleam", false)).toBe(
                NO_MODIFIER,
            )
        })
    })
})

describe("getAttackerAttackFloorModifier: はりきり", () => {
    const physicalCtx = resolveCombatContext({
        moveId: "Dragon-Claw",
        attacker: main,
        defender: main,
    })

    it("はりきりは物理技を1.5倍にすること", () => {
        expect(getAttackerAttackFloorModifier("Hustle", physicalCtx)).toBe(
            6144 / 4096,
        )
    })

    it("はりきりは特殊技を1.5倍にしないこと", () => {
        expect(getAttackerAttackFloorModifier("Hustle", ctx)).toBe(1.0)
    })
})

describe("getAttackerWeatherOverride", () => {
    it("メガソーラーはにほんばれを返すこと", () => {
        expect(getAttackerWeatherOverride("Mega-Sol")).toBe("Sunny")
    })

    it("天候を差し替えないとくせいはundefinedを返すこと", () => {
        expect(getAttackerWeatherOverride("Speed-Boost")).toBe(undefined)
    })
})

describe("getAttackerTypes", () => {
    const psychicMove = getMoves("Lumina-Crash") as Move
    const dragonMove = getMoves("Dragon-Claw") as Move

    it("へんげんじざいは技のタイプだけを返すこと", () => {
        expect(
            getAttackerTypes("Protean", {
                move: psychicMove,
                types: ["Normal"],
                liberoOrProteanUsed: false,
            }),
        ).toStrictEqual(["Psychic"])
    })

    it("リベロも技のタイプだけを返すこと", () => {
        expect(
            getAttackerTypes("Libero", {
                move: dragonMove,
                types: ["Normal"],
                liberoOrProteanUsed: false,
            }),
        ).toStrictEqual(["Dragon"])
    })

    it("タイプを変えるフックを持たないとくせいはundefinedを返すこと", () => {
        expect(
            getAttackerTypes("Speed-Boost", {
                move: psychicMove,
                types: ["Normal"],
                liberoOrProteanUsed: false,
            }),
        ).toBe(undefined)
    })

    it("abilityIdがundefinedのときはundefinedを返すこと", () => {
        expect(
            getAttackerTypes(undefined, {
                move: psychicMove,
                types: ["Normal"],
                liberoOrProteanUsed: false,
            }),
        ).toBe(undefined)
    })

    it("未登録のabilityIdはundefinedを返すこと", () => {
        expect(
            getAttackerTypes(uncheckedId("Unknown"), {
                move: psychicMove,
                types: ["Normal"],
                liberoOrProteanUsed: false,
            }),
        ).toBe(undefined)
    })

    it("発動済みのリベロはundefinedを返すこと", () => {
        expect(
            getAttackerTypes("Libero", {
                move: dragonMove,
                types: ["Normal"],
                liberoOrProteanUsed: true,
            }),
        ).toBe(undefined)
    })

    it("発動済みのへんげんじざいもundefinedを返すこと", () => {
        expect(
            getAttackerTypes("Protean", {
                move: psychicMove,
                types: ["Normal"],
                liberoOrProteanUsed: true,
            }),
        ).toBe(undefined)
    })

    describe("使用者が技のタイプを持たないと失敗する技", () => {
        const TYPE_CHANGING_ABILITIES = [
            { name: "へんげんじざい", abilityId: "Protean" },
            { name: "リベロ", abilityId: "Libero" },
        ] as const
        const TYPE_REQUIRING_MOVES = [
            { moveName: "もえつきる", moveId: "Burn-Up", type: "Fire" },
            {
                moveName: "でんこうそうげき",
                moveId: "Double-Shock",
                type: "Electric",
            },
        ] as const
        const cases = TYPE_CHANGING_ABILITIES.flatMap((ability) =>
            TYPE_REQUIRING_MOVES.map((move) => ({ ...ability, ...move })),
        )
        const typesAfter = (
            abilityId: AbilityId,
            moveId: MoveId,
            types: readonly TypeId[],
        ) =>
            getAttackerTypes(abilityId, {
                move: getMoves(moveId) as Move,
                types,
                liberoOrProteanUsed: false,
            })

        it.each(
            cases,
        )("$nameは、$moveNameのタイプを持たなければundefinedを返すこと", ({
            abilityId,
            moveId,
        }) => {
            expect(typesAfter(abilityId, moveId, ["Water", "Dark"])).toBe(
                undefined,
            )
        })

        it.each(
            cases,
        )("$nameは、タイプをすべて失っていても$moveNameでundefinedを返すこと", ({
            abilityId,
            moveId,
        }) => {
            expect(typesAfter(abilityId, moveId, [])).toBe(undefined)
        })

        it.each(
            cases,
        )("$nameは、$moveNameのタイプを含む複合タイプなら技のタイプだけを返すこと", ({
            abilityId,
            moveId,
            type,
        }) => {
            expect(
                typesAfter(abilityId, moveId, [type, "Flying"]),
            ).toStrictEqual([type])
        })

        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameは、失敗の条件が無いほのお技なら元のタイプに関係なくほのおを返すこと", ({
            abilityId,
        }) => {
            expect(
                typesAfter(abilityId, "Flamethrower", ["Water"]),
            ).toStrictEqual(["Fire"])
        })

        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameは、失敗の条件が使用者のタイプでないポルターガイストなら元のタイプに関係なくゴーストを返すこと", ({
            abilityId,
        }) => {
            expect(
                typesAfter(abilityId, "Poltergeist", ["Water"]),
            ).toStrictEqual(["Ghost"])
        })
    })
})

describe("getDefenderAttackModifier", () => {
    const fireCtx = moveCtx("Flamethrower")
    const iceCtx = moveCtx("Freeze-Dry")

    it("あついしぼうはほのお技の攻撃を半分にすること", () => {
        expect(getDefenderAttackModifier("Thick-Fat", fireCtx)).toBe(
            2048 / 4096,
        )
    })

    it("あついしぼうはこおり技の攻撃も半分にすること", () => {
        expect(getDefenderAttackModifier("Thick-Fat", iceCtx)).toBe(2048 / 4096)
    })

    it("あついしぼうはほのお・こおり以外の技の攻撃を下げないこと", () => {
        expect(getDefenderAttackModifier("Thick-Fat", ctx)).toBe(1.0)
    })

    it("すいほうはほのお技の攻撃を半分にすること", () => {
        expect(getDefenderAttackModifier("Water-Bubble", fireCtx)).toBe(
            2048 / 4096,
        )
    })

    it("すいほうはこおり技の攻撃を下げないこと", () => {
        expect(getDefenderAttackModifier("Water-Bubble", iceCtx)).toBe(1.0)
    })

    it("たいねつはほのお技の攻撃を半分にすること", () => {
        expect(getDefenderAttackModifier("Heatproof", fireCtx)).toBe(
            2048 / 4096,
        )
    })

    it("たいねつはほのお以外の技の攻撃を下げないこと", () => {
        expect(
            getDefenderAttackModifier("Heatproof", moveCtx("Air-Slash")),
        ).toBe(1.0)
    })

    it("きよめのしおはゴースト技の攻撃を半分にすること", () => {
        expect(
            getDefenderAttackModifier(
                "Purifying-Salt",
                moveCtx("Phantom-Force"),
            ),
        ).toBe(2048 / 4096)
    })

    it("きよめのしおはゴースト以外の技の攻撃を下げないこと", () => {
        expect(
            getDefenderAttackModifier("Purifying-Salt", moveCtx("Liquidation")),
        ).toBe(1.0)
    })
})

describe("getAttackerAttackModifier: すいほう", () => {
    const waterCtx = moveCtx("Wave-Crash")

    it("すいほうはみず技の攻撃を2倍にすること", () => {
        expect(getAttackerAttackModifier("Water-Bubble", waterCtx)).toBe(
            8192 / 4096,
        )
    })

    it("すいほうはみず技の威力を変えないこと", () => {
        expect(getMovePowerModifier("Water-Bubble", waterCtx)).toBe(1.0)
    })

    it("すいほうはみず以外の技の攻撃を上げないこと", () => {
        expect(getAttackerAttackModifier("Water-Bubble", ctx)).toBe(1.0)
    })
})

describe("getDefenderDefenseModifier: ふしぎなうろこ", () => {
    const ctxOf = (moveId: MoveId, defenderStatus?: StatusCondition) =>
        resolveCombatContext({
            moveId,
            attacker: main,
            defender: { ...main, status: defenderStatus },
        })

    it("まひのふしぎなうろこは物理技の防御を1.5倍にすること", () => {
        expect(
            getDefenderDefenseModifier(
                "Marvel-Scale",
                ctxOf("Dragon-Claw", "paralysis"),
            ),
        ).toBe(6144 / 4096)
    })

    it("やけどのふしぎなうろこも物理技の防御を1.5倍にすること", () => {
        expect(
            getDefenderDefenseModifier(
                "Marvel-Scale",
                ctxOf("Dragon-Claw", "burn"),
            ),
        ).toBe(6144 / 4096)
    })

    it("状態異常でないふしぎなうろこは1.0倍であること", () => {
        expect(
            getDefenderDefenseModifier("Marvel-Scale", ctxOf("Dragon-Claw")),
        ).toBe(1.0)
    })

    it("ふしぎなうろこは特殊技の防御を上げないこと", () => {
        expect(
            getDefenderDefenseModifier(
                "Marvel-Scale",
                ctxOf("Lumina-Crash", "paralysis"),
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderDefenseModifier: ファーコート", () => {
    it("ファーコートは物理技の防御を2倍にすること", () => {
        expect(
            getDefenderDefenseModifier("Fur-Coat", {
                ...ctx,
                move: getMoves("Dragon-Claw") as Move,
            }),
        ).toBe(8192 / 4096)
    })

    it("ファーコートは特殊技の防御を上げないこと", () => {
        expect(
            getDefenderDefenseModifier("Fur-Coat", {
                ...ctx,
                move: getMoves("Lumina-Crash") as Move,
            }),
        ).toBe(1.0)
    })
})

describe("getDefenderDamageModifier: フィルター", () => {
    const filterCtx = (moveId: MoveId) =>
        resolveCombatContext({
            moveId,
            attacker: main,
            defender: build("Hippowdon", "Filter"),
        })

    it("フィルターは効果抜群のとき3072/4096であること", () => {
        expect(
            getDefenderDamageModifier(
                "Filter",
                filterCtx("Energy-Ball"),
                2,
                FIRST_HIT_INDEX,
            ),
        ).toBe(3072 / 4096)
    })

    it("フィルターは等倍のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Filter",
                filterCtx("Lumina-Crash"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })

    it("フィルターはいまひとつのとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Filter",
                filterCtx("Venoshock"),
                0.5,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderDamageModifier: はどうのぼうご", () => {
    it("はどうのぼうごは接触技のとき2048/4096であること", () => {
        expect(
            getDefenderDamageModifier(
                "Aura-Guard",
                moveCtx("Dragon-Claw"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(2048 / 4096)
    })

    it("はどうのぼうごはフラグを持たない技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Aura-Guard",
                moveCtx("Earthquake"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })

    it("はどうのぼうごは接触しないフラグの技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Aura-Guard",
                moveCtx("Psycho-Cut"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderDamageModifier: パンクロック", () => {
    it("パンクロックは音技のとき2048/4096であること", () => {
        expect(
            getDefenderDamageModifier(
                "Punk-Rock",
                moveCtx("Hyper-Voice"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(2048 / 4096)
    })

    it("パンクロックは音技でない特殊技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Punk-Rock",
                moveCtx("Lumina-Crash"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })

    it("パンクロックは接触技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Punk-Rock",
                moveCtx("Dragon-Claw"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderDamageModifier: もふもふ", () => {
    it("もふもふは接触技のとき2048/4096であること", () => {
        expect(
            getDefenderDamageModifier(
                "Fluffy",
                moveCtx("Zen-Headbutt"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(2048 / 4096)
    })

    it("もふもふはほのお技のとき8192/4096であること", () => {
        expect(
            getDefenderDamageModifier(
                "Fluffy",
                moveCtx("Flamethrower"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(8192 / 4096)
    })

    it("もふもふは接触するほのお技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Fluffy",
                moveCtx("Flare-Blitz"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })

    it("もふもふは接触しないほのお以外の技のとき1.0倍であること", () => {
        expect(
            getDefenderDamageModifier(
                "Fluffy",
                moveCtx("Earthquake"),
                1,
                FIRST_HIT_INDEX,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderDefenseModifier: くさのけがわ", () => {
    const grassPeltContext = (moveId: MoveId, terrainId?: "Grassy-Terrain") =>
        resolveCombatContext({
            moveId,
            attacker: main,
            defender: main,
            ...(terrainId !== undefined && { terrainId }),
        })

    it("グラスフィールドでは物理技への防御を1.5倍にすること", () => {
        expect(
            getDefenderDefenseModifier(
                "Grass-Pelt",
                grassPeltContext("Dragon-Claw", "Grassy-Terrain"),
            ),
        ).toBe(6144 / 4096)
    })

    it("フィールドがない場合と特殊技には適用しないこと", () => {
        expect(
            getDefenderDefenseModifier(
                "Grass-Pelt",
                grassPeltContext("Dragon-Claw"),
            ),
        ).toBe(1.0)
        expect(
            getDefenderDefenseModifier(
                "Grass-Pelt",
                grassPeltContext("Lumina-Crash", "Grassy-Terrain"),
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerAttackModifier: はりこみ", () => {
    it("交代で出てきた相手には攻撃を2倍にすること", () => {
        const stakeoutCtx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: main,
            defender: main,
            defenderSwitchedIn: true,
        })
        expect(getAttackerAttackModifier("Stakeout", stakeoutCtx)).toBe(
            8192 / 4096,
        )
    })

    it("交代で出てきていない相手には適用しないこと", () => {
        expect(
            getAttackerAttackModifier("Stakeout", moveCtx("Dragon-Claw")),
        ).toBe(1.0)
    })
})

// M-C 時点の情報源の特性一覧（日本語版）の 215 件と、別の情報源の図鑑で M-D のポケモンと
// メガが持つとくせいのうち、未登録だった 13 件。英語版の一覧の 314 件は解禁されていないポケモンの
// とくせいも含むため採らない
const REGISTERED_ABILITY_COUNT = 228

// M-D で増えたポケモンとメガが持ち、M-C までに登録していなかったとくせい
const REGULATION_MD_ABILITY_IDS = [
    "Toxic-Boost",
    "Color-Change",
    "Download",
    "Slow-Start",
    "Battle-Bond",
    "Transistor",
    "Dragons-Maw",
    "Costar",
    "Water-Veil",
    "Commander",
    "Storm-Drain",
    "Water-Compaction",
    "Special-Order",
]

const NEW_ABILITY_IDS = [
    "Aura-Guard",
    "Eelevate",
    "Fire-Mane",
    "Mega-Sol",
    "Dragonize",
    "Piercing-Drill",
    "Spicy-Spray",
]

// abilityHooks に載らず、ID の文字列と直接比べて判定しているとくせい
const SPECIAL_CASED_ABILITY_IDS = ["Parental-Bond", "Sniper"]

describe("abilities.json のデータ整合性", () => {
    it("登録件数がM-Dで使えるとくせいの全件であること", () => {
        expect(Object.keys(abilitiesJson)).toHaveLength(
            REGISTERED_ABILITY_COUNT,
        )
    })

    it("日本語名と英語名が空でないこと", () => {
        const invalid = Object.entries(abilitiesJson)
            .filter(([, { name }]) => name.ja === "" || name.en === "")
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名が重複しないこと", () => {
        const names = Object.values(abilitiesJson).map(({ name }) => name.ja)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })

    it("チャンピオンズの新とくせいが登録されていること", () => {
        const missing = NEW_ABILITY_IDS.filter(
            (id) => !Object.hasOwn(abilitiesJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    it("M-Dで増えたポケモンとメガのとくせいが登録されていること", () => {
        const missing = REGULATION_MD_ABILITY_IDS.filter(
            (id) => !Object.hasOwn(abilitiesJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    it("IDの文字列で判定しているとくせいが登録されていること", () => {
        const missing = SPECIAL_CASED_ABILITY_IDS.filter(
            (id) => !Object.hasOwn(abilitiesJson, id),
        )
        expect(missing).toStrictEqual([])
    })
})

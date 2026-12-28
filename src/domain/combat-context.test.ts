import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import {
    changeAbilitiesOnContact,
    changeRank,
    markDefenderDamaged,
    type ResolvedCombatContext,
    rankMultiplier,
    resolveCombatContext,
    resolveConsecutiveUses,
    resolveCurrentHp,
} from "@/domain/combat-context"
import type { MoveId } from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import type { TypeId } from "@/domain/type"
import type { WeatherId } from "@/domain/weather"

const espathra = (): PokemonReal =>
    pokemon({
        pokemonId: "Espathra",
        sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
        natureId: "Timid",
        abilityId: "Speed-Boost",
    }) as PokemonReal

describe("combat context resolution", () => {
    it("指定された状態を保ち、省略された現在 HP と能力ランクを既定値で補う", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: {
                ...espathra(),
                currentHp: 50,
                status: "paralysis",
                ranks: { a: 2, c: -1 },
            },
            defender: espathra(),
        })

        expect(ctx.moveId).toBe("Lumina-Crash")
        expect(ctx.move.name.en).toBe("Lumina Crash")
        expect(ctx.attacker.currentHp).toBe(50)
        expect(ctx.attacker.status).toBe("paralysis")
        expect(ctx.attacker.ranks).toStrictEqual({
            a: 2,
            b: 0,
            c: -1,
            d: 0,
            s: 0,
        })
        expect(ctx.attackerConsecutiveUses).toBe(1)
        expect(ctx.defender.currentHp).toBe(espathra().realStats.h)
        expect(ctx.defender.ranks).toStrictEqual({
            a: 0,
            b: 0,
            c: 0,
            d: 0,
            s: 0,
        })
    })

    it("技 ID に対応する技が存在しなければ拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: uncheckedId("Unknown"),
                attacker: espathra(),
                defender: espathra(),
            }),
        ).toThrow("Invalid moveId: Unknown")
    })

    it("ウェザーボールは天候でタイプを変え、天候が無くても特性ではタイプを変えない", () => {
        const skinContext = resolveCombatContext({
            moveId: "Weather-Ball",
            attacker: { ...espathra(), abilityId: "Aerilate" },
            defender: espathra(),
        })
        expect(skinContext.baseMove.type).toBe("Normal")
        expect(skinContext.move.type).toBe("Normal")
        expect(skinContext.moveTypeChangedByWeather).toBe(false)
        expect(skinContext.moveTypeChangedByAbility).toBe(false)

        const rainContext = resolveCombatContext({
            moveId: "Weather-Ball",
            attacker: { ...espathra(), abilityId: "Aerilate" },
            defender: espathra(),
            weatherId: "Rain",
        })
        expect(rainContext.baseMove.type).toBe("Normal")
        expect(rainContext.move.type).toBe("Water")
        expect(rainContext.moveTypeChangedByWeather).toBe(true)
        expect(rainContext.moveTypeChangedByAbility).toBe(false)
    })

    it.each([
        "Aerilate",
        "Pixilate",
        "Refrigerate",
        "Dragonize",
    ] as const)("だいちのはどうはフィールドでタイプを変え、フィールドが無くても%sではタイプを変えない", (abilityId) => {
        const noTerrainContext = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: { ...espathra(), abilityId },
            defender: espathra(),
        })
        expect(noTerrainContext.move.type).toBe("Normal")
        expect(noTerrainContext.moveTypeChangedByTerrain).toBe(false)
        expect(noTerrainContext.moveTypeChangedByAbility).toBe(false)

        const electricContext = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: { ...espathra(), abilityId },
            defender: espathra(),
            terrainId: "Electric-Terrain",
        })
        expect(electricContext.baseMove.type).toBe("Normal")
        expect(electricContext.move.type).toBe("Electric")
        expect(electricContext.moveTypeChangedByTerrain).toBe(true)
        expect(electricContext.moveTypeChangedByAbility).toBe(false)
    })

    it("地面にいない使用者はフィールドで技タイプが変わらない", () => {
        const corviknight = pokemon({
            pokemonId: "Corviknight",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
            abilityId: "Pressure",
        }) as PokemonReal
        const ctx = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: corviknight,
            defender: espathra(),
            terrainId: "Electric-Terrain",
        })
        expect(ctx.move.type).toBe("Normal")
        expect(ctx.moveTypeChangedByTerrain).toBe(false)
    })

    it("使用者のすがた、次に特性の順で技タイプを解決する", () => {
        const formContext = resolveCombatContext({
            moveId: "Raging-Bull",
            attacker: pokemon({
                pokemonId: "Paldean-Tauros-Blaze-Breed",
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                natureId: "Adamant",
                abilityId: "Aerilate",
            }) as PokemonReal,
            defender: espathra(),
        })
        expect(formContext.baseMove.type).toBe("Normal")
        expect(formContext.move.type).toBe("Fire")
        expect(formContext.moveTypeChangedByAbility).toBe(false)

        const skinContext = resolveCombatContext({
            moveId: "Raging-Bull",
            attacker: pokemon({
                pokemonId: "Metagross",
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                natureId: "Adamant",
                abilityId: "Aerilate",
            }) as PokemonReal,
            defender: espathra(),
        })
        expect(skinContext.baseMove.type).toBe("Normal")
        expect(skinContext.move.type).toBe("Flying")
        expect(skinContext.moveTypeChangedByAbility).toBe(true)
    })

    it("オーラぐるまははらぺこもようだけあくタイプになる", () => {
        const fullBellyContext = resolveCombatContext({
            moveId: "Aura-Wheel",
            attacker: pokemon({
                pokemonId: "Morpeko",
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                natureId: "Adamant",
                abilityId: "Hunger-Switch",
            }) as PokemonReal,
            defender: espathra(),
        })
        expect(fullBellyContext.move.type).toBe("Electric")

        const hangryContext = resolveCombatContext({
            moveId: "Aura-Wheel",
            attacker: pokemon({
                pokemonId: "Morpeko-Hangry-Mode",
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                natureId: "Adamant",
                abilityId: "Hunger-Switch",
            }) as PokemonReal,
            defender: espathra(),
        })
        expect(hangryContext.move.type).toBe("Dark")
    })

    it("Object.prototype 由来の使用者 ID では技タイプが変わらない", () => {
        const ctx = resolveCombatContext({
            moveId: "Raging-Bull",
            attacker: { ...espathra(), pokemonId: uncheckedId("constructor") },
            defender: espathra(),
        })
        expect(ctx.move.type).toBe("Normal")
    })

    it.each([
        "Libero",
        "Protean",
    ] as const)("%s は攻撃側を使用技の単タイプにする", (abilityId) => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId },
            defender: espathra(),
        })
        expect(ctx.attacker.types).toStrictEqual(["Psychic"])
    })

    it("複合タイプの攻撃側も使用技の単タイプにする", () => {
        const corviknight = pokemon({
            pokemonId: "Corviknight",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
            abilityId: "Libero",
        }) as PokemonReal
        const ctx = resolveCombatContext({
            moveId: "Grass-Knot",
            attacker: corviknight,
            defender: espathra(),
        })
        expect(ctx.attacker.types).toStrictEqual(["Grass"])
    })

    it("技タイプを解決してから攻撃側のタイプを差し替える", () => {
        const ctx = resolveCombatContext({
            moveId: "Weather-Ball",
            attacker: { ...espathra(), abilityId: "Protean" },
            defender: espathra(),
            weatherId: "Sunny",
        })
        expect(ctx.attacker.types).toStrictEqual(["Fire"])
    })

    it("タイプを変える特性でなければ攻撃側と防御側のタイプを変えない", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Libero" },
        })
        expect(ctx.attacker.types).toStrictEqual(espathra().types)
        expect(ctx.defender.types).toStrictEqual(espathra().types)
    })

    it("発動済みの入力が無ければリベロは攻撃側のタイプを差し替えること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: { ...espathra(), abilityId: "Libero" },
            defender: espathra(),
        })
        expect(ctx.attacker.types).toStrictEqual(["Dragon"])
    })

    it("発動済みならリベロは攻撃側のタイプを差し替えないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: { ...espathra(), abilityId: "Libero" },
            defender: espathra(),
            attackerLiberoOrProteanUsed: true,
        })
        expect(ctx.attacker.types).toStrictEqual(espathra().types)
    })

    it("ぎたいは攻撃側をフィールドのタイプにすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: { ...espathra(), abilityId: "Mimicry" },
            defender: espathra(),
            terrainId: "Electric-Terrain",
        })
        expect(ctx.attacker.types).toStrictEqual(["Electric"])
    })

    it("発動済みの入力はぎたいのタイプ変更を止めないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: { ...espathra(), abilityId: "Mimicry" },
            defender: espathra(),
            terrainId: "Electric-Terrain",
            attackerLiberoOrProteanUsed: true,
        })
        expect(ctx.attacker.types).toStrictEqual(["Electric"])
    })

    it("ぎたいは防御側をフィールドのタイプにすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Mimicry" },
            terrainId: "Misty-Terrain",
        })
        expect(ctx.defender.types).toStrictEqual(["Fairy"])
    })

    it("かたやぶりでも防御側のぎたいは元のタイプに戻らないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: { ...espathra(), abilityId: "Mold-Breaker" },
            defender: { ...espathra(), abilityId: "Mimicry" },
            terrainId: "Misty-Terrain",
        })
        expect(ctx.defender.types).toStrictEqual(["Fairy"])
    })

    it("フィールドが無ければぎたいは元のタイプのままであること", () => {
        const ctx = resolveCombatContext({
            moveId: "Dragon-Claw",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Mimicry" },
        })
        expect(ctx.defender.types).toStrictEqual(espathra().types)
    })

    it("えんかくは実効技から接触の旗を外す", () => {
        const ctx = resolveCombatContext({
            moveId: "Zen-Headbutt",
            attacker: { ...espathra(), abilityId: "Long-Reach" },
            defender: espathra(),
        })
        expect(ctx.baseMove.flags).toContain("contact")
        expect(ctx.move.flags).not.toContain("contact")
    })

    it("えんかくは接触以外の旗を残す", () => {
        const ctx = resolveCombatContext({
            moveId: "Drain-Punch",
            attacker: { ...espathra(), abilityId: "Long-Reach" },
            defender: espathra(),
        })
        expect(ctx.move.flags).toContain("punch")
        expect(ctx.move.flags).not.toContain("contact")
    })

    it("えんかくは接触しない技の旗を変えない", () => {
        const ctx = resolveCombatContext({
            moveId: "Psycho-Cut",
            attacker: { ...espathra(), abilityId: "Long-Reach" },
            defender: espathra(),
        })
        expect(ctx.move.flags).toStrictEqual(ctx.baseMove.flags)
    })

    it("うるおいボイスは音の技をみずタイプにする", () => {
        const ctx = resolveCombatContext({
            moveId: "Hyper-Voice",
            attacker: { ...espathra(), abilityId: "Liquid-Voice" },
            defender: espathra(),
        })
        expect(ctx.baseMove.type).toBe("Normal")
        expect(ctx.move.type).toBe("Water")
        expect(ctx.moveTypeChangedByAbility).toBe(true)
    })

    it("攻撃側のノーてんきは天候を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Cloud-Nine" },
            defender: espathra(),
            weatherId: "Sunny",
        })
        expect(ctx.weatherId).toBeUndefined()
    })

    it("防御側のノーてんきも天候を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
            weatherId: "Sunny",
        })
        expect(ctx.weatherId).toBeUndefined()
    })

    it("メガソーラーは天候を晴れにすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: espathra(),
        })
        expect(ctx.weatherId).toBe("Sunny")
    })

    it("メガソーラーの晴れは防御側のノーてんきで消えないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
        })
        expect(ctx.weatherId).toBe("Sunny")
    })

    it("メガソーラーの攻撃でも、場の天候は防御側のノーてんきで消えること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
            weatherId: "Rain",
        })
        expect(ctx.weatherId).toBe("Sunny")
        expect(ctx.fieldWeatherId).toBeUndefined()
    })

    it("場の第三者のノーてんきも天候を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
            weatherEffectsNegated: true,
            weatherId: "Sunny",
        })
        expect(ctx.weatherId).toBeUndefined()
    })

    it("メガソーラーの晴れは場の第三者のノーてんきで消えないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: espathra(),
            weatherEffectsNegated: true,
        })
        expect(ctx.weatherId).toBe("Sunny")
    })

    it("かたやぶりは防御側のとくせいを無視すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mold-Breaker" },
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
            weatherId: "Sunny",
        })
        expect(ctx.effectiveDefenderAbilityId).toBeUndefined()
    })

    it("かたやぶりでも防御側のノーてんきは効くこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mold-Breaker" },
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
            weatherId: "Sunny",
        })
        expect(ctx.weatherId).toBeUndefined()
    })

    it("天候に触れないとくせい同士なら入力の天候を保つこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
            weatherId: "Sunny",
        })
        expect(ctx.weatherId).toBe("Sunny")
    })

    it("メガソーラーは場の天候を変えないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: espathra(),
            weatherId: "Sandstorm",
        })
        expect(ctx.fieldWeatherId).toBe("Sandstorm")
    })

    it("天候が無ければメガソーラーでも場の天候は無いこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mega-Sol" },
            defender: espathra(),
        })
        expect(ctx.fieldWeatherId).toBeUndefined()
    })

    it("ノーてんきは場の天候も無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Cloud-Nine" },
            weatherId: "Sandstorm",
        })
        expect(ctx.fieldWeatherId).toBeUndefined()
    })

    it("場の第三者のノーてんきも場の天候を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
            weatherEffectsNegated: true,
            weatherId: "Sandstorm",
        })
        expect(ctx.fieldWeatherId).toBeUndefined()
    })

    it("天候に触れないとくせい同士なら入力の天候が場の天候になること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
            weatherId: "Sandstorm",
        })
        expect(ctx.fieldWeatherId).toBe("Sandstorm")
    })

    it("未知の天候 ID を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Weather-Ball",
                attacker: espathra(),
                defender: espathra(),
                weatherId: uncheckedId("Unknown"),
            }),
        ).toThrow("Invalid weatherId: Unknown")
    })

    it("未知のフィールド ID を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Terrain-Pulse",
                attacker: espathra(),
                defender: espathra(),
                terrainId: uncheckedId("Unknown"),
            }),
        ).toThrow("Invalid terrainId: Unknown")
    })

    it.each([
        ["範囲を下回る", { a: -7 }],
        ["範囲を上回る", { b: 7 }],
        ["整数でない", { c: 0.5 }],
        ["有限数でない", { s: Number.NaN }],
    ])("%s能力ランクを拒否する", (_case, ranks) => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: { ...espathra(), ranks },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerRanks")
    })

    it("指定された連続使用回数を保ち、不正な回数を拒否する", () => {
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerConsecutiveUses: 3,
            }).attackerConsecutiveUses,
        ).toBe(3)
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerConsecutiveUses: 0,
            }),
        ).toThrow("Invalid consecutiveUses: 0")
    })

    it("指定された被弾回数とひんし数を保ち、省略時は 0 にする", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
            attackerTimesHit: 3,
        })
        expect(ctx.attackerTimesHit).toBe(3)
        expect(ctx.attackerFaintedAllies).toBe(0)
    })

    it("負の被弾回数と整数でないひんし数を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerTimesHit: -1,
            }),
        ).toThrow("Invalid timesHit: -1")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerFaintedAllies: 1.5,
            }),
        ).toThrow("Invalid faintedAllies: 1.5")
    })

    it("指定された受けたダメージを保ち、省略時は 0 にする", () => {
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerDamageTakenThisTurn: 60,
            }).attackerDamageTakenThisTurn,
        ).toBe(60)
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
            }).attackerDamageTakenThisTurn,
        ).toBe(0)
    })

    it("負の受けたダメージと整数でないダメージを拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerDamageTakenThisTurn: -1,
            }),
        ).toThrow("Invalid damageTakenThisTurn: -1")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerDamageTakenThisTurn: 1.5,
            }),
        ).toThrow("Invalid damageTakenThisTurn: 1.5")
    })

    it("指定された参加者を保ち、省略時は使用者だけにする", () => {
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerParty: ["Hippowdon", "Espathra"],
            }).attackerParty,
        ).toStrictEqual(["Hippowdon", "Espathra"])
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
            }).attackerParty,
        ).toStrictEqual(["Espathra"])
    })

    it("使用者を含まない参加者を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerParty: ["Hippowdon", "Corviknight"],
            }),
        ).toThrow("Invalid party: missing Espathra")
    })

    it("空の参加者と未登録の参加者を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerParty: [],
            }),
        ).toThrow("Invalid party length: 0")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerParty: [uncheckedId("Unknown")],
            }),
        ).toThrow("Invalid party: Unknown")
    })

    it("指定されたたくわえた回数を保ち、省略時は 0 にする", () => {
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerStockpileCount: 3,
            }).attackerStockpileCount,
        ).toBe(3)
        expect(
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
            }).attackerStockpileCount,
        ).toBe(0)
    })

    it("範囲外のたくわえた回数と整数でない回数を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerStockpileCount: 4,
            }),
        ).toThrow("Invalid stockpileCount: 4")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerStockpileCount: -1,
            }),
        ).toThrow("Invalid stockpileCount: -1")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: espathra(),
                attackerStockpileCount: 1.5,
            }),
        ).toThrow("Invalid stockpileCount: 1.5")
    })

    it("未知の状態異常と不正な現在 HP を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: { ...espathra(), status: uncheckedId("unknown") },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerStatus: unknown")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: { ...espathra(), currentHp: 0 },
                defender: espathra(),
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("指定された性別を保ち、省略された性別を undefined にする", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), gender: "male" },
            defender: espathra(),
        })

        expect(ctx.attacker.gender).toBe("male")
        expect(ctx.defender.gender).toBeUndefined()
    })

    it("未知の性別を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: { ...espathra(), gender: uncheckedId("unknown") },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerGender: unknown")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: { ...espathra(), gender: uncheckedId("unknown") },
            }),
        ).toThrow("Invalid defenderGender: unknown")
    })

    it("持ち物が無くなった状態の省略時は false、明示時はそのまま解決する", () => {
        const omitted = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
        })
        expect(omitted.attacker.consumedItem).toBe(false)

        const consumed = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), consumedItem: true },
            defender: espathra(),
        })
        expect(consumed.attacker.consumedItem).toBe(true)
    })

    it("持ち物が無くなった状態なのにもちものを持っていれば拒否する", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: {
                    ...espathra(),
                    consumedItem: true,
                    itemId: "Life-Orb",
                },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerConsumedItem: holding Life-Orb")
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: {
                    ...espathra(),
                    consumedItem: true,
                    itemId: "Life-Orb",
                },
            }),
        ).toThrow("Invalid defenderConsumedItem: holding Life-Orb")
    })

    it("ぶきようは持ち物を持っていても実効の持ち物を undefined にすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Klutz", itemId: "Life-Orb" },
            defender: espathra(),
        })
        expect(ctx.attacker.effectiveItemId).toBeUndefined()
        expect(ctx.attacker.itemId).toBe("Life-Orb")
    })

    it("ぶきようでなければ実効の持ち物は itemId のままであること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), itemId: "Life-Orb" },
            defender: espathra(),
        })
        expect(ctx.attacker.effectiveItemId).toBe("Life-Orb")
    })

    it("防御側がぶきようなら実効の持ち物を undefined にすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: { ...espathra(), abilityId: "Klutz", itemId: "Life-Orb" },
        })
        expect(ctx.defender.effectiveItemId).toBeUndefined()
    })

    it("ぶきようで実効の持ち物が消えても、かるわざの consumedItem とは混ざらないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Klutz", itemId: "Life-Orb" },
            defender: espathra(),
        })
        expect(ctx.attacker.consumedItem).toBe(false)
    })
})

describe("combat context primitives", () => {
    it("正負の能力ランクから補正値を解決する", () => {
        expect(rankMultiplier(-6)).toBe(0.25)
        expect(rankMultiplier(-2)).toBe(0.5)
        expect(rankMultiplier(-1)).toBeCloseTo(2 / 3)
        expect(rankMultiplier(0)).toBe(1)
        expect(rankMultiplier(1)).toBe(1.5)
        expect(rankMultiplier(2)).toBe(2)
        expect(rankMultiplier(6)).toBe(4)
    })

    it("現在 HP を検証して解決する", () => {
        expect(resolveCurrentHp(202)).toBe(202)
        expect(resolveCurrentHp(202, 202)).toBe(202)
        expect(resolveCurrentHp(202, 1)).toBe(1)
        expect(() => resolveCurrentHp(202, 0)).toThrow("Invalid currentHp: 0")
        expect(() => resolveCurrentHp(202, 203)).toThrow(
            "Invalid currentHp: 203",
        )
        expect(() => resolveCurrentHp(202, 1.5)).toThrow(
            "Invalid currentHp: 1.5",
        )
        expect(() => resolveCurrentHp(202, Number.NaN)).toThrow(
            "Invalid currentHp: NaN",
        )
    })

    it("同じ技の連続使用回数を検証して解決する", () => {
        expect(resolveConsecutiveUses()).toBe(1)
        expect(resolveConsecutiveUses(1)).toBe(1)
        // 上限は持たない。頭打ちは補正を掛ける側が決める
        expect(resolveConsecutiveUses(10)).toBe(10)
        expect(() => resolveConsecutiveUses(0)).toThrow(
            "Invalid consecutiveUses: 0",
        )
        expect(() => resolveConsecutiveUses(1.5)).toThrow(
            "Invalid consecutiveUses: 1.5",
        )
        expect(() => resolveConsecutiveUses(Number.NaN)).toThrow(
            "Invalid consecutiveUses: NaN",
        )
    })
})

describe("changeAbilitiesOnContact", () => {
    const contextOf = (
        attacker: Partial<PokemonReal>,
        defenderAbilityId: AbilityId,
    ) =>
        resolveCombatContext({
            moveId: "Double-Hit",
            attacker: { ...espathra(), ...attacker },
            defender: { ...espathra(), abilityId: defenderAbilityId },
        })
    const abilitiesOf = (ctx: ResolvedCombatContext) => ({
        attacker: ctx.attacker.abilityId,
        defender: ctx.defender.abilityId,
        effectiveDefender: ctx.effectiveDefenderAbilityId,
    })

    it("overwriteは攻撃側のとくせいだけを防御側と同じにすること", () => {
        const ctx = contextOf({ abilityId: "Technician" }, "Mummy")
        expect(
            abilitiesOf(changeAbilitiesOnContact(ctx, "overwrite")),
        ).toStrictEqual({
            attacker: "Mummy",
            defender: "Mummy",
            effectiveDefender: "Mummy",
        })
    })

    it("swapは攻撃側と防御側のとくせいを入れ替えること", () => {
        const ctx = contextOf({ abilityId: "Technician" }, "Wandering-Spirit")
        expect(
            abilitiesOf(changeAbilitiesOnContact(ctx, "swap")),
        ).toStrictEqual({
            attacker: "Wandering-Spirit",
            defender: "Technician",
            effectiveDefender: "Technician",
        })
    })

    it("攻撃側のかたやぶりが無くなると、防御側のとくせいが見えるようになること", () => {
        const ctx = contextOf({ abilityId: "Mold-Breaker" }, "Mummy")
        expect(ctx.effectiveDefenderAbilityId).toBeUndefined()
        expect(
            changeAbilitiesOnContact(ctx, "overwrite")
                .effectiveDefenderAbilityId,
        ).toBe("Mummy")
    })

    it("攻撃側のぶきようが無くなると、もちものの効果が戻ること", () => {
        const ctx = contextOf(
            { abilityId: "Klutz", itemId: "Choice-Band" },
            "Mummy",
        )
        expect(ctx.attacker.effectiveItemId).toBeUndefined()
        expect(
            changeAbilitiesOnContact(ctx, "overwrite").attacker.effectiveItemId,
        ).toBe("Choice-Band")
    })

    it("スキン系のとくせいが無くなっても、技のタイプは変わらないこと", () => {
        const ctx = contextOf({ abilityId: "Aerilate" }, "Mummy")
        expect(changeAbilitiesOnContact(ctx, "overwrite").move.type).toBe(
            "Flying",
        )
    })

    it("攻撃側が同じとくせいなら、渡した状態をそのまま返すこと", () => {
        const ctx = contextOf({ abilityId: "Mummy" }, "Mummy")
        expect(changeAbilitiesOnContact(ctx, "overwrite")).toBe(ctx)
    })
})

describe("changeRank", () => {
    const contextWithDefenderRanks = (b: number) =>
        resolveCombatContext({
            moveId: "Icicle-Spear",
            attacker: { ...espathra(), ranks: { b: 1 } },
            defender: { ...espathra(), ranks: { a: 2, b } },
        })

    it("防御側の指定した能力ランクだけを指定した段階下げること", () => {
        const changed = changeRank(
            contextWithDefenderRanks(1),
            "defender",
            "b",
            -2,
        )
        expect(changed.defender.ranks).toStrictEqual({
            a: 2,
            b: -1,
            c: 0,
            d: 0,
            s: 0,
        })
        expect(changed.attacker.ranks.b).toBe(1)
    })

    it("防御側の指定した能力ランクだけを指定した段階上げること", () => {
        const changed = changeRank(
            contextWithDefenderRanks(-1),
            "defender",
            "b",
            3,
        )
        expect(changed.defender.ranks).toStrictEqual({
            a: 2,
            b: 2,
            c: 0,
            d: 0,
            s: 0,
        })
        expect(changed.attacker.ranks.b).toBe(1)
    })

    it.each<[string, number, number, number]>([
        ["下げた結果がちょうど-6なら-6になること", -4, -2, -6],
        ["-6より下には下がらないこと", -5, -3, -6],
        ["上げた結果がちょうど+6なら+6になること", 4, 2, 6],
        ["+6より上には上がらないこと", 5, 3, 6],
    ])("%s", (_name, rank, stages, expected) => {
        const changed = changeRank(
            contextWithDefenderRanks(rank),
            "defender",
            "b",
            stages,
        )
        expect(changed.defender.ranks.b).toBe(expected)
    })

    it("攻撃側を指定すると、攻撃側の能力ランクだけが変わること", () => {
        const changed = changeRank(
            contextWithDefenderRanks(1),
            "attacker",
            "b",
            -2,
        )
        expect(changed.attacker.ranks.b).toBe(-1)
        expect(changed.defender.ranks.b).toBe(1)
    })

    it.each<[string, number, number]>([
        ["-6から下げる", -6, -1],
        ["+6から上げる", 6, 1],
        ["0段階変える", 0, 0],
    ])("%sと、渡した状態をそのまま返すこと", (_name, rank, stages) => {
        const ctx = contextWithDefenderRanks(rank)
        expect(changeRank(ctx, "defender", "b", stages)).toBe(ctx)
    })

    it("元の戦闘状態の能力ランクは書き換えないこと", () => {
        const ctx = contextWithDefenderRanks(0)
        changeRank(ctx, "defender", "b", -1)
        expect(ctx.defender.ranks.b).toBe(0)
    })
})

describe("markDefenderDamaged", () => {
    const undamagedContext = () =>
        resolveCombatContext({
            moveId: "Assurance",
            attacker: espathra(),
            defender: espathra(),
        })

    it("防御側がこのターンにダメージを受けた状態だけを変えること", () => {
        const ctx = undamagedContext()
        expect(markDefenderDamaged(ctx)).toStrictEqual({
            ...ctx,
            defenderDamagedThisTurn: true,
        })
    })

    it("元の戦闘状態は書き換えないこと", () => {
        const ctx = undamagedContext()
        markDefenderDamaged(ctx)
        expect(ctx.defenderDamagedThisTurn).not.toBe(true)
    })
})

describe("resolveCombatContext: 戦闘中のおもさ", () => {
    it("とくせいが無ければ素のおもさをそのまま解決する", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: espathra(),
        })

        expect(ctx.attackerWeightHg).toBe(900)
        expect(ctx.defenderWeightHg).toBe(900)
    })

    it("ヘビーメタルとライトメタルを攻守それぞれに反映する", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Heavy-Metal" },
            defender: { ...espathra(), abilityId: "Light-Metal" },
        })

        expect(ctx.attackerWeightHg).toBe(1800)
        expect(ctx.defenderWeightHg).toBe(450)
    })

    it("素のおもさはポケモンに残す", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Heavy-Metal" },
            defender: { ...espathra(), abilityId: "Light-Metal" },
        })

        expect(ctx.attacker.weightHg).toBe(900)
        expect(ctx.defender.weightHg).toBe(900)
    })

    it("解決し直してもおもさが二重に変わらない", () => {
        const once = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Heavy-Metal" },
            defender: { ...espathra(), abilityId: "Light-Metal" },
        })
        const twice = resolveCombatContext(once)

        expect(twice.attackerWeightHg).toBe(once.attackerWeightHg)
        expect(twice.defenderWeightHg).toBe(once.defenderWeightHg)
    })
})

describe("resolveCombatContext: 接地を変える状態", () => {
    const corviknight = pokemon({
        pokemonId: "Corviknight",
        sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: "Pressure",
    }) as PokemonReal

    it("じゅうりょくならひこうタイプの使用者でもフィールドで技タイプが変わる", () => {
        const ctx = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: corviknight,
            defender: espathra(),
            terrainId: "Electric-Terrain",
            gravity: true,
        })
        expect(ctx.move.type).toBe("Electric")
        expect(ctx.moveTypeChangedByTerrain).toBe(true)
    })

    it("ねをはるならひこうタイプの使用者でもフィールドで技タイプが変わる", () => {
        const ctx = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: { ...corviknight, ingrained: true },
            defender: espathra(),
            terrainId: "Electric-Terrain",
        })
        expect(ctx.move.type).toBe("Electric")
    })

    it("でんじふゆうの使用者はフィールドで技タイプが変わらない", () => {
        const ctx = resolveCombatContext({
            moveId: "Terrain-Pulse",
            attacker: { ...espathra(), magnetRisen: true },
            defender: espathra(),
            terrainId: "Electric-Terrain",
        })
        expect(ctx.move.type).toBe("Normal")
        expect(ctx.moveTypeChangedByTerrain).toBe(false)
    })

    it("じゅうりょくならひこうタイプの使用者のワイドフォースもサイコフィールドで相手全体に当たる", () => {
        const ctx = resolveCombatContext({
            moveId: "Expanding-Force",
            attacker: corviknight,
            defender: espathra(),
            terrainId: "Psychic-Terrain",
            gravity: true,
        })
        expect(ctx.move.range).toBe("all-foes")
    })
})

describe("resolveCombatContext: シード", () => {
    it("対応するフィールドではシードがぼうぎょを1段階上げ、持っていた道具を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: { ...espathra(), itemId: "Electric-Seed" },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: 1, c: 0, d: 0, s: 0 },
            itemId: undefined,
            consumedItem: true,
            effectiveItemId: undefined,
        })
    })

    it("発動したシードは、発動後の状態を入力したときと同じに解決すること", () => {
        const activated = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), itemId: "Psychic-Seed" },
            defender: espathra(),
            terrainId: "Psychic-Terrain",
        })
        const entered = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), consumedItem: true, ranks: { d: 1 } },
            defender: espathra(),
            terrainId: "Psychic-Terrain",
        })
        expect(activated.attacker).toStrictEqual(entered.attacker)
    })

    it("解決し直してもシードが二重に発動しないこと", () => {
        const once = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: { ...espathra(), itemId: "Electric-Seed" },
            terrainId: "Electric-Terrain",
        })
        const twice = resolveCombatContext(once)

        expect(twice.defender).toStrictEqual(once.defender)
    })

    it("上がる能力がすでに+6ならシードを発動せず持ったままにすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                itemId: "Electric-Seed",
                ranks: { b: 6 },
            },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: 6, c: 0, d: 0, s: 0 },
            itemId: "Electric-Seed",
            consumedItem: false,
            effectiveItemId: "Electric-Seed",
        })
    })

    it("消費済みの入力にシードを持たせたら対応するフィールドでも拒否すること", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: {
                    ...espathra(),
                    itemId: "Electric-Seed",
                    consumedItem: true,
                },
                terrainId: "Electric-Terrain",
            }),
        ).toThrow("Invalid defenderConsumedItem: holding Electric-Seed")
    })

    it("範囲外のランクはシードを持っていても発動前に拒否すること", () => {
        expect(() =>
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: espathra(),
                defender: {
                    ...espathra(),
                    itemId: "Electric-Seed",
                    ranks: { b: -7 },
                },
                terrainId: "Electric-Terrain",
            }),
        ).toThrow("Invalid defenderRanks.b: -7")
    })

    it("ぼうぎょが+6でもサイコシードはとくぼうを1段階上げること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                itemId: "Psychic-Seed",
                ranks: { b: 6 },
            },
            terrainId: "Psychic-Terrain",
        })
        expect(ctx.defender.ranks).toStrictEqual({
            a: 0,
            b: 6,
            c: 0,
            d: 1,
            s: 0,
        })
    })

    it("あまのじゃくはシードでぼうぎょが1段階下がり、持っていた道具を無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Electric-Seed",
            },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: -1, c: 0, d: 0, s: 0 },
            itemId: undefined,
            consumedItem: true,
            effectiveItemId: undefined,
        })
    })

    it("あまのじゃくで下がる能力がすでに-6ならシードを発動せず持ったままにすること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Electric-Seed",
                ranks: { b: -6 },
            },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: -6, c: 0, d: 0, s: 0 },
            itemId: "Electric-Seed",
            consumedItem: false,
            effectiveItemId: "Electric-Seed",
        })
    })

    it("あまのじゃくならぼうぎょが+6でもシードが発動して+5に下がること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Electric-Seed",
                ranks: { b: 6 },
            },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: 5, c: 0, d: 0, s: 0 },
            itemId: undefined,
            consumedItem: true,
            effectiveItemId: undefined,
        })
    })

    it("あまのじゃくでぼうぎょが-6でもサイコシードはとくぼうを1段階下げること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Psychic-Seed",
                ranks: { b: -6 },
            },
            terrainId: "Psychic-Terrain",
        })
        expect(ctx.defender.ranks).toStrictEqual({
            a: 0,
            b: -6,
            c: 0,
            d: -1,
            s: 0,
        })
    })

    it("あまのじゃくでぼうぎょ-5ならシードで-6まで下がって消費されること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: espathra(),
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Electric-Seed",
                ranks: { b: -5 },
            },
            terrainId: "Electric-Terrain",
        })
        const { ranks, itemId, consumedItem, effectiveItemId } = ctx.defender
        expect({ ranks, itemId, consumedItem, effectiveItemId }).toStrictEqual({
            ranks: { a: 0, b: -6, c: 0, d: 0, s: 0 },
            itemId: undefined,
            consumedItem: true,
            effectiveItemId: undefined,
        })
    })

    it("かたやぶりの技でもあまのじゃくはシードでぼうぎょが1段階下がること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...espathra(), abilityId: "Mold-Breaker" },
            defender: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Electric-Seed",
            },
            terrainId: "Electric-Terrain",
        })
        expect({
            ranks: ctx.defender.ranks,
            effectiveDefenderAbilityId: ctx.effectiveDefenderAbilityId,
        }).toStrictEqual({
            ranks: { a: 0, b: -1, c: 0, d: 0, s: 0 },
            effectiveDefenderAbilityId: undefined,
        })
    })

    it("攻撃側のあまのじゃくもシードでとくぼうが1段階下がること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: {
                ...espathra(),
                abilityId: "Contrary",
                itemId: "Psychic-Seed",
            },
            defender: espathra(),
            terrainId: "Psychic-Terrain",
        })
        expect(ctx.attacker.ranks).toStrictEqual({
            a: 0,
            b: 0,
            c: 0,
            d: -1,
            s: 0,
        })
    })
})

describe("resolveCombatContext: てんきや", () => {
    const NO_ABILITY_ID: AbilityId = uncheckedId("")
    const castform = (
        pokemonId: PokemonId = "Castform",
        abilityId: AbilityId = "Forecast",
    ): PokemonReal =>
        pokemon({
            pokemonId,
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    const typesOf = (
        input: Partial<Parameters<typeof resolveCombatContext>[0]>,
    ) => {
        const { attacker, defender } = resolveCombatContext({
            moveId: "Weather-Ball",
            attacker: espathra(),
            defender: espathra(),
            ...input,
        })
        return { attacker: attacker.types, defender: defender.types }
    }
    const WEATHER_FORM_TYPES: readonly (readonly [WeatherId, TypeId])[] = [
        ["Sunny", "Fire"],
        ["Rain", "Water"],
        ["Snow", "Ice"],
    ]
    const ALL_WEATHER_IDS: readonly (WeatherId | undefined)[] = [
        undefined,
        "Sunny",
        "Rain",
        "Sandstorm",
        "Snow",
    ]
    const NORMAL: readonly TypeId[] = ["Normal"]

    it.each(
        WEATHER_FORM_TYPES,
    )("天候が%sなら攻守のポワルンは%sの1タイプになること", (weatherId, typeId) => {
        expect(
            typesOf({
                attacker: castform(),
                defender: castform(),
                weatherId,
            }),
        ).toStrictEqual({ attacker: [typeId], defender: [typeId] })
    })

    it.each([
        undefined,
        "Sandstorm",
    ] as const)("天候が%sなら攻守のポワルンはノーマルタイプのままであること", (weatherId) => {
        expect(
            typesOf({ attacker: castform(), defender: castform(), weatherId }),
        ).toStrictEqual({ attacker: NORMAL, defender: NORMAL })
    })

    it.each(
        WEATHER_FORM_TYPES,
    )("天候%sの効果が場のほかのポケモンに消されていれば攻守ともノーマルタイプのままであること", (weatherId) => {
        expect(
            typesOf({
                attacker: castform(),
                defender: castform(),
                weatherId,
                weatherEffectsNegated: true,
            }),
        ).toStrictEqual({ attacker: NORMAL, defender: NORMAL })
    })

    it("攻撃側がノーてんきなら晴れでも防御側のポワルンはノーマルタイプのままであること", () => {
        expect(
            typesOf({
                attacker: { ...espathra(), abilityId: "Cloud-Nine" },
                defender: castform(),
                weatherId: "Sunny",
            }).defender,
        ).toStrictEqual(NORMAL)
    })

    it("防御側がノーてんきなら晴れでも攻撃側のポワルンはノーマルタイプのままであること", () => {
        expect(
            typesOf({
                attacker: castform(),
                defender: { ...espathra(), abilityId: "Cloud-Nine" },
                weatherId: "Sunny",
            }).attacker,
        ).toStrictEqual(NORMAL)
    })

    it.each<[WeatherId | undefined, TypeId]>([
        [undefined, "Normal"],
        ["Rain", "Water"],
    ])("攻撃側がメガソーラーでも場の天候%sで防御側のポワルンのタイプが決まること", (weatherId, typeId) => {
        expect(
            typesOf({
                attacker: { ...espathra(), abilityId: "Mega-Sol" },
                defender: castform(),
                weatherId,
            }).defender,
        ).toStrictEqual([typeId])
    })

    it("かたやぶりの技を受けても防御側のポワルンは天候の姿のタイプのままであること", () => {
        expect(
            typesOf({
                attacker: { ...espathra(), abilityId: "Mold-Breaker" },
                defender: castform(),
                weatherId: "Rain",
            }).defender,
        ).toStrictEqual(["Water"])
    })

    it.each<AbilityId>([
        "Speed-Boost",
        NO_ABILITY_ID,
    ])("とくせいが%sのポワルンは晴れでもノーマルタイプのままであること", (abilityId) => {
        const withoutForecast = castform("Castform", abilityId)
        expect(
            typesOf({
                attacker: withoutForecast,
                defender: withoutForecast,
                weatherId: "Sunny",
            }),
        ).toStrictEqual({ attacker: NORMAL, defender: NORMAL })
    })

    it("てんきやを持つ別のポケモンは晴れでも元のタイプのままであること", () => {
        const espathraWithForecast: PokemonReal = {
            ...espathra(),
            abilityId: "Forecast",
        }
        expect(
            typesOf({
                attacker: espathraWithForecast,
                defender: espathraWithForecast,
                weatherId: "Sunny",
            }),
        ).toStrictEqual({ attacker: ["Psychic"], defender: ["Psychic"] })
    })

    it.each<[PokemonId, TypeId]>([
        ["Sunny-Castform", "Fire"],
        ["Rainy-Castform", "Water"],
        ["Snowy-Castform", "Ice"],
    ])("%sと指定したポワルンはどの天候でも%sタイプのままであること", (pokemonId, typeId) => {
        const form = castform(pokemonId)
        for (const weatherId of ALL_WEATHER_IDS) {
            expect(
                typesOf({ attacker: form, defender: form, weatherId }),
            ).toStrictEqual({ attacker: [typeId], defender: [typeId] })
        }
    })
})

describe("resolveCombatContext: 確率で威力が2倍になった状態", () => {
    const resolve = (moveId: MoveId, powerDoubled?: boolean) =>
        resolveCombatContext({
            moveId,
            attacker: espathra(),
            defender: espathra(),
            ...(powerDoubled !== undefined && { powerDoubled }),
        })

    it.each<[string, MoveId]>([
        ["威力が変わらないりゅうのはどう", "Dragon-Pulse"],
        ["状態異常で2倍になるからげんき", "Facade"],
        ["持ち物が無いと2倍になるアクロバット", "Acrobatics"],
        ["変化技のまもる", "Protect"],
    ])("%sに2倍を指定すると例外になること", (_name, moveId) => {
        expect(() => resolve(moveId, true)).toThrow(
            "Invalid isPowerDoubled: no chance to double",
        )
    })

    it.each([
        false,
        undefined,
    ])("りゅうのはどうに2倍の指定が%sなら例外にならないこと", (powerDoubled) => {
        expect(() => resolve("Dragon-Pulse", powerDoubled)).not.toThrow()
    })

    it("きまぐレーザーに2倍を指定できること", () => {
        expect(resolve("Fickle-Beam", true).powerDoubled).toBe(true)
    })
})

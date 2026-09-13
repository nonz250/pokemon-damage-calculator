import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type {
    CombatContext,
    ResolvedCombatContext,
} from "@/domain/combat-context"
import {
    rankMultiplier,
    resolveCombatContext,
    resolveCurrentHp,
    resolveSpeed,
    sumRaisedRanks,
} from "@/domain/combat-context"
import type { ItemId } from "@/domain/item"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import { type PokemonReal, pokemon, type StatsValues } from "@/domain/pokemon"
import {
    calculateAD,
    calculateDamage,
    calculateFixedDamage,
    calculateSingleHitRolls,
    getConditionalPowerModifier,
    getSameTypeAttackBonus,
    getStatusPowerModifier,
    isSpreadHit,
    resolveCombatStats,
    resolveDamageModifiers,
    resolveDefenderEffects,
    resolveHitCount,
    resolvePower,
} from "./damage"

interface buildOptions {
    sp?: StatsValues
    abilityId?: AbilityId
    itemId?: ItemId
}

const myEspathra = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Espathra",
        sp: options?.sp ?? { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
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

const hdXatu = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Xatu",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Synchronize",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asScizor = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Scizor",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Technician",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMetagross = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Metagross",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Clear-Body",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const myTyranitar = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Tyranitar",
        sp: options?.sp ?? { h: 32, a: 27, b: 0, c: 0, d: 0, s: 7 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Sand-Stream",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const adRhyperior = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Rhyperior",
        sp: options?.sp ?? { h: 1, a: 32, b: 1, c: 0, d: 32, s: 0 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Lightning-Rod",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asBasculegion = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Basculegion",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Jolly",
        abilityId: options?.abilityId ?? "Swift-Swim",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMegaKangaskhan = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Mega-Kangaskhan",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Jolly",
        abilityId: options?.abilityId ?? "Parental-Bond",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const csPikachu = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Pikachu",
        sp: options?.sp ?? { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId: options?.abilityId ?? "Speed-Boost",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

describe("calculateSingleHitRolls", () => {
    const baseInput = {
        power: 80,
        attack: 121,
        defense: 80,
        parentalBondModifier: 1,
        modifiers: {
            power: {
                attackerAbility: 1,
                defenderAbility: 1,
                attackerItem: 1,
                attackerTerrain: 1,
                defenderTerrain: 1,
            },
            spread: 1,
            weather: { weaken: 1, strengthen: 1 },
            defenseless: 1,
            critical: 1,
            stab: 1.5,
            typeEffectiveness: 0.5,
            burn: 1,
            protectPierce: 1,
            finalDamage: {
                attackerAbility: 1,
                defenderAbility: 1,
                attackerItem: 1,
                defenderItem: 1,
                sniperCritical: 1,
                screen: 1,
                friendGuard: 1,
                minimize: 1,
            },
        },
    }

    it("解決済みの値から1発分の16通りを計算すること", () => {
        expect(calculateSingleHitRolls(baseInput)).toStrictEqual([
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ])
    })

    it("タイプ相性が無効ならダメージ下限を適用しないこと", () => {
        expect(
            calculateSingleHitRolls({
                ...baseInput,
                modifiers: {
                    ...baseInput.modifiers,
                    typeEffectiveness: 0,
                },
            }),
        ).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("おやこあいの2発目の補正を1発分へ適用すること", () => {
        expect(
            calculateSingleHitRolls({
                ...baseInput,
                parentalBondModifier: 0.25,
                modifiers: {
                    ...baseInput.modifiers,
                    stab: 1,
                    typeEffectiveness: 1,
                },
            }),
        ).toStrictEqual([
            11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14,
        ])
    })

    it("最終ダメージ補正を4096基準で補正ごとに丸めること", () => {
        expect(
            calculateSingleHitRolls({
                ...baseInput,
                power: 100,
                attack: 300,
                defense: 100,
                modifiers: {
                    ...baseInput.modifiers,
                    stab: 1,
                    typeEffectiveness: 1,
                    finalDamage: {
                        ...baseInput.modifiers.finalDamage,
                        attackerItem: 5324 / 4096,
                        screen: 2048 / 4096,
                        friendGuard: 3072 / 4096,
                    },
                },
            }),
        ).toStrictEqual([
            55, 56, 57, 57, 58, 59, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65,
        ])
    })
})

describe("resolveCombatStats", () => {
    it("技分類に対応する攻撃と防御を解決すること", () => {
        const ctx = resolveCombatContext({
            move: getMoves("Lumina-Crash") as Move,
            attacker: myEspathra(),
            defender: myEspathra(),
        })

        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 121, defense: 80 },
        )
    })

    it("急所では攻撃側の不利ランクと防御側の有利ランクを無視すること", () => {
        const ctx = resolveCombatContext({
            move: getMoves("Lumina-Crash") as Move,
            attacker: { ...myEspathra(), ranks: { c: -2 } },
            defender: { ...myEspathra(), ranks: { d: 2 } },
        })

        expect(
            resolveCombatStats(ctx, {
                isCriticalHit: true,
            }),
        ).toStrictEqual({ attack: 121, defense: 80 })
    })

    it("天候による防御補正を解決すること", () => {
        const ctx = resolveCombatContext({
            move: getMoves("Lumina-Crash") as Move,
            attacker: myEspathra(),
            defender: adRhyperior(),
        })

        expect(
            resolveCombatStats(ctx, {
                weatherId: "Sandstorm",
                isCriticalHit: false,
            }),
        ).toStrictEqual({ attack: 121, defense: 160 })
    })
})

describe("resolveDamageModifiers", () => {
    const defenderEffects = {
        kind: "damage" as const,
        isDefenseless: false,
        hitsMinimized: false,
        protection: "none" as const,
    }

    const resolveThunderboltModifiers = (abilityId?: AbilityId) => {
        const ctx: CombatContext = {
            move: getMoves("Thunderbolt") as Move,
            attacker:
                abilityId === undefined
                    ? csPikachu()
                    : csPikachu({ abilityId }),
            defender: hdCorviknight(),
        }
        return resolveDamageModifiers(ctx, {
            moveId: "Thunderbolt",
            terrainId: "Electric-Terrain",
            isCriticalHit: false,
            typeEffectiveness: 2,
            defenderEffects,
        })
    }

    it("接地した攻撃側にはフィールドの威力補正を適用すること", () => {
        expect(resolveThunderboltModifiers()).toMatchObject({
            modifiers: {
                power: {
                    attackerAbility: 1,
                    defenderAbility: 1,
                    attackerItem: 1,
                    attackerTerrain: 1.3,
                    defenderTerrain: 1,
                },
                typeEffectiveness: 2,
            },
        })
    })

    it("接地していない攻撃側にはフィールドの威力補正を適用しないこと", () => {
        expect(resolveThunderboltModifiers("Levitate")).toMatchObject({
            modifiers: {
                power: {
                    attackerAbility: 1,
                    defenderAbility: 1,
                    attackerItem: 1,
                    attackerTerrain: 1,
                    defenderTerrain: 1,
                },
                typeEffectiveness: 2,
            },
        })
    })

    it("ダブルの全体技では複数対象補正を解決すること", () => {
        const ctx: CombatContext = {
            move: getMoves("Earthquake") as Move,
            attacker: myTyranitar(),
            defender: adRhyperior(),
        }

        expect(
            resolveDamageModifiers(ctx, {
                moveId: "Earthquake",
                battleFormat: "doubles",
                isCriticalHit: false,
                typeEffectiveness: 1,
                defenderEffects,
            }),
        ).toMatchObject({
            isSpreadHit: true,
            modifiers: { spread: 0.75 },
        })
    })

    it("最終ダメージ補正を由来ごとに保持すること", () => {
        const ctx: CombatContext = {
            move: getMoves("Energy-Ball") as Move,
            attacker: myEspathra({ abilityId: "Sniper", itemId: "Life-Orb" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
        }

        expect(
            resolveDamageModifiers(ctx, {
                moveId: "Energy-Ball",
                isCriticalHit: true,
                typeEffectiveness: 4,
                defenderEffects,
            }).modifiers.finalDamage,
        ).toStrictEqual({
            attackerAbility: 1,
            defenderAbility: 0.75,
            attackerItem: 5324 / 4096,
            defenderItem: 1,
            sniperCritical: 1.5,
            screen: 1,
            friendGuard: 1,
            minimize: 1,
        })
    })

    it("解決済みの防御側効果をダメージ補正に変換すること", () => {
        const ctx: CombatContext = {
            move: getMoves("Body-Slam") as Move,
            attacker: myTyranitar(),
            defender: adRhyperior(),
        }

        expect(
            resolveDamageModifiers(ctx, {
                moveId: "Body-Slam",
                isCriticalHit: false,
                typeEffectiveness: 1,
                defenderEffects: {
                    kind: "damage",
                    isDefenseless: true,
                    hitsMinimized: true,
                    protection: "pierced",
                },
            }).modifiers,
        ).toMatchObject({
            defenseless: 8192 / 4096,
            protectPierce: 1024 / 4096,
            finalDamage: { minimize: 8192 / 4096 },
        })
    })
})

describe("resolveDefenderEffects", () => {
    const contactCtx: CombatContext = {
        move: getMoves("Dragon-Claw") as Move,
        attacker: myTyranitar({ abilityId: "Unseen-Fist" }),
        defender: adRhyperior(),
    }

    it("防御側状態がなければ、まもるを含む各補正を適用しないこと", () => {
        expect(resolveDefenderEffects(contactCtx, undefined)).toStrictEqual({
            kind: "damage",
            isDefenseless: false,
            hitsMinimized: false,
            protection: "none",
        })
    })

    it("まもり状態の非貫通技を遮断すること", () => {
        expect(
            resolveDefenderEffects(
                { ...contactCtx, attacker: myTyranitar() },
                { protected: true },
            ),
        ).toStrictEqual({ kind: "blocked" })
    })

    it("まもりを貫通する接触技の補正を解決すること", () => {
        expect(
            resolveDefenderEffects(contactCtx, { protected: true }),
        ).toStrictEqual({
            kind: "damage",
            isDefenseless: false,
            hitsMinimized: false,
            protection: "pierced",
        })
    })

    it("ちいさくなる・無防備の補正を技とともに解決すること", () => {
        expect(
            resolveDefenderEffects(
                { ...contactCtx, move: getMoves("Body-Slam") as Move },
                { minimized: true, defenseless: true },
            ),
        ).toStrictEqual({
            kind: "damage",
            isDefenseless: true,
            hitsMinimized: true,
            protection: "none",
        })
    })
})

describe("calculateAD", () => {
    it("こうげきの AD 計算が正しいこと", () => {
        const move = getMoves("Psycho-Cut") as Move
        const attacker = myEspathra()
        const defender = myEspathra()
        const { a, d } = calculateAD(move, attacker, defender)
        expect(a).toStrictEqual(attacker.realStats.a)
        expect(d).toStrictEqual(attacker.realStats.b)
    })

    it("とくしゅの AD 計算が正しいこと", () => {
        const move = getMoves("Lumina-Crash") as Move
        const attacker = myEspathra()
        const defender = myEspathra()
        const { a, d } = calculateAD(move, attacker, defender)
        expect(a).toStrictEqual(attacker.realStats.c)
        expect(d).toStrictEqual(defender.realStats.d)
    })

    it("変化技の AD 計算は例外になること", () => {
        const move = getMoves("Protect") as Move
        const attacker = myEspathra()
        const defender = myEspathra()
        expect(() => calculateAD(move, attacker, defender)).toThrow(
            "Invalid move category",
        )
    })
})

describe("calculateDamage", () => {
    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンの威力が計算できること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("たつじんのおびクエスパトラがクエスパトラ(抜群でない)にたいしてルミナコリジョンは1.0倍のまま", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ itemId: "Expert-Belt" }),
            defender: myEspathra(),
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがクエスパトラにたいしてのルミナコリジョンのきゅうしょが計算できること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがカバルドンにたいしてルミナコリジョンの威力が計算できること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがアーマーガアにたいしてルミナコリジョンの威力が計算できること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdCorviknight(),
        })
        const expected = [
            21, 21, 21, 21, 21, 21, 22, 22, 22, 23, 23, 23, 24, 24, 24, 24,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがネイティオにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdXatu(),
        })
        const expected = [
            22, 22, 23, 23, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがハッサムにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: asScizor(),
        })
        const expected = [
            27, 27, 28, 28, 29, 29, 30, 30, 30, 30, 30, 31, 31, 32, 32, 33,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがメタグロスにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: asMetagross(),
        })
        const expected = [
            12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 15,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがバンギラスにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myTyranitar(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("クエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("すなあらし下でクエスパトラがドサイドンにたいしてルミナコリジョンの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: adRhyperior(),
            weatherId: "Sandstorm",
        })
        const expected = [
            34, 36, 36, 36, 36, 37, 37, 37, 39, 39, 39, 39, 40, 40, 40, 42,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどイダイトウがドサイドンにたいしてウェーブタックルは半減すること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: { ...asBasculegion(), status: "burn" },
            defender: adRhyperior(),
        })
        const expected = [
            150, 150, 152, 152, 156, 158, 158, 162, 162, 164, 168, 168, 170,
            170, 174, 176,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどクエスパトラがクエスパトラにたいしてルミナコリジョン(特殊)は半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            attackerStatus: "burn",
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("イダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion(),
            defender: adRhyperior(),
        })
        const expected = [
            300, 300, 304, 304, 312, 316, 316, 324, 324, 328, 336, 336, 340,
            340, 348, 352,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion(),
            defender: adRhyperior(),
            weatherId: "Rain",
        })
        const expected = [
            444, 448, 456, 460, 468, 472, 480, 480, 484, 492, 496, 504, 508,
            516, 520, 528,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("てきおうりょくイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ abilityId: "Adaptability" }),
            defender: adRhyperior(),
        })
        const expected = [
            400, 400, 408, 408, 416, 424, 424, 432, 432, 440, 448, 448, 456,
            456, 464, 472,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でてきおうりょくイダイトウがドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ abilityId: "Adaptability" }),
            defender: adRhyperior(),
            weatherId: "Rain",
        })
        const expected = [
            592, 600, 608, 616, 624, 632, 640, 640, 648, 656, 664, 672, 680,
            688, 696, 704,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("あめ下でてきおうりょくイダイトウがハードロックドサイドンにたいしてウェーブタックルの威力計算ができること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ abilityId: "Adaptability" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
            weatherId: "Rain",
        })
        const expected = [
            444, 450, 456, 462, 468, 474, 480, 480, 486, 492, 498, 504, 510,
            516, 522, 528,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("おやこあいメガガルーラがドサイドンにたいしてねこだましは2発合算されること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
        })
        const expected = [
            16, 16, 17, 17, 17, 17, 18, 18, 18, 18, 18, 18, 18, 18, 18, 19,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("いのちのたまイダイトウがドサイドンにたいしてウェーブタックルは1.3倍されること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ itemId: "Life-Orb" }),
            defender: adRhyperior(),
        })
        const expected = [
            390, 390, 395, 395, 406, 411, 411, 421, 421, 426, 437, 437, 442,
            442, 452, 458,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("たつじんのおびイダイトウがドサイドン(抜群)にたいしてウェーブタックルは1.2倍されること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ itemId: "Expert-Belt" }),
            defender: adRhyperior(),
        })
        const expected = [
            360, 360, 365, 365, 374, 379, 379, 389, 389, 394, 403, 403, 408,
            408, 418, 422,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("ちからのハチマキイダイトウがドサイドンにたいしてウェーブタックルは威力1.1倍されること", () => {
        const attacker = asBasculegion({ itemId: "Muscle-Band" })
        const defender = adRhyperior()
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker,
            defender,
        })
        const expected = [
            328, 328, 336, 340, 340, 348, 352, 352, 360, 364, 364, 372, 376,
            376, 384, 388,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("でんきだまピカチュウがアーマーガアにたいして10まんボルトはとくこう2倍されること", () => {
        const attacker = csPikachu({ itemId: "Light-Ball" })
        const defender = hdCorviknight()
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker,
            defender,
        })
        const expected = [
            152, 152, 156, 156, 158, 162, 162, 164, 164, 168, 170, 170, 174,
            174, 176, 180,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("calculateDamage: 変化技", () => {
    it("まもるはすべての乱数で 0 ダメージになること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 固定ダメージ", () => {
    it("ナイトヘッドはドサイドンに 50 固定であること", () => {
        const actual = calculateDamage({
            moveId: "Night-Shade",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ナイトヘッドは急所・天候・ランクを指定しても 50 のままであること", () => {
        const actual = calculateDamage({
            moveId: "Night-Shade",
            attacker: myEspathra(),
            defender: adRhyperior(),
            weatherId: "Sandstorm",
            isCritical: true,
            criticalStage: 3,
            attackerRanks: { c: 6 },
            defenderRanks: { d: -6 },
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ナイトヘッドはノーマルタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Night-Shade",
            attacker: myEspathra(),
            defender: asMegaKangaskhan(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("ちきゅうなげは抜群でも 50 のままであること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちきゅうなげはやけど・いのちのたまでも 50 のままであること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra({ itemId: "Life-Orb" }),
            defender: adRhyperior(),
            attackerStatus: "burn",
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちきゅうなげはゴーストタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("いかりのまえばはドサイドンに最大 HP の半分の 95 であること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("いかりのまえばはゴーストタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのちきゅうなげは 2 発分の 100 であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
        })
        const expected = [
            100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
            100, 100, 100,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのいかりのまえばは各攻撃時の残り HP を半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
        })
        const expected = [
            143, 143, 143, 143, 143, 143, 143, 143, 143, 143, 143, 143, 143,
            143, 143, 143,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのいかりのまえばはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのちきゅうなげはゴーストタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: asMegaKangaskhan(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのちきゅうなげはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのいかりのまえばはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのちきゅうなげはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのいかりのまえばはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのちきゅうなげはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのいかりのまえばはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98, 98,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きもったまのちきゅうなげはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateFixedDamage", () => {
    it("level はレベル 50 固定であること", () => {
        expect(calculateFixedDamage("level", 191)).toBe(50)
    })

    it("half-remaining-hp は残り HP の半分を切り捨てること", () => {
        expect(calculateFixedDamage("half-remaining-hp", 191)).toBe(95)
    })

    it("half-remaining-hp は残り HP 1 のとき 1 になること", () => {
        expect(calculateFixedDamage("half-remaining-hp", 1)).toBe(1)
    })

    it("half-remaining-hp は残り HP 3 のとき 1 になること", () => {
        expect(calculateFixedDamage("half-remaining-hp", 3)).toBe(1)
    })

    it("未知の種別は例外になること", () => {
        expect(() => calculateFixedDamage("unknown", 191)).toThrow(
            "Invalid fixedDamage: unknown",
        )
    })

    it("Object.prototype 由来の種別は例外になること", () => {
        expect(() => calculateFixedDamage("constructor", 191)).toThrow(
            "Invalid fixedDamage: constructor",
        )
    })
})

describe("rankMultiplier", () => {
    it("0ランクは1.0倍", () => {
        expect(rankMultiplier(0)).toBe(1.0)
    })

    it("+1ランクは1.5倍", () => {
        expect(rankMultiplier(1)).toBe(1.5)
    })

    it("+2ランクは2.0倍", () => {
        expect(rankMultiplier(2)).toBe(2.0)
    })

    it("+6ランクは4.0倍", () => {
        expect(rankMultiplier(6)).toBe(4.0)
    })

    it("-1ランクは約0.667倍", () => {
        expect(rankMultiplier(-1)).toBeCloseTo(2 / 3)
    })

    it("-2ランクは0.5倍", () => {
        expect(rankMultiplier(-2)).toBe(0.5)
    })

    it("-6ランクは0.25倍", () => {
        expect(rankMultiplier(-6)).toBe(0.25)
    })
})

describe("calculateDamage: 能力ランク補正", () => {
    it("c+1ランクでクエスパトラがクエスパトラにルミナコリジョン", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            attackerRanks: { c: 1 },
        })
        const expected = [
            51, 51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("c-1ランクでクエスパトラがクエスパトラにルミナコリジョン", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            attackerRanks: { c: -1 },
        })
        const expected = [
            23, 23, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 26, 27, 27, 27,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("きゅうしょのとき攻撃側の負ランクは無視される", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
            attackerRanks: { c: -2 },
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("きゅうしょのとき防御側の正ランクは無視される", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
            defenderRanks: { d: 2 },
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("防御側 b+2 でハッサムにルミナコリジョン", () => {
        const attacker = myEspathra()
        const defender = asScizor()
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker,
            defender,
            defenderRanks: { d: 2 },
        })
        const expected = [
            14, 14, 15, 15, 15, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 17,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("ランク無指定なら既存の挙動と同じ", () => {
        const attacker = myEspathra()
        const defender = myEspathra()
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker,
                defender,
                attackerRanks: {},
                defenderRanks: {},
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker,
                defender,
            }),
        )
    })
})

describe("calculateDamage: ダメージ下限", () => {
    it("こうげき-6ピカチュウがぼうぎょ+6ドサイドンにたいしてねこだましは下限1になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: csPikachu(),
            defender: adRhyperior(),
            attackerRanks: { a: -6 },
            defenderRanks: { b: 6 },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどピカチュウがぼうぎょ+4ドサイドンにたいしてねこだましは下限1になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: csPikachu(),
            defender: adRhyperior(),
            attackerStatus: "burn",
            defenderRanks: { b: 4 },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("こうげき-6おやこあいメガガルーラがぼうぎょ+6ドサイドンにたいしてねこだましは2発とも下限1になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
            attackerRanks: { a: -6 },
            defenderRanks: { b: 6 },
        })
        const expected = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("ピカチュウがドサイドンにたいして10まんボルトは相性無効なので0のままであること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: adRhyperior(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("おやこあいメガガルーラがイダイトウにたいしてねこだましは相性無効なので2発とも0のままであること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("getSameTypeAttackBonus", () => {
    it("タイプ一致が正しく取得できること", () => {
        const move = getMoves("Lumina-Crash") as Move
        const psychicPokemon = myEspathra()
        const normalPokemon = {
            ...psychicPokemon,
            types: ["Normal"],
        }
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: normalPokemon,
                defender: psychicPokemon,
            }),
        ).toBe(1)
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: psychicPokemon,
                defender: psychicPokemon,
            }),
        ).toBe(1.5)
    })

    it("複合タイプでいずれかが一致すればタイプ一致", () => {
        const move = getMoves("Lumina-Crash") as Move
        const base = myEspathra()
        const dualType = {
            ...base,
            types: ["Normal", "Psychic"],
        }
        expect(
            getSameTypeAttackBonus({
                move,
                attacker: dualType,
                defender: base,
            }),
        ).toBe(1.5)
    })

    it("てきおうりょくならタイプ一致は2.0倍", () => {
        const move = getMoves("Wave-Crash") as Move
        const attacker = asBasculegion()
        const ctx = { move, attacker: attacker, defender: attacker }
        expect(getSameTypeAttackBonus(ctx, "Adaptability")).toBe(2.0)
    })

    it("てきおうりょくでもタイプ一致しない技は1.0倍", () => {
        const move = getMoves("Giga-Impact") as Move
        const attacker = asBasculegion()
        const ctx = { move, attacker: attacker, defender: attacker }
        expect(getSameTypeAttackBonus(ctx, "Adaptability")).toBe(1.0)
    })
})

describe("calculateDamage: とくせいによる無効化", () => {
    const zero = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

    it("ふゆうドサイドンにじしんは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: myEspathra(),
                defender: adRhyperior({ abilityId: "Levitate" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ちくでんアーマーガアに10まんボルトは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu(),
                defender: hdCorviknight({ abilityId: "Volt-Absorb" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ひらいしんアーマーガアに10まんボルトは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu(),
                defender: hdCorviknight({ abilityId: "Lightning-Rod" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ちょすいドサイドンにウェーブタックルは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Wave-Crash",
                attacker: asBasculegion(),
                defender: adRhyperior({ abilityId: "Water-Absorb" }),
            }),
        ).toStrictEqual(zero)
    })

    it("もらいびアーマーガアにかえんほうしゃは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Flamethrower",
                attacker: myEspathra(),
                defender: hdCorviknight({ abilityId: "Flash-Fire" }),
            }),
        ).toStrictEqual(zero)
    })

    it("そうしょくドサイドンにエナジーボールは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Energy-Ball",
                attacker: myEspathra(),
                defender: adRhyperior({ abilityId: "Sap-Sipper" }),
            }),
        ).toStrictEqual(zero)
    })

    it("かんそうはだドサイドンにウェーブタックルは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Wave-Crash",
                attacker: asBasculegion(),
                defender: adRhyperior({ abilityId: "Dry-Skin" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ぼうおんネイティオにハイパーボイスは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: myEspathra(),
                defender: hdXatu({ abilityId: "Soundproof" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ぼうおんネイティオにルミナコリジョンは通ること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdXatu({ abilityId: "Soundproof" }),
        })
        const expected = [
            22, 22, 23, 23, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("ぼうだんメタグロスにシャドーボールは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Shadow-Ball",
                attacker: myEspathra(),
                defender: asMetagross({ abilityId: "Bulletproof" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ぼうだんメタグロスにルミナコリジョンは通ること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: asMetagross({ abilityId: "Bulletproof" }),
        })
        const expected = [
            12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 15,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("calculateDamage: きもったま", () => {
    it("きもったまクエスパトラのハイパーボイスはイダイトウに当たること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
        })
        const expected = [
            44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("きもったまでないクエスパトラのハイパーボイスはイダイトウに通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 技固有のタイプ相性", () => {
    it("フリーズドライはイダイトウ(みず)に抜群になること", () => {
        const actual = calculateDamage({
            moveId: "Freeze-Dry",
            attacker: myEspathra(),
            defender: asBasculegion(),
        })
        const expected = [
            68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80, 80, 82,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("たつじんのおびフリーズドライはイダイトウに1.2倍されること", () => {
        const actual = calculateDamage({
            moveId: "Freeze-Dry",
            attacker: myEspathra({ itemId: "Expert-Belt" }),
            defender: asBasculegion(),
        })
        const expected = [
            82, 84, 84, 86, 86, 86, 89, 89, 91, 91, 91, 94, 94, 96, 96, 98,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("フライングプレスはバンギラスにかくとうとひこうの複合相性で2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Flying-Press",
            attacker: asScizor(),
            defender: myTyranitar(),
        })
        const expected = [
            116, 118, 120, 120, 122, 124, 124, 126, 128, 128, 130, 132, 132,
            134, 136, 138,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("フライングプレスはイダイトウ(ゴースト)に通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Flying-Press",
            attacker: asScizor(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: かんそうはだ", () => {
    it("かんそうはだアーマーガアはかえんほうしゃの威力が1.25倍になること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra(),
            defender: hdCorviknight({ abilityId: "Dry-Skin" }),
        })
        const expected = [
            76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88, 88, 90,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("かんそうはだでないアーマーガアはかえんほうしゃの威力が素のままであること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra(),
            defender: hdCorviknight(),
        })
        const expected = [
            60, 60, 62, 62, 64, 64, 64, 66, 66, 66, 68, 68, 68, 70, 70, 72,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("calculateDamage: 急所", () => {
    it("やまあらしはisCriticalの指定が無くても急所になること", () => {
        const actual = calculateDamage({
            moveId: "Storm-Throw",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
        })
        const expected = [
            49, 49, 50, 51, 51, 52, 52, 53, 53, 54, 55, 55, 56, 56, 57, 58,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やまあらしもシェルアーマーの相手には急所にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Storm-Throw",
            attacker: myTyranitar(),
            defender: hdCorviknight({ abilityId: "Shell-Armor" }),
        })
        const expected = [
            33, 33, 33, 34, 34, 35, 35, 35, 36, 36, 37, 37, 37, 38, 38, 39,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("シェルアーマーの相手にはisCriticalを指定しても急所にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra({ abilityId: "Shell-Armor" }),
            isCritical: true,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("カブトアーマーの相手にもisCriticalを指定して急所にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra({ abilityId: "Battle-Armor" }),
            isCritical: true,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("シェルアーマーの相手では攻撃側の不利ランクが無視されないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra({ abilityId: "Shell-Armor" }),
            isCritical: true,
            attackerRanks: { c: -2 },
        })
        const expected = [
            17, 18, 18, 18, 18, 18, 18, 18, 19, 19, 19, 19, 20, 20, 20, 21,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("シェルアーマーの相手では防御側の有利ランクが無視されないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra({ abilityId: "Shell-Armor" }),
            isCritical: true,
            defenderRanks: { d: 2 },
        })
        const expected = [
            17, 18, 18, 18, 18, 18, 18, 18, 19, 19, 19, 19, 20, 20, 20, 21,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("入力の急所ランクが3ならisCriticalの指定が無くても急所になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            criticalStage: 3,
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("スナイパーの急所はダメージ補正で1.5倍されること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Sniper" }),
            defender: myEspathra(),
            isCritical: true,
        })
        const expected = [
            76, 78, 79, 81, 81, 81, 82, 84, 85, 85, 85, 87, 88, 90, 90, 91,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("スナイパーでも非急所ならダメージ補正がかからないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Sniper" }),
            defender: myEspathra(),
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("スナイパーといのちのたまの急所は両方の補正がかかること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Sniper", itemId: "Life-Orb" }),
            defender: myEspathra(),
            isCritical: true,
        })
        const expected = [
            99, 101, 103, 105, 105, 105, 107, 109, 111, 111, 111, 113, 115, 117,
            117, 119,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("スナイパーでもシェルアーマーの相手には急所にならずダメージ補正もかからないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Sniper" }),
            defender: myEspathra({ abilityId: "Shell-Armor" }),
            isCritical: true,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })
})

describe("calculateDamage: 連続技", () => {
    it("ダブルウイングは2回ぶん合算されること", () => {
        const actual = calculateDamage({
            moveId: "Dual-Wingbeat",
            attacker: asMetagross(),
            defender: hdXatu(),
        })
        const expected = [
            62, 62, 64, 64, 64, 66, 66, 68, 68, 68, 70, 70, 70, 72, 72, 74,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("つららばりはhits省略時に最小回数の2回になること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdCorviknight(),
        })
        const expected = [
            30, 30, 30, 30, 32, 32, 32, 32, 32, 32, 34, 34, 34, 34, 34, 36,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("つららばりのhits2の明示指定は省略時と一致すること", () => {
        expect(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                hits: 2,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
            }),
        )
    })

    it("つららばりはhitsに指定した3回ぶん合算されること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdCorviknight(),
            hits: 3,
        })
        const expected = [
            45, 45, 45, 45, 48, 48, 48, 48, 48, 48, 51, 51, 51, 51, 51, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("つららばりはhitsに指定した5回ぶん合算されること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdCorviknight(),
            hits: 5,
        })
        const expected = [
            75, 75, 75, 75, 80, 80, 80, 80, 80, 80, 85, 85, 85, 85, 85, 90,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("スキルリンクのつららばりは最高回数の5回になること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross({ abilityId: "Skill-Link" }),
            defender: hdCorviknight(),
        })
        const expected = [
            75, 75, 75, 75, 80, 80, 80, 80, 80, 80, 85, 85, 85, 85, 85, 90,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("スキルリンクはhitsの指定より優先されること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross({ abilityId: "Skill-Link" }),
            defender: hdCorviknight(),
            hits: 2,
        })
        const expected = [
            75, 75, 75, 75, 80, 80, 80, 80, 80, 80, 85, 85, 85, 85, 85, 90,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("スキルリンクでも範囲外のhitsは例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross({ abilityId: "Skill-Link" }),
                defender: hdCorviknight(),
                hits: 6,
            }),
        ).toThrow("Invalid hits: 6")
    })

    it("スキルリンクでも連続技でない技は1回のままであること", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra({ abilityId: "Skill-Link" }),
                defender: myEspathra(),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra({ abilityId: "Speed-Boost" }),
                defender: myEspathra(),
            }),
        )
    })

    it("トリプルアクセルは1回ごとに威力が上がって合算されること", () => {
        const actual = calculateDamage({
            moveId: "Triple-Axel",
            attacker: asMetagross(),
            defender: hdXatu(),
        })
        const expected = [
            186, 188, 190, 192, 192, 198, 200, 202, 204, 204, 210, 210, 212,
            214, 216, 222,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("トリプルアクセルはスキルリンクでも3回のままであること", () => {
        expect(
            calculateDamage({
                moveId: "Triple-Axel",
                attacker: asMetagross({ abilityId: "Skill-Link" }),
                defender: hdXatu(),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Triple-Axel",
                attacker: asMetagross(),
                defender: hdXatu(),
            }),
        )
    })

    it("ネズミざんは5回ぶん各回同じ威力で合算されること", () => {
        const actual = calculateDamage({
            moveId: "Population-Bomb",
            attacker: asMegaKangaskhan(),
            defender: hdCorviknight(),
            hits: 5,
        })
        const expected = [
            40, 40, 40, 40, 40, 40, 40, 40, 45, 45, 45, 45, 45, 45, 45, 45,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいは連続技には乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMegaKangaskhan(),
            defender: hdCorviknight(),
        })
        const expected = [
            26, 26, 26, 28, 28, 28, 28, 28, 28, 30, 30, 30, 30, 30, 30, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("1回しか当たらない連続技でもおやこあいは乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Population-Bomb",
            attacker: asMegaKangaskhan(),
            defender: hdCorviknight(),
            hits: 1,
        })
        const expected = [8, 8, 8, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9]
        expect(actual).toStrictEqual(expected)
        expect(actual).toStrictEqual(
            calculateDamage({
                moveId: "Population-Bomb",
                attacker: asMegaKangaskhan({ abilityId: "Speed-Boost" }),
                defender: hdCorviknight(),
                hits: 1,
            }),
        )
    })

    it("相性で無効な連続技はすべて0になること", () => {
        const actual = calculateDamage({
            moveId: "Population-Bomb",
            attacker: asMegaKangaskhan(),
            defender: asBasculegion(),
            hits: 10,
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })

    it("回数が上限を超えると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                hits: 6,
            }),
        ).toThrow("Invalid hits: 6")
    })

    it("回数が下限を下回ると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                hits: 1,
            }),
        ).toThrow("Invalid hits: 1")
    })

    it("2回固定の技に3回を指定すると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Dual-Wingbeat",
                attacker: asMetagross(),
                defender: hdXatu(),
                hits: 3,
            }),
        ).toThrow("Invalid hits: 3")
    })

    it("整数でない回数は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                hits: 2.5,
            }),
        ).toThrow("Invalid hits: 2.5")
    })

    it("NaNの回数は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                hits: Number.NaN,
            }),
        ).toThrow("Invalid hits: NaN")
    })

    it("連続技でない技に2回を指定すると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myEspathra(),
                hits: 2,
            }),
        ).toThrow("Invalid hits: 2")
    })

    it("変化技に2回を指定すると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Protect",
                attacker: myEspathra(),
                defender: adRhyperior(),
                hits: 2,
            }),
        ).toThrow("Invalid hits: 2")
    })

    it("固定ダメージ技に2回を指定すると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Night-Shade",
                attacker: myEspathra(),
                defender: adRhyperior(),
                hits: 2,
            }),
        ).toThrow("Invalid hits: 2")
    })

    it("連続技でない技のhits1は無指定と同じであること", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myEspathra(),
                hits: 1,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myEspathra(),
            }),
        )
    })
})

describe("calculateDamage: 複数対象補正", () => {
    it("シングルではじしんが0.75倍されないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })
        const expected = [
            100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114,
            114, 116, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("シングルの明示指定は対戦形式の省略時と一致すること", () => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: adRhyperior(),
                battleFormat: "singles",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: adRhyperior(),
            }),
        )
    })

    it("ダブルでは全体技のじしんが0.75倍されること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        const expected = [
            74, 74, 76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("シングルではハイパーボイスが0.75倍されないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルでは相手全体技のハイパーボイスが0.75倍されること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        const expected = [
            14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 16, 17,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルでも対象範囲を持たないルミナコリジョンは変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
                battleFormat: "doubles",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
            }),
        )
    })

    it("ダブルでも対象が場に1体だけならじしんは0.75倍されないこと", () => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: adRhyperior(),
                battleFormat: "doubles",
                isLoneTarget: true,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: adRhyperior(),
            }),
        )
    })

    it("ダブルでも対象範囲を持たない連続技のつららばりは変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                battleFormat: "doubles",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
            }),
        )
    })

    it("ダブルでもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })

    it("ダブルでもちきゅうなげは50固定であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: おやこあいと複数対象補正の排他", () => {
    it("シングルではおやこあいメガガルーラのじしんが2発合算されること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
        })
        const expected = [
            112, 112, 114, 114, 116, 116, 118, 118, 122, 122, 124, 124, 126,
            126, 128, 132,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルではおやこあいメガガルーラのじしんが0.75倍の1発だけになること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
        expect(actual).toStrictEqual(
            calculateDamage({
                moveId: "Earthquake",
                attacker: asMegaKangaskhan({ abilityId: "Speed-Boost" }),
                defender: adRhyperior(),
                battleFormat: "doubles",
            }),
        )
    })

    it("ダブルでも対象が場に1体だけならおやこあいのじしんはシングルと一致すること", () => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: asMegaKangaskhan(),
                defender: adRhyperior(),
                battleFormat: "doubles",
                isLoneTarget: true,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Earthquake",
                attacker: asMegaKangaskhan(),
                defender: adRhyperior(),
            }),
        )
    })

    it("ダブルでも対象範囲を持たないねこだましは2発合算されたままであること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
            battleFormat: "doubles",
        })
        const expected = [
            16, 16, 17, 17, 17, 17, 18, 18, 18, 18, 18, 18, 18, 18, 18, 19,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: フィールド", () => {
    it("エレキフィールドでは防御側がひこうタイプでも10まんボルトの威力が1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            102, 102, 102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114,
            116, 116, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドなしでは10まんボルトの威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: hdCorviknight(),
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ふゆうの攻撃側にはエレキフィールドの威力上昇が乗らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu({ abilityId: "Levitate" }),
                defender: hdCorviknight(),
                terrainId: "Electric-Terrain",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu(),
                defender: hdCorviknight(),
            }),
        )
    })

    it("ふうせんの攻撃側にはエレキフィールドの威力上昇が乗らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu({ itemId: "Air-Balloon" }),
                defender: hdCorviknight(),
                terrainId: "Electric-Terrain",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu(),
                defender: hdCorviknight(),
            }),
        )
    })

    it("サイコフィールドではルミナコリジョンの威力が1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            45, 45, 45, 46, 47, 47, 48, 48, 49, 49, 50, 51, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドなしではルミナコリジョンの威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("グラスフィールドではエナジーボールの威力が1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: adRhyperior(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            204, 204, 208, 208, 212, 216, 216, 220, 220, 224, 228, 228, 232,
            232, 236, 240,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドなしではエナジーボールの威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = [
            156, 156, 160, 160, 160, 164, 164, 168, 168, 172, 172, 176, 176,
            180, 180, 184,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("グラスフィールドでは受けるじしんの威力が0.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            50, 50, 52, 52, 52, 54, 54, 54, 54, 56, 56, 56, 58, 58, 58, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ミストフィールドでは受けるドラゴンクローの威力が0.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24, 24, 24, 24, 25,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドなしではドラゴンクローの威力が下がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ふゆうの防御側にはミストフィールドの半減が乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Levitate" }),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ふうせんの防御側にはミストフィールドの半減が乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ itemId: "Air-Balloon" }),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ふうせんを持つ相手にはじしんが無効になること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior({ itemId: "Air-Balloon" }),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドは固定ダメージ技に影響しないこと", () => {
        const actual = calculateDamage({
            moveId: "Night-Shade",
            attacker: myEspathra(),
            defender: adRhyperior(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドは変化技に影響しないこと", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 壁", () => {
    it("ひかりのかべでルミナコリジョンが半減されること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            screens: { isLightScreen: true },
        })
        const expected = [
            17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 19, 20, 20,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルのひかりのかべではルミナコリジョンの軽減が2732/4096になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            battleFormat: "doubles",
            screens: { isLightScreen: true },
        })
        const expected = [
            23, 23, 23, 24, 24, 24, 25, 25, 25, 25, 26, 26, 26, 26, 27, 27,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("オーロラベールはひかりのかべと同じくルミナコリジョンを軽減すること", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myEspathra(),
                screens: { isAuroraVeil: true },
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myEspathra(),
                screens: { isLightScreen: true },
            }),
        )
    })

    it("リフレクターでドラゴンクローが半減されること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            screens: { isReflect: true },
        })
        const expected = [
            20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルのリフレクターではドラゴンクローの軽減が2732/4096になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            battleFormat: "doubles",
            screens: { isReflect: true },
        })
        const expected = [
            27, 27, 27, 28, 28, 29, 29, 29, 29, 30, 30, 31, 31, 31, 31, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("リフレクターは特殊技のルミナコリジョンを軽減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            screens: { isReflect: true },
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ひかりのかべは物理技のドラゴンクローを軽減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            screens: { isLightScreen: true },
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("リフレクターとオーロラベールが同時でもドラゴンクローの軽減は重複しないこと", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: adRhyperior(),
                screens: { isReflect: true, isAuroraVeil: true },
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: adRhyperior(),
                screens: { isReflect: true },
            }),
        )
    })

    it("急所はひかりのかべを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
            screens: { isLightScreen: true },
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("急所はオーロラベールを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
            screens: { isAuroraVeil: true },
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すりぬけはひかりのかべを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Infiltrator" }),
            defender: myEspathra(),
            screens: { isLightScreen: true },
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すりぬけはリフレクターを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Infiltrator" }),
            defender: adRhyperior(),
            screens: { isReflect: true },
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルのリフレクターではじしんに複数対象補正と壁の両方が掛かること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            battleFormat: "doubles",
            screens: { isReflect: true },
        })
        const expected = [
            49, 49, 51, 51, 52, 52, 53, 53, 53, 55, 55, 56, 56, 57, 57, 59,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルで対象が1体でも壁の軽減はダブルの倍率のままであること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            battleFormat: "doubles",
            isLoneTarget: true,
            screens: { isReflect: true },
        })
        const expected = [
            67, 67, 68, 68, 69, 71, 71, 72, 72, 73, 75, 75, 76, 76, 77, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("リフレクターでもちきゅうなげは50固定であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            screens: { isReflect: true },
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ひかりのかべでもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            screens: { isLightScreen: true },
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })
})

describe("calculateDamage: フレンドガード", () => {
    it("フレンドガードでルミナコリジョンが3/4になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isFriendGuarded: true,
        })
        const expected = [
            25, 26, 26, 27, 27, 27, 28, 28, 28, 28, 29, 29, 29, 29, 30, 31,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("急所でもフレンドガードは無視されないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isCritical: true,
            isFriendGuarded: true,
        })
        const expected = [
            38, 39, 40, 40, 40, 40, 41, 42, 43, 43, 43, 43, 44, 45, 45, 46,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すりぬけでもフレンドガードは無視されないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Infiltrator" }),
            defender: myEspathra(),
            isFriendGuarded: true,
        })
        const expected = [
            25, 26, 26, 27, 27, 27, 28, 28, 28, 28, 29, 29, 29, 29, 30, 31,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ひかりのかべとフレンドガードは補正ごとに丸められること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
            isFriendGuarded: true,
            screens: { isLightScreen: true },
        })
        const expected = [
            13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 15, 15, 15, 15, 15, 15,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フレンドガードでもちきゅうなげは50固定であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            isFriendGuarded: true,
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フレンドガードでもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            isFriendGuarded: true,
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })
})

describe("calculateDamage: てだすけ", () => {
    it("てだすけでバンギラスのドラゴンクローの威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdXatu(),
            isHelpingHand: true,
        })
        const expected = [
            90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てだすけでクエスパトラのハイパーボイスの威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: adRhyperior(),
            isHelpingHand: true,
        })
        const expected = [
            29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 33, 34, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てだすけの明示的なfalseは無指定と一致すること", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: hdXatu(),
                isHelpingHand: false,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: hdXatu(),
            }),
        )
    })

    it("てだすけのつららばりは1回ごとに1.5倍が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdCorviknight(),
            isHelpingHand: true,
        })
        const expected = [
            44, 44, 44, 44, 46, 46, 46, 46, 48, 48, 48, 48, 50, 50, 50, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てだすけでもちきゅうなげは50固定であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            isHelpingHand: true,
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てだすけでもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            isHelpingHand: true,
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })
})

describe("calculateDamage: 現在 HP", () => {
    it("現在 HP を指定するといかりのまえばがその半分になること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra(),
            defender: adRhyperior(),
            defenderCurrentHp: 101,
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("現在 HP が 1 のいかりのまえばは 1 になること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra(),
            defender: adRhyperior(),
            defenderCurrentHp: 1,
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expect(actual).toStrictEqual(expected)
    })

    it("現在 HP の省略時は最大 HP として扱われること", () => {
        expect(
            calculateDamage({
                moveId: "Super-Fang",
                attacker: myEspathra(),
                defender: adRhyperior(),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Super-Fang",
                attacker: myEspathra(),
                defender: adRhyperior(),
                defenderCurrentHp: 191,
            }),
        )
    })

    it("攻撃側の現在 HP が 0 は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
                attackerCurrentHp: 0,
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("防御側の現在 HP が最大 HP を超えると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
                defenderCurrentHp: 192,
            }),
        ).toThrow("Invalid currentHp: 192")
    })

    it("整数でない現在 HP は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
                attackerCurrentHp: 1.5,
            }),
        ).toThrow("Invalid currentHp: 1.5")
    })

    it("NaN の現在 HP は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: adRhyperior(),
                attackerCurrentHp: Number.NaN,
            }),
        ).toThrow("Invalid currentHp: NaN")
    })

    it("変化技でも現在 HP が検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Protect",
                attacker: myEspathra(),
                defender: adRhyperior(),
                attackerCurrentHp: 0,
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("固定ダメージ技でも現在 HP が検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Seismic-Toss",
                attacker: myEspathra(),
                defender: adRhyperior(),
                defenderCurrentHp: 0,
            }),
        ).toThrow("Invalid currentHp: 0")
    })
})

describe("calculateDamage: マルチスケイル", () => {
    it("満タンのドサイドンはドラゴンクローが半減されること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
        })
        const expected = [
            20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("最大 HP を明示してもマルチスケイルが働くこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
            defenderCurrentHp: 191,
        })
        const expected = [
            20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("最大 HP より 1 少ないとマルチスケイルが働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
            defenderCurrentHp: 190,
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("マルチスケイルとダブルのリフレクターは補正値の積で1回だけ丸められること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
            battleFormat: "doubles",
            screens: { isReflect: true },
        })
        const expected = [
            13, 14, 14, 14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("マルチスケイルでもいかりのまえばは半減されないこと", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: myEspathra(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
        })
        const expected = [
            95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95, 95,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("マルチスケイルでもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior({ abilityId: "Multiscale" }),
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })
})

describe("calculateDamage: ピンチ特性", () => {
    it("もうかはHPが最大の1/3以下でかえんほうしゃの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Blaze" }),
            defender: adRhyperior(),
            attackerCurrentHp: 67,
        })
        const expected = [
            28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もうかはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Blaze" }),
            defender: adRhyperior(),
            attackerCurrentHp: 68,
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もうかは現在 HP の省略時は働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Blaze" }),
            defender: adRhyperior(),
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もうかはほのお以外の技には働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Blaze" }),
            defender: myEspathra(),
            attackerCurrentHp: 67,
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しんりょくはHPが最大の1/3以下でエナジーボールの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra({ abilityId: "Overgrow" }),
            defender: adRhyperior(),
            attackerCurrentHp: 67,
        })
        const expected = [
            228, 232, 236, 236, 240, 244, 244, 248, 252, 252, 256, 260, 260,
            264, 268, 272,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しんりょくはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra({ abilityId: "Overgrow" }),
            defender: adRhyperior(),
            attackerCurrentHp: 68,
        })
        const expected = [
            156, 156, 160, 160, 160, 164, 164, 168, 168, 172, 172, 176, 176,
            180, 180, 184,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しんりょくは現在 HP の省略時は働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra({ abilityId: "Overgrow" }),
            defender: adRhyperior(),
        })
        const expected = [
            156, 156, 160, 160, 160, 164, 164, 168, 168, 172, 172, 176, 176,
            180, 180, 184,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("げきりゅうはHPが最大の1/3以下でウェーブタックルの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar({ abilityId: "Torrent" }),
            defender: asMetagross(),
            attackerCurrentHp: 69,
        })
        const expected = [
            90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("げきりゅうはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar({ abilityId: "Torrent" }),
            defender: asMetagross(),
            attackerCurrentHp: 70,
        })
        const expected = [
            61, 61, 62, 63, 64, 64, 65, 66, 66, 67, 68, 69, 69, 70, 71, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("げきりゅうは現在 HP の省略時は働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar({ abilityId: "Torrent" }),
            defender: asMetagross(),
        })
        const expected = [
            61, 61, 62, 63, 64, 64, 65, 66, 66, 67, 68, 69, 69, 70, 71, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("げきりゅうのイダイトウのウェーブタックルが1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: asBasculegion({ abilityId: "Torrent" }),
            defender: adRhyperior(),
            attackerCurrentHp: 65,
        })
        const expected = [
            444, 448, 456, 460, 468, 472, 480, 480, 484, 492, 496, 504, 508,
            516, 520, 528,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("むしのしらせはHPが最大の1/3以下でむしのさざめきの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: myEspathra({ abilityId: "Swarm" }),
            defender: adRhyperior(),
            attackerCurrentHp: 67,
        })
        const expected = [
            57, 58, 59, 59, 60, 61, 61, 62, 63, 63, 64, 65, 65, 66, 67, 68,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("むしのしらせはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: myEspathra({ abilityId: "Swarm" }),
            defender: adRhyperior(),
            attackerCurrentHp: 68,
        })
        const expected = [
            39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("むしのしらせは現在 HP の省略時は働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: myEspathra({ abilityId: "Swarm" }),
            defender: adRhyperior(),
        })
        const expected = [
            39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ピンチ特性でもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra({ abilityId: "Blaze" }),
            defender: adRhyperior(),
            attackerCurrentHp: 67,
        })
        expect(actual).toStrictEqual([
            0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ])
    })
})

describe("calculateDamage: 状態異常による威力変化", () => {
    const facadeBase = [
        34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 38, 39, 39, 40, 40, 41,
    ]
    const facadeDoubled = [
        68, 69, 70, 71, 72, 72, 73, 74, 75, 76, 76, 77, 78, 79, 80, 81,
    ]
    const hexBase = [
        24, 24, 25, 25, 25, 26, 26, 26, 26, 27, 27, 27, 28, 28, 28, 29,
    ]
    const hexDoubled = [
        48, 49, 49, 50, 50, 51, 51, 52, 53, 53, 54, 54, 55, 55, 56, 57,
    ]
    const venoshockBase = [
        12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14,
    ]
    const venoshockDoubled = [
        24, 24, 24, 25, 25, 25, 25, 26, 26, 26, 27, 27, 27, 27, 28, 28,
    ]

    it("からげんきは状態異常なしなら素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("どくのからげんきは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "poison",
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("もうどくのからげんきは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "badly-poisoned",
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("まひのからげんきは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "paralysis",
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("やけどのからげんきは2倍になりやけどの半減も受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "burn",
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("ねむりのからげんきは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "sleep",
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("こおりのからげんきは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            attackerStatus: "freeze",
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("からげんきは相手の状態異常では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            defenderStatus: "poison",
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("たたりめは状態異常なしなら素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(hexBase)
    })

    it("どくの相手へのたたりめは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "poison",
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("ねむりの相手へのたたりめも威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "sleep",
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("こおりの相手へのたたりめも威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "freeze",
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("たたりめは自分の状態異常では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerStatus: "poison",
        })
        expect(actual).toStrictEqual(hexBase)
    })

    it("ベノムショックは状態異常なしなら素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(venoshockBase)
    })

    it("どくの相手へのベノムショックは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "poison",
        })
        expect(actual).toStrictEqual(venoshockDoubled)
    })

    it("もうどくの相手へのベノムショックは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "badly-poisoned",
        })
        expect(actual).toStrictEqual(venoshockDoubled)
    })

    it("やけどの相手へのベノムショックは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderStatus: "burn",
        })
        expect(actual).toStrictEqual(venoshockBase)
    })

    it("状態依存でない技は相手の状態異常で威力が変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                defenderStatus: "poison",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
            }),
        )
    })
})

describe("calculateDamage: ちいさくなる状態", () => {
    const bodySlamBase = [
        63, 64, 65, 66, 66, 67, 68, 69, 69, 70, 71, 72, 72, 73, 74, 75,
    ]
    const bodySlamDoubled = [
        126, 128, 130, 132, 132, 134, 136, 138, 138, 140, 142, 144, 144, 146,
        148, 150,
    ]
    const dragonClawBase = [
        60, 61, 61, 62, 63, 63, 64, 65, 66, 66, 67, 68, 68, 69, 70, 71,
    ]

    it("ちいさくなる状態でなければのしかかりは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdXatu(),
        })
        expect(actual).toStrictEqual(bodySlamBase)
    })

    it("ちいさくなる状態の相手にのしかかりは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdXatu(),
            defenderState: { minimized: true },
        })
        expect(actual).toStrictEqual(bodySlamDoubled)
    })

    it("ちいさくなる状態でもドラゴンクローは素のダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdXatu(),
            defenderState: { minimized: true },
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("リフレクターとちいさくなるは補正値の積で1回だけ丸められること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdXatu(),
            defenderState: { minimized: true },
            screens: { isReflect: true },
        })
        expect(actual).toStrictEqual(bodySlamBase)
    })
})

describe("calculateDamage: まもり状態", () => {
    const zero = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    const dragonClawBase = [
        40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
    ]
    const dragonClawPierced = [
        10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12,
    ]

    it("まもり状態の相手にドラゴンクローは通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("まもり状態の相手にちきゅうなげも通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("まもり状態でもまもるは0ダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("ふかしのこぶしの接触技はまもり状態でも1/4になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Unseen-Fist" }),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(dragonClawPierced)
    })

    it("かんつうドリルの接触技もまもり状態で1/4になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Piercing-Drill" }),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(dragonClawPierced)
    })

    it("ふかしのこぶしでも非接触のかえんほうしゃはまもり状態に通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Unseen-Fist" }),
            defender: hdCorviknight(),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("まもり状態でなければふかしのこぶしでも素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Unseen-Fist" }),
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("急所とタイプ一致と相性のあとに1/4が掛かること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: asMegaKangaskhan({ abilityId: "Unseen-Fist" }),
            defender: hdCorviknight(),
            isCritical: true,
            defenderState: { protected: true },
        })
        const expected = [
            11, 11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まもり状態でも範囲外の回数は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdCorviknight(),
                defenderState: { protected: true },
                hits: 6,
            }),
        ).toThrow("Invalid hits: 6")
    })
})

describe("calculateDamage: 無防備状態", () => {
    const dragonClawBase = [
        60, 61, 61, 62, 63, 63, 64, 65, 66, 66, 67, 68, 68, 69, 70, 71,
    ]

    it("無防備状態でなければドラゴンクローは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdXatu(),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("無防備状態の相手にドラゴンクローは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdXatu(),
            defenderState: { defenseless: true },
        })
        const expected = [
            120, 122, 123, 124, 126, 127, 129, 130, 132, 133, 134, 136, 137,
            139, 140, 142,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("無防備状態の連続技は1回ごとに2倍が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdCorviknight(),
            defenderState: { defenseless: true },
        })
        const expected = [
            60, 60, 62, 62, 64, 64, 64, 66, 66, 66, 68, 68, 68, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("無防備状態でもちきゅうなげは50固定であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: adRhyperior(),
            defenderState: { defenseless: true },
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 交代で出てきた対象", () => {
    it("交代で出てきた対象を指定してもダメージが変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: adRhyperior(),
                isDefenderSwitchedIn: true,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: adRhyperior(),
            }),
        )
    })
})

describe("calculateDamage: 持ち物で威力が変わる技", () => {
    it("持ち物が無いアーマーガアのアクロバットは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
        })
        const expected = [
            43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("持ち物があるアーマーガアのアクロバットは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight({ itemId: "Leftovers" }),
            defender: hdHippowdon(),
        })
        const expected = [
            22, 22, 22, 22, 24, 24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 27,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("アクロバットは相手の持ち物では威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight(),
            defender: hdHippowdon({ itemId: "Leftovers" }),
        })
        const expected = [
            43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいの2発目にもアクロバットの2倍が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            59, 61, 61, 62, 62, 63, 63, 64, 66, 66, 67, 67, 68, 68, 69, 71,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("持ち物が無い相手へのはたきおとすは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        const expected = [
            48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("はたきおとすは自分の持ち物では威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar({ itemId: "Leftovers" }),
            defender: hdHippowdon(),
        })
        const expected = [
            48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("持ち物がある相手へのはたきおとすは1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: hdHippowdon({ itemId: "Leftovers" }),
        })
        const expected = [
            72, 73, 73, 75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 82, 84, 85,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("はたきおとすの1.5倍とてだすけは1回の丸めで積になること", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: hdHippowdon({ itemId: "Leftovers" }),
            isHelpingHand: true,
        })
        const expected = [
            108, 109, 109, 111, 112, 114, 115, 117, 118, 118, 120, 121, 123,
            124, 126, 127,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 行動順と被弾で威力が変わる技", () => {
    it("相手より先に攻撃するしっぺがえしは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Payback",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        const expected = [
            37, 37, 39, 39, 39, 40, 40, 40, 40, 42, 42, 42, 43, 43, 43, 45,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手より後に攻撃するしっぺがえしは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Payback",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            isAttackerMovingAfterDefender: true,
        })
        const expected = [
            73, 73, 75, 76, 76, 78, 78, 79, 79, 81, 82, 82, 84, 84, 85, 87,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しっぺがえしは被弾では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Payback",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            isAttackerDamagedThisTurn: true,
        })
        const expected = [
            37, 37, 39, 39, 39, 40, 40, 40, 40, 42, 42, 42, 43, 43, 43, 45,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("このターン被弾していないゆきなだれは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        const expected = [
            60, 60, 62, 62, 64, 64, 64, 66, 66, 66, 68, 68, 68, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("このターン被弾したゆきなだれは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            isAttackerDamagedThisTurn: true,
        })
        const expected = [
            118, 120, 120, 122, 124, 126, 126, 128, 130, 130, 132, 134, 134,
            136, 138, 140,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ゆきなだれは行動順では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            isAttackerMovingAfterDefender: true,
        })
        const expected = [
            60, 60, 62, 62, 64, 64, 64, 66, 66, 66, 68, 68, 68, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 残り HP で威力が変わる技", () => {
    it("満タンのクエスパトラのふんかは威力150であること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が半分のふんかは威力が75になること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerCurrentHp: 101,
        })
        const expected = [
            28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が67のふんかは威力が49になること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerCurrentHp: 67,
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が1のふんかは威力が下限の1になること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerCurrentHp: 1,
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]
        expect(actual).toStrictEqual(expected)
    })

    it("ふんかは相手の残り HP では威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            defenderCurrentHp: 1,
        })
        const expected = [
            56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルのふんかは複数対象補正も乗ること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            battleFormat: "doubles",
        })
        const expected = [
            41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しおふきも残り HP で威力が変わること", () => {
        const actual = calculateDamage({
            moveId: "Water-Spout",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerCurrentHp: 101,
        })
        const expected = [
            56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64, 64, 64, 66, 66, 68,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 素早さで威力が変わる技", () => {
    it("相手のほうが速いジャイロボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: myEspathra(),
        })
        const expected = [
            45, 46, 46, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 52, 53, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ジャイロボールはいまひとつでも素早さ差で威力が決まること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: csPikachu(),
        })
        const expected = [
            44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手より速いエレキボールは威力60になること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
        })
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("素早さランクが下がったエレキボールは威力40になること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            attackerRanks: { s: -6 },
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まひした攻撃側のエレキボールは素早さが半分になること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            attackerStatus: "paralysis",
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まひした相手へのエレキボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            defenderStatus: "paralysis",
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手の素早さランクが下がったエレキボールは威力150になること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            defenderRanks: { s: -6 },
        })
        const expected = [
            128, 128, 132, 132, 134, 134, 138, 138, 140, 140, 144, 144, 146,
            146, 150, 152,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 体重で威力が変わる技", () => {
    it("重い相手へのけたぐりは威力120になること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })
        const expected = [
            120, 122, 122, 124, 126, 126, 128, 130, 132, 132, 134, 136, 136,
            138, 140, 142,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("中量級の相手へのけたぐりは威力80になること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
        })
        const expected = [
            44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("くさむすびも相手の体重で威力が決まること", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            90, 90, 92, 92, 94, 94, 96, 96, 98, 98, 100, 100, 102, 102, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("自分より十分軽い相手へのヘビーボンバーは威力120になること", () => {
        const actual = calculateDamage({
            moveId: "Heavy-Slam",
            attacker: adRhyperior(),
            defender: csPikachu(),
        })
        const expected = [
            79, 80, 81, 82, 83, 84, 85, 86, 86, 87, 88, 89, 90, 91, 92, 93,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("自分より重い相手へのヘビーボンバーは威力40になること", () => {
        const actual = calculateDamage({
            moveId: "Heavy-Slam",
            attacker: hdCorviknight(),
            defender: myEspathra(),
        })
        const expected = [
            24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 能力ランクで威力が変わる技", () => {
    it("能力ランクが上がっていないアシストパワーは威力20であること", () => {
        const actual = calculateDamage({
            moveId: "Stored-Power",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 15,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とくこうが2段階上がったアシストパワーは威力60になること", () => {
        const actual = calculateDamage({
            moveId: "Stored-Power",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerRanks: { c: 2 },
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("下がった能力ランクはアシストパワーの威力を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Stored-Power",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            attackerRanks: { c: 2, b: -2 },
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("isSpreadHit", () => {
    const earthquake = getMoves("Earthquake") as Move
    const hyperVoice = getMoves("Hyper-Voice") as Move
    const luminaCrash = getMoves("Lumina-Crash") as Move

    it("対戦形式の省略時は複数対象にならないこと", () => {
        expect(isSpreadHit(earthquake)).toBe(false)
    })

    it("シングルでは全体技でも複数対象にならないこと", () => {
        expect(isSpreadHit(earthquake, "singles")).toBe(false)
    })

    it("ダブルの全体技は複数対象になること", () => {
        expect(isSpreadHit(earthquake, "doubles")).toBe(true)
    })

    it("ダブルの相手全体技は複数対象になること", () => {
        expect(isSpreadHit(hyperVoice, "doubles")).toBe(true)
    })

    it("ダブルでも対象範囲を持たない技は複数対象にならないこと", () => {
        expect(isSpreadHit(luminaCrash, "doubles")).toBe(false)
    })

    it("ダブルでも対象が場に1体だけなら複数対象にならないこと", () => {
        expect(isSpreadHit(earthquake, "doubles", true)).toBe(false)
    })

    it("未対応の対象範囲は複数対象にならないこと", () => {
        const allAllies: Move = { ...luminaCrash, range: "all-allies" }
        expect(isSpreadHit(allAllies, "doubles")).toBe(false)
    })
})

describe("getStatusPowerModifier", () => {
    const facade = getMoves("Facade") as Move
    const hex = getMoves("Hex") as Move
    const venoshock = getMoves("Venoshock") as Move
    const luminaCrash = getMoves("Lumina-Crash") as Move

    it("状態依存でない技は1.0であること", () => {
        expect(getStatusPowerModifier(luminaCrash, "poison", "poison")).toBe(
            1.0,
        )
    })

    it("自分側を見る技は条件に含まれる状態異常で倍率を返すこと", () => {
        expect(getStatusPowerModifier(facade, "burn")).toBe(2.0)
    })

    it("自分側を見る技は条件に含まれない状態異常では1.0であること", () => {
        expect(getStatusPowerModifier(facade, "sleep")).toBe(1.0)
    })

    it("自分側を見る技は相手の状態異常を見ないこと", () => {
        expect(getStatusPowerModifier(facade, undefined, "poison")).toBe(1.0)
    })

    it("相手側を見る技は相手の状態異常で倍率を返すこと", () => {
        expect(getStatusPowerModifier(hex, undefined, "poison")).toBe(2.0)
    })

    it("相手側を見る技は条件に含まれない状態異常では1.0であること", () => {
        expect(getStatusPowerModifier(venoshock, undefined, "burn")).toBe(1.0)
    })

    it("状態異常の指定が無ければ1.0であること", () => {
        expect(getStatusPowerModifier(facade)).toBe(1.0)
    })

    it("未知の側は例外になること", () => {
        const move: Move = {
            ...hex,
            statusPower: {
                side: "unknown",
                conditions: ["poison"],
                modifier: 2,
            },
        }
        expect(() => getStatusPowerModifier(move, undefined, "poison")).toThrow(
            "Invalid statusPower side: unknown",
        )
    })
})

const contextOf = (
    moveId: MoveId,
    attacker: PokemonReal,
    defender: PokemonReal = hdCorviknight(),
): ResolvedCombatContext =>
    resolveCombatContext({
        move: getMoves(moveId) as Move,
        attacker,
        defender,
    })

describe("resolveHitCount", () => {
    it("連続技でない技は1回になること", () => {
        expect(resolveHitCount(contextOf("Lumina-Crash", myEspathra()))).toBe(1)
    })

    it("連続技のhits省略時は最小回数になること", () => {
        expect(resolveHitCount(contextOf("Icicle-Spear", asMetagross()))).toBe(
            2,
        )
    })

    it("指定した回数がそのまま返ること", () => {
        expect(
            resolveHitCount(contextOf("Icicle-Spear", asMetagross()), 4),
        ).toBe(4)
    })

    it("スキルリンクは最高回数になること", () => {
        const ctx = contextOf(
            "Icicle-Spear",
            asMetagross({ abilityId: "Skill-Link" }),
        )
        expect(resolveHitCount(ctx)).toBe(5)
    })

    it("スキルリンクでも範囲外の回数は例外になること", () => {
        const ctx = contextOf(
            "Icicle-Spear",
            asMetagross({ abilityId: "Skill-Link" }),
        )
        expect(() => resolveHitCount(ctx, 6)).toThrow("Invalid hits: 6")
    })
})

describe("resolveCurrentHp", () => {
    it("省略時は最大 HP になること", () => {
        expect(resolveCurrentHp(202)).toBe(202)
    })

    it("最大 HP の指定はそのまま返ること", () => {
        expect(resolveCurrentHp(202, 202)).toBe(202)
    })

    it("下限の 1 はそのまま返ること", () => {
        expect(resolveCurrentHp(202, 1)).toBe(1)
    })

    it("0 は例外になること", () => {
        expect(() => resolveCurrentHp(202, 0)).toThrow("Invalid currentHp: 0")
    })

    it("最大 HP を超えると例外になること", () => {
        expect(() => resolveCurrentHp(202, 203)).toThrow(
            "Invalid currentHp: 203",
        )
    })

    it("整数でない値は例外になること", () => {
        expect(() => resolveCurrentHp(202, 1.5)).toThrow(
            "Invalid currentHp: 1.5",
        )
    })

    it("NaN は例外になること", () => {
        expect(() => resolveCurrentHp(202, Number.NaN)).toThrow(
            "Invalid currentHp: NaN",
        )
    })
})

describe("resolvePower", () => {
    it("条件を持たない技は技威力そのままであること", () => {
        const ctx = contextOf("Lumina-Crash", myEspathra())
        expect(resolvePower(ctx.move, ctx)).toBe(80)
    })

    it("持ち物が無いアクロバットは2倍になること", () => {
        const ctx = contextOf("Acrobatics", hdCorviknight())
        expect(resolvePower(ctx.move, ctx)).toBe(110)
    })

    it("持ち物があるアクロバットは素の威力であること", () => {
        const ctx = contextOf(
            "Acrobatics",
            hdCorviknight({ itemId: "Leftovers" }),
        )
        expect(resolvePower(ctx.move, ctx)).toBe(55)
    })

    it("相手より先に攻撃するしっぺがえしは素の威力であること", () => {
        const ctx = contextOf("Payback", myTyranitar())
        expect(resolvePower(ctx.move, ctx)).toBe(50)
    })

    it("相手より後に攻撃するしっぺがえしは2倍になること", () => {
        const ctx = {
            ...contextOf("Payback", myTyranitar()),
            attackerMovingAfterDefender: true,
        }
        expect(resolvePower(ctx.move, ctx)).toBe(100)
    })

    it("被弾していないゆきなだれは素の威力であること", () => {
        const ctx = contextOf("Avalanche", myTyranitar())
        expect(resolvePower(ctx.move, ctx)).toBe(60)
    })

    it("このターン被弾したゆきなだれは2倍になること", () => {
        const ctx = {
            ...contextOf("Avalanche", myTyranitar()),
            attackerDamagedThisTurn: true,
        }
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })

    it("残り HP の指定が無いふんかは最大 HP として扱われること", () => {
        const ctx = contextOf("Eruption", myEspathra())
        expect(resolvePower(ctx.move, ctx)).toBe(150)
    })

    it("残り HP が半分のふんかは威力も半分になること", () => {
        const ctx = {
            ...contextOf("Eruption", myEspathra()),
            attacker: {
                ...contextOf("Eruption", myEspathra()).attacker,
                currentHp: 101,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(75)
    })

    it("残り HP が1でもふんかの威力は1になること", () => {
        const ctx = {
            ...contextOf("Eruption", myEspathra()),
            attacker: {
                ...contextOf("Eruption", myEspathra()).attacker,
                currentHp: 1,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(1)
    })

    it("未知の威力の式は例外になること", () => {
        const ctx = contextOf("Eruption", myEspathra())
        const move: Move = { ...ctx.move, powerFormula: "unknown" }
        expect(() => resolvePower(move, ctx)).toThrow(
            "Invalid powerFormula: unknown",
        )
    })
})

describe("getConditionalPowerModifier", () => {
    it("威力補正を持たない技は1.0であること", () => {
        const ctx = contextOf("Lumina-Crash", myEspathra())
        expect(getConditionalPowerModifier(ctx.move, ctx)).toBe(1.0)
    })

    it("相手が持ち物を持っているとはたきおとすは1.5になること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            hdHippowdon({ itemId: "Leftovers" }),
        )
        expect(getConditionalPowerModifier(ctx.move, ctx)).toBe(1.5)
    })

    it("相手が持ち物を持っていなければ1.0であること", () => {
        const ctx = contextOf("Knock-Off", myTyranitar(), hdHippowdon())
        expect(getConditionalPowerModifier(ctx.move, ctx)).toBe(1.0)
    })

    it("Object.prototype 由来のキーは威力条件として扱わないこと", () => {
        const ctx = contextOf("Knock-Off", myTyranitar())
        const move: Move = {
            ...ctx.move,
            conditionalPowerModifier: {
                condition: "constructor",
                modifier: 1.5,
            },
        }
        expect(() => getConditionalPowerModifier(move, ctx)).toThrow(
            "Invalid powerCondition: constructor",
        )
    })
})

describe("resolveSpeed", () => {
    it("ランクも状態異常も無ければ実数値のままであること", () => {
        expect(resolveSpeed(156)).toBe(156)
    })

    it("素早さランクが上がると切り捨てで掛かること", () => {
        expect(resolveSpeed(156, 1)).toBe(234)
    })

    it("素早さランクが下がると切り捨てで掛かること", () => {
        expect(resolveSpeed(156, -6)).toBe(39)
    })

    it("まひなら半分になること", () => {
        expect(resolveSpeed(156, 0, "paralysis")).toBe(78)
    })

    it("まひの半減は切り捨てであること", () => {
        expect(resolveSpeed(156, -6, "paralysis")).toBe(19)
    })

    it("まひの半減はランク補正のあとに掛かること", () => {
        expect(resolveSpeed(87, 1, "paralysis")).toBe(65)
    })

    it("まひ以外の状態異常では変わらないこと", () => {
        expect(resolveSpeed(156, 0, "burn")).toBe(156)
    })
})

describe("resolveCombatContext", () => {
    it("現在HP・素早さ・上昇ランクを一貫して解決すること", () => {
        const ctx = resolveCombatContext({
            move: getMoves("Electro-Ball") as Move,
            attacker: {
                ...csPikachu(),
                currentHp: 50,
                status: "paralysis",
                ranks: { a: 2, c: -1, s: 1 },
            },
            defender: myEspathra(),
        })

        expect(ctx).toMatchObject({
            attacker: {
                currentHp: 50,
                speed: 117,
                raisedRankTotal: 3,
            },
            defender: {
                currentHp: myEspathra().realStats.h,
                speed: myEspathra().realStats.s,
            },
        })
    })

    it.each([
        ["範囲を下回る", { a: -7 }],
        ["範囲を上回る", { b: 7 }],
        ["整数でない", { c: 0.5 }],
        ["有限数でない", { s: Number.NaN }],
    ])("%s能力ランクを拒否すること", (_case, attackerRanks) => {
        expect(() =>
            resolveCombatContext({
                move: getMoves("Electro-Ball") as Move,
                attacker: { ...csPikachu(), ranks: attackerRanks },
                defender: myEspathra(),
            }),
        ).toThrow("Invalid attackerRanks")
    })

    it("未知の状態異常を拒否すること", () => {
        expect(() =>
            resolveCombatContext({
                move: getMoves("Electro-Ball") as Move,
                attacker: {
                    ...csPikachu(),
                    status: "unknown" as never,
                },
                defender: myEspathra(),
            }),
        ).toThrow("Invalid attackerStatus: unknown")
    })

    it("入力から独立した変更不能なコンテキストを返すこと", () => {
        const attackerRanks: { s: number } = { s: 1 }
        const ctx = resolveCombatContext({
            move: getMoves("Electro-Ball") as Move,
            attacker: { ...csPikachu(), ranks: attackerRanks },
            defender: myEspathra(),
        })

        attackerRanks.s = 6

        expect(ctx.attacker.ranks?.s).toBe(1)
        expect(ctx.attacker.speed).toBe(234)
        expect(Object.isFrozen(ctx)).toBe(true)
        expect(Object.isFrozen(ctx.attacker)).toBe(true)
        expect(Object.isFrozen(ctx.attacker.ranks)).toBe(true)
    })
})

describe("resolvePower: 素早さ依存", () => {
    it("素早さの指定が無ければ実数値が使われること", () => {
        const ctx = contextOf("Gyro-Ball", adRhyperior(), myEspathra())
        expect(resolvePower(ctx.move, ctx)).toBe(61)
    })

    it("相手が速いほどジャイロボールの威力が上がること", () => {
        const ctx = {
            ...contextOf("Gyro-Ball", adRhyperior(), myEspathra()),
            attacker: {
                ...contextOf("Gyro-Ball", adRhyperior()).attacker,
                speed: 40,
            },
            defender: {
                ...contextOf("Gyro-Ball", adRhyperior(), myEspathra()).defender,
                speed: 160,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(101)
    })

    it("同速のジャイロボールは威力26であること", () => {
        const ctx = {
            ...contextOf("Gyro-Ball", adRhyperior(), myEspathra()),
            attacker: {
                ...contextOf("Gyro-Ball", adRhyperior()).attacker,
                speed: 100,
            },
            defender: {
                ...contextOf("Gyro-Ball", adRhyperior()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(26)
    })

    it("自分のほうが速いジャイロボールは下限の威力1になること", () => {
        const ctx = {
            ...contextOf("Gyro-Ball", adRhyperior(), myEspathra()),
            attacker: {
                ...contextOf("Gyro-Ball", adRhyperior()).attacker,
                speed: 200,
            },
            defender: {
                ...contextOf("Gyro-Ball", adRhyperior()).defender,
                speed: 1,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(1)
    })

    it("ジャイロボールの威力は150で頭打ちになること", () => {
        const ctx = {
            ...contextOf("Gyro-Ball", adRhyperior(), myEspathra()),
            attacker: {
                ...contextOf("Gyro-Ball", adRhyperior()).attacker,
                speed: 100,
            },
            defender: {
                ...contextOf("Gyro-Ball", adRhyperior()).defender,
                speed: 600,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(150)
    })

    it("素早さが4倍のエレキボールは威力150であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 400,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(150)
    })

    it("素早さが4倍未満のエレキボールは威力120であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 399,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })

    it("素早さが3倍のエレキボールは威力120であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 300,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })

    it("素早さが2倍のエレキボールは威力80であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 200,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(80)
    })

    it("同速のエレキボールは威力60であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 100,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(60)
    })

    it("相手のほうが速いエレキボールは威力40であること", () => {
        const ctx = {
            ...contextOf("Electro-Ball", csPikachu()),
            attacker: {
                ...contextOf("Electro-Ball", csPikachu()).attacker,
                speed: 99,
            },
            defender: {
                ...contextOf("Electro-Ball", csPikachu()).defender,
                speed: 100,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(40)
    })
})

const withWeight = (weight: number): PokemonReal => ({
    ...hdHippowdon(),
    weight,
})

describe("resolvePower: 体重依存", () => {
    it("ちょうど200kgの相手へのけたぐりは威力120であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(200))
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })

    it("200kg未満の相手へのけたぐりは威力100であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(199.9))
        expect(resolvePower(ctx.move, ctx)).toBe(100)
    })

    it("ちょうど100kgの相手へのけたぐりは威力100であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), asMegaKangaskhan())
        expect(resolvePower(ctx.move, ctx)).toBe(100)
    })

    it("100kg未満の相手へのけたぐりは威力80であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(99.9))
        expect(resolvePower(ctx.move, ctx)).toBe(80)
    })

    it("ちょうど50kgの相手へのけたぐりは威力80であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(50))
        expect(resolvePower(ctx.move, ctx)).toBe(80)
    })

    it("50kg未満の相手へのけたぐりは威力60であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(49.9))
        expect(resolvePower(ctx.move, ctx)).toBe(60)
    })

    it("ちょうど25kgの相手へのけたぐりは威力60であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(25))
        expect(resolvePower(ctx.move, ctx)).toBe(60)
    })

    it("25kg未満の相手へのけたぐりは威力40であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(24.9))
        expect(resolvePower(ctx.move, ctx)).toBe(40)
    })

    it("ちょうど10kgの相手へのけたぐりは威力40であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(10))
        expect(resolvePower(ctx.move, ctx)).toBe(40)
    })

    it("10kg未満の相手へのけたぐりは威力20であること", () => {
        const ctx = contextOf("Low-Kick", myTyranitar(), csPikachu())
        expect(resolvePower(ctx.move, ctx)).toBe(20)
    })

    it("相手が自分の体重のちょうど5分の1ならヘビーボンバーは威力120であること", () => {
        const ctx = contextOf("Heavy-Slam", asMegaKangaskhan(), withWeight(20))
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })

    it("相手が自分の体重のちょうど4分の1ならヘビーボンバーは威力100であること", () => {
        const ctx = contextOf("Heavy-Slam", asMegaKangaskhan(), withWeight(25))
        expect(resolvePower(ctx.move, ctx)).toBe(100)
    })

    it("相手が自分の体重のちょうど3分の1ならヘビーボンバーは威力80であること", () => {
        const ctx = contextOf("Heavy-Slam", hdHippowdon(), asMegaKangaskhan())
        expect(resolvePower(ctx.move, ctx)).toBe(80)
    })

    it("相手が自分の体重のちょうど半分ならヘビーボンバーは威力60であること", () => {
        const ctx = contextOf("Heavy-Slam", asMegaKangaskhan(), withWeight(50))
        expect(resolvePower(ctx.move, ctx)).toBe(60)
    })

    it("相手が自分の体重の半分より重ければヘビーボンバーは威力40であること", () => {
        const ctx = contextOf(
            "Heavy-Slam",
            asMegaKangaskhan(),
            withWeight(50.1),
        )
        expect(resolvePower(ctx.move, ctx)).toBe(40)
    })
})

describe("sumRaisedRanks", () => {
    it("ランクの指定が無ければ0であること", () => {
        expect(sumRaisedRanks()).toBe(0)
    })

    it("空のランクなら0であること", () => {
        expect(sumRaisedRanks({})).toBe(0)
    })

    it("上がっている段階を合計すること", () => {
        expect(sumRaisedRanks({ a: 1, b: 1, c: 1, d: 1, s: 1 })).toBe(5)
    })

    it("下がっている段階は数えないこと", () => {
        expect(sumRaisedRanks({ c: 2, b: -2, s: -1 })).toBe(2)
    })
})

describe("resolvePower: 能力ランク依存", () => {
    it("能力ランクの指定が無ければ素の威力であること", () => {
        const ctx = contextOf("Stored-Power", myEspathra(), hdHippowdon())
        expect(resolvePower(ctx.move, ctx)).toBe(20)
    })

    it("能力ランクが上がっていなければ素の威力であること", () => {
        const ctx = {
            ...contextOf("Stored-Power", myEspathra(), hdHippowdon()),
            attacker: {
                ...contextOf("Stored-Power", myEspathra()).attacker,
                raisedRankTotal: 0,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(20)
    })

    it("1段階ごとに威力が20上がること", () => {
        const ctx = {
            ...contextOf("Stored-Power", myEspathra(), hdHippowdon()),
            attacker: {
                ...contextOf("Stored-Power", myEspathra()).attacker,
                raisedRankTotal: 1,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(40)
    })

    it("複数の能力の上昇を合計すること", () => {
        const ctx = {
            ...contextOf("Stored-Power", myEspathra(), hdHippowdon()),
            attacker: {
                ...contextOf("Stored-Power", myEspathra()).attacker,
                raisedRankTotal: 5,
            },
        }
        expect(resolvePower(ctx.move, ctx)).toBe(120)
    })
})

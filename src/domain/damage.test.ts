import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type {
    BattlePokemon,
    CombatContext,
    Ranks,
    ResolvedCombatContext,
} from "@/domain/combat-context"
import { resolveCombatContext } from "@/domain/combat-context"
import { getDamagePremise } from "@/domain/damage-premise"
import type { ItemId } from "@/domain/item"
import { getLearnset } from "@/domain/learnset"
import { megaPokemon } from "@/domain/mega"
import {
    getMoves,
    type Move,
    type MoveId,
    type PowerFormulaId,
} from "@/domain/move"
import type { NatureId } from "@/domain/nature"
import {
    MAXIMUM_STAT_POINT,
    type PokemonId,
    type PokemonReal,
    pokemon,
    type StatsValues,
    toWeightHg,
} from "@/domain/pokemon"
import type { StatusCondition } from "@/domain/status-condition"
import { getTerrainAttackerPowerModifier } from "@/domain/terrain"
import { uncheckedId } from "@/domain/test-helper"
import { NO_EFFECT, TYPELESS } from "@/domain/type"
import type { WeatherId } from "@/domain/weather"
import {
    type CalculateDamageInput,
    calculateAD,
    calculateConfusionSelfDamage,
    calculateCriticalHit,
    calculateDamage,
    calculateDamageDistribution,
    calculateDamageFactors,
    calculateFixedDamage,
    calculateKnockOutDamage,
    calculateResidualDamage,
    calculateSingleHitRolls,
    calculateTypeEffectiveness,
    type FinalDamageModifiers,
    getSameTypeAttackBonus,
    getStatusPowerModifier,
    isSpreadHit,
    resolveCombatStats,
    resolveDamageModifiers,
    resolveDefenderEffects,
    resolveHitCount,
} from "./damage"
import {
    getConditionalPowerModifier,
    resolveHitPowers,
    resolvePower,
} from "./power"
import type { ResidualDamageInput } from "./residual"
import {
    calculateKnockOut,
    calculateKnockOutProbability,
    type DamageDistribution,
    isKnockOutGuaranteedWithin,
    isKnockOutPossibleWithin,
    MAXIMUM_HIT_COUNT,
    toDamageDistribution,
} from "./roll"

const ROLL_COUNT = 16
const NO_DAMAGE = 0
const NO_DAMAGE_ROLLS = Array.from({ length: ROLL_COUNT }, () => NO_DAMAGE)

interface buildOptions {
    sp?: StatsValues
    abilityId?: AbilityId
    itemId?: ItemId
}

/** 能力ポイントがすべて 0 で、性格の補正が無いポケモン */
const zeroSpBuild = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId,
    }) as PokemonReal

/** 使う技に合わせてタイプが変わるとくせい */
const TYPE_CHANGING_ABILITIES = [
    { name: "へんげんじざい", abilityId: "Protean" },
    { name: "リベロ", abilityId: "Libero" },
] as const satisfies readonly { name: string; abilityId: AbilityId }[]

/** がんばりやで、こうげきととくこうの能力ポイントが 32 のポケモン */
const mixedAttacker = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 32, b: 0, c: 32, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId,
    }) as PokemonReal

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

const asScizor = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Scizor",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Technician",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

/** 能力ポイント AS・いじっぱりのマンムー。こうげき 200 */
const asMamoswine = (abilityId: AbilityId = "Oblivious") =>
    pokemon({
        pokemonId: "Mamoswine",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId,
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

const adamantMegaKangaskhan = () =>
    pokemon({
        pokemonId: "Mega-Kangaskhan",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: "Parental-Bond",
    }) as PokemonReal

/** 能力ポイント AS・いじっぱりのポケモン */
const adamantAttacker = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId,
    }) as PokemonReal

const flashFireChandelure = () =>
    pokemon({
        pokemonId: "Chandelure",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Flash-Fire",
    }) as PokemonReal

const asMegaScizor = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Mega-Scizor",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Light-Metal",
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

const salamenceOf = (
    pokemonId: PokemonId,
    abilityId: AbilityId,
    itemId?: ItemId,
) =>
    pokemon({
        pokemonId,
        sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
        natureId: "Bold",
        abilityId,
        ...(itemId !== undefined && { itemId }),
    }) as PokemonReal

const hdSirfetchd = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Sirfetchd",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Speed-Boost",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const hdAvalugg = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Avalugg",
        sp: options?.sp ?? { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: options?.abilityId ?? "Sturdy",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asTauros = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Tauros",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Intimidate",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asTaurosCombat = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Paldean-Tauros-Combat-Breed",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Intimidate",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asTaurosBlaze = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Paldean-Tauros-Blaze-Breed",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Intimidate",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asTaurosAqua = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Paldean-Tauros-Aqua-Breed",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Intimidate",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMorpeko = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Morpeko",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Hunger-Switch",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asMorpekoHangry = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Morpeko-Hangry-Mode",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Hunger-Switch",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const csCharizard = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Charizard",
        sp: options?.sp ?? { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId: options?.abilityId ?? "Blaze",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const haExcadrill = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Excadrill",
        sp: options?.sp ?? { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Sand-Rush",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

const asFlapple = () =>
    pokemon({
        pokemonId: "Flapple",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: "Hustle",
    }) as PokemonReal

const hbGarchomp = () =>
    pokemon({
        pokemonId: "Garchomp",
        sp: { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Rough-Skin",
    }) as PokemonReal

const asLucario = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Lucario",
        sp: options?.sp ?? { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: options?.abilityId ?? "Inner-Focus",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

// メガシンカでとくせいは megas.json のものに置き換わる。置き換えが効いたことが
// ダメージに出るよう、育成内容のとくせいは補正を持たない ID にする
const NO_ABILITY_ID: AbilityId = uncheckedId("")

const asMegaAbsolZ = () =>
    megaPokemon({
        pokemonId: "Absol",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: NO_ABILITY_ID,
        itemId: "Absolite-Z",
    }) as PokemonReal

const asMegaSalamence = () =>
    megaPokemon({
        pokemonId: "Salamence",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: NO_ABILITY_ID,
        itemId: "Salamencite",
    }) as PokemonReal

const asMegaGarchompZ = () =>
    megaPokemon({
        pokemonId: "Garchomp",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: NO_ABILITY_ID,
        itemId: "Garchompite-Z",
    }) as PokemonReal

const csMegaLucarioZ = () =>
    megaPokemon({
        pokemonId: "Lucario",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Modest",
        abilityId: NO_ABILITY_ID,
        itemId: "Lucarionite-Z",
    }) as PokemonReal

const asMegaGolisopod = () =>
    megaPokemon({
        pokemonId: "Golisopod",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: NO_ABILITY_ID,
        itemId: "Golisopite",
    }) as PokemonReal

const asMegaBaxcalibur = () =>
    megaPokemon({
        pokemonId: "Baxcalibur",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: NO_ABILITY_ID,
        itemId: "Baxcalibrite",
    }) as PokemonReal

const csMegaPyroarFromMale = () =>
    megaPokemon({
        pokemonId: "Pyroar-Male",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Modest",
        abilityId: NO_ABILITY_ID,
        itemId: "Pyroarite",
    }) as PokemonReal

const csMegaPyroarFromFemale = () =>
    megaPokemon({
        pokemonId: "Pyroar-Female",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Modest",
        abilityId: NO_ABILITY_ID,
        itemId: "Pyroarite",
    }) as PokemonReal

const csMegaEelektross = () =>
    megaPokemon({
        pokemonId: "Eelektross",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Modest",
        abilityId: NO_ABILITY_ID,
        itemId: "Eelektrossite",
    }) as PokemonReal

const unboostedPokemon = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId,
    }) as PokemonReal

/** とくせいはふかしのこぶしになる */
const megaGolurk = () =>
    megaPokemon({
        pokemonId: "Golurk",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: NO_ABILITY_ID,
        itemId: "Golurkite",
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
                allyAbility: 1,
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
            finalDamage: {
                attackerAbility: 1,
                defenderAbility: 1,
                attackerItem: 1,
                defenderItem: 1,
                sniperCritical: 1,
                screen: 1,
                friendGuard: 1,
                minimize: 1,
                protectPierce: 1,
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

    describe("まもる貫通補正", () => {
        const PROTECT_PIERCE_MODIFIER = 1024 / 4096
        const SINGLES_SCREEN_MODIFIER = 2048 / 4096
        const DOUBLES_SCREEN_MODIFIER = 2732 / 4096
        const RESIST_BERRY_MODIFIER = 2048 / 4096
        const FILTER_MODIFIER = 3072 / 4096
        const DRY_SKIN_POWER_MODIFIER = 5120 / 4096
        const SUN_STRENGTHEN_MODIFIER = 6144 / 4096
        const FUR_COAT_DEFENSE_MULTIPLIER = 2
        const RANK_PLUS_TWO_MULTIPLIER = 2
        const RANK_PLUS_ONE_MULTIPLIER = 1.5
        const RANK_MINUS_SIX_MULTIPLIER = 2 / 8
        const MARVEL_SCALE_DEFENSE_MULTIPLIER = 1.5
        const DEFENSE_76_AT_RANK_MINUS_SIX = Math.floor(
            76 * RANK_MINUS_SIX_MULTIPLIER,
        )
        const SAME_TYPE_ATTACK_BONUS = 1.5

        // 実機での検証結果の条件。威力 65 のはたきおとす、こうげき 187 のランク +2、
        // ぼうぎょ 104 のファーコート、相性 2 倍、やけど、シングル
        const piercedKnockOffInput = {
            ...baseInput,
            power: 65,
            attack: 187 * RANK_PLUS_TWO_MULTIPLIER,
            defense: 104 * FUR_COAT_DEFENSE_MULTIPLIER,
            modifiers: {
                ...baseInput.modifiers,
                stab: 1,
                typeEffectiveness: 2,
                burn: 0.5,
            },
        }
        const piercedKnockOff = (finalDamage: Partial<FinalDamageModifiers>) =>
            calculateSingleHitRolls({
                ...piercedKnockOffInput,
                modifiers: {
                    ...piercedKnockOffInput.modifiers,
                    finalDamage: {
                        ...piercedKnockOffInput.modifiers.finalDamage,
                        protectPierce: PROTECT_PIERCE_MODIFIER,
                        ...finalDamage,
                    },
                },
            })

        it("シングルの壁と合算した512/4096を掛け、実機の7が最大乱数で出ること", () => {
            expect(
                piercedKnockOff({ screen: SINGLES_SCREEN_MODIFIER }),
            ).toStrictEqual([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7])
        })

        it("半減きのみと重なっても補正値の中で合算すること", () => {
            expect(
                piercedKnockOff({ defenderItem: RESIST_BERRY_MODIFIER }),
            ).toStrictEqual([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7])
        })

        it("フィルターと重なると768/4096を掛けること", () => {
            expect(
                piercedKnockOff({ defenderAbility: FILTER_MODIFIER }),
            ).toStrictEqual([
                8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10,
            ])
        })

        it("壁とフィルターの両方と重なると384/4096を掛けること", () => {
            expect(
                piercedKnockOff({
                    screen: SINGLES_SCREEN_MODIFIER,
                    defenderAbility: FILTER_MODIFIER,
                }),
            ).toStrictEqual([4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5])
        })

        it("ダブルの壁と合算した683/4096を掛け、実機の103が最小乱数で出ること", () => {
            // 実機での検証結果の条件。威力 75 のほのおのパンチにかんそうはだの威力 1.25 倍、
            // こうげき 221、ぼうぎょ 76 のランク -6、にほんばれ、ダブルの壁
            expect(
                calculateSingleHitRolls({
                    ...baseInput,
                    power: 75,
                    attack: 221,
                    defense: DEFENSE_76_AT_RANK_MINUS_SIX,
                    modifiers: {
                        ...baseInput.modifiers,
                        power: {
                            ...baseInput.modifiers.power,
                            defenderAbility: DRY_SKIN_POWER_MODIFIER,
                        },
                        weather: {
                            weaken: 1,
                            strengthen: SUN_STRENGTHEN_MODIFIER,
                        },
                        stab: 1,
                        typeEffectiveness: 1,
                        finalDamage: {
                            ...baseInput.modifiers.finalDamage,
                            screen: DOUBLES_SCREEN_MODIFIER,
                            protectPierce: PROTECT_PIERCE_MODIFIER,
                        },
                    },
                }),
            ).toStrictEqual([
                103, 104, 105, 106, 107, 109, 110, 111, 112, 113, 115, 116, 117,
                118, 119, 121,
            ])
        })

        it("ほかのダメージ補正が無いかわらわりで実機の6が出ること", () => {
            // 実機での検証結果の条件。威力 75、こうげき 200、ぼうぎょ 100 のランク +1 とふしぎなうろこ
            expect(
                calculateSingleHitRolls({
                    ...baseInput,
                    power: 75,
                    attack: 200,
                    defense:
                        100 *
                        RANK_PLUS_ONE_MULTIPLIER *
                        MARVEL_SCALE_DEFENSE_MULTIPLIER,
                    modifiers: {
                        ...baseInput.modifiers,
                        stab: 1,
                        typeEffectiveness: 1,
                        finalDamage: {
                            ...baseInput.modifiers.finalDamage,
                            protectPierce: PROTECT_PIERCE_MODIFIER,
                        },
                    },
                }),
            ).toStrictEqual([6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 8])
        })

        it("タイプ一致で相性2倍のぶちかましで実機の70が出ること", () => {
            // 実機での検証結果の条件。威力 120、こうげき 196、ぼうぎょ 111
            expect(
                calculateSingleHitRolls({
                    ...baseInput,
                    power: 120,
                    attack: 196,
                    defense: 111,
                    modifiers: {
                        ...baseInput.modifiers,
                        stab: SAME_TYPE_ATTACK_BONUS,
                        typeEffectiveness: 2,
                        finalDamage: {
                            ...baseInput.modifiers.finalDamage,
                            protectPierce: PROTECT_PIERCE_MODIFIER,
                        },
                    },
                }),
            ).toStrictEqual([
                60, 60, 61, 62, 63, 63, 64, 65, 66, 66, 67, 68, 69, 69, 70, 71,
            ])
        })

        it("壁の無いほのおのパンチで実機の119と132が出ること", () => {
            // 実機での検証結果の条件。威力 75 にかんそうはだの威力 1.25 倍、こうげき 161、
            // ぼうぎょ 76 のランク -6、にほんばれ
            expect(
                calculateSingleHitRolls({
                    ...baseInput,
                    power: 75,
                    attack: 161,
                    defense: DEFENSE_76_AT_RANK_MINUS_SIX,
                    modifiers: {
                        ...baseInput.modifiers,
                        power: {
                            ...baseInput.modifiers.power,
                            defenderAbility: DRY_SKIN_POWER_MODIFIER,
                        },
                        weather: {
                            weaken: 1,
                            strengthen: SUN_STRENGTHEN_MODIFIER,
                        },
                        stab: 1,
                        typeEffectiveness: 1,
                        finalDamage: {
                            ...baseInput.modifiers.finalDamage,
                            protectPierce: PROTECT_PIERCE_MODIFIER,
                        },
                    },
                }),
            ).toStrictEqual([
                112, 113, 115, 116, 117, 119, 120, 121, 123, 124, 125, 126, 128,
                129, 130, 132,
            ])
        })
    })

    describe("フィールドの威力補正の丸め", () => {
        // 威力が 1 違うと 16 通りの結果が変わる能力値
        const ATTACK = 200
        const DEFENSE = 100

        const rollsOf = (power: number, attackerTerrain: number) =>
            calculateSingleHitRolls({
                ...baseInput,
                power,
                attack: ATTACK,
                defense: DEFENSE,
                modifiers: {
                    ...baseInput.modifiers,
                    power: { ...baseInput.modifiers.power, attackerTerrain },
                    stab: 1,
                    typeEffectiveness: 1,
                },
            })

        const terrains = [
            { terrainId: "Electric-Terrain", typeId: "Electric" },
            { terrainId: "Psychic-Terrain", typeId: "Psychic" },
            { terrainId: "Grassy-Terrain", typeId: "Grass" },
        ] as const
        const powers = [
            { power: 55, boostedPower: 72 },
            { power: 75, boostedPower: 98 },
            { power: 95, boostedPower: 124 },
        ]

        it.each(
            terrains.flatMap((terrain) =>
                powers.map((power) => ({ ...terrain, ...power })),
            ),
        )("$terrainIdでは威力$powerの技が威力$boostedPowerになること", ({
            terrainId,
            typeId,
            power,
            boostedPower,
        }) => {
            const boosted = rollsOf(
                power,
                getTerrainAttackerPowerModifier(terrainId, typeId),
            )
            expect(boosted).toStrictEqual(rollsOf(boostedPower, 1))
            expect(boosted).not.toStrictEqual(rollsOf(boostedPower - 1, 1))
        })
    })

    it("乱数の積が整数になるロールで1小さくならないこと", () => {
        // 乱数適用前のダメージを 2150 にする入力。
        // 2150 × 94 / 100 = 2021 とちょうど整数になり、
        // 旧実装の Math.floor(2150 * 0.94) は 2020 を返していた。
        expect(
            calculateSingleHitRolls({
                ...baseInput,
                power: 100,
                attack: 4884,
                defense: 100,
                modifiers: {
                    ...baseInput.modifiers,
                    stab: 1,
                    typeEffectiveness: 1,
                },
            }),
        ).toStrictEqual([
            1827, 1849, 1870, 1892, 1913, 1935, 1956, 1978, 1999, 2021, 2042,
            2064, 2085, 2107, 2128, 2150,
        ])
    })
})

describe("resolveCombatStats", () => {
    it("技分類に対応する攻撃と防御を解決すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myEspathra(),
        })

        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 121, defense: 80 },
        )
    })

    it("急所では攻撃側の不利ランクと防御側の有利ランクを無視すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: { ...myEspathra(), ranks: { c: -2 } },
            defender: { ...myEspathra(), ranks: { d: 2 } },
        })

        expect(
            resolveCombatStats(ctx, {
                isCriticalHit: true,
            }),
        ).toStrictEqual({ attack: 121, defense: 80 })
    })

    it("急所でもてんねんは相手の役割のランクを無視すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Zen-Headbutt",
            attacker: { ...asMetagross(), ranks: { a: 2 } },
            defender: hdHippowdon({ abilityId: "Unaware" }),
        })

        expect(
            resolveCombatStats(ctx, {
                isCriticalHit: true,
            }),
        ).toStrictEqual({ attack: 205, defense: 154 })
    })

    it("天候による防御補正を解決すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: adRhyperior(),
            weatherId: "Sandstorm",
        })

        expect(
            resolveCombatStats(ctx, {
                isCriticalHit: false,
            }),
        ).toStrictEqual({ attack: 121, defense: 160 })
    })

    it("ボディプレスは攻撃側のぼうぎょを攻撃に使うこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Body-Press",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
        })

        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 139, defense: 154 },
        )
    })

    it("イカサマは対象のこうげきを攻撃に使うこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })

        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 205, defense: 150 },
        )
    })

    it("サイコショックは対象のぼうぎょを防御に使うこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })

        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 121, defense: 154 },
        )
    })
})

describe("resolveDamageModifiers", () => {
    const TERRAIN_ATTACKER_POWER_MODIFIER = 5325 / 4096
    const defenderEffects = {
        kind: "damage" as const,
        isDefenseless: false,
        hitsMinimized: false,
        protection: "none" as const,
    }

    const resolveThunderboltModifiers = (abilityId?: AbilityId) => {
        const ctx = resolveCombatContext({
            moveId: "Thunderbolt",
            attacker:
                abilityId === undefined
                    ? csPikachu()
                    : csPikachu({ abilityId }),
            defender: hdCorviknight(),
        })
        return resolveDamageModifiers(ctx, {
            power: ctx.move.power,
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
                    allyAbility: 1,
                    defenderAbility: 1,
                    attackerItem: 1,
                    attackerTerrain: TERRAIN_ATTACKER_POWER_MODIFIER,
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
                    allyAbility: 1,
                    defenderAbility: 1,
                    attackerItem: 1,
                    attackerTerrain: 1,
                    defenderTerrain: 1,
                },
                typeEffectiveness: 2,
            },
        })
    })

    it("じゅうりょくならふゆうの攻撃側にもフィールドの威力補正を適用すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Thunderbolt",
            attacker: csPikachu({ abilityId: "Levitate" }),
            defender: hdCorviknight(),
            gravity: true,
        })
        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
                terrainId: "Electric-Terrain",
                isCriticalHit: false,
                typeEffectiveness: 2,
                defenderEffects,
            }).modifiers.power.attackerTerrain,
        ).toBe(TERRAIN_ATTACKER_POWER_MODIFIER)
    })

    it("でんじふゆうの攻撃側にはフィールドの威力補正を適用しないこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Thunderbolt",
            attacker: { ...csPikachu(), magnetRisen: true },
            defender: hdCorviknight(),
        })
        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
                terrainId: "Electric-Terrain",
                isCriticalHit: false,
                typeEffectiveness: 2,
                defenderEffects,
            }).modifiers.power.attackerTerrain,
        ).toBe(1)
    })

    it("じゅうりょくならひこうタイプの防御側にもフィールドの威力補正を適用すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
            gravity: true,
        })
        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
                terrainId: "Grassy-Terrain",
                isCriticalHit: false,
                typeEffectiveness: 2,
                defenderEffects,
            }).modifiers.power.defenderTerrain,
        ).toBe(0.5)
    })

    it("ダブルの全体技では複数対象補正を解決すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })

        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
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

    it("コンテキストの天候をすなのちからの威力補正へ渡すこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Earthquake",
            attacker: myTyranitar({ abilityId: "Sand-Force" }),
            defender: hdHippowdon(),
            weatherId: "Sandstorm",
        })

        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
                isCriticalHit: false,
                typeEffectiveness: 1,
                defenderEffects,
            }).modifiers.power.attackerAbility,
        ).toBe(5325 / 4096)
    })

    it("最終ダメージ補正を由来ごとに保持すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Energy-Ball",
            attacker: myEspathra({ abilityId: "Sniper", itemId: "Life-Orb" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
        })

        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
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
            protectPierce: 1,
        })
    })

    it("解決済みの防御側効果をダメージ補正に変換すること", () => {
        const ctx = resolveCombatContext({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })

        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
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
            finalDamage: {
                minimize: 8192 / 4096,
                protectPierce: 1024 / 4096,
            },
        })
    })

    it("ぶきようは防御側のもちものによる最終ダメージ補正も無くすこと", () => {
        const ctx = resolveCombatContext({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon({
                abilityId: "Klutz",
                itemId: "Rindo-Berry",
            }),
        })

        expect(
            resolveDamageModifiers(ctx, {
                power: ctx.move.power,
                isCriticalHit: false,
                typeEffectiveness: 2,
                defenderEffects,
            }).modifiers.finalDamage.defenderItem,
        ).toBe(1)
    })
})

describe("resolveDefenderEffects", () => {
    const contactCtx = resolveCombatContext({
        moveId: "Dragon-Claw",
        attacker: myTyranitar({ abilityId: "Unseen-Fist" }),
        defender: adRhyperior(),
    })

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
                resolveCombatContext({
                    ...contactCtx,
                    attacker: myTyranitar(),
                }),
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

    it.each([
        "Feint",
        "Phantom-Force",
        "Future-Sight",
    ] as const)("%s は、ふかしのこぶしの有無に関わらず、まもり状態の相手にまもるの補正なしで当たること", (moveId) => {
        for (const attacker of [
            myTyranitar(),
            myTyranitar({ abilityId: "Unseen-Fist" }),
        ])
            expect(
                resolveDefenderEffects(
                    resolveCombatContext({ ...contactCtx, moveId, attacker }),
                    { protected: true },
                ),
            ).toStrictEqual({
                kind: "damage",
                isDefenseless: false,
                hitsMinimized: false,
                protection: "none",
            })
    })

    it("ちいさくなる・無防備の補正を技とともに解決すること", () => {
        expect(
            resolveDefenderEffects(
                resolveCombatContext({
                    ...contactCtx,
                    moveId: "Body-Slam",
                }),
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
            attacker: { ...myEspathra(), status: "burn" },
            defender: myEspathra(),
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

describe("calculateCriticalHit", () => {
    it("構成から急所ランクと急所率を返すこと", () => {
        expect(
            calculateCriticalHit({
                moveId: "Psycho-Cut",
                attacker: myEspathra({ abilityId: "Super-Luck" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual({
            kind: "chance",
            stage: 2,
            chance: { criticals: 1, outOf: 2 },
        })
    })

    it("入力の急所ランクを加算すること", () => {
        expect(
            calculateCriticalHit({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: 1,
            }),
        ).toStrictEqual({
            kind: "chance",
            stage: 1,
            chance: { criticals: 1, outOf: 8 },
        })
    })

    it("負の急所ランクを渡しても確定急所にならずランク0の1/24になること", () => {
        expect(
            calculateCriticalHit({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: -1,
            }),
        ).toStrictEqual({
            kind: "chance",
            stage: 0,
            chance: { criticals: 1, outOf: 24 },
        })
    })

    it("急所に当てる指定をしても構成から導いた急所率を返すこと", () => {
        expect(
            calculateCriticalHit({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                isCritical: true,
            }),
        ).toStrictEqual({
            kind: "chance",
            stage: 0,
            chance: { criticals: 1, outOf: 24 },
        })
    })

    it("防御側のどく状態でひとでなしの確定急所になること", () => {
        expect(
            calculateCriticalHit({
                moveId: "Lumina-Crash",
                attacker: myEspathra({ abilityId: "Merciless" }),
                defender: { ...hdHippowdon(), status: "poison" },
            }),
        ).toStrictEqual({
            kind: "always",
            cause: "ability",
            abilityId: "Merciless",
        })
    })

    it("変化技は急所が無いのでundefinedを返すこと", () => {
        expect(
            calculateCriticalHit({
                moveId: "Swords-Dance",
                attacker: myEspathra(),
                defender: hdHippowdon(),
            }),
        ).toBeUndefined()
    })

    it.each([
        [0.5, "Invalid criticalStage: 0.5"],
        [Number.NaN, "Invalid criticalStage: NaN"],
        [Number.POSITIVE_INFINITY, "Invalid criticalStage: Infinity"],
    ])("整数でない急所ランク%sは確定急所にせず例外になること", (criticalStage, message) => {
        expect(() =>
            calculateCriticalHit({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage,
            }),
        ).toThrow(message)
    })

    it("変化技でも急所ランクが検証されること", () => {
        expect(() =>
            calculateCriticalHit({
                moveId: "Swords-Dance",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: 0.5,
            }),
        ).toThrow("Invalid criticalStage: 0.5")
    })
})

describe("calculateTypeEffectiveness", () => {
    it("2つのタイプの相性を掛け合わせること", () => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Surf",
                attacker: myEspathra(),
                defender: adRhyperior(),
            }),
        ).toBe(4)
    })

    it("タイプで無効な技は0になること", () => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: myTyranitar(),
            }),
        ).toBe(0)
    })

    it("接地していないひこうタイプへのじめん技は0になること", () => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: hdCorviknight(),
            }),
        ).toBe(0)
    })

    it("とくせいで無効な技は0になること", () => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: hdHippowdon({ abilityId: "Levitate" }),
            }),
        ).toBe(0)
    })

    it("変化技は相性を持たないこと", () => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Protect",
                attacker: myEspathra(),
                defender: myTyranitar(),
            }),
        ).toBeUndefined()
    })
})

describe("calculateTypeEffectiveness: 威力や使う能力の決まり方が特殊な技", () => {
    const taurosWithItem = () => asTauros({ itemId: "Leftovers" })

    it.each<[string, MoveId, () => PokemonReal, () => PokemonReal]>([
        ["ゴーストタイプへのけたぐり", "Low-Kick", myTyranitar, asBasculegion],
        [
            "ゴーストタイプへのボディプレス",
            "Body-Press",
            myTyranitar,
            asBasculegion,
        ],
        [
            "ゴーストタイプへのにぎりつぶす",
            "Crush-Grip",
            myTyranitar,
            asBasculegion,
        ],
        ["あくタイプへのサイコショック", "Psyshock", myEspathra, myTyranitar],
        [
            "じめんタイプへのでんこうそうげき",
            "Double-Shock",
            csPikachu,
            hdHippowdon,
        ],
        [
            "持ち物を持つノーマルタイプへのポルターガイスト",
            "Poltergeist",
            asBasculegion,
            taurosWithItem,
        ],
        [
            "ケンタロスのレイジングブルのゴーストタイプへの相性",
            "Raging-Bull",
            asTauros,
            asBasculegion,
        ],
        [
            "パルデアケンタロス(かくとう)のレイジングブルのゴーストタイプへの相性",
            "Raging-Bull",
            asTaurosCombat,
            asBasculegion,
        ],
        [
            "天候が無いウェザーボールのゴーストタイプへの相性",
            "Weather-Ball",
            myEspathra,
            asBasculegion,
        ],
    ])("%s は0になること", (_case, moveId, attacker, defender) => {
        expect(
            calculateTypeEffectiveness({
                moveId,
                attacker: attacker(),
                defender: defender(),
            }),
        ).toBe(0)
    })

    it("パルデアケンタロス(ほのお)のレイジングブルはほのおタイプでゴーストタイプに当たること", () => {
        // ほのお → みず 0.5、ほのお → ゴースト 1
        expect(
            calculateTypeEffectiveness({
                moveId: "Raging-Bull",
                attacker: asTaurosBlaze(),
                defender: asBasculegion(),
            }),
        ).toBe(0.5)
    })

    it("あめでみずタイプになったウェザーボールはゴーストタイプに当たること", () => {
        // みず → みず 0.5、みず → ゴースト 1
        expect(
            calculateTypeEffectiveness({
                moveId: "Weather-Ball",
                attacker: myEspathra(),
                defender: asBasculegion(),
                weatherId: "Rain",
            }),
        ).toBe(0.5)
    })
})

describe("calculateDamage: タイプ相性で無効になる固定ダメージ・発数の決まる技", () => {
    const noDamage = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

    it("ゴーストタイプへのがむしゃらは残り HP の差があっても0であること", () => {
        const actual = calculateDamage({
            moveId: "Endeavor",
            attacker: { ...myEspathra(), currentHp: 1 },
            defender: asBasculegion(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("ゴーストタイプへのはきだすはたくわえていても0であること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: asBasculegion(),
            stockpileCount: 3,
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("ゴーストタイプへのネズミざんは10回でも0であること", () => {
        const actual = calculateDamage({
            moveId: "Population-Bomb",
            attacker: asMetagross(),
            defender: asBasculegion(),
            hits: 10,
        })
        expect(actual).toStrictEqual(noDamage)
    })
})

describe("calculateDamageFactors", () => {
    /** スキン系特性の威力補正 4915/4096。 */
    const SKIN_POWER_MODIFIER = 4915 / 4096
    const HELPING_HAND_POWER_MODIFIER = 1.5
    const FAIRY_AURA_POWER_MODIFIER = 5448 / 4096
    const SKIN_AND_FAIRY_AURA_POWER_MODIFIER = 6537 / 4096
    const NO_POWER_MODIFIER = 1
    const STAB = 1.5
    const ADAPTABILITY_STAB = 2
    const NO_STAB = 1
    const WEATHER_DEFENSE_BOOST = 1.5
    const HUGE_POWER_MULTIPLIER = 2
    const LIGHT_BALL_MULTIPLIER = 2
    const FUR_COAT_MULTIPLIER = 2
    const RANK_BASE = 2
    const LUMINA_CRASH_POWER = 80
    const HYPER_VOICE_POWER = 90
    const BODY_SLAM_POWER = 85
    const WEATHER_BALL_POWER = 50
    const TERRAIN_PULSE_POWER = 50
    /** ウェザーボール・だいちのはどうは、天候・フィールドで威力が 2 倍になる。 */
    const DOUBLED_POWER_MULTIPLIER = 2
    /** トリプルアクセルの発ごとの威力。データの威力 20 に、発ごとに 20 ずつ足す。 */
    const TRIPLE_AXEL_POWERS = [20, 40, 60]
    const RAISED_RANK = 2
    const LOWERED_RANK = -1
    const OUT_OF_RANGE_RANK = 7
    const TRIPLE_AXEL_INVALID_HITS = 4

    /** 有利ランクは (2 + ランク) / 2、不利ランクは 2 / (2 - ランク) を掛けて切り捨てる。 */
    const ranked = (stat: number, rank: number) =>
        Math.floor(
            rank >= 0
                ? (stat * (RANK_BASE + rank)) / RANK_BASE
                : (stat * RANK_BASE) / (RANK_BASE - rank),
        )

    const formulaOf = (input: CalculateDamageInput) => {
        const formula = calculateDamageFactors(input)?.formula
        if (formula === undefined) throw new Error("formula is undefined")
        return formula
    }

    const powersOf = (input: CalculateDamageInput) =>
        formulaOf(input).hits.map(({ power }) => power)

    describe("技の分類", () => {
        // 期待値は docs/research/tricky-moves.md のシェルアームズの事実から手で計算した
        /** SP 0・がんばりやのガラルヤドランのこうげき。 */
        const SLOWBRO_ATTACK = 120
        /** とくこうが 2 段階上がったガラルヤドランのとくこう。 */
        const SLOWBRO_RAISED_SPECIAL_ATTACK = 240
        /** SP 0・がんばりやのカビゴンのぼうぎょ。 */
        const SNORLAX_DEFENSE = 85
        /** SP 0・がんばりやのカビゴンのとくぼう。 */
        const SNORLAX_SPECIAL_DEFENSE = 130
        const shellSideArmInput = (
            pokemonId: PokemonId,
            ranks?: Ranks,
        ): CalculateDamageInput => ({
            moveId: "Shell-Side-Arm",
            attacker: {
                ...(pokemon({
                    pokemonId,
                    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
                    natureId: "Hardy",
                    abilityId: "Own-Tempo",
                }) as PokemonReal),
                ranks,
            },
            defender: pokemon({
                pokemonId: "Snorlax",
                sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Hardy",
                abilityId: "Immunity",
            }) as PokemonReal,
        })

        it("シェルアームズが物理技になると、物理の分類と、こうげき・ぼうぎょを返すこと", () => {
            // A120 B85 で物理 55、C120 D130 で特殊 36
            const factors = calculateDamageFactors(
                shellSideArmInput("Galarian-Slowbro"),
            )
            expect(factors?.moveCategory).toBe("physical")
            expect(factors?.formula?.attack).toBe(SLOWBRO_ATTACK)
            expect(factors?.formula?.defense).toBe(SNORLAX_DEFENSE)
        })

        it("シェルアームズが特殊技のままだと、特殊の分類と、とくこう・とくぼうを返すこと", () => {
            // こうげき -1 で A80 になり物理 37、とくこう +2 で C240 になり特殊 73
            const factors = calculateDamageFactors(
                shellSideArmInput("Galarian-Slowbro", { a: -1, c: 2 }),
            )
            expect(factors?.moveCategory).toBe("special")
            expect(factors?.formula?.attack).toBe(SLOWBRO_RAISED_SPECIAL_ATTACK)
            expect(factors?.formula?.defense).toBe(SNORLAX_SPECIAL_DEFENSE)
        })

        it("シェルアームズの物理と特殊の値が等しいと、特殊の分類を返すこと", () => {
            // こうげき -4 で物理 18、とくこう -2 で特殊 18
            expect(
                calculateDamageFactors(
                    shellSideArmInput("Galarian-Slowbro", { a: -4, c: -2 }),
                )?.moveCategory,
            ).toBe("special")
        })
    })

    describe("技のタイプ", () => {
        it("タイプの変わらない技はデータのタイプ・威力と、補正の掛からない攻撃・防御を返すこと", () => {
            const attacker = myEspathra()
            const defender = hdHippowdon()
            expect(
                calculateDamageFactors({
                    moveId: "Lumina-Crash",
                    attacker,
                    defender,
                }),
            ).toStrictEqual({
                moveType: "Psychic",
                moveCategory: "special",
                isStab: true,
                stab: STAB,
                weatherId: undefined,
                terrainId: undefined,
                formula: {
                    attack: attacker.realStats.c,
                    defense: defender.realStats.d,
                    hits: [
                        {
                            power: LUMINA_CRASH_POWER,
                            powerModifier: NO_POWER_MODIFIER,
                        },
                    ],
                },
            })
        })

        it("フェアリースキンのハイパーボイスはフェアリータイプになり、スキン系の補正が威力補正に入ること", () => {
            const input: CalculateDamageInput = {
                moveId: "Hyper-Voice",
                attacker: myEspathra({ abilityId: "Pixilate" }),
                defender: hdHippowdon(),
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Fairy")
            expect(formulaOf(input).hits).toStrictEqual([
                {
                    power: HYPER_VOICE_POWER,
                    powerModifier: SKIN_POWER_MODIFIER,
                },
            ])
        })

        it("スキン系特性を持たない攻撃側のハイパーボイスはノーマルタイプのままで、威力補正が掛からないこと", () => {
            const input: CalculateDamageInput = {
                moveId: "Hyper-Voice",
                attacker: myEspathra(),
                defender: hdHippowdon(),
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
            expect(formulaOf(input).hits).toStrictEqual([
                { power: HYPER_VOICE_POWER, powerModifier: NO_POWER_MODIFIER },
            ])
        })

        it("あめのウェザーボールはみずタイプになり、2倍は威力に入って威力補正には入らないこと", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                weatherId: "Rain",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Water")
            expect(formulaOf(input).hits).toStrictEqual([
                {
                    power: WEATHER_BALL_POWER * DOUBLED_POWER_MULTIPLIER,
                    powerModifier: NO_POWER_MODIFIER,
                },
            ])
        })

        it("天候が無ければウェザーボールはノーマルタイプの威力50のままであること", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra(),
                defender: hdHippowdon(),
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
            expect(powersOf(input)).toStrictEqual([WEATHER_BALL_POWER])
        })

        it("天候で変わったウェザーボールはスカイスキンでもみずタイプのままで、スキン系の補正が掛からないこと", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra({ abilityId: "Aerilate" }),
                defender: hdHippowdon(),
                weatherId: "Rain",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Water")
            expect(formulaOf(input).hits).toStrictEqual([
                {
                    power: WEATHER_BALL_POWER * DOUBLED_POWER_MULTIPLIER,
                    powerModifier: NO_POWER_MODIFIER,
                },
            ])
        })

        it("天候の無いウェザーボールはスカイスキンでもノーマルタイプのままで、スキン系の補正が掛からないこと", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra({ abilityId: "Aerilate" }),
                defender: hdHippowdon(),
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
            expect(formulaOf(input).hits).toStrictEqual([
                {
                    power: WEATHER_BALL_POWER,
                    powerModifier: NO_POWER_MODIFIER,
                },
            ])
        })

        it("攻撃側のノーてんきで天候が消えると、あめのウェザーボールはノーマルタイプの威力50になること", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra({ abilityId: "Cloud-Nine" }),
                defender: hdHippowdon(),
                weatherId: "Rain",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
            expect(powersOf(input)).toStrictEqual([WEATHER_BALL_POWER])
        })

        it("場の天候が打ち消されていると、あめのウェザーボールはノーマルタイプになること", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Weather-Ball",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                    weatherId: "Rain",
                    isWeatherNegated: true,
                })?.moveType,
            ).toBe("Normal")
        })

        it("攻撃側のメガソーラーでは、すなあらしのウェザーボールがほのおタイプの威力100になること", () => {
            const input: CalculateDamageInput = {
                moveId: "Weather-Ball",
                attacker: myEspathra({ abilityId: "Mega-Sol" }),
                defender: hdHippowdon(),
                weatherId: "Sandstorm",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Fire")
            expect(powersOf(input)).toStrictEqual([
                WEATHER_BALL_POWER * DOUBLED_POWER_MULTIPLIER,
            ])
        })

        it("接地している攻撃側の、エレキフィールドのだいちのはどうはでんきタイプの威力100になること", () => {
            const input: CalculateDamageInput = {
                moveId: "Terrain-Pulse",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                terrainId: "Electric-Terrain",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Electric")
            expect(powersOf(input)).toStrictEqual([
                TERRAIN_PULSE_POWER * DOUBLED_POWER_MULTIPLIER,
            ])
        })

        it("接地していない攻撃側の、エレキフィールドのだいちのはどうはノーマルタイプの威力50のままであること", () => {
            const input: CalculateDamageInput = {
                moveId: "Terrain-Pulse",
                attacker: hdCorviknight(),
                defender: hdHippowdon(),
                terrainId: "Electric-Terrain",
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
            expect(powersOf(input)).toStrictEqual([TERRAIN_PULSE_POWER])
        })

        describe.each([
            "Aerilate",
            "Pixilate",
            "Refrigerate",
            "Dragonize",
        ] as const)("%sのだいちのはどう", (abilityId) => {
            /** 接地している攻撃側のでんき技にエレキフィールドが掛ける威力補正。 */
            const ELECTRIC_TERRAIN_POWER_MODIFIER = 5325 / 4096

            it("フィールドが無ければノーマルタイプの威力50のままで、スキン系の補正が掛からないこと", () => {
                const input: CalculateDamageInput = {
                    moveId: "Terrain-Pulse",
                    attacker: myEspathra({ abilityId }),
                    defender: hdHippowdon(),
                }
                expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
                expect(formulaOf(input).hits).toStrictEqual([
                    {
                        power: TERRAIN_PULSE_POWER,
                        powerModifier: NO_POWER_MODIFIER,
                    },
                ])
            })

            it("エレキフィールドで接地していれば、でんきタイプの威力100になり、スキン系の補正が掛からないこと", () => {
                const input: CalculateDamageInput = {
                    moveId: "Terrain-Pulse",
                    attacker: myEspathra({ abilityId }),
                    defender: hdHippowdon(),
                    terrainId: "Electric-Terrain",
                }
                expect(calculateDamageFactors(input)?.moveType).toBe("Electric")
                expect(formulaOf(input).hits).toStrictEqual([
                    {
                        power: TERRAIN_PULSE_POWER * DOUBLED_POWER_MULTIPLIER,
                        powerModifier: ELECTRIC_TERRAIN_POWER_MODIFIER,
                    },
                ])
            })

            it("エレキフィールドでも接地していなければ、ノーマルタイプの威力50のままで、スキン系の補正が掛からないこと", () => {
                const input: CalculateDamageInput = {
                    moveId: "Terrain-Pulse",
                    attacker: hdCorviknight({ abilityId }),
                    defender: hdHippowdon(),
                    terrainId: "Electric-Terrain",
                }
                expect(calculateDamageFactors(input)?.moveType).toBe("Normal")
                expect(formulaOf(input).hits).toStrictEqual([
                    {
                        power: TERRAIN_PULSE_POWER,
                        powerModifier: NO_POWER_MODIFIER,
                    },
                ])
            })
        })

        it("うるおいボイスのハイパーボイスはみずタイプになり、威力補正は掛からないこと", () => {
            const input: CalculateDamageInput = {
                moveId: "Hyper-Voice",
                attacker: myEspathra({ abilityId: "Liquid-Voice" }),
                defender: hdHippowdon(),
            }
            expect(calculateDamageFactors(input)?.moveType).toBe("Water")
            expect(formulaOf(input).hits).toStrictEqual([
                { power: HYPER_VOICE_POWER, powerModifier: NO_POWER_MODIFIER },
            ])
        })
    })

    describe("タイプ一致", () => {
        const stabOf = (input: CalculateDamageInput) => {
            const factors = calculateDamageFactors(input)
            return { isStab: factors?.isStab, stab: factors?.stab }
        }

        it("攻撃側のタイプと違う技はタイプ一致にならないこと", () => {
            expect(
                stabOf({
                    moveId: "Shadow-Ball",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual({ isStab: false, stab: NO_STAB })
        })

        it("てきおうりょくで一致する技はタイプ一致の倍率が2倍になること", () => {
            expect(
                stabOf({
                    moveId: "Liquidation",
                    attacker: asBasculegion({ abilityId: "Adaptability" }),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual({ isStab: true, stab: ADAPTABILITY_STAB })
        })

        it("てきおうりょくでも一致しない技はタイプ一致にならないこと", () => {
            expect(
                stabOf({
                    moveId: "Ice-Shard",
                    attacker: asBasculegion({ abilityId: "Adaptability" }),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual({ isStab: false, stab: NO_STAB })
        })

        it("未発動のへんげんじざいは技のタイプに変わってタイプ一致になること", () => {
            expect(
                stabOf({
                    moveId: "Earthquake",
                    attacker: myTyranitar({ abilityId: "Protean" }),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual({ isStab: true, stab: STAB })
        })

        it("発動済みのへんげんじざいは元のタイプのままでタイプ一致にならないこと", () => {
            expect(
                stabOf({
                    moveId: "Earthquake",
                    attacker: myTyranitar({ abilityId: "Protean" }),
                    defender: hdHippowdon(),
                    isAttackerLiberoOrProteanUsed: true,
                }),
            ).toStrictEqual({ isStab: false, stab: NO_STAB })
        })

        it("ぎたいの攻撃側はエレキフィールドででんきタイプになり、でんき技がタイプ一致になること", () => {
            expect(
                stabOf({
                    moveId: "Thunderbolt",
                    attacker: hdHippowdon({ abilityId: "Mimicry" }),
                    defender: hdCorviknight(),
                    terrainId: "Electric-Terrain",
                }),
            ).toStrictEqual({ isStab: true, stab: STAB })
        })

        it("フィールドが無ければぎたいの攻撃側は元のタイプのままで、でんき技がタイプ一致にならないこと", () => {
            expect(
                stabOf({
                    moveId: "Thunderbolt",
                    attacker: hdHippowdon({ abilityId: "Mimicry" }),
                    defender: hdCorviknight(),
                }),
            ).toStrictEqual({ isStab: false, stab: NO_STAB })
        })
    })

    describe("威力と威力補正", () => {
        it("トリプルアクセルは発ごとに威力が20ずつ上がること", () => {
            expect(
                formulaOf({
                    moveId: "Triple-Axel",
                    attacker: asMetagross(),
                    defender: hdHippowdon(),
                }).hits,
            ).toStrictEqual(
                TRIPLE_AXEL_POWERS.map((power) => ({
                    power,
                    powerModifier: NO_POWER_MODIFIER,
                })),
            )
        })

        it.each([
            { hits: 1, powers: [20] },
            { hits: 2, powers: [20, 40] },
            { hits: 3, powers: TRIPLE_AXEL_POWERS },
        ])("トリプルアクセルに$hits回を指定すると威力が$powersになること", ({
            hits,
            powers,
        }) => {
            expect(
                powersOf({
                    moveId: "Triple-Axel",
                    attacker: asMetagross(),
                    defender: hdHippowdon(),
                    hits,
                }),
            ).toStrictEqual(powers)
        })

        it("てだすけの1.5倍は威力補正に入り、威力は変えないこと", () => {
            expect(
                formulaOf({
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                    isHelpingHand: true,
                }).hits,
            ).toStrictEqual([
                {
                    power: LUMINA_CRASH_POWER,
                    powerModifier: HELPING_HAND_POWER_MODIFIER,
                },
            ])
        })

        it("すいほうのみず技は、2倍が攻撃に入り、威力補正には入らないこと", () => {
            const LIQUIDATION_POWER = 85
            const DOUBLED_ATTACK = 268
            const KINGAMBIT_DEFENSE = 140
            expect(
                calculateDamageFactors({
                    moveId: "Liquidation",
                    attacker: pokemon({
                        pokemonId: "Araquanid",
                        sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 0 },
                        natureId: "Adamant",
                        abilityId: "Water-Bubble",
                    }) as PokemonReal,
                    defender: zeroSpBuild("Kingambit", "Defiant"),
                })?.formula,
            ).toStrictEqual({
                attack: DOUBLED_ATTACK,
                defense: KINGAMBIT_DEFENSE,
                hits: [
                    {
                        power: LIQUIDATION_POWER,
                        powerModifier: NO_POWER_MODIFIER,
                    },
                ],
            })
        })

        it.each<[string, MoveId, PokemonId, AbilityId, number, number]>([
            [
                "フェアリー技の威力補正に入ること",
                "Moonblast",
                "Gardevoir",
                "Synchronize",
                NO_POWER_MODIFIER,
                FAIRY_AURA_POWER_MODIFIER,
            ],
            [
                // 4915 × 5448 / 4096 = 6537.3
                "フェアリースキンの補正に掛け合わせて威力補正に入ること",
                "Hyper-Voice",
                "Mega-Gardevoir",
                "Pixilate",
                SKIN_POWER_MODIFIER,
                SKIN_AND_FAIRY_AURA_POWER_MODIFIER,
            ],
            [
                "フェアリー技でなければ威力補正に入らないこと",
                "Psychic",
                "Gardevoir",
                "Synchronize",
                NO_POWER_MODIFIER,
                NO_POWER_MODIFIER,
            ],
        ])("場のほかのポケモンのフェアリーオーラは、%s", (_name, moveId, pokemonId, abilityId, withoutAura, withAura) => {
            const powerModifiersOf = (isFairyAuraOnField: boolean) =>
                formulaOf({
                    moveId,
                    attacker: zeroSpBuild(pokemonId, abilityId),
                    defender: zeroSpBuild("Garchomp", "Rough-Skin"),
                    isFairyAuraOnField,
                }).hits.map(({ powerModifier }) => powerModifier)
            expect(powerModifiersOf(false)).toStrictEqual([withoutAura])
            expect(powerModifiersOf(true)).toStrictEqual([withAura])
        })

        it("スキン系とてだすけの補正は掛け合わせて威力補正に入ること", () => {
            const [hit] = formulaOf({
                moveId: "Hyper-Voice",
                attacker: myEspathra({ abilityId: "Pixilate" }),
                defender: hdHippowdon(),
                isHelpingHand: true,
            }).hits
            expect(hit?.power).toBe(HYPER_VOICE_POWER)
            expect(hit?.powerModifier).toBeCloseTo(
                SKIN_POWER_MODIFIER * HELPING_HAND_POWER_MODIFIER,
            )
        })

        it("おやこあいの単発技は2発目を同じ威力・威力補正で含めること", () => {
            expect(
                formulaOf({
                    moveId: "Body-Slam",
                    attacker: asMegaKangaskhan(),
                    defender: hdHippowdon(),
                }).hits,
            ).toStrictEqual([
                { power: BODY_SLAM_POWER, powerModifier: NO_POWER_MODIFIER },
                { power: BODY_SLAM_POWER, powerModifier: NO_POWER_MODIFIER },
            ])
        })

        it("おやこあいでも連続技には2発目を足さないこと", () => {
            expect(
                powersOf({
                    moveId: "Triple-Axel",
                    attacker: asMegaKangaskhan(),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual(TRIPLE_AXEL_POWERS)
        })

        describe("ほのおのたてがみ", () => {
            const FIRE_BLAST_POWER = 110
            const FLAME_CHARGE_POWER = 50
            const FIRE_MANE_POWER_MODIFIER = 1.5
            const SPECIAL_ATTACK = 199
            const ATTACK = 97

            it.each<{
                name: string
                moveId: MoveId
                attack: number
                power: number
                powerModifier: number
            }>([
                {
                    name: "特殊のほのお技は威力の補正が1.5倍になり、とくこうは変わらない",
                    moveId: "Fire-Blast",
                    attack: SPECIAL_ATTACK,
                    power: FIRE_BLAST_POWER,
                    powerModifier: FIRE_MANE_POWER_MODIFIER,
                },
                {
                    name: "物理のほのお技は威力の補正が1.5倍になり、こうげきは変わらない",
                    moveId: "Flame-Charge",
                    attack: ATTACK,
                    power: FLAME_CHARGE_POWER,
                    powerModifier: FIRE_MANE_POWER_MODIFIER,
                },
                {
                    name: "ほのお以外の技は威力の補正が1倍のままで、とくこうも変わらない",
                    moveId: "Hyper-Voice",
                    attack: SPECIAL_ATTACK,
                    power: HYPER_VOICE_POWER,
                    powerModifier: NO_POWER_MODIFIER,
                },
            ])("$nameこと", ({ moveId, attack, power, powerModifier }) => {
                const formula = formulaOf({
                    moveId,
                    attacker: csMegaPyroarFromMale(),
                    defender: hdHippowdon(),
                })
                expect(formula.attack).toBe(attack)
                expect(formula.hits).toStrictEqual([{ power, powerModifier }])
            })
        })
    })

    describe("攻撃と防御", () => {
        it("物理技は攻撃側のこうげきと防御側のぼうぎょを使うこと", () => {
            const attacker = myTyranitar()
            const defender = hdHippowdon()
            const { attack, defense } = formulaOf({
                moveId: "Earthquake",
                attacker,
                defender,
            })
            expect({ attack, defense }).toStrictEqual({
                attack: attacker.realStats.a,
                defense: defender.realStats.b,
            })
        })

        it("ふくろだたきはメガシンカ後のこうげきの実数値を使うこと", () => {
            /** メガシンカ前の種族値から求めると 161 になる。 */
            const MEGA_KANGASKHAN_ATTACK = 194
            const { attack } = formulaOf({
                moveId: "Beat-Up",
                attacker: adamantMegaKangaskhan(),
                defender: flashFireChandelure(),
                party: ["Mega-Kangaskhan", "Garchomp", "Dragonite"],
            })
            expect(attack).toBe(MEGA_KANGASKHAN_ATTACK)
        })

        it.each<{
            name: string
            pokemonId: PokemonId
            abilityId: AbilityId
            expected: number
        }>([
            {
                name: "イルカマン(マイティ)",
                pokemonId: "Hero-Form-Palafin",
                abilityId: "Zero-to-Hero",
                expected: 233,
            },
            {
                name: "ギルガルド(ブレードフォルム)",
                pokemonId: "Blade-Aegislash",
                abilityId: "Stance-Change",
                expected: 211,
            },
        ])("ふくろだたきは変化後の姿の$nameのこうげきの実数値を使うこと", ({
            pokemonId,
            abilityId,
            expected,
        }) => {
            const { attack } = formulaOf({
                moveId: "Beat-Up",
                attacker: adamantAttacker(pokemonId, abilityId),
                defender: flashFireChandelure(),
            })
            expect(attack).toBe(expected)
        })

        it("能力ランクを掛けた攻撃・防御を返すこと", () => {
            const attacker = myEspathra()
            const defender = hdHippowdon()
            const { attack, defense } = formulaOf({
                moveId: "Lumina-Crash",
                attacker: { ...attacker, ranks: { c: RAISED_RANK } },
                defender: { ...defender, ranks: { d: LOWERED_RANK } },
            })
            expect({ attack, defense }).toStrictEqual({
                attack: ranked(attacker.realStats.c, RAISED_RANK),
                defense: ranked(defender.realStats.d, LOWERED_RANK),
            })
        })

        it("急所では攻撃側の不利ランクと防御側の有利ランクを無視すること", () => {
            const attacker = myEspathra()
            const defender = hdHippowdon()
            const { attack, defense } = formulaOf({
                moveId: "Lumina-Crash",
                attacker: { ...attacker, ranks: { c: LOWERED_RANK } },
                defender: { ...defender, ranks: { d: RAISED_RANK } },
                isCritical: true,
            })
            expect({ attack, defense }).toStrictEqual({
                attack: attacker.realStats.c,
                defense: defender.realStats.d,
            })
        })

        it("急所でも攻撃側の有利ランクは残ること", () => {
            const attacker = myEspathra()
            expect(
                formulaOf({
                    moveId: "Lumina-Crash",
                    attacker: { ...attacker, ranks: { c: RAISED_RANK } },
                    defender: hdHippowdon(),
                    isCritical: true,
                }).attack,
            ).toBe(ranked(attacker.realStats.c, RAISED_RANK))
        })

        it("防御側のてんねんは攻撃側の有利ランクを無視させること", () => {
            const attacker = myEspathra()
            expect(
                formulaOf({
                    moveId: "Lumina-Crash",
                    attacker: { ...attacker, ranks: { c: RAISED_RANK } },
                    defender: hdHippowdon({ abilityId: "Unaware" }),
                }).attack,
            ).toBe(attacker.realStats.c)
        })

        it("すなあらしではいわタイプの防御側のとくぼうが1.5倍になること", () => {
            const defender = myTyranitar()
            expect(
                formulaOf({
                    moveId: "Shadow-Ball",
                    attacker: myEspathra(),
                    defender,
                    weatherId: "Sandstorm",
                }).defense,
            ).toBe(Math.floor(defender.realStats.d * WEATHER_DEFENSE_BOOST))
        })

        it("ゆきではこおりタイプの防御側のぼうぎょが1.5倍になること", () => {
            const defender = hdAvalugg()
            expect(
                formulaOf({
                    moveId: "Earthquake",
                    attacker: myTyranitar(),
                    defender,
                    weatherId: "Snow",
                }).defense,
            ).toBe(Math.floor(defender.realStats.b * WEATHER_DEFENSE_BOOST))
        })

        it("攻撃側のちからもちは物理技の攻撃を2倍にすること", () => {
            const attacker = myTyranitar({ abilityId: "Huge-Power" })
            expect(
                formulaOf({
                    moveId: "Earthquake",
                    attacker,
                    defender: hdHippowdon(),
                }).attack,
            ).toBe(attacker.realStats.a * HUGE_POWER_MULTIPLIER)
        })

        it("ピカチュウのでんきだまは特殊技の攻撃を2倍にすること", () => {
            const attacker = csPikachu({ itemId: "Light-Ball" })
            expect(
                formulaOf({
                    moveId: "Thunderbolt",
                    attacker,
                    defender: hdHippowdon(),
                }).attack,
            ).toBe(attacker.realStats.c * LIGHT_BALL_MULTIPLIER)
        })

        it("防御側のファーコートは物理技の防御を2倍にすること", () => {
            const defender = hdHippowdon({ abilityId: "Fur-Coat" })
            expect(
                formulaOf({
                    moveId: "Earthquake",
                    attacker: myTyranitar(),
                    defender,
                }).defense,
            ).toBe(defender.realStats.b * FUR_COAT_MULTIPLIER)
        })
    })

    describe("威力補正の丸めと順番", () => {
        // 期待値は、補正を掛けるたびに四捨五入し、威力へ掛けるときに五捨五超入する仕様から手で計算した
        const MODIFIER_SCALE = 4096
        const PSYCHIC_FANGS_POWER = 85
        const ACROBATICS_POWER = 55
        const EARTHQUAKE_POWER = 100
        const THUNDERBOLT_POWER = 90
        const RISING_VOLTAGE_POWER = 70
        const THUNDER_FANG_POWER = 65
        const TOUGH_CLAWS_MODIFIER = 5325
        const PSYCHIC_FANGS_MODIFIER = 10385
        const ACROBATICS_MODIFIER = 11060
        const EARTHQUAKE_MODIFIER = 3379
        const THUNDERBOLT_MODIFIER = 13313
        const RISING_VOLTAGE_MODIFIER = 13312
        const THUNDER_FANG_MODIFIER = 22844
        const HYPER_VOICE_MODIFIER = 11766
        const FLAMETHROWER_POWER = 90
        const FLAMETHROWER_MODIFIER = 6335
        const FACADE_POWER = 70
        const FACADE_MODIFIER = 14746

        const attackerOf = (
            pokemonId: PokemonId,
            abilityId: AbilityId,
            itemId?: ItemId,
        ) =>
            pokemon({
                pokemonId,
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                natureId: "Adamant",
                abilityId,
                ...(itemId !== undefined && { itemId }),
            }) as PokemonReal

        const rivalryLuxray = () => ({
            ...unboostedPokemon("Luxray", "Rivalry"),
            gender: "male" as const,
        })
        const maleSnorlax = () => ({
            ...unboostedPokemon("Snorlax", "Immunity"),
            gender: "male" as const,
        })

        const psychicFangsInput = (): CalculateDamageInput => ({
            moveId: "Psychic-Fangs",
            attacker: attackerOf("Mega-Metagross", "Tough-Claws"),
            defender: unboostedPokemon("Garchomp", "Rough-Skin"),
        })

        const expectHit = (
            input: CalculateDamageInput,
            power: number,
            scaledModifier: number,
        ) =>
            expect(formulaOf(input).hits).toStrictEqual([
                { power, powerModifier: scaledModifier / MODIFIER_SCALE },
            ])

        it("補正が無ければ等倍になること", () => {
            expectHit(
                {
                    ...psychicFangsInput(),
                    attacker: attackerOf("Mega-Metagross", "Clear-Body"),
                },
                PSYCHIC_FANGS_POWER,
                MODIFIER_SCALE,
            )
        })

        it("補正が1つならその補正の値のままになること", () => {
            expectHit(
                psychicFangsInput(),
                PSYCHIC_FANGS_POWER,
                TOUGH_CLAWS_MODIFIER,
            )
        })

        it("かたいツメ・てだすけ・サイコフィールドを、掛けるたびに丸めること", () => {
            const input: CalculateDamageInput = {
                ...psychicFangsInput(),
                terrainId: "Psychic-Terrain",
                isHelpingHand: true,
            }
            // 5325 → 7987.5 → 7988 → 10384.79 → 10385。威力 215.509 → 216
            expectHit(input, PSYCHIC_FANGS_POWER, PSYCHIC_FANGS_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                229, 231, 234, 237, 240, 243, 244, 247, 250, 253, 256, 258, 261,
                264, 267, 270,
            ])
        })

        it("フィールドが無くても、テクニシャン・するどいくちばし・てだすけを掛けるたびに丸めること", () => {
            const input: CalculateDamageInput = {
                moveId: "Acrobatics",
                attacker: attackerOf("Scizor", "Technician", "Sharp-Beak"),
                defender: unboostedPokemon("Garchomp", "Rough-Skin"),
                isHelpingHand: true,
            }
            // 6144 → 7372.5 → 7373 → 11059.5 → 11060。威力 148.511 → 149
            expectHit(input, ACROBATICS_POWER, ACROBATICS_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                98, 99, 100, 102, 103, 104, 105, 106, 107, 109, 110, 111, 112,
                113, 114, 116,
            ])
        })

        it("てだすけを、グラスフィールドによるじしんの半減より先に掛けること", () => {
            const input: CalculateDamageInput = {
                moveId: "Earthquake",
                attacker: attackerOf("Garchomp", "Rough-Skin", "Muscle-Band"),
                defender: unboostedPokemon("Metagross", "Clear-Body"),
                terrainId: "Grassy-Terrain",
                battleFormat: "doubles",
                isHelpingHand: true,
            }
            // 4505 → 6757.5 → 6758 → 3379。威力 82.495 → 82
            expectHit(input, EARTHQUAKE_POWER, EARTHQUAKE_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                92, 92, 96, 96, 96, 98, 98, 102, 102, 102, 104, 104, 104, 108,
                108, 110,
            ])
        })

        it("じゅうでんを、エレキフィールドの強化より先に掛けること", () => {
            const input: CalculateDamageInput = {
                moveId: "Thunderbolt",
                attacker: rivalryLuxray(),
                defender: maleSnorlax(),
                terrainId: "Electric-Terrain",
                isAttackerCharged: true,
            }
            // 5120 → 10240 → 13312.5 → 13313。威力 292.522 → 293
            expectHit(input, THUNDERBOLT_POWER, THUNDERBOLT_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                147, 148, 150, 153, 154, 156, 157, 159, 160, 163, 165, 166, 168,
                169, 171, 174,
            ])
        })

        it("ライジングボルトの2倍を最後に掛け、威力のちょうど0.5を切り捨てること", () => {
            const input: CalculateDamageInput = {
                moveId: "Rising-Voltage",
                attacker: rivalryLuxray(),
                defender: maleSnorlax(),
                terrainId: "Electric-Terrain",
            }
            // 5120 → 6656.25 → 6656 → 13312。威力 227.5 → 227
            expectHit(input, RISING_VOLTAGE_POWER, RISING_VOLTAGE_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                114, 115, 117, 118, 120, 121, 121, 123, 124, 126, 127, 129, 130,
                132, 133, 135,
            ])
        })

        it("フェアリーオーラを、持ち物とてだすけより先に掛けること", () => {
            // 4915 → 6537.33 → 6537 → 7844.08 → 7844 → 11766
            expectHit(
                {
                    moveId: "Hyper-Voice",
                    attacker: myEspathra({
                        abilityId: "Pixilate",
                        itemId: "Fairy-Feather",
                    }),
                    defender: hdHippowdon({ abilityId: "Fairy-Aura" }),
                    isHelpingHand: true,
                },
                HYPER_VOICE_POWER,
                HYPER_VOICE_MODIFIER,
            )
        })

        it("防御側のかんそうはだを、持ち物とてだすけより先に掛けること", () => {
            // 3072 → 3840 → 4223.4 → 4223 → 6334.5 → 6335
            expectHit(
                {
                    moveId: "Flamethrower",
                    attacker: {
                        ...unboostedPokemon("Pyroar-Male", "Rivalry"),
                        itemId: "Wise-Glasses",
                        gender: "male",
                    },
                    defender: {
                        ...unboostedPokemon("Heliolisk", "Dry-Skin"),
                        gender: "female",
                    },
                    isHelpingHand: true,
                },
                FLAMETHROWER_POWER,
                FLAMETHROWER_MODIFIER,
            )
        })

        it("からげんきの2倍を、持ち物とてだすけより後に掛けること", () => {
            // 4915 → 7372.5 → 7373 → 14746
            expectHit(
                {
                    moveId: "Facade",
                    attacker: {
                        ...unboostedPokemon("Snorlax", "Immunity"),
                        itemId: "Silk-Scarf",
                        status: "burn",
                    },
                    defender: unboostedPokemon("Garchomp", "Rough-Skin"),
                    isHelpingHand: true,
                },
                FACADE_POWER,
                FACADE_MODIFIER,
            )
        })

        it("補正が5つ重なっても、掛けるたびに丸めること", () => {
            const input: CalculateDamageInput = {
                moveId: "Thunder-Fang",
                attacker: {
                    ...unboostedPokemon("Dusk-Lycanroc", "Tough-Claws"),
                    itemId: "Muscle-Band",
                },
                defender: unboostedPokemon("Snorlax", "Immunity"),
                terrainId: "Electric-Terrain",
                isHelpingHand: true,
                isAttackerCharged: true,
            }
            // 5325 → 5856.72 → 5857 → 8785.5 → 8786 → 17572 → 22844.46 → 22844。威力 362.515 → 363
            expectHit(input, THUNDER_FANG_POWER, THUNDER_FANG_MODIFIER)
            expect(calculateDamage(input)).toStrictEqual([
                220, 222, 225, 227, 230, 233, 235, 238, 240, 243, 246, 248, 251,
                253, 256, 259,
            ])
        })
    })

    describe("天候とフィールド", () => {
        const weatherOf = (input: Partial<CalculateDamageInput>) =>
            calculateDamageFactors({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                ...input,
            })?.weatherId

        it("入力の天候を返すこと", () => {
            expect(weatherOf({ weatherId: "Rain" })).toBe("Rain")
        })

        it("攻撃側のノーてんきで天候が消えること", () => {
            expect(
                weatherOf({
                    attacker: myEspathra({ abilityId: "Cloud-Nine" }),
                    weatherId: "Rain",
                }),
            ).toBeUndefined()
        })

        it("防御側のノーてんきでも天候が消えること", () => {
            expect(
                weatherOf({
                    defender: hdHippowdon({ abilityId: "Cloud-Nine" }),
                    weatherId: "Rain",
                }),
            ).toBeUndefined()
        })

        it("場の天候が打ち消されていると天候が消えること", () => {
            expect(
                weatherOf({ weatherId: "Rain", isWeatherNegated: true }),
            ).toBeUndefined()
        })

        it("攻撃側のメガソーラーは技に使う天候をにほんばれにすること", () => {
            expect(
                weatherOf({
                    attacker: myEspathra({ abilityId: "Mega-Sol" }),
                    weatherId: "Rain",
                }),
            ).toBe("Sunny")
        })

        it("攻撃側のメガソーラーの晴れは防御側のノーてんきで消えないこと", () => {
            expect(
                weatherOf({
                    attacker: myEspathra({ abilityId: "Mega-Sol" }),
                    defender: hdHippowdon({ abilityId: "Cloud-Nine" }),
                    weatherId: "Rain",
                }),
            ).toBe("Sunny")
        })

        it("防御側のメガソーラーは技に使う天候を変えないこと", () => {
            expect(
                weatherOf({
                    defender: hdHippowdon({ abilityId: "Mega-Sol" }),
                    weatherId: "Rain",
                }),
            ).toBe("Rain")
        })

        it("入力のフィールドを返すこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                    terrainId: "Electric-Terrain",
                })?.terrainId,
            ).toBe("Electric-Terrain")
        })
    })

    describe("ダメージ式を通らない技", () => {
        it("変化技は途中の値を持たないこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Protect",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                }),
            ).toBeUndefined()
        })

        it("固定ダメージ技は技のタイプだけを返し、ダメージ式の値を持たないこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                }),
            ).toStrictEqual({
                moveType: "Fighting",
                moveCategory: "physical",
                isStab: false,
                stab: NO_STAB,
                weatherId: undefined,
                terrainId: undefined,
                formula: undefined,
            })
        })

        it("まもるで防がれた技はタイプ一致を返し、ダメージ式の値を持たないこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                    defenderState: { protected: true },
                }),
            ).toStrictEqual({
                moveType: "Psychic",
                moveCategory: "special",
                isStab: true,
                stab: STAB,
                weatherId: undefined,
                terrainId: undefined,
                formula: undefined,
            })
        })

        it("もちものの無いなげつけるは失敗し、ダメージ式の値を持たないこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Fling",
                    attacker: myTyranitar(),
                    defender: hdHippowdon(),
                })?.formula,
            ).toBeUndefined()
        })

        it("しめりけの防御側へのだいばくはつは止められ、ダメージ式の値を持たないこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Explosion",
                    attacker: myTyranitar(),
                    defender: hdHippowdon({ abilityId: "Damp" }),
                })?.formula,
            ).toBeUndefined()
        })

        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameでもほのおタイプでない使用者のもえつきるは失敗し、タイプ一致にならず、ダメージ式の値を持たないこと", ({
            abilityId,
        }) => {
            expect(
                calculateDamageFactors({
                    moveId: "Burn-Up",
                    attacker: mixedAttacker("Greninja", abilityId),
                    defender: zeroSpBuild("Metagross", "Clear-Body"),
                }),
            ).toStrictEqual({
                moveType: "Fire",
                moveCategory: "special",
                isStab: false,
                stab: NO_STAB,
                weatherId: undefined,
                terrainId: undefined,
                formula: undefined,
            })
        })

        it("タイプ相性で無効な技もダメージ式は通るので、ダメージ式の値を持つこと", () => {
            expect(
                calculateDamageFactors({
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: myTyranitar(),
                })?.formula,
            ).toBeDefined()
        })
    })

    describe("入力の誤り", () => {
        it("未登録の技を拒否すること", () => {
            expect(() =>
                calculateDamageFactors({
                    moveId: uncheckedId("Unknown"),
                    attacker: myEspathra(),
                    defender: hdHippowdon(),
                }),
            ).toThrow("Invalid moveId: Unknown")
        })

        it("範囲外の能力ランクを拒否すること", () => {
            expect(() =>
                calculateDamageFactors({
                    moveId: "Lumina-Crash",
                    attacker: {
                        ...myEspathra(),
                        ranks: { c: OUT_OF_RANGE_RANK },
                    },
                    defender: hdHippowdon(),
                }),
            ).toThrow(`Invalid attackerRanks.c: ${OUT_OF_RANGE_RANK}`)
        })

        it("技の回数の範囲外の hits を拒否すること", () => {
            expect(() =>
                calculateDamageFactors({
                    moveId: "Triple-Axel",
                    attacker: asMetagross(),
                    defender: hdHippowdon(),
                    hits: TRIPLE_AXEL_INVALID_HITS,
                }),
            ).toThrow(`Invalid hits: ${TRIPLE_AXEL_INVALID_HITS}`)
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
            attacker: { ...myEspathra(), ranks: { c: 6 } },
            defender: { ...adRhyperior(), ranks: { d: -6 } },
            weatherId: "Sandstorm",
            isCritical: true,
            criticalStage: 3,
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
            attacker: { ...myEspathra({ itemId: "Life-Orb" }), status: "burn" },
            defender: adRhyperior(),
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

    it("おやこあいメガガルーラのちきゅうなげは相手の残り HP が 40 でも 2 発分の 100 であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: asMegaKangaskhan(),
            defender: { ...csPikachu(), currentHp: 40 },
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

    it("おやこあいメガガルーラのいかりのまえばは残り HP 1 の相手に 1 であること", () => {
        const actual = calculateDamage({
            moveId: "Super-Fang",
            attacker: asMegaKangaskhan(),
            defender: { ...csPikachu(), currentHp: 1 },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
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

    it("いのちがけはアーマーガアに自分の残り HP と同値であること", () => {
        const actual = calculateDamage({
            moveId: "Final-Gambit",
            attacker: myEspathra(),
            defender: hdCorviknight(),
        })
        const expected = [
            202, 202, 202, 202, 202, 202, 202, 202, 202, 202, 202, 202, 202,
            202, 202, 202,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("いのちがけは現在 HP を指定するとその値になること", () => {
        const actual = calculateDamage({
            moveId: "Final-Gambit",
            attacker: { ...myEspathra(), currentHp: 100 },
            defender: hdCorviknight(),
        })
        const expected = [
            100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
            100, 100, 100,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("いのちがけはゴーストタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Final-Gambit",
            attacker: myEspathra(),
            defender: asBasculegion(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("がむしゃらは相手と自分の残り HP の差であること", () => {
        const actual = calculateDamage({
            moveId: "Endeavor",
            attacker: { ...myEspathra(), currentHp: 50 },
            defender: { ...hdCorviknight(), currentHp: 150 },
        })
        const expected = [
            100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
            100, 100, 100,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("がむしゃらは相手の残り HP が自分以下なら 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Endeavor",
            attacker: { ...myEspathra(), currentHp: 150 },
            defender: { ...hdCorviknight(), currentHp: 100 },
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("一撃必殺は相手の残り HP と同値であること", () => {
        const actual = calculateDamage({
            moveId: "Fissure",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), currentHp: 120 },
        })
        const expected = [
            120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120,
            120, 120, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("一撃必殺は無効のタイプに 0 であること", () => {
        const actual = calculateDamage({
            moveId: "Fissure",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 受けたダメージで決まる固定ダメージ", () => {
    const doubledSixty = [
        120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120,
        120, 120,
    ]
    const oneAndHalfSixtyOne = [
        91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91, 91,
    ]
    const noDamage = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

    it("カウンターは受けたダメージの2倍であること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            damageTakenThisTurn: 60,
        })
        expect(actual).toStrictEqual(doubledSixty)
    })

    it("受けたダメージを指定しないカウンターは0であること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("受けたダメージが0のカウンターも0であること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            damageTakenThisTurn: 0,
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("カウンターはゴーストタイプに0であること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: hdHippowdon(),
            defender: asBasculegion(),
            damageTakenThisTurn: 60,
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("きもったまのカウンターはゴーストタイプに当たること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: hdHippowdon({ abilityId: "Scrappy" }),
            defender: asBasculegion(),
            damageTakenThisTurn: 60,
        })
        expect(actual).toStrictEqual(doubledSixty)
    })

    it("カウンターは急所・天候・ランクを指定しても2倍のままであること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: { ...hdHippowdon(), ranks: { a: 6 } },
            defender: asMetagross(),
            damageTakenThisTurn: 60,
            isCritical: true,
            weatherId: "Sunny",
        })
        expect(actual).toStrictEqual(doubledSixty)
    })

    it("ミラーコートも受けたダメージの2倍であること", () => {
        const actual = calculateDamage({
            moveId: "Mirror-Coat",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 75,
        })
        const expected = [
            150, 150, 150, 150, 150, 150, 150, 150, 150, 150, 150, 150, 150,
            150, 150, 150,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ミラーコートはあくタイプに0であること", () => {
        const actual = calculateDamage({
            moveId: "Mirror-Coat",
            attacker: myEspathra(),
            defender: myTyranitar(),
            damageTakenThisTurn: 75,
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("メタルバーストは受けたダメージの1.5倍であること", () => {
        const actual = calculateDamage({
            moveId: "Metal-Burst",
            attacker: asMetagross(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 60,
        })
        const expected = [
            90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メタルバーストの1.5倍は切り捨てること", () => {
        const actual = calculateDamage({
            moveId: "Metal-Burst",
            attacker: asMetagross(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 61,
        })
        expect(actual).toStrictEqual(oneAndHalfSixtyOne)
    })

    it("受けたダメージが1のメタルバーストは1であること", () => {
        const actual = calculateDamage({
            moveId: "Metal-Burst",
            attacker: asMetagross(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 1,
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expect(actual).toStrictEqual(expected)
    })

    it("ほうふくも受けたダメージの1.5倍を切り捨てること", () => {
        const actual = calculateDamage({
            moveId: "Comeuppance",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 61,
        })
        expect(actual).toStrictEqual(oneAndHalfSixtyOne)
    })

    it("おやこあいメガガルーラのカウンターは2発とも満額であること", () => {
        const actual = calculateDamage({
            moveId: "Counter",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
            damageTakenThisTurn: 60,
        })
        const expected = [
            240, 240, 240, 240, 240, 240, 240, 240, 240, 240, 240, 240, 240,
            240, 240, 240,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateFixedDamage", () => {
    const currentHp = {
        attackerCurrentHp: 120,
        defenderCurrentHp: 191,
        damageTakenThisTurn: 0,
    }

    it("level はレベル 50 固定であること", () => {
        expect(calculateFixedDamage("level", currentHp)).toBe(50)
    })

    it("half-remaining-hp は残り HP の半分を切り捨てること", () => {
        expect(calculateFixedDamage("half-remaining-hp", currentHp)).toBe(95)
    })

    it("half-remaining-hp は残り HP 1 のとき 1 になること", () => {
        expect(
            calculateFixedDamage("half-remaining-hp", {
                ...currentHp,
                defenderCurrentHp: 1,
            }),
        ).toBe(1)
    })

    it("half-remaining-hp は残り HP 3 のとき 1 になること", () => {
        expect(
            calculateFixedDamage("half-remaining-hp", {
                ...currentHp,
                defenderCurrentHp: 3,
            }),
        ).toBe(1)
    })

    it("未知の種別は例外になること", () => {
        expect(() =>
            calculateFixedDamage(uncheckedId("unknown"), currentHp),
        ).toThrow("Invalid fixedDamage: unknown")
    })

    it("Object.prototype 由来の種別は例外になること", () => {
        expect(() =>
            calculateFixedDamage(uncheckedId("constructor"), currentHp),
        ).toThrow("Invalid fixedDamage: constructor")
    })

    it("target-remaining-hp は相手の残り HP と同値であること", () => {
        expect(calculateFixedDamage("target-remaining-hp", currentHp)).toBe(191)
    })

    it("main-remaining-hp は自分の残り HP と同値であること", () => {
        expect(calculateFixedDamage("main-remaining-hp", currentHp)).toBe(120)
    })

    it("hp-difference は相手と自分の残り HP の差であること", () => {
        expect(calculateFixedDamage("hp-difference", currentHp)).toBe(71)
    })

    it("hp-difference は相手の残り HP が自分以下なら 0 になること", () => {
        expect(
            calculateFixedDamage("hp-difference", {
                attackerCurrentHp: 191,
                defenderCurrentHp: 120,
                damageTakenThisTurn: 0,
            }),
        ).toBe(0)
    })

    it("double-damage-taken は受けたダメージの2倍であること", () => {
        expect(
            calculateFixedDamage("double-damage-taken", {
                ...currentHp,
                damageTakenThisTurn: 60,
            }),
        ).toBe(120)
    })

    it("one-and-a-half-damage-taken は受けたダメージの1.5倍を切り捨てること", () => {
        expect(
            calculateFixedDamage("one-and-a-half-damage-taken", {
                ...currentHp,
                damageTakenThisTurn: 61,
            }),
        ).toBe(91)
    })

    it("one-and-a-half-damage-taken は受けたダメージ1のとき1になること", () => {
        expect(
            calculateFixedDamage("one-and-a-half-damage-taken", {
                ...currentHp,
                damageTakenThisTurn: 1,
            }),
        ).toBe(1)
    })

    it("受けたダメージが0ならdouble-damage-takenも0になること", () => {
        expect(calculateFixedDamage("double-damage-taken", currentHp)).toBe(0)
    })

    it("受けたダメージが0ならone-and-a-half-damage-takenも0になること", () => {
        expect(
            calculateFixedDamage("one-and-a-half-damage-taken", currentHp),
        ).toBe(0)
    })
})

describe("calculateDamage: 能力ランク補正", () => {
    it("c+1ランクでクエスパトラがクエスパトラにルミナコリジョン", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: { ...myEspathra(), ranks: { c: 1 } },
            defender: myEspathra(),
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
            attacker: { ...myEspathra(), ranks: { c: -1 } },
            defender: myEspathra(),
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
            attacker: { ...myEspathra(), ranks: { c: -2 } },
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

    it("きゅうしょのとき防御側の正ランクは無視される", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: { ...myEspathra(), ranks: { d: 2 } },
            isCritical: true,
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
            defender: { ...defender, ranks: { d: 2 } },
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
                attacker: { ...attacker, ranks: {} },
                defender: { ...defender, ranks: {} },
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
            attacker: { ...csPikachu(), ranks: { a: -6 } },
            defender: { ...adRhyperior(), ranks: { b: 6 } },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("やけどピカチュウがぼうぎょ+4ドサイドンにたいしてねこだましは下限1になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: { ...csPikachu(), status: "burn" },
            defender: { ...adRhyperior(), ranks: { b: 4 } },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
        expected.forEach((expected: number, i: number) => {
            expect(actual[i]).toBe(expected)
        })
    })

    it("こうげき-6おやこあいメガガルーラがぼうぎょ+6ドサイドンにたいしてねこだましは2発とも下限1になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: { ...asMegaKangaskhan(), ranks: { a: -6 } },
            defender: { ...adRhyperior(), ranks: { b: 6 } },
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
        const psychicPokemon = myEspathra()
        const normalPokemon = {
            ...psychicPokemon,
            types: ["Normal"] as PokemonReal["types"],
        }
        expect(
            getSameTypeAttackBonus(
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: normalPokemon,
                    defender: psychicPokemon,
                }),
            ),
        ).toBe(1)
        expect(
            getSameTypeAttackBonus(
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: psychicPokemon,
                    defender: psychicPokemon,
                }),
            ),
        ).toBe(1.5)
    })

    it("複合タイプでいずれかが一致すればタイプ一致", () => {
        const base = myEspathra()
        const dualType = {
            ...base,
            types: ["Normal", "Psychic"] as PokemonReal["types"],
        }
        expect(
            getSameTypeAttackBonus(
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: dualType,
                    defender: base,
                }),
            ),
        ).toBe(1.5)
    })

    it("てきおうりょくならタイプ一致は2.0倍", () => {
        const attacker = asBasculegion()
        const ctx = resolveCombatContext({
            moveId: "Wave-Crash",
            attacker,
            defender: attacker,
        })
        expect(getSameTypeAttackBonus(ctx, "Adaptability")).toBe(2.0)
    })

    it("てきおうりょくでもタイプ一致しない技は1.0倍", () => {
        const attacker = asBasculegion()
        const ctx = resolveCombatContext({
            moveId: "Giga-Impact",
            attacker,
            defender: attacker,
        })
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

    it("ぼうおんカバルドンにハイパーボイスは通らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: myEspathra(),
                defender: hdHippowdon({ abilityId: "Soundproof" }),
            }),
        ).toStrictEqual(zero)
    })

    it("ぼうおんカバルドンにルミナコリジョンは通ること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Soundproof" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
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
    it("整数でない急所ランクは確定急所にせず例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: 0.5,
            }),
        ).toThrow("Invalid criticalStage: 0.5")
    })

    it("変化技でも急所ランクが検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Protect",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: 0.5,
            }),
        ).toThrow("Invalid criticalStage: 0.5")
    })

    it("固定ダメージの技でも急所ランクが検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Seismic-Toss",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                criticalStage: 0.5,
            }),
        ).toThrow("Invalid criticalStage: 0.5")
    })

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
            attacker: { ...myEspathra(), ranks: { c: -2 } },
            defender: myEspathra({ abilityId: "Shell-Armor" }),
            isCritical: true,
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
            defender: {
                ...myEspathra({ abilityId: "Shell-Armor" }),
                ranks: { d: 2 },
            },
            isCritical: true,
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
            defender: hdHippowdon(),
        })
        const expected = [
            42, 42, 42, 44, 44, 44, 44, 46, 46, 46, 46, 48, 48, 48, 48, 50,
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
            defender: hdHippowdon(),
        })
        const expected = [
            126, 126, 128, 130, 130, 132, 132, 136, 138, 138, 140, 142, 142,
            144, 144, 150,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("トリプルアクセルはスキルリンクでも3回のままであること", () => {
        expect(
            calculateDamage({
                moveId: "Triple-Axel",
                attacker: asMetagross({ abilityId: "Skill-Link" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Triple-Axel",
                attacker: asMetagross(),
                defender: hdHippowdon(),
            }),
        )
    })

    describe("トリプルアクセルの当たる回数", () => {
        // こうげき 189 のマニューラが、ぼうぎょ 85、HP 170 のニンフィアに使う
        const weavileOnSylveon: CalculateDamageInput = {
            moveId: "Triple-Axel",
            attacker: adamantAttacker("Weavile", "Pressure"),
            defender: unboostedPokemon("Sylveon", "Cute-Charm"),
        }
        const skillLinkWeavileOnSylveon: CalculateDamageInput = {
            ...weavileOnSylveon,
            attacker: adamantAttacker("Weavile", "Skill-Link"),
        }
        const ONE_HIT_RANGE = { min: 25, max: 31 }
        const TWO_HIT_RANGE = { min: 76, max: 92 }
        const THREE_HIT_RANGE = { min: 152, max: 182 }
        const ALL_HITS = 3
        const ONE_USE_KNOCK_OUT_PROBABILITY = 0.3
        const PROBABILITY_DIGITS = 3

        const rangeOf = (input: CalculateDamageInput) => {
            const rolls = calculateDamage(input)
            return { min: Math.min(...rolls), max: Math.max(...rolls) }
        }
        const knockOutOf = (input: CalculateDamageInput) =>
            calculateKnockOut(
                calculateKnockOutDamage(input),
                input.defender.realStats.h,
            )

        it.each([
            { hits: 1, range: ONE_HIT_RANGE },
            { hits: 2, range: TWO_HIT_RANGE },
            { hits: 3, range: THREE_HIT_RANGE },
        ])("$hits回を指定すると、その回数だけ当たったダメージになること", ({
            hits,
            range,
        }) => {
            expect(rangeOf({ ...weavileOnSylveon, hits })).toStrictEqual(range)
        })

        it("回数を省略すると、3回を指定したときと同じダメージと確定数になること", () => {
            const allHits = { ...weavileOnSylveon, hits: ALL_HITS }
            expect(rangeOf(weavileOnSylveon)).toStrictEqual(THREE_HIT_RANGE)
            expect(calculateDamage(weavileOnSylveon)).toStrictEqual(
                calculateDamage(allHits),
            )
            expect(calculateKnockOutDamage(weavileOnSylveon)).toStrictEqual(
                calculateKnockOutDamage(allHits),
            )
        })

        it("回数を省略すると、確定2発、乱数1発30.0%になること", () => {
            const knockOut = knockOutOf(weavileOnSylveon)
            expect(knockOut).toMatchObject({
                guaranteedHits: 2,
                possibleHits: 1,
            })
            expect(knockOut?.possibleHitsProbability).toBeCloseTo(
                ONE_USE_KNOCK_OUT_PROBABILITY,
                PROBABILITY_DIGITS,
            )
        })

        it.each([
            { hits: 1, guaranteedHits: 7, possibleHits: 6 },
            { hits: 2, guaranteedHits: 3, possibleHits: 2 },
        ])("$hits回を指定すると、2回目以降の使用も同じ回数だけ当たる確定数になること", ({
            hits,
            ...knockOut
        }) => {
            expect(knockOutOf({ ...weavileOnSylveon, hits })).toMatchObject(
                knockOut,
            )
        })

        it.each([
            0,
            4,
            1.5,
            -1,
            Number.NaN,
        ])("%d回を指定すると例外になること", (hits) => {
            expect(() =>
                calculateDamage({ ...weavileOnSylveon, hits }),
            ).toThrow(`Invalid hits: ${hits}`)
        })

        it.each([
            ["回数を省略しても", {}],
            ["1回を指定しても", { hits: 1 }],
            ["2回を指定しても", { hits: 2 }],
            ["3回を指定しても", { hits: 3 }],
        ])("スキルリンクでは、%s3回当たること", (_, hits) => {
            expect(
                rangeOf({ ...skillLinkWeavileOnSylveon, ...hits }),
            ).toStrictEqual(THREE_HIT_RANGE)
        })

        it.each([
            0, 4,
        ])("スキルリンクでも、%d回を指定すると例外になること", (hits) => {
            expect(() =>
                calculateDamage({ ...skillLinkWeavileOnSylveon, hits }),
            ).toThrow(`Invalid hits: ${hits}`)
        })

        it("1回を指定しても、おやこあいの2発目が付かないこと", () => {
            expect(
                rangeOf({
                    ...weavileOnSylveon,
                    attacker: adamantAttacker("Weavile", "Parental-Bond"),
                    hits: 1,
                }),
            ).toStrictEqual(ONE_HIT_RANGE)
        })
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
                defender: hdHippowdon(),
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

describe("ダブルのドラゴンアロー", () => {
    const NO_HIT = 0
    const ONE_HIT = 1
    const TWO_HITS = 2
    const THREE_HITS = 3
    const ONE_USE = 1
    const TWO_USES = 2
    const THREE_USES = 3
    const SKILL_LINK_ICICLE_SPEAR_HITS = 5
    // 無振りのガブリアス（HP 183、ぼうぎょ 115）への基本ダメージは 38。
    // 1 発の両端は 32 × 1.5 × 2 と 38 × 1.5 × 2 になる
    const ONE_HIT_RANGE = { min: 96, max: 114 }
    const TWO_HIT_RANGE = { min: 192, max: 228 }

    /** 能力ポイント AS・いじっぱりのドラパルト。こうげき 189 */
    const dragapult = (abilityId: AbilityId = "Clear-Body") =>
        pokemon({
            pokemonId: "Dragapult",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
            abilityId,
        }) as PokemonReal
    const garchomp = unboostedPokemon("Garchomp", "Rough-Skin")
    const singles: CalculateDamageInput = {
        moveId: "Dragon-Darts",
        attacker: dragapult(),
        defender: garchomp,
    }
    const doubles: CalculateDamageInput = {
        ...singles,
        battleFormat: "doubles",
    }
    const loneTarget: CalculateDamageInput = { ...doubles, isLoneTarget: true }

    const rangeOf = (input: CalculateDamageInput) => {
        const rolls = calculateDamage(input)
        return { min: Math.min(...rolls), max: Math.max(...rolls) }
    }
    const knockOutOf = (input: CalculateDamageInput) =>
        calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.realStats.h,
        )
    const guaranteedIn = (uses: number) => ({
        guaranteedHits: uses,
        possibleHits: uses,
        possibleHitsProbability: 1,
    })

    it.each([
        ["hitsの省略", {}],
        ["hits1", { hits: ONE_HIT }],
    ])("%sでは1発だけ当たり、0.75倍が掛からず、確定2発になること", (_, hits) => {
        const input = { ...doubles, ...hits }
        expect(rangeOf(input)).toStrictEqual(ONE_HIT_RANGE)
        expect(knockOutOf(input)).toStrictEqual(guaranteedIn(TWO_USES))
    })

    it("hits2では2発とも同じ相手に当たり、確定1発になること", () => {
        const input = { ...doubles, hits: TWO_HITS }
        expect(rangeOf(input)).toStrictEqual(TWO_HIT_RANGE)
        expect(knockOutOf(input)).toStrictEqual(guaranteedIn(ONE_USE))
    })

    it("1回の使用の分布と計算の途中の値も1発になること", () => {
        const damages = calculateDamageDistribution(doubles)?.outcomes.map(
            ({ damage }) => damage,
        )
        expect(damages?.at(0)).toBe(ONE_HIT_RANGE.min)
        expect(damages?.at(-1)).toBe(ONE_HIT_RANGE.max)
        expect(calculateDamageFactors(doubles)?.formula?.hits).toHaveLength(
            ONE_HIT,
        )
    })

    it.each([NO_HIT, THREE_HITS])("hits%iは例外になること", (hits) => {
        expect(() => calculateDamage({ ...doubles, hits })).toThrow(
            `Invalid hits: ${hits}`,
        )
    })

    it.each([
        ["対戦形式の省略", singles],
        ["シングル", { ...singles, battleFormat: "singles" }],
        ["ダブルで対象が場に1体だけ", loneTarget],
    ] as const)("%sでは2発当たり、hits1は例外になること", (_, input) => {
        expect(rangeOf(input)).toStrictEqual(TWO_HIT_RANGE)
        expect(rangeOf({ ...input, hits: TWO_HITS })).toStrictEqual(
            TWO_HIT_RANGE,
        )
        expect(() => calculateDamage({ ...input, hits: ONE_HIT })).toThrow(
            `Invalid hits: ${ONE_HIT}`,
        )
    })

    it.each([
        ["hitsの省略", {}],
        ["hits1", { hits: ONE_HIT }],
        ["hits2", { hits: TWO_HITS }],
    ])("フェアリータイプの相手には%sで0になること", (_, hits) => {
        expect(
            calculateDamage({
                ...doubles,
                ...hits,
                defender: unboostedPokemon("Sylveon", "Cute-Charm"),
            }),
        ).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it.each<AbilityId>([
        "Skill-Link",
        "Parental-Bond",
    ])("攻撃側のとくせいが%sでも、省略なら1発、hits2なら2発になること", (abilityId) => {
        const input = { ...doubles, attacker: dragapult(abilityId) }
        expect(rangeOf(input)).toStrictEqual(ONE_HIT_RANGE)
        expect(rangeOf({ ...input, hits: TWO_HITS })).toStrictEqual(
            TWO_HIT_RANGE,
        )
    })

    it("マルチスケイルの相手には、省略なら1発を、hits2なら最初の1発だけを半減すること", () => {
        // カイリューのぼうぎょは 115 で弱点なので、半減しない 1 発はガブリアスと同じ 96〜114 になる
        const HALVED_HIT_RANGE = { min: 48, max: 57 }
        const HALVED_AND_FULL_HIT_RANGE = {
            min: HALVED_HIT_RANGE.min + ONE_HIT_RANGE.min,
            max: HALVED_HIT_RANGE.max + ONE_HIT_RANGE.max,
        }
        const input = {
            ...doubles,
            defender: unboostedPokemon("Dragonite", "Multiscale"),
        }
        expect(rangeOf(input)).toStrictEqual(HALVED_HIT_RANGE)
        expect(rangeOf({ ...input, hits: TWO_HITS })).toStrictEqual(
            HALVED_AND_FULL_HIT_RANGE,
        )
    })

    it("じきゅうりょくの相手には、hits2の2発目だけが上がったぼうぎょで計算されること", () => {
        // ブリジュラスには等倍。基本ダメージは、ぼうぎょ 150 で 29、1 段階上がった 225 で 20 になる。
        // 1.5 倍のあと、1 発目は 36〜43、2 発目は 25〜30 になる
        const FIRST_HIT_RANGE = { min: 36, max: 43 }
        const SECOND_HIT_RANGE = { min: 25, max: 30 }
        const BOTH_HITS_RANGE = {
            min: FIRST_HIT_RANGE.min + SECOND_HIT_RANGE.min,
            max: FIRST_HIT_RANGE.max + SECOND_HIT_RANGE.max,
        }
        const input = {
            ...doubles,
            defender: unboostedPokemon("Archaludon", "Stamina"),
        }
        expect(rangeOf(input)).toStrictEqual(FIRST_HIT_RANGE)
        expect(rangeOf({ ...input, hits: TWO_HITS })).toStrictEqual(
            BOTH_HITS_RANGE,
        )
    })

    it("みがわりの相手には、省略なら1回目が本体に当たらず、hits2なら2発目が本体に当たること", () => {
        const input = { ...doubles, defenderState: { substitute: true } }
        expect(knockOutOf(input)).toStrictEqual(guaranteedIn(THREE_USES))
        expect(knockOutOf({ ...input, hits: TWO_HITS })).toStrictEqual(
            guaranteedIn(TWO_USES),
        )
    })

    it("2発固定のダブルウイングは、ダブルでも2発のままでhits1は例外になること", () => {
        const ctx = contextOf("Dual-Wingbeat", asMetagross())
        expect(resolveHitCount(ctx, undefined, "doubles")).toBe(TWO_HITS)
        expect(() => resolveHitCount(ctx, ONE_HIT, "doubles")).toThrow(
            `Invalid hits: ${ONE_HIT}`,
        )
    })

    it.each<[AbilityId, number]>([
        ["Clear-Body", TWO_HITS],
        ["Skill-Link", SKILL_LINK_ICICLE_SPEAR_HITS],
    ])("ダブルのつららばりは、攻撃側のとくせいが%sなら%i発になること", (abilityId, expected) => {
        const ctx = contextOf("Icicle-Spear", asMetagross({ abilityId }))
        expect(resolveHitCount(ctx, undefined, "doubles")).toBe(expected)
    })
})

describe("くだけるよろい", () => {
    const garbodor = (abilityId: AbilityId, b: number): BattlePokemon => ({
        ...(pokemon({
            pokemonId: "Garbodor",
            sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
            natureId: "Impish",
            abilityId,
        }) as PokemonReal),
        ranks: { b },
    })
    const weakArmor = (b = 0) => garbodor("Weak-Armor", b)
    // ダメージに関わる効果を持たないとくせい。ランクを明示した計算の比較相手にする
    const stench = (b = 0) => garbodor("Stench", b)

    type AttackInput = Omit<CalculateDamageInput, "defender">

    /** 威力の同じ発が hitCount 回の連続技を、ランク b のあくしゅうのダストダスに当てた 1 発ぶんの乱数。 */
    const singleHitRolls = (input: AttackInput, hitCount: number, b: number) =>
        calculateDamage({ ...input, defender: stench(b) }).map(
            (damage) => damage / hitCount,
        )

    /** 発ごとに、受けるぼうぎょのランクを ranks のとおりにした乱数の合計。 */
    const expectedTotal = (input: AttackInput, ranks: readonly number[]) => {
        const perHit = ranks.map((b) => singleHitRolls(input, ranks.length, b))
        return perHit.reduce((total, rolls) =>
            total.map((damage, index) => damage + (rolls[index] ?? 0)),
        )
    }

    /** 撃破判定に渡す発ごとの分布のうち、k 発目を ranks[k] のランクのあくしゅうのダストダスで計算したもの。 */
    const expectedKnockOutHits = (
        input: AttackInput,
        ranks: readonly number[],
    ) =>
        ranks.map(
            (b, hitIndex) =>
                calculateKnockOutDamage({ ...input, defender: stench(b) }).hits[
                    hitIndex
                ],
        )

    it("ダブルウイングの2発目は1段階下がったぼうぎょで計算されること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: asMetagross(),
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(expectedTotal(input, [0, -1]))
    })

    it("ダブルウイングの乱数は1発目をぼうぎょ147、2発目を1段階下がった98で計算した値の和になること", () => {
        // こうげき 205（メタグロス A32 いじっぱり）、ぼうぎょ 147（ダストダス B32 わんぱく）。
        // 1 段階下がると floor(147 × 2/3) = 98。威力 40・タイプ一致なし・等倍で、
        // 1 発目の基礎ダメージは 26、2 発目は 38 になり、乱数ごとに足す
        const actual = calculateDamage({
            moveId: "Dual-Wingbeat",
            attacker: asMetagross(),
            defender: weakArmor(),
        })
        const expected = [
            54, 54, 55, 55, 56, 57, 57, 57, 59, 59, 60, 60, 61, 62, 62, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("つららばりの5発は前の発の回数ぶん下がったぼうぎょで計算されること", () => {
        const input = {
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            hits: 5,
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(expectedTotal(input, [0, -1, -2, -3, -4]))
    })

    it("ぼうぎょが-5からのつららばりは-6に達したあと下がらないこと", () => {
        const input = {
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            hits: 3,
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor(-5) }),
        ).toStrictEqual(expectedTotal(input, [-5, -6, -6]))
    })

    it("ぼうぎょが-6のときのダブルウイングはくだけるよろいでないときと同じであること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: asMetagross(),
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor(-6) }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench(-6) }))
    })

    it.each<[MoveId, number]>([
        ["Twin-Beam", 2],
        ["Water-Shuriken", 5],
    ])("特殊技の連続技 %s（%i 発）ではくだけるよろいでも乱数が変わらないこと", (moveId, hits) => {
        const input = { moveId, attacker: myEspathra(), hits }
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench() }))
    })

    it("単発の物理技ではくだけるよろいでも乱数が変わらないこと", () => {
        const input = {
            moveId: "Double-Edge",
            attacker: asMetagross(),
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench() }))
    })

    it("おやこあいの2発目は1発目で下がったぼうぎょで計算されること", () => {
        const input = {
            moveId: "Double-Edge",
            attacker: asMegaKangaskhan(),
        } as const
        expect(
            calculateKnockOutDamage({ ...input, defender: weakArmor() }).hits,
        ).toStrictEqual(expectedKnockOutHits(input, [0, -1]))
    })

    it("急所の発ではぼうぎょの上昇を無視し、くだけるよろいで下がったランクは残すこと", () => {
        const input = {
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            hits: 3,
            isCritical: true,
        } as const
        // +1 から 1 段階ずつ下がって +1・0・-1 になり、急所では +1 が 0 として扱われる
        expect(
            calculateDamage({ ...input, defender: weakArmor(1) }),
        ).toStrictEqual(expectedTotal(input, [0, 0, -1]))
    })

    it("攻撃側がてんねんならくだけるよろいで下がってもぼうぎょは変わらないこと", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: asMetagross({ abilityId: "Unaware" }),
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench() }))
    })

    it("攻撃側がかたやぶりでもくだけるよろいでぼうぎょが下がること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
        } as const
        expect(
            calculateDamage({ ...input, defender: weakArmor() }),
        ).toStrictEqual(expectedTotal(input, [0, -1]))
    })

    it("トリプルアクセルは威力の上がる各発が前の発の回数ぶん下がったぼうぎょで計算されること", () => {
        const input = {
            moveId: "Triple-Axel",
            attacker: asMetagross(),
        } as const
        expect(
            calculateKnockOutDamage({ ...input, defender: weakArmor() }).hits,
        ).toStrictEqual(expectedKnockOutHits(input, [0, -1, -2]))
    })

    it("撃破判定に渡す連続技の発ごとの分布も下がったぼうぎょで計算されること", () => {
        const input = {
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            hits: 3,
        } as const
        expect(
            calculateKnockOutDamage({ ...input, defender: weakArmor() }).hits,
        ).toStrictEqual(expectedKnockOutHits(input, [0, -1, -2]))
    })
})

describe("じきゅうりょく", () => {
    // 能力ポイント HB・がんばりやのブリジュラスは HP 197・ぼうぎょ 182
    const ARCHALUDON_MAX_HP = 197
    const THREE_HITS = 3
    const FIVE_HITS = 5
    const archaludon = (abilityId: AbilityId, b: number): BattlePokemon => ({
        ...(pokemon({
            pokemonId: "Archaludon",
            sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal),
        ranks: { b },
    })
    const stamina = (b = 0) => archaludon("Stamina", b)
    // ダメージに関わる効果を持たないとくせい。ランクを明示した計算の比較相手にする
    const stench = (b = 0) => archaludon("Stench", b)

    type AttackInput = Omit<CalculateDamageInput, "defender">

    /** 撃破判定に渡す発ごとの分布のうち、k 発目を ranks[k] のランクのあくしゅうのブリジュラスで計算したもの。 */
    const expectedKnockOutHits = (
        input: AttackInput,
        ranks: readonly number[],
    ) =>
        ranks.map(
            (b, hitIndex) =>
                calculateKnockOutDamage({ ...input, defender: stench(b) }).hits[
                    hitIndex
                ],
        )
    const knockOutHitsOn = (input: AttackInput, defender: BattlePokemon) =>
        calculateKnockOutDamage({ ...input, defender }).hits
    const rangeOn = (input: AttackInput, defender: BattlePokemon) => {
        const rolls = calculateDamage({ ...input, defender })
        return { min: Math.min(...rolls), max: Math.max(...rolls) }
    }
    const icicleSpear = (hits: number, abilityId?: AbilityId) =>
        ({
            moveId: "Icicle-Spear",
            attacker: asMamoswine(abilityId),
            hits,
        }) as const

    it("つららばりの5発は、1発ごとに1段階ずつ上がったぼうぎょで計算されること", () => {
        // ぼうぎょはランク 0 から +4 まで 182・273・364・455・546、基礎ダメージは 14・10・8・6・6。
        // 1 発ごとに 16〜21、12〜15、9〜12、7〜9、7〜9 で、合計 51〜66
        expect(rangeOn(icicleSpear(FIVE_HITS), stamina())).toStrictEqual({
            min: 51,
            max: 66,
        })
        expect(knockOutHitsOn(icicleSpear(FIVE_HITS), stamina())).toStrictEqual(
            expectedKnockOutHits(icicleSpear(FIVE_HITS), [0, 1, 2, 3, 4]),
        )
    })

    it("つららばりの5発は、次の使用に上昇を持ち越さずに数えて確定4発・乱数3発になること", () => {
        // 3 回の最大 66 × 3 = 198 で倒せる組み合わせがあり、3 回の最小 153 では倒せず、4 回の最小 204 で倒せる
        const { guaranteedHits, possibleHits, possibleHitsProbability } =
            calculateKnockOut(
                calculateKnockOutDamage({
                    ...icicleSpear(FIVE_HITS),
                    defender: stamina(),
                }),
                ARCHALUDON_MAX_HP,
            )
        const DISPLAY_LOWER_LIMIT = 0.001
        expect(guaranteedHits).toBe(4)
        expect(possibleHits).toBe(3)
        expect(possibleHitsProbability).toBeGreaterThan(0)
        expect(possibleHitsProbability).toBeLessThan(DISPLAY_LOWER_LIMIT)
    })

    it("ぼうぎょが+5からのつららばりは、+6に達したあと上がらないこと", () => {
        // ぼうぎょは +5 で 637、+6 で 728、基礎ダメージはどちらも 5 で、1 発 6〜7
        expect(rangeOn(icicleSpear(THREE_HITS), stamina(5))).toStrictEqual({
            min: 18,
            max: 21,
        })
        expect(
            knockOutHitsOn(icicleSpear(THREE_HITS), stamina(5)),
        ).toStrictEqual(
            expectedKnockOutHits(icicleSpear(THREE_HITS), [5, 6, 6]),
        )
    })

    it("ぼうぎょが+6からのつららばりは、どの発も+6のまま計算されること", () => {
        expect(
            knockOutHitsOn(icicleSpear(THREE_HITS), stamina(6)),
        ).toStrictEqual(
            expectedKnockOutHits(icicleSpear(THREE_HITS), [6, 6, 6]),
        )
    })

    it("急所の発では、じきゅうりょくで上がったぼうぎょを無視すること", () => {
        // 急所の基礎ダメージは 14 × 1.5 = 21 で 1 発 25〜31
        const input = { ...icicleSpear(FIVE_HITS), isCritical: true }
        expect(rangeOn(input, stamina())).toStrictEqual({ min: 125, max: 155 })
    })

    it("急所の発でも、下がっているぼうぎょがじきゅうりょくで0に戻るまでの変化は残すこと", () => {
        // ぼうぎょは -2 で 91、-1 で 121、0 で 182。急所の基礎ダメージは 39・30・21 で、1 発ごとに 49〜58、37〜45、25〜31
        const input = { ...icicleSpear(THREE_HITS), isCritical: true }
        expect(rangeOn(input, stamina(-2))).toStrictEqual({
            min: 111,
            max: 134,
        })
    })

    it("攻撃側がてんねんなら、じきゅうりょくで上がってもぼうぎょは変わらないこと", () => {
        const input = icicleSpear(FIVE_HITS, "Unaware")
        expect(knockOutHitsOn(input, stamina())).toStrictEqual(
            knockOutHitsOn(input, stench()),
        )
    })

    it("攻撃側がかたやぶりでも、じきゅうりょくでぼうぎょが上がること", () => {
        const input = icicleSpear(THREE_HITS, "Mold-Breaker")
        expect(knockOutHitsOn(input, stamina())).toStrictEqual(
            expectedKnockOutHits(input, [0, 1, 2]),
        )
    })

    it.each<MoveId>([
        "Dragon-Claw",
        "Psyshock",
    ])("おやこあいの%sの2発目は、1発目で上がったぼうぎょで計算されること", (moveId) => {
        const input = { moveId, attacker: asMegaKangaskhan() }
        const expected = expectedKnockOutHits(input, [0, 1])
        expect(knockOutHitsOn(input, stamina())).toStrictEqual(expected)
        expect(knockOutHitsOn(input, stench())).not.toStrictEqual(expected)
    })

    it("とくぼうで受ける特殊技の連続技では、じきゅうりょくでも乱数が変わらないこと", () => {
        const input = {
            moveId: "Water-Shuriken",
            attacker: myEspathra(),
            hits: FIVE_HITS,
        } as const
        expect(
            calculateDamage({ ...input, defender: stamina() }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench() }))
    })

    it("1発だけ当たる技では、じきゅうりょくでも乱数が変わらないこと", () => {
        const input = { moveId: "Earthquake", attacker: asMetagross() } as const
        expect(
            calculateDamage({ ...input, defender: stamina() }),
        ).toStrictEqual(calculateDamage({ ...input, defender: stench() }))
    })

    describe("みがわり", () => {
        const ONE_USE = 1
        const TWO_USES = 2
        const THREE_USES = 3
        // 1 発目で必ず壊れるみがわりの残り HP
        const FRAGILE_SUBSTITUTE_HP = 1
        const behindSubstitute = (
            input: AttackInput,
            substituteHp?: number,
            defender = stamina(),
        ): CalculateDamageInput => ({
            ...input,
            defender,
            defenderState: {
                substitute: true,
                ...(substituteHp !== undefined && { substituteHp }),
            },
        })

        /** 本体が uses 回の使用で受ける合計が、min 以上 max 以下で両端とも起こることを確かめる。 */
        const expectReceived = (
            input: CalculateDamageInput,
            uses: number,
            { min, max }: { min: number; max: number },
        ) => {
            const damage = calculateKnockOutDamage(input)
            expect(isKnockOutGuaranteedWithin(damage, min, uses)).toBe(true)
            expect(isKnockOutGuaranteedWithin(damage, min + 1, uses)).toBe(
                false,
            )
            expect(isKnockOutPossibleWithin(damage, max, uses)).toBe(true)
            expect(isKnockOutPossibleWithin(damage, max + 1, uses)).toBe(false)
        }

        it("1発目で壊れたら、本体は2発目を上がっていないぼうぎょで受け、その次の発から1段階ずつ上がること", () => {
            // 本体が受けるのは 16〜21、12〜15、9〜12、7〜9
            expectReceived(
                behindSubstitute(icicleSpear(FIVE_HITS), FRAGILE_SUBSTITUTE_HP),
                ONE_USE,
                { min: 44, max: 57 },
            )
        })

        it("2回目の使用では、入力のランクから数え直すこと", () => {
            // 1 回目は 44〜57、2 回目は 5 発とも本体が受けて 51〜66
            expectReceived(
                behindSubstitute(icicleSpear(FIVE_HITS), FRAGILE_SUBSTITUTE_HP),
                TWO_USES,
                { min: 95, max: 123 },
            )
        })

        it("みがわりが受ける発は、どれも上がっていないぼうぎょで計算されること", () => {
            // 1 発 16〜21 なので、5 発の最小の合計 80 でちょうど壊れ、2 回目の使用は 5 発とも本体が受ける
            const lowestTotal = 80
            const lowestSecondUse = 51
            const secondUseWithoutFirstHit = 44
            const guaranteedFrom = (substituteHp: number, hp: number) =>
                isKnockOutGuaranteedWithin(
                    calculateKnockOutDamage(
                        behindSubstitute(icicleSpear(FIVE_HITS), substituteHp),
                    ),
                    hp,
                    TWO_USES,
                )
            expect(guaranteedFrom(lowestTotal, lowestSecondUse)).toBe(true)
            expect(guaranteedFrom(lowestTotal + 1, lowestSecondUse)).toBe(false)
            expect(
                guaranteedFrom(lowestTotal + 1, secondUseWithoutFirstHit),
            ).toBe(true)
        })

        it("みがわりが壊れない使用では、次の使用でも上がっていないぼうぎょでみがわりが受けること", () => {
            // 1 発の最大は 21 で、2 回の使用の最大は 210。1 残ったみがわりは 3 回目の 1 発目で壊れ、本体は最大 57 を受ける
            const substituteHp = 211
            const highestThirdUse = 57
            const LOWEST_HP = 1
            const damage = calculateKnockOutDamage(
                behindSubstitute(icicleSpear(FIVE_HITS), substituteHp),
            )
            expect(isKnockOutPossibleWithin(damage, LOWEST_HP, TWO_USES)).toBe(
                false,
            )
            expect(
                isKnockOutPossibleWithin(damage, highestThirdUse, THREE_USES),
            ).toBe(true)
            expect(
                isKnockOutPossibleWithin(
                    damage,
                    highestThirdUse + 1,
                    THREE_USES,
                ),
            ).toBe(false)
        })

        it.each([
            {
                name: "バンバドロ",
                pokemonId: "Mudsdale",
                guaranteedHits: 3,
                possibleHits: 2,
                probability: 0.9926450056955218,
            },
            {
                name: "ブリジュラス",
                pokemonId: "Archaludon",
                guaranteedHits: 5,
                possibleHits: 4,
                probability: 0.6632235303306298,
            },
        ] as const)("張った直後のみがわりがある$nameへのつららばり5発は、壊れる発ごとに本体が受けた発を数えた確率になること", ({
            pokemonId,
            guaranteedHits,
            possibleHits,
            probability,
        }) => {
            // 確率は、みがわりの残り HP・本体の残り HP・本体が受けた発の数を状態に持つ別の計算で、ダメージ計算式から求めた
            const PROBABILITY_DIGITS = 12
            const defender = pokemon({
                pokemonId,
                sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
                natureId: "Hardy",
                abilityId: "Stamina",
            }) as PokemonReal
            const knockOut = calculateKnockOut(
                calculateKnockOutDamage(
                    behindSubstitute(
                        icicleSpear(FIVE_HITS),
                        undefined,
                        defender,
                    ),
                ),
                defender.realStats.h,
            )
            expect(knockOut.guaranteedHits).toBe(guaranteedHits)
            expect(knockOut.possibleHits).toBe(possibleHits)
            expect(knockOut.possibleHitsProbability).toBeCloseTo(
                probability,
                PROBABILITY_DIGITS,
            )
        })

        it("おやこあいの1発目で壊れたら、2発目は上がっていないぼうぎょで本体が受けること", () => {
            // こうげき 177、ぼうぎょ 182 の基礎ダメージ 36 の 1/4 は 9。1 段階上がったぼうぎょなら 6 で 5〜6 になる
            expectReceived(
                behindSubstitute(
                    { moveId: "Dragon-Claw", attacker: asMegaKangaskhan() },
                    FRAGILE_SUBSTITUTE_HP,
                ),
                ONE_USE,
                { min: 7, max: 9 },
            )
        })

        it("発ごとに威力が変わる技でも、本体が受けた発の数だけ上がったぼうぎょで計算されること", () => {
            // 本体は威力 40 をぼうぎょ 182、威力 60 を 273 で受け、基礎ダメージはどちらも 21 で 25〜31
            expectReceived(
                behindSubstitute(
                    { moveId: "Triple-Axel", attacker: asMamoswine() },
                    FRAGILE_SUBSTITUTE_HP,
                ),
                ONE_USE,
                { min: 50, max: 62 },
            )
        })

        it("本体が受けた発で+6に達したあとは上がらないこと", () => {
            // 本体は +4 の 7〜9、+5 と +6 の 6〜7 で受ける
            const FOUR_HITS = 4
            expectReceived(
                behindSubstitute(
                    icicleSpear(FOUR_HITS),
                    FRAGILE_SUBSTITUTE_HP,
                    stamina(4),
                ),
                ONE_USE,
                { min: 19, max: 23 },
            )
        })

        it("急所の発では、本体が受けた発で上がったぼうぎょを無視し、0に戻るまでの変化は残すこと", () => {
            const critical = { ...icicleSpear(THREE_HITS), isCritical: true }
            // 本体はどちらの発も 25〜31 で受ける
            expectReceived(
                behindSubstitute(critical, FRAGILE_SUBSTITUTE_HP),
                ONE_USE,
                { min: 50, max: 62 },
            )
            // 本体は -2 の 49〜58、-1 の 37〜45 で受ける
            expectReceived(
                behindSubstitute(critical, FRAGILE_SUBSTITUTE_HP, stamina(-2)),
                ONE_USE,
                { min: 86, max: 103 },
            )
        })

        it("急所を混ぜる確定数でも、みがわりが受けた発を数えないこと", () => {
            // 本体が受ける 1 発は、急所でなければ 16〜21、急所なら 25〜31
            const TWO_HITS = 2
            const LOWEST_DAMAGE = 16
            const LOWEST_CRITICAL_DAMAGE = 25
            const CRITICAL_PROBABILITY = 1 / 24
            const damage = calculateKnockOutDamage({
                ...behindSubstitute(
                    icicleSpear(TWO_HITS),
                    FRAGILE_SUBSTITUTE_HP,
                ),
                isCriticalByChance: true,
            })
            expect(
                isKnockOutGuaranteedWithin(damage, LOWEST_DAMAGE, ONE_USE),
            ).toBe(true)
            expect(
                calculateKnockOutProbability(
                    damage,
                    LOWEST_CRITICAL_DAMAGE,
                    ONE_USE,
                ),
            ).toBeCloseTo(CRITICAL_PROBABILITY)
        })

        it("交代で出てきた相手へのはりこみは1回目の使用だけに掛かり、どちらの使用でもみがわりが受けた発を数えないこと", () => {
            const input = {
                ...behindSubstitute(
                    icicleSpear(THREE_HITS, "Stakeout"),
                    FRAGILE_SUBSTITUTE_HP,
                ),
                isDefenderSwitchedIn: true,
            }
            // 1 回目はこうげきが 2 倍で、本体は 33〜39 と 22〜27 を受ける
            expectReceived(input, ONE_USE, { min: 55, max: 66 })
            // 2 回目は 16〜21、12〜15、9〜12 を受ける
            expectReceived(input, TWO_USES, { min: 92, max: 114 })
        })

        it("半減きのみは本体が最初に受ける発に掛かり、その発もじきゅうりょくの上昇に数えること", () => {
            // 本体が受けるのは、効果抜群の 38〜48 を半減した 19〜24、1 段階上がった 26〜32
            const defender = pokemon({
                pokemonId: "Mudsdale",
                sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
                natureId: "Hardy",
                abilityId: "Stamina",
                itemId: "Yache-Berry",
            }) as PokemonReal
            expectReceived(
                behindSubstitute(
                    icicleSpear(THREE_HITS),
                    FRAGILE_SUBSTITUTE_HP,
                    defender,
                ),
                ONE_USE,
                { min: 45, max: 56 },
            )
        })

        it("くだけるよろいは、みがわりが受けた発でもぼうぎょが下がること", () => {
            // こうげき 205、ぼうぎょ 147 が 98 に下がり、基礎ダメージ 38 で 32〜38。下がらなければ 22〜26
            const defender = pokemon({
                pokemonId: "Garbodor",
                sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
                natureId: "Impish",
                abilityId: "Weak-Armor",
            }) as PokemonReal
            expectReceived(
                behindSubstitute(
                    { moveId: "Dual-Wingbeat", attacker: asMetagross() },
                    FRAGILE_SUBSTITUTE_HP,
                    defender,
                ),
                ONE_USE,
                { min: 32, max: 38 },
            )
        })

        it.each<[string, CalculateDamageInput]>([
            [
                "みがわりが無い",
                { ...icicleSpear(FIVE_HITS), defender: stamina() },
            ],
            [
                "すりぬけがみがわりを無視する",
                behindSubstitute(icicleSpear(FIVE_HITS, "Infiltrator")),
            ],
            [
                "1発だけ当たる",
                behindSubstitute({
                    moveId: "Earthquake",
                    attacker: asMamoswine(),
                }),
            ],
            [
                "攻撃側がてんねんである",
                behindSubstitute(icicleSpear(FIVE_HITS, "Unaware")),
            ],
        ])("%sなら、みがわりが受けた発の数で変わる分布を渡さないこと", (_name, input) => {
            expect(calculateKnockOutDamage(input)).not.toHaveProperty(
                "usesBySubstituteHits",
            )
        })
    })

    it.each([
        { name: "みがわりが無い", defenderState: {} },
        { name: "みがわりのある", defenderState: { substitute: true } },
    ])("サイコフィールドで防がれるおやこあいの先制技は、$name相手のぼうぎょを上げず、どの発も0になること", ({
        defenderState,
    }) => {
        const damage = calculateKnockOutDamage({
            moveId: "Sucker-Punch",
            attacker: asMegaKangaskhan(),
            defender: stamina(),
            defenderState,
            terrainId: "Psychic-Terrain",
        })
        const noDamageHit = toDamageDistribution([NO_DAMAGE_ROLLS])
        expect(damage.hits).toStrictEqual([noDamageHit, noDamageHit])
        expect(damage).not.toHaveProperty("usesBySubstituteHits")
    })

    it("最終防御は、発ごとに上がるときも1発目の値を返すこと", () => {
        expect(
            calculateDamageFactors({
                ...icicleSpear(FIVE_HITS),
                defender: stamina(),
            })?.formula?.defense,
        ).toBe(182)
    })
})

describe("とびだすハバネロ", () => {
    // 能力ポイント H32・がんばりやのメガスコヴィランは HP 172・ぼうぎょ 105
    const SCOVILLAIN_MAX_HP = 172
    const ONE_HIT = 1
    const TWO_HITS = 2
    const THREE_HITS = 3
    const AS = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }
    const HA = { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }
    const adamant = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
        sp: StatsValues,
        itemId?: ItemId,
    ) =>
        pokemon({
            pokemonId,
            sp,
            natureId: "Adamant",
            abilityId,
            ...(itemId !== undefined && { itemId }),
        }) as PokemonReal
    const scovillain = (abilityId: AbilityId) =>
        pokemon({
            pokemonId: "Mega-Scovillain",
            sp: { h: 32, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    const spicySpray = scovillain("Spicy-Spray")
    // ダメージに関わる効果を持たないとくせい。やけどにしない計算の比較相手にする
    const stench = scovillain("Stench")

    type AttackInput = Omit<CalculateDamageInput, "defender">

    const dualWingbeat = (abilityId: AbilityId = "Pressure", itemId?: ItemId) =>
        ({
            moveId: "Dual-Wingbeat",
            attacker: adamant("Aerodactyl", abilityId, AS, itemId),
        }) as const
    const rockBlast = (abilityId: AbilityId = "Sand-Stream", itemId?: ItemId) =>
        ({
            moveId: "Rock-Blast",
            attacker: adamant("Tyranitar", abilityId, HA, itemId),
            hits: THREE_HITS,
        }) as const
    const scaleShot = {
        moveId: "Scale-Shot",
        attacker: adamant("Garchomp", "Rough-Skin", AS),
        hits: THREE_HITS,
    } as const
    const megaKangaskhan = adamant("Mega-Kangaskhan", "Parental-Bond", AS)
    const bulletSeed = {
        moveId: "Bullet-Seed",
        attacker: adamant("Leafeon", "Leaf-Guard", HA),
        hits: THREE_HITS,
    } as const

    const rollsOn = (input: AttackInput, defender = spicySpray) =>
        calculateDamage({ ...input, defender })
    const rangeOf = (rolls: readonly number[]) => ({
        min: Math.min(...rolls),
        max: Math.max(...rolls),
    })
    const rangeOn = (input: AttackInput, defender?: PokemonReal) =>
        rangeOf(rollsOn(input, defender))
    const hitRangesOn = (input: AttackInput) =>
        calculateKnockOutDamage({ ...input, defender: spicySpray }).hits.map(
            ({ outcomes }) => rangeOf(outcomes.map(({ damage }) => damage)),
        )
    const expectSameAsStench = (input: AttackInput) =>
        expect(rollsOn(input)).toStrictEqual(rollsOn(input, stench))

    it.each<[string, AttackInput, { min: number; max: number }]>([
        ["ダブルウイング", dualWingbeat(), { min: 111, max: 135 }],
        ["接触しないロックブラスト3発", rockBlast(), { min: 112, max: 136 }],
        ["接触しないスケイルショット3発", scaleShot, { min: 53, max: 65 }],
        [
            "おやこあいのすてみタックル",
            { moveId: "Double-Edge", attacker: megaKangaskhan },
            { min: 141, max: 166 },
        ],
        [
            // 21〜25、10〜12、10〜12 の和
            "ふくろだたき",
            {
                moveId: "Beat-Up",
                attacker: rockBlast().attacker,
                party: ["Tyranitar", "Garchomp", "Dragonite"],
            },
            { min: 41, max: 49 },
        ],
    ])("%sは、2発目からやけどで半減すること", (_name, input, expected) => {
        expect(rangeOn(input)).toStrictEqual(expected)
    })

    it("攻撃側がかたやぶりでも、2発目からやけどで半減すること", () => {
        expect(rangeOn(rockBlast("Mold-Breaker"))).toStrictEqual({
            min: 112,
            max: 136,
        })
    })

    it("ほのおタイプの攻撃側はやけどにならないこと", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: adamant("Talonflame", "Flame-Body", AS),
        } as const
        expect(rangeOn(input)).toStrictEqual({ min: 132, max: 156 })
        expectSameAsStench(input)
    })

    it.each<StatusCondition>([
        "paralysis",
        "poison",
        "badly-poisoned",
        "sleep",
        "freeze",
    ])("すでに%sの攻撃側はやけどにならないこと", (status) => {
        const { moveId, attacker } = dualWingbeat()
        const input = { moveId, attacker: { ...attacker, status } }
        expect(rangeOn(input)).toStrictEqual({ min: 148, max: 180 })
        expectSameAsStench(input)
    })

    it("はじめからやけどの攻撃側は、どの発も1回だけ半減すること", () => {
        const { moveId, attacker } = dualWingbeat()
        const input = {
            moveId,
            attacker: { ...attacker, status: "burn" },
        } as const
        expect(rangeOn(input)).toStrictEqual({ min: 74, max: 90 })
        expectSameAsStench(input)
    })

    describe("やけどで変わる攻撃側", () => {
        const gutsRockBlast = {
            moveId: "Rock-Blast",
            attacker: adamant("Machamp", "Guts", HA),
            hits: THREE_HITS,
        } as const

        it("こんじょうの攻撃側は、2発目から半減せずこうげきが1.5倍になること", () => {
            expect(hitRangesOn(gutsRockBlast)).toStrictEqual([
                { min: 36, max: 44 },
                { min: 56, max: 66 },
                { min: 56, max: 66 },
            ])
            expect(rangeOn(gutsRockBlast)).toStrictEqual({ min: 148, max: 176 })
        })

        it("こんじょうの攻撃側の最終攻撃は、1発目の値を返すこと", () => {
            const attackOn = (defender: PokemonReal) =>
                calculateDamageFactors({ ...gutsRockBlast, defender })?.formula
                    ?.attack
            expect(attackOn(spicySpray)).toBe(attackOn(stench))
        })

        it("おやこあいのからげんきは、2発目の威力が2倍になり半減もしないこと", () => {
            const input = {
                moveId: "Facade",
                attacker: megaKangaskhan,
            } as const
            expect(hitRangesOn(input)).toStrictEqual([
                { min: 73, max: 87 },
                { min: 36, max: 43 },
            ])
            expect(rangeOn(input)).toStrictEqual({ min: 109, max: 130 })
        })
    })

    it("おやこあいのアクロバットは、1発目のやけどをラムのみで治すと2発目の威力が2倍になること", () => {
        const ACROBATICS_POWER = 55
        const NO_ITEM_POWER_RATIO = 2
        const factors = calculateDamageFactors({
            moveId: "Acrobatics",
            attacker: adamant(
                "Mega-Kangaskhan",
                "Parental-Bond",
                AS,
                "Lum-Berry",
            ),
            defender: spicySpray,
        })
        expect(factors?.formula?.hits.map(({ power }) => power)).toStrictEqual([
            ACROBATICS_POWER,
            ACROBATICS_POWER * NO_ITEM_POWER_RATIO,
        ])
    })

    it.each<[MoveId, number]>([
        ["Water-Shuriken", THREE_HITS],
        ["Twin-Beam", TWO_HITS],
    ])("特殊の連続技%sは半減しないこと", (moveId, hits) => {
        expectSameAsStench({ moveId, attacker: myEspathra(), hits })
    })

    describe("やけどを防ぐ条件", () => {
        const UNCHANGED_WINGBEAT = { min: 148, max: 180 }
        const BURNED_WINGBEAT = { min: 111, max: 135 }

        it.each<AbilityId>([
            "Water-Veil",
            "Water-Bubble",
            "Thermal-Exchange",
            "Purifying-Salt",
        ])("%sの攻撃側はやけどにならないこと", (abilityId) => {
            const input = dualWingbeat(abilityId)
            expect(rangeOn(input)).toStrictEqual(UNCHANGED_WINGBEAT)
            expectSameAsStench(input)
        })

        it("リーフガードの攻撃側は、にほんばれのあいだやけどにならないこと", () => {
            const input = { ...bulletSeed, weatherId: "Sunny" } as const
            expect(rangeOn(input)).toStrictEqual({ min: 18, max: 21 })
            expectSameAsStench(input)
        })

        it.each<[string, Partial<CalculateDamageInput>]>([
            ["天候が無い", {}],
            ["あめの", { weatherId: "Rain" }],
            [
                "にほんばれの効果がノーてんきで消えている",
                { weatherId: "Sunny", isWeatherNegated: true },
            ],
        ])("%sときは、リーフガードの攻撃側もやけどになること", (_name, field) => {
            expect(rangeOn({ ...bulletSeed, ...field })).toStrictEqual({
                min: 12,
                max: 13,
            })
        })

        it("ミストフィールドで接地している攻撃側はやけどにならないこと", () => {
            const input = {
                ...rockBlast(),
                terrainId: "Misty-Terrain",
            } as const
            expect(rangeOn(input)).toStrictEqual({ min: 168, max: 204 })
            expectSameAsStench(input)
        })

        it("ミストフィールドでも、接地していない攻撃側はやけどになること", () => {
            expect(
                rangeOn({ ...dualWingbeat(), terrainId: "Misty-Terrain" }),
            ).toStrictEqual(BURNED_WINGBEAT)
        })

        it("ミストフィールドとじゅうりょくが重なると、ひこうタイプの攻撃側もやけどにならないこと", () => {
            expect(
                rangeOn({
                    ...dualWingbeat(),
                    terrainId: "Misty-Terrain",
                    isGravity: true,
                }),
            ).toStrictEqual(UNCHANGED_WINGBEAT)
        })

        it("ほかのフィールドでは、接地している攻撃側もやけどになること", () => {
            expect(
                rangeOn({ ...rockBlast(), terrainId: "Grassy-Terrain" }),
            ).toStrictEqual({ min: 112, max: 136 })
        })

        it.each<ItemId>([
            "Lum-Berry",
            "Rawst-Berry",
        ])("%sは1回目のやけどだけを治し、3発目から半減すること", (itemId) => {
            expect(rangeOn(dualWingbeat("Pressure", itemId))).toStrictEqual(
                UNCHANGED_WINGBEAT,
            )
            // 56〜68 が 2 発と 28〜34 が 1 発
            expect(rangeOn(rockBlast("Sand-Stream", itemId))).toStrictEqual({
                min: 140,
                max: 170,
            })
        })

        it("ぶきようの攻撃側はラムのみでやけどが治らないこと", () => {
            expect(rangeOn(rockBlast("Klutz", "Lum-Berry"))).toStrictEqual({
                min: 112,
                max: 136,
            })
        })
    })

    it.each<[string, AttackInput]>([
        ["じしん", { moveId: "Earthquake", attacker: asMetagross() }],
        [
            "1回だけのネズミざん",
            {
                moveId: "Population-Bomb",
                attacker: asMetagross(),
                hits: ONE_HIT,
            },
        ],
    ])("1発だけ当たる%sの乱数は変わらないこと", (_name, input) => {
        expectSameAsStench(input)
    })

    it("確定数は、使用ごとに1発目をやけどの無い状態から数え直すこと", () => {
        const GUARANTEED_USES = 4
        const POSSIBLE_USES = 3
        const POSSIBLE_USES_PROBABILITY = 0.905
        const PROBABILITY_DIGITS = 3
        const { guaranteedHits, possibleHits, possibleHitsProbability } =
            calculateKnockOut(
                calculateKnockOutDamage({ ...scaleShot, defender: spicySpray }),
                SCOVILLAIN_MAX_HP,
            )
        expect(guaranteedHits).toBe(GUARANTEED_USES)
        expect(possibleHits).toBe(POSSIBLE_USES)
        expect(possibleHitsProbability).toBeCloseTo(
            POSSIBLE_USES_PROBABILITY,
            PROBABILITY_DIGITS,
        )
    })

    describe("みがわり", () => {
        const ONE_USE = 1
        // 1 発目で必ず壊れるみがわりの残り HP
        const FRAGILE_SUBSTITUTE_HP = 1
        const behindSubstitute = (
            input: AttackInput,
        ): CalculateDamageInput => ({
            ...input,
            defender: spicySpray,
            defenderState: {
                substitute: true,
                substituteHp: FRAGILE_SUBSTITUTE_HP,
            },
        })

        it.each<[string, AttackInput, { min: number; max: number }]>([
            [
                "ダブルウイングの2発目は半減しない",
                dualWingbeat(),
                { min: 74, max: 90 },
            ],
            [
                // 56〜68 と 28〜34 の和
                "ロックブラスト3発は3発目だけ半減する",
                rockBlast(),
                { min: 84, max: 102 },
            ],
            [
                // きのみは本体が受けた 2 発目のあとに無くなり、本体が受けるのは 56〜68 が 2 発
                "ラムのみを持つロックブラスト3発は半減しない",
                rockBlast("Sand-Stream", "Lum-Berry"),
                { min: 112, max: 136 },
            ],
        ])("1発目をみがわりが受けると、%sこと", (_name, attack, {
            min,
            max,
        }) => {
            const damage = calculateKnockOutDamage(behindSubstitute(attack))
            expect(isKnockOutGuaranteedWithin(damage, min, ONE_USE)).toBe(true)
            expect(isKnockOutGuaranteedWithin(damage, min + 1, ONE_USE)).toBe(
                false,
            )
            expect(isKnockOutPossibleWithin(damage, max, ONE_USE)).toBe(true)
            expect(isKnockOutPossibleWithin(damage, max + 1, ONE_USE)).toBe(
                false,
            )
        })

        it.each<[string, AttackInput]>([
            ["すりぬけがみがわりを無視する", dualWingbeat("Infiltrator")],
            [
                "1発だけ当たる",
                { moveId: "Earthquake", attacker: asMetagross() },
            ],
            [
                "特殊の連続技である",
                {
                    moveId: "Water-Shuriken",
                    attacker: myEspathra(),
                    hits: THREE_HITS,
                },
            ],
        ])("%sなら、みがわりが受けた発の数で変わる分布を渡さないこと", (_name, attack) => {
            expect(
                calculateKnockOutDamage(behindSubstitute(attack)),
            ).not.toHaveProperty("usesBySubstituteHits")
        })
    })
})

describe("ミイラ・さまようたましい", () => {
    // 能力ポイント無振り・がんばりやのデスカーンとデスバーンは、どちらも HP 133・ぼうぎょ 165
    const THREE_HITS = 3
    const FIVE_HITS = 5
    const AS = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }
    const HA = { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }
    const adamant = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
        sp: StatsValues,
        itemId?: ItemId,
    ) =>
        pokemon({
            pokemonId,
            sp,
            natureId: "Adamant",
            abilityId,
            ...(itemId !== undefined && { itemId }),
        }) as PokemonReal
    const cofagrigus = unboostedPokemon("Cofagrigus", "Mummy")
    const runerigus = unboostedPokemon("Runerigus", "Wandering-Spirit")
    const holders = [
        { name: "ミイラ", defender: cofagrigus },
        { name: "さまようたましい", defender: runerigus },
    ] as const

    type AttackInput = Omit<CalculateDamageInput, "defender">

    const technicianWingbeat = {
        moveId: "Dual-Wingbeat",
        attacker: adamant("Scizor", "Technician", HA),
    } as const

    const rangeOf = (rolls: readonly number[]) => ({
        min: Math.min(...rolls),
        max: Math.max(...rolls),
    })
    const rangeOn = (input: AttackInput, defender: BattlePokemon) =>
        rangeOf(calculateDamage({ ...input, defender }))
    const hitRangesOn = (input: AttackInput, defender: BattlePokemon) =>
        calculateKnockOutDamage({ ...input, defender }).hits.map(
            ({ outcomes }) => rangeOf(outcomes.map(({ damage }) => damage)),
        )
    // ダメージに関わる効果を持たないとくせいに替え、攻撃側のとくせいを変えない計算の比較相手にする
    const expectSameAsStench = (input: AttackInput, defender: PokemonReal) =>
        expect(calculateDamage({ ...input, defender })).toStrictEqual(
            calculateDamage({
                ...input,
                defender: { ...defender, abilityId: "Stench" },
            }),
        )

    describe.each(holders)("$nameの相手", ({ defender }) => {
        it("テクニシャンのダブルウイングは、2発目の威力が上がらないこと", () => {
            expect(hitRangesOn(technicianWingbeat, defender)).toStrictEqual([
                { min: 28, max: 34 },
                { min: 19, max: 23 },
            ])
            expect(rangeOn(technicianWingbeat, defender)).toStrictEqual({
                min: 47,
                max: 57,
            })
        })

        it("計算に使った値の威力補正は、発ごとのとくせいのものになること", () => {
            const TECHNICIAN_MODIFIER = 1.5
            const NO_MODIFIER = 1
            const factors = calculateDamageFactors({
                ...technicianWingbeat,
                defender,
            })
            expect(
                factors?.formula?.hits.map(
                    ({ powerModifier }) => powerModifier,
                ),
            ).toStrictEqual([TECHNICIAN_MODIFIER, NO_MODIFIER])
        })

        it("接触しない連続技では、攻撃側のとくせいが変わらないこと", () => {
            expectSameAsStench(
                {
                    moveId: "Bullet-Seed",
                    attacker: adamant("Maushold", "Technician", HA),
                    hits: THREE_HITS,
                },
                defender,
            )
        })

        it("えんかくの攻撃側は接触しないので、とくせいが変わらないこと", () => {
            expectSameAsStench(
                {
                    moveId: "Dual-Wingbeat",
                    attacker: adamant("Decidueye", "Long-Reach", AS),
                },
                defender,
            )
        })

        it("とくせいの無い攻撃側でも、例外にならず乱数が変わらないこと", () => {
            expectSameAsStench(
                {
                    moveId: "Dual-Wingbeat",
                    attacker: adamant("Scizor", NO_ABILITY_ID, HA),
                },
                defender,
            )
        })

        it("1発だけ当たる接触技の乱数は変わらないこと", () => {
            expectSameAsStench(
                {
                    moveId: "Bullet-Punch",
                    attacker: technicianWingbeat.attacker,
                },
                defender,
            )
        })

        it("すりぬけが途中で無くなっても、2発目に壁が掛からないこと", () => {
            expectSameAsStench(
                {
                    moveId: "Dual-Wingbeat",
                    attacker: adamant("Scizor", "Infiltrator", HA),
                    screens: { isReflect: true },
                },
                defender,
            )
        })

        it("かたやぶりが途中で無くなっても、2発目にフレンドガードが掛からないこと", () => {
            const UNGUARDED_HIT = { min: 22, max: 27 }
            const input = {
                moveId: "Dual-Wingbeat",
                attacker: adamant("Hawlucha", "Mold-Breaker", HA),
                isFriendGuarded: true,
            } as const
            expect(hitRangesOn(input, defender)).toStrictEqual([
                UNGUARDED_HIT,
                UNGUARDED_HIT,
            ])
            expectSameAsStench(input, defender)
        })

        it("かたやぶりでない攻撃側には、とくせいが変わったあともフレンドガードが掛かること", () => {
            const GUARDED_HIT = { min: 16, max: 20 }
            const input = {
                moveId: "Dual-Wingbeat",
                attacker: adamant("Hawlucha", "Limber", HA),
                isFriendGuarded: true,
            } as const
            expect(hitRangesOn(input, defender)).toStrictEqual([
                GUARDED_HIT,
                GUARDED_HIT,
            ])
        })
    })

    it("テクニシャンのタネマシンガン3発は、デスカーンに36〜45のままであること", () => {
        expect(
            rangeOn(
                {
                    moveId: "Bullet-Seed",
                    attacker: adamant("Maushold", "Technician", HA),
                    hits: THREE_HITS,
                },
                cofagrigus,
            ),
        ).toStrictEqual({ min: 36, max: 45 })
    })

    it("おやこあいは、とくせいが変わっても2発目が1/4のダメージで当たること", () => {
        const PARENTAL_BOND_HIT_COUNT = 2
        const input = {
            moveId: "Crunch",
            attacker: adamant("Mega-Kangaskhan", "Parental-Bond", AS),
        } as const
        expect(hitRangesOn(input, cofagrigus)).toHaveLength(
            PARENTAL_BOND_HIT_COUNT,
        )
        expect(rangeOn(input, cofagrigus)).toStrictEqual({ min: 90, max: 108 })
        expectSameAsStench(input, cofagrigus)
    })

    it("スカイスキンの2発目は、タイプがひこうのまま威力の補正だけが無くなること", () => {
        const input = {
            moveId: "Double-Hit",
            attacker: adamant("Mega-Pinsir", "Aerilate", AS),
        } as const
        expect(rangeOn(input, cofagrigus)).toStrictEqual({ min: 61, max: 74 })
        const [, secondHit] = hitRangesOn(input, cofagrigus)
        expect(secondHit?.min).toBeGreaterThan(NO_DAMAGE)
    })

    it("きもったまのダブルアタックは、2発目もゴーストタイプに当たること", () => {
        const input = {
            moveId: "Double-Hit",
            attacker: adamant("Kangaskhan", "Scrappy", AS),
        } as const
        const [, secondHit] = hitRangesOn(input, cofagrigus)
        expect(secondHit?.min).toBeGreaterThan(NO_DAMAGE)
        expectSameAsStench(input, cofagrigus)
    })

    it("やけどのこんじょうは、2発目からこうげきが上がらず半減すること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: {
                ...adamant("Squawkabilly-Green-Plumage", "Guts", AS),
                status: "burn",
            },
        } as const
        expect(rangeOn(input, cofagrigus)).toStrictEqual({ min: 45, max: 54 })
    })

    it("スナイパーの急所は、2発目からダメージの補正が無くなること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: adamant("Beedrill", "Sniper", AS),
            isCritical: true,
        } as const
        expect(rangeOn(input, cofagrigus)).toStrictEqual({ min: 55, max: 67 })
    })

    it("ぶきようの攻撃側は、2発目からもちものの補正が掛かること", () => {
        const input = {
            moveId: "Triple-Axel",
            attacker: adamant("Lopunny", "Klutz", AS, "Choice-Band"),
        } as const
        expect(rangeOn(input, runerigus)).toStrictEqual({ min: 112, max: 136 })
    })

    it("さまようたましいの相手は、2発目を攻撃側の元のとくせいで受けること", () => {
        const input = {
            moveId: "Dual-Wingbeat",
            attacker: {
                ...adamant("Clefable", "Unaware", AS),
                ranks: { a: 2 },
            },
        } as const
        // 2 発目は、てんねんになった相手がこうげきのランクを無視する
        expect(rangeOn(input, runerigus)).toStrictEqual({ min: 38, max: 46 })
        // ミイラは相手のとくせいが変わらないので、2 発目もこうげきのランクが残る
        expectSameAsStench(input, cofagrigus)
    })

    it("さまようたましいで移ったじきゅうりょくは、次に受けた発からぼうぎょを上げること", () => {
        const input = {
            moveId: "Tail-Slap",
            attacker: adamant("Archaludon", "Stamina", AS),
            hits: THREE_HITS,
        } as const
        // ノーマル技がゴーストタイプに当たらないので、相手のタイプを差し替える
        const defender = { ...runerigus, types: ["Ground"] } as const
        const [firstRange, secondRange, thirdRange] = hitRangesOn(
            input,
            defender,
        )
        const [raisedRange] = hitRangesOn(input, {
            ...defender,
            abilityId: "Stench",
            ranks: { b: 1 },
        })
        expect(secondRange).toStrictEqual(firstRange)
        expect(thirdRange).toStrictEqual(raisedRange)
        expect(thirdRange).not.toStrictEqual(firstRange)
    })

    describe("みがわり", () => {
        const ONE_USE = 1
        // 1 発目で必ず壊れるみがわりの残り HP
        const FRAGILE_SUBSTITUTE_HP = 1
        const behindSubstitute = (
            input: AttackInput,
            defender: PokemonReal,
        ): CalculateDamageInput => ({
            ...input,
            defender,
            defenderState: {
                substitute: true,
                substituteHp: FRAGILE_SUBSTITUTE_HP,
            },
        })

        it.each(
            holders,
        )("1発目をみがわりが受けると$nameは発動せず、本体は2発目をテクニシャンの威力で受けること", ({
            defender,
        }) => {
            const min = 28
            const max = 34
            const damage = calculateKnockOutDamage(
                behindSubstitute(technicianWingbeat, defender),
            )
            expect(isKnockOutGuaranteedWithin(damage, min, ONE_USE)).toBe(true)
            expect(isKnockOutGuaranteedWithin(damage, min + 1, ONE_USE)).toBe(
                false,
            )
            expect(isKnockOutPossibleWithin(damage, max, ONE_USE)).toBe(true)
            expect(isKnockOutPossibleWithin(damage, max + 1, ONE_USE)).toBe(
                false,
            )
        })

        it("接触しない連続技なら、みがわりが受けた発の数で変わる分布を渡さないこと", () => {
            expect(
                calculateKnockOutDamage(
                    behindSubstitute(
                        {
                            moveId: "Bullet-Seed",
                            attacker: technicianWingbeat.attacker,
                            hits: FIVE_HITS,
                        },
                        cofagrigus,
                    ),
                ),
            ).not.toHaveProperty("usesBySubstituteHits")
        })
    })
})

describe("連続技とおやこあいの途中で変わる状態", () => {
    // 期待値はどれもダメージ計算式から求めた
    const ONE_HIT = 1
    const THREE_HITS = 3
    const AS = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }
    const CS = { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 }

    type DamageRange = { readonly min: number; readonly max: number }
    type AttackCase = readonly [
        name: string,
        input: CalculateDamageInput,
        total: DamageRange,
        hits: readonly DamageRange[],
    ]

    const physicalAttacker = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
    ): BattlePokemon =>
        pokemon({
            pokemonId,
            sp: AS,
            natureId: "Adamant",
            abilityId,
        }) as PokemonReal
    const specialAttacker = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
    ): BattlePokemon =>
        pokemon({
            pokemonId,
            sp: CS,
            natureId: "Modest",
            abilityId,
        }) as PokemonReal

    const rangeOf = (rolls: readonly number[]): DamageRange => ({
        min: Math.min(...rolls),
        max: Math.max(...rolls),
    })
    const rangeOn = (input: CalculateDamageInput) =>
        rangeOf(calculateDamage(input))
    const toRanges = (hits: readonly DamageDistribution[]) =>
        hits.map(({ outcomes }) =>
            rangeOf(outcomes.map(({ damage }) => damage)),
        )
    const hitRangesOn = (input: CalculateDamageInput) =>
        toRanges(calculateKnockOutDamage(input).hits)

    const FRAGILE_SUBSTITUTE_HP = 1
    /** 残り HP 1 のみがわりが 1 発目を受けたあとの、本体が受ける発の範囲 */
    const bodyHitRangesBehindSubstitute = (input: CalculateDamageInput) => {
        const [afterOneSubstituteHit] =
            calculateKnockOutDamage({
                ...input,
                defenderState: {
                    substitute: true,
                    substituteHp: FRAGILE_SUBSTITUTE_HP,
                },
            }).usesBySubstituteHits ?? []
        const [, ...bodyHits] = afterOneSubstituteHit?.hits ?? []
        return toRanges(bodyHits)
    }

    const waterShuriken: CalculateDamageInput = {
        moveId: "Water-Shuriken",
        attacker: specialAttacker("Greninja", "Torrent"),
        defender: unboostedPokemon("Sandaconda", "Sand-Spit"),
        weatherId: "Rain",
        hits: THREE_HITS,
    }
    const rockBlast: CalculateDamageInput = {
        moveId: "Rock-Blast",
        attacker: physicalAttacker("Excadrill", "Sand-Force"),
        defender: unboostedPokemon("Sandaconda", "Sand-Spit"),
        hits: THREE_HITS,
    }
    const bulletSeed: CalculateDamageInput = {
        moveId: "Bullet-Seed",
        attacker: physicalAttacker("Roserade", "Natural-Cure"),
        defender: unboostedPokemon("Arboliva", "Seed-Sower"),
        hits: THREE_HITS,
    }
    const earthquake: CalculateDamageInput = {
        moveId: "Earthquake",
        attacker: physicalAttacker("Mega-Kangaskhan", "Parental-Bond"),
        defender: unboostedPokemon("Arboliva", "Seed-Sower"),
    }

    describe("天候とフィールド", () => {
        it.each<AttackCase>([
            [
                "すなはきで、あめのみずしゅりけんは2発目からあめの1.5倍が無くなる",
                waterShuriken,
                { min: 114, max: 146 },
                [
                    { min: 50, max: 62 },
                    { min: 32, max: 42 },
                    { min: 32, max: 42 },
                ],
            ],
            [
                "すなはきで、すなのちからのロックブラストは2発目から1.3倍になる",
                rockBlast,
                { min: 25, max: 30 },
                [
                    { min: 7, max: 8 },
                    { min: 9, max: 11 },
                    { min: 9, max: 11 },
                ],
            ],
            [
                "こぼれダネで、タネマシンガンは2発目からグラスフィールドの1.3倍になる",
                bulletSeed,
                { min: 33, max: 39 },
                [
                    { min: 9, max: 11 },
                    { min: 12, max: 14 },
                    { min: 12, max: 14 },
                ],
            ],
            [
                "こぼれダネで、おやこあいのじしんは2発目がグラスフィールドで半減する",
                earthquake,
                { min: 37, max: 44 },
                [
                    { min: 33, max: 39 },
                    { min: 4, max: 5 },
                ],
            ],
            [
                "こぼれダネでグラスシードが発動し、2発目から上がったぼうぎょで受ける",
                {
                    ...bulletSeed,
                    defender: {
                        ...bulletSeed.defender,
                        itemId: "Grassy-Seed",
                    },
                },
                { min: 25, max: 29 },
                [
                    { min: 9, max: 11 },
                    { min: 8, max: 9 },
                    { min: 8, max: 9 },
                ],
            ],
        ])("%sこと", (_name, input, total, hits) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(hitRangesOn(input)).toStrictEqual(hits)
        })

        it("天候の効果が消えていれば、すなはきが発動しても乱数が変わらないこと", () => {
            expect(
                rangeOn({ ...rockBlast, isWeatherNegated: true }),
            ).toStrictEqual({ min: 21, max: 24 })
        })

        it.each<[string, CalculateDamageInput, readonly DamageRange[]]>([
            [
                "すなはき",
                waterShuriken,
                [
                    { min: 50, max: 62 },
                    { min: 32, max: 42 },
                ],
            ],
            [
                "こぼれダネ",
                bulletSeed,
                [
                    { min: 9, max: 11 },
                    { min: 12, max: 14 },
                ],
            ],
        ])("%sは、みがわりが受けた発では発動しないこと", (_name, input, bodyHits) => {
            expect(bodyHitRangesBehindSubstitute(input)).toStrictEqual(bodyHits)
        })
    })

    const gooeyGoodra = unboostedPokemon("Goodra", "Gooey")
    const dualWingbeat: CalculateDamageInput = {
        moveId: "Dual-Wingbeat",
        attacker: physicalAttacker("Farfetchd", "Defiant"),
        defender: gooeyGoodra,
    }

    describe("能力ランク", () => {
        const LOWEST_RANK = -6

        it.each<AttackCase>([
            [
                "ぬめぬめで素早さが下がるとまけんきが発動し、ダブルウイングの2発目が上がる",
                dualWingbeat,
                { min: 119, max: 142 },
                [
                    { min: 40, max: 48 },
                    { min: 79, max: 94 },
                ],
            ],
            [
                "まけんきは、ぬめぬめで素早さが下がるたびに発動する",
                {
                    moveId: "Triple-Axel",
                    attacker: physicalAttacker("Gallade", "Defiant"),
                    defender: gooeyGoodra,
                    hits: THREE_HITS,
                },
                { min: 456, max: 538 },
                [
                    { min: 34, max: 40 },
                    { min: 130, max: 154 },
                    { min: 292, max: 344 },
                ],
            ],
            [
                "まけんきでない攻撃側は、ぬめぬめで素早さが下がってもこうげきが上がらない",
                {
                    ...dualWingbeat,
                    attacker: physicalAttacker("Farfetchd", "Inner-Focus"),
                },
                { min: 80, max: 96 },
                [
                    { min: 40, max: 48 },
                    { min: 40, max: 48 },
                ],
            ],
            [
                "素早さが-6で下がらなければ、まけんきが発動しない",
                {
                    ...dualWingbeat,
                    attacker: {
                        ...dualWingbeat.attacker,
                        ranks: { s: LOWEST_RANK },
                    },
                },
                { min: 80, max: 96 },
                [
                    { min: 40, max: 48 },
                    { min: 40, max: 48 },
                ],
            ],
            [
                "さまようたましいで移ったいかくが、ダブルウイングの2発目を下げる",
                {
                    moveId: "Dual-Wingbeat",
                    attacker: physicalAttacker("Salamence", "Intimidate"),
                    defender: unboostedPokemon("Runerigus", "Wandering-Spirit"),
                },
                { min: 47, max: 58 },
                [
                    { min: 28, max: 34 },
                    { min: 19, max: 24 },
                ],
            ],
            [
                "さまようたましいで移ったいかくは、1回だけ発動する",
                {
                    moveId: "Triple-Axel",
                    attacker: physicalAttacker("Salamence", "Intimidate"),
                    defender: unboostedPokemon("Runerigus", "Wandering-Spirit"),
                    hits: THREE_HITS,
                },
                { min: 84, max: 102 },
                [
                    { min: 20, max: 24 },
                    { min: 26, max: 32 },
                    { min: 38, max: 46 },
                ],
            ],
        ])("%sこと", (_name, input, total, hits) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(hitRangesOn(input)).toStrictEqual(hits)
        })

        it("接触しないふくろだたきでは、ぬめぬめが発動せず、発の順番に合う参加者の威力を使うこと", () => {
            const PARTY_POWERS = [15, 18, 11]
            const input: CalculateDamageInput = {
                moveId: "Beat-Up",
                attacker: physicalAttacker("Falinks", "Defiant"),
                defender: gooeyGoodra,
                party: ["Falinks", "Garchomp", "Gardevoir"],
            }
            expect(rangeOn(input)).toStrictEqual({ min: 32, max: 40 })
            expect(
                calculateDamageFactors(input)?.formula?.hits.map(
                    ({ power }) => power,
                ),
            ).toStrictEqual(PARTY_POWERS)
        })

        it("ぬめぬめは、みがわりが受けた発では発動しないこと", () => {
            expect(bodyHitRangesBehindSubstitute(dualWingbeat)).toStrictEqual([
                { min: 40, max: 48 },
            ])
        })
    })

    const balloonHeatran: BattlePokemon = {
        ...unboostedPokemon("Heatran", "Flash-Fire"),
        itemId: "Air-Balloon",
    }
    const scaleShot: CalculateDamageInput = {
        moveId: "Scale-Shot",
        attacker: physicalAttacker("Garchomp", "Sand-Veil"),
        defender: balloonHeatran,
        terrainId: "Misty-Terrain",
        hits: THREE_HITS,
    }

    describe("ふうせん", () => {
        it.each<AttackCase>([
            [
                "割れると接地し、スケイルショットは2発目からミストフィールドで半減する",
                scaleShot,
                { min: 24, max: 28 },
                [
                    { min: 12, max: 14 },
                    { min: 6, max: 7 },
                    { min: 6, max: 7 },
                ],
            ],
            [
                "ぶきようの持ち主ははじめから接地しているので、どの発も半減する",
                {
                    ...scaleShot,
                    defender: { ...balloonHeatran, abilityId: "Klutz" },
                },
                { min: 18, max: 21 },
                [
                    { min: 6, max: 7 },
                    { min: 6, max: 7 },
                    { min: 6, max: 7 },
                ],
            ],
            [
                "割れて接地しても、サイコフィールドの先制の連続技は2発目からも当たる",
                {
                    moveId: "Water-Shuriken",
                    attacker: specialAttacker("Greninja", "Torrent"),
                    defender: balloonHeatran,
                    terrainId: "Psychic-Terrain",
                    hits: THREE_HITS,
                },
                { min: 72, max: 90 },
                [
                    { min: 24, max: 30 },
                    { min: 24, max: 30 },
                    { min: 24, max: 30 },
                ],
            ],
        ])("%sこと", (_name, input, total, hits) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(hitRangesOn(input)).toStrictEqual(hits)
        })

        it.each<[string, CalculateDamageInput]>([
            ["おやこあいのじしん", { ...earthquake, defender: balloonHeatran }],
            [
                "ボーンラッシュ3発",
                {
                    moveId: "Bone-Rush",
                    attacker: physicalAttacker("Lucario", "Inner-Focus"),
                    defender: balloonHeatran,
                    hits: THREE_HITS,
                },
            ],
        ])("%sは効果が無いままで、計算に使った値も接地していないときの補正のままであること", (_name, input) => {
            const NO_MODIFIER = 1
            const grassyInput: CalculateDamageInput = {
                ...input,
                terrainId: "Grassy-Terrain",
            }
            expect(calculateDamage(input)).toStrictEqual(NO_DAMAGE_ROLLS)
            const hits = calculateDamageFactors(grassyInput)?.formula?.hits
            expect(hits?.length).toBeGreaterThan(1)
            expect(
                hits?.every(
                    ({ powerModifier }) => powerModifier === NO_MODIFIER,
                ),
            ).toBe(true)
        })

        it("みがわりが受けた発でも割れるので、みがわりが受けた発の数で変わる分布を渡さないこと", () => {
            expect(
                calculateKnockOutDamage({
                    ...scaleShot,
                    defenderState: {
                        substitute: true,
                        substituteHp: FRAGILE_SUBSTITUTE_HP,
                    },
                }),
            ).not.toHaveProperty("usesBySubstituteHits")
        })
    })

    const reversal = (
        currentHp: number,
        defender: BattlePokemon,
    ): CalculateDamageInput => ({
        moveId: "Reversal",
        attacker: {
            ...physicalAttacker("Mega-Kangaskhan", "Parental-Bond"),
            currentHp,
        },
        defender,
    })
    const helmetCorviknight: BattlePokemon = {
        ...unboostedPokemon("Corviknight", "Pressure"),
        itemId: "Rocky-Helmet",
    }

    describe("攻撃側の残りHP", () => {
        const garchomp = unboostedPokemon("Garchomp", "Rough-Skin")
        const MIDDLE_POWER = 40
        const HIGH_POWER = 80
        const HIGHER_POWER = 100

        it.each<
            [
                name: string,
                input: CalculateDamageInput,
                total: DamageRange,
                powers: readonly number[],
            ]
        >([
            [
                "ゴツゴツメットで威力の段をまたぐと、2発目の威力が上がる",
                reversal(90, helmetCorviknight),
                { min: 35, max: 43 },
                [MIDDLE_POWER, HIGH_POWER],
            ],
            [
                "さめはだで減っても威力の段をまたがなければ、威力は変わらない",
                reversal(90, garchomp),
                { min: 32, max: 39 },
                [MIDDLE_POWER, MIDDLE_POWER],
            ],
            [
                "さめはだで威力の段をまたぐと、2発目の威力が上がる",
                reversal(70, garchomp),
                { min: 38, max: 46 },
                [MIDDLE_POWER, HIGH_POWER],
            ],
            [
                "さめはだとゴツゴツメットの両方で減った残りHPで、2発目の威力が決まる",
                reversal(110, { ...garchomp, itemId: "Rocky-Helmet" }),
                { min: 38, max: 46 },
                [MIDDLE_POWER, HIGH_POWER],
            ],
            [
                "反撃で倒れる残りHPでは、威力も当たる回数も変わらない",
                reversal(20, garchomp),
                { min: 80, max: 95 },
                [HIGHER_POWER, HIGHER_POWER],
            ],
        ])("きしかいせいは、%sこと", (_name, input, total, powers) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(
                calculateDamageFactors(input)?.formula?.hits.map(
                    ({ power }) => power,
                ),
            ).toStrictEqual(powers)
        })

        it("ゴツゴツメットの相手へのきしかいせいは、1発目が24〜29、2発目が11〜14になること", () => {
            expect(hitRangesOn(reversal(90, helmetCorviknight))).toStrictEqual([
                { min: 24, max: 29 },
                { min: 11, max: 14 },
            ])
        })

        it("ゴツゴツメットは、みがわりが受けた発では発動しないこと", () => {
            expect(
                bodyHitRangesBehindSubstitute(reversal(90, helmetCorviknight)),
            ).toStrictEqual([{ min: 5, max: 7 }])
        })
    })

    describe("おやこあいの1発目で技が起こす変化", () => {
        const gardevoirWithBerry: BattlePokemon = {
            ...unboostedPokemon("Gardevoir", "Trace"),
            itemId: "Sitrus-Berry",
        }

        it.each<AttackCase>([
            [
                "1発目でオボンのみを食べた相手には、はたきおとすの2発目に1.5倍が掛からない",
                {
                    moveId: "Knock-Off",
                    attacker: physicalAttacker("Incineroar", "Parental-Bond"),
                    defender: gardevoirWithBerry,
                },
                { min: 137, max: 163 },
                [
                    { min: 118, max: 139 },
                    { min: 19, max: 24 },
                ],
            ],
            [
                "たべのこしを持つ相手には、はたきおとすの2発目にも1.5倍が掛かる",
                {
                    moveId: "Knock-Off",
                    attacker: physicalAttacker("Incineroar", "Parental-Bond"),
                    defender: {
                        ...unboostedPokemon("Gardevoir", "Trace"),
                        itemId: "Leftovers",
                    },
                },
                { min: 146, max: 173 },
                [
                    { min: 118, max: 139 },
                    { min: 28, max: 34 },
                ],
            ],
            [
                "りゅうせいぐんは、2発目をとくこうが2段階下がった状態で計算する",
                {
                    moveId: "Draco-Meteor",
                    attacker: specialAttacker("Hydreigon", "Parental-Bond"),
                    defender: unboostedPokemon("Goodra", "Sap-Sipper"),
                },
                { min: 186, max: 224 },
                [
                    { min: 168, max: 200 },
                    { min: 18, max: 24 },
                ],
            ],
            [
                "Gのちからは、2発目をぼうぎょが1段階下がった状態で計算する",
                {
                    moveId: "Grav-Apple",
                    attacker: physicalAttacker("Flapple", "Parental-Bond"),
                    defender: unboostedPokemon("Milotic", "Marvel-Scale"),
                },
                { min: 252, max: 298 },
                [
                    { min: 186, max: 218 },
                    { min: 66, max: 80 },
                ],
            ],
            [
                "あまのじゃくの相手へのGのちからは、2発目をぼうぎょが1段階上がった状態で計算する",
                {
                    moveId: "Grav-Apple",
                    attacker: physicalAttacker("Flapple", "Parental-Bond"),
                    defender: unboostedPokemon("Malamar", "Contrary"),
                },
                { min: 97, max: 116 },
                [
                    { min: 84, max: 100 },
                    { min: 13, max: 16 },
                ],
            ],
            [
                "りんごさんは、2発目をとくぼうが1段階下がった状態で計算する",
                {
                    moveId: "Apple-Acid",
                    attacker: specialAttacker("Appletun", "Parental-Bond"),
                    defender: unboostedPokemon("Milotic", "Marvel-Scale"),
                },
                { min: 158, max: 190 },
                [
                    { min: 116, max: 140 },
                    { min: 42, max: 50 },
                ],
            ],
            [
                "アシッドボムは、2発目をとくぼうが2段階下がった状態で計算する",
                {
                    moveId: "Acid-Spray",
                    attacker: specialAttacker("Dragalge", "Parental-Bond"),
                    defender: unboostedPokemon("Milotic", "Marvel-Scale"),
                },
                { min: 37, max: 46 },
                [
                    { min: 25, max: 31 },
                    { min: 12, max: 15 },
                ],
            ],
            [
                "フレアソングは、2発目をとくこうが1段階上がった状態で計算する",
                {
                    moveId: "Torch-Song",
                    attacker: specialAttacker("Skeledirge", "Parental-Bond"),
                    defender: unboostedPokemon("Milotic", "Marvel-Scale"),
                },
                { min: 37, max: 45 },
                [
                    { min: 28, max: 33 },
                    { min: 9, max: 12 },
                ],
            ],
            [
                "クリアスモッグは、2発目を相手のとくぼうのランクが0の状態で計算する",
                {
                    moveId: "Clear-Smog",
                    attacker: specialAttacker("Glimmora", "Parental-Bond"),
                    defender: {
                        ...unboostedPokemon("Milotic", "Marvel-Scale"),
                        ranks: { d: 2 },
                    },
                },
                { min: 30, max: 37 },
                [
                    { min: 21, max: 25 },
                    { min: 9, max: 12 },
                ],
            ],
            [
                "アイススピナーは、2発目をフィールドが無い状態で計算する",
                {
                    moveId: "Ice-Spinner",
                    attacker: physicalAttacker("Weavile", "Parental-Bond"),
                    defender: unboostedPokemon("Gogoat", "Grass-Pelt"),
                    terrainId: "Grassy-Terrain",
                },
                { min: 190, max: 230 },
                [
                    { min: 140, max: 168 },
                    { min: 50, max: 62 },
                ],
            ],
        ])("%sこと", (_name, input, total, hits) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(hitRangesOn(input)).toStrictEqual(hits)
        })

        it.each<[string, CalculateDamageInput, DamageRange]>([
            [
                "持ち物の無い相手へのはたきおとす",
                {
                    moveId: "Knock-Off",
                    attacker: physicalAttacker("Incineroar", "Parental-Bond"),
                    defender: unboostedPokemon("Gardevoir", "Trace"),
                },
                { min: 98, max: 118 },
            ],
            [
                "ねんちゃくの相手へのはたきおとす",
                {
                    moveId: "Knock-Off",
                    attacker: physicalAttacker("Incineroar", "Parental-Bond"),
                    defender: {
                        ...unboostedPokemon("Hydrapple", "Sticky-Hold"),
                        itemId: "Sitrus-Berry",
                    },
                },
                { min: 96, max: 115 },
            ],
            [
                "クリアボディの相手へのGのちから",
                {
                    moveId: "Grav-Apple",
                    attacker: physicalAttacker("Flapple", "Parental-Bond"),
                    defender: unboostedPokemon("Regice", "Clear-Body"),
                },
                { min: 94, max: 112 },
            ],
        ])("%sは、2発目も1発目と同じ補正で計算すること", (_name, input, total) => {
            expect(rangeOn(input)).toStrictEqual(total)
        })

        it("はたきおとすの持ち物は、みがわりが受けた発では無くならないこと", () => {
            expect(
                bodyHitRangesBehindSubstitute({
                    moveId: "Knock-Off",
                    attacker: physicalAttacker("Incineroar", "Parental-Bond"),
                    defender: gardevoirWithBerry,
                }),
            ).toStrictEqual([{ min: 28, max: 34 }])
        })
    })

    describe("おやこあいのはたきおとすと相手の持ち物", () => {
        const BOOSTED = 1.5
        const NOT_BOOSTED = 1
        const BOOSTED_TOTAL = { min: 54, max: 64 }
        const SECOND_HIT_NOT_BOOSTED_TOTAL = { min: 50, max: 60 }
        const BOOSTED_SECOND_HIT = { min: 10, max: 12 }
        // メタグロスの最大 HP は 155 で、オボンのみとオレンのみは残り HP 77 以下で食べる。
        // 1 発目は 44〜52 なので、残り HP が 121 なら必ず食べ、122 なら食べない乱数がある
        const HIGHEST_HP_ALWAYS_EATING = 121
        const LOWEST_HP_SOMETIMES_NOT_EATING = 122
        const FULL_HP = 155
        const LOWEST_FIRST_HIT = 44
        const HP_BELOW_LOWEST_FIRST_HIT = 40
        const TWO_USES = 2
        const THREE_USES = 3

        const knockOffBy = (
            attacker: BattlePokemon,
            defender: BattlePokemon,
        ): CalculateDamageInput => ({ moveId: "Knock-Off", attacker, defender })
        const gardevoir = unboostedPokemon("Gardevoir", "Parental-Bond")
        const metagross = unboostedPokemon("Metagross", "Clear-Body")
        const holding = (
            itemId: ItemId,
            overrides: Partial<BattlePokemon> = {},
        ): BattlePokemon => ({ ...metagross, itemId, ...overrides })
        const powerModifiersOn = (input: CalculateDamageInput) =>
            calculateDamageFactors(input)?.formula?.hits.map(
                ({ powerModifier }) => powerModifier,
            )

        it.each<
            [
                name: string,
                input: CalculateDamageInput,
                total: DamageRange,
                hits: readonly DamageRange[],
                guaranteedUses: number,
            ]
        >([
            [
                "サーナイトからたべのこしのメタグロス",
                knockOffBy(gardevoir, holding("Leftovers")),
                BOOSTED_TOTAL,
                [{ min: 44, max: 52 }, BOOSTED_SECOND_HIT],
                THREE_USES,
            ],
            [
                "サーナイトからこだわりハチマキのドラパルト",
                knockOffBy(gardevoir, {
                    ...unboostedPokemon("Dragapult", "Clear-Body"),
                    itemId: "Choice-Band",
                }),
                { min: 84, max: 100 },
                [
                    { min: 68, max: 80 },
                    { min: 16, max: 20 },
                ],
                TWO_USES,
            ],
            [
                "いじっぱりのゲンガーからたべのこしのメタグロス",
                knockOffBy(
                    physicalAttacker("Gengar", "Parental-Bond"),
                    holding("Leftovers"),
                ),
                { min: 78, max: 94 },
                [
                    { min: 64, max: 76 },
                    { min: 14, max: 18 },
                ],
                TWO_USES,
            ],
        ])("%sへは、2発とも1.5倍が掛かること", (_name, input, total, hits, guaranteedUses) => {
            expect(rangeOn(input)).toStrictEqual(total)
            expect(hitRangesOn(input)).toStrictEqual(hits)
            expect(powerModifiersOn(input)).toStrictEqual([BOOSTED, BOOSTED])
            const damage = calculateKnockOutDamage(input)
            const { h: hp } = input.defender.realStats
            expect(isKnockOutGuaranteedWithin(damage, hp, guaranteedUses)).toBe(
                true,
            )
            expect(
                isKnockOutGuaranteedWithin(damage, hp, guaranteedUses - 1),
            ).toBe(false)
        })

        it.each<[string, BattlePokemon, DamageRange]>([
            [
                "ナモのみを食べた相手",
                holding("Colbur-Berry"),
                { min: 28, max: 34 },
            ],
            [
                "ねんちゃくでも、ナモのみを食べた相手",
                holding("Colbur-Berry", { abilityId: "Sticky-Hold" }),
                { min: 28, max: 34 },
            ],
            [
                "どの乱数でもオボンのみを食べる相手",
                holding("Sitrus-Berry", {
                    currentHp: HIGHEST_HP_ALWAYS_EATING,
                }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "どの乱数でもオレンのみを食べる相手",
                holding("Oran-Berry", { currentHp: HIGHEST_HP_ALWAYS_EATING }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "倒れない乱数ではオボンのみを食べる相手",
                holding("Sitrus-Berry", { currentHp: LOWEST_FIRST_HIT + 1 }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "効果抜群でじゃくてんほけんを使い終わった相手",
                holding("Weakness-Policy"),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "ねんちゃくでも、効果抜群でじゃくてんほけんを使い終わった相手",
                holding("Weakness-Policy", { abilityId: "Sticky-Hold" }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "こうげきだけが+6で、じゃくてんほけんを使い終わった相手",
                holding("Weakness-Policy", { ranks: { a: 6 } }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "とくこうだけが+6で、じゃくてんほけんを使い終わった相手",
                holding("Weakness-Policy", { ranks: { c: 6 } }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "あまのじゃくで、こうげきととくこうが+6から下がり、じゃくてんほけんを使い終わった相手",
                holding("Weakness-Policy", {
                    abilityId: "Contrary",
                    ranks: { a: 6, c: 6 },
                }),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "ふうせんが割れた相手",
                holding("Air-Balloon"),
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
        ])("%sには、2発目に1.5倍が掛からないこと", (_name, defender, total) => {
            const input = knockOffBy(gardevoir, defender)
            expect(rangeOn(input)).toStrictEqual(total)
            expect(powerModifiersOn(input)).toStrictEqual([
                BOOSTED,
                NOT_BOOSTED,
            ])
        })

        it("攻撃側の味方のきんちょうかんでオボンのみを食べられない相手には、2発とも1.5倍が掛かること", () => {
            const input: CalculateDamageInput = {
                ...knockOffBy(
                    gardevoir,
                    holding("Sitrus-Berry", {
                        currentHp: HIGHEST_HP_ALWAYS_EATING,
                    }),
                ),
                hasUnnerveAlly: true,
            }
            expect(rangeOn(input)).toStrictEqual(BOOSTED_TOTAL)
            expect(powerModifiersOn(input)).toStrictEqual([BOOSTED, BOOSTED])
        })

        it.each<[string, BattlePokemon]>([
            [
                "オボンのみを食べない乱数がある相手",
                holding("Sitrus-Berry", {
                    currentHp: LOWEST_HP_SOMETIMES_NOT_EATING,
                }),
            ],
            [
                "HPが満タンで、オボンのみを食べない相手",
                holding("Sitrus-Berry", { currentHp: FULL_HP }),
            ],
            [
                "1発目で必ず倒れて、オボンのみを食べない相手",
                holding("Sitrus-Berry", { currentHp: LOWEST_FIRST_HIT }),
            ],
            [
                "ぶきようで、オボンのみを食べない相手",
                holding("Sitrus-Berry", {
                    abilityId: "Klutz",
                    currentHp: HIGHEST_HP_ALWAYS_EATING,
                }),
            ],
            [
                // ばけのかわが 1 発目を防ぐので、残り HP は 1/8 の 19 だけ減って 102 になる
                "ばけのかわが1発目を防いで、オボンのみを食べない相手",
                holding("Sitrus-Berry", {
                    abilityId: "Disguise",
                    currentHp: HIGHEST_HP_ALWAYS_EATING,
                }),
            ],
            [
                "ぶきようで、じゃくてんほけんが働かない相手",
                holding("Weakness-Policy", { abilityId: "Klutz" }),
            ],
            [
                "こうげきととくこうがどちらも+6で、じゃくてんほけんが働かない相手",
                holding("Weakness-Policy", { ranks: { a: 6, c: 6 } }),
            ],
            [
                "あまのじゃくでこうげきととくこうがどちらも-6で、じゃくてんほけんが働かない相手",
                holding("Weakness-Policy", {
                    abilityId: "Contrary",
                    ranks: { a: -6, c: -6 },
                }),
            ],
        ])("%sには、2発目にも1.5倍が掛かること", (_name, defender) => {
            const input = knockOffBy(gardevoir, defender)
            expect(rangeOn(input)).toStrictEqual(BOOSTED_TOTAL)
            expect(powerModifiersOn(input)).toStrictEqual([BOOSTED, BOOSTED])
        })

        it("効果抜群でなく、じゃくてんほけんが働かない相手には、2発目にも1.5倍が掛かること", () => {
            const input = knockOffBy(gardevoir, {
                ...unboostedPokemon("Gardevoir", "Trace"),
                itemId: "Weakness-Policy",
            })
            expect(powerModifiersOn(input)).toStrictEqual([BOOSTED, BOOSTED])
        })

        it("こらえてHPが1残った相手は、オボンのみを食べるので、2発目に1.5倍が掛からないこと", () => {
            const input = knockOffBy(
                gardevoir,
                holding("Sitrus-Berry", {
                    currentHp: HP_BELOW_LOWEST_FIRST_HIT,
                }),
            )
            expect(rangeOn(input)).toStrictEqual(BOOSTED_TOTAL)
            expect(
                rangeOn({ ...input, defenderState: { endured: true } }),
            ).toStrictEqual(SECOND_HIT_NOT_BOOSTED_TOTAL)
        })

        it.each<[string, AbilityId, DamageRange]>([
            [
                "がんじょうでHPが1残った相手は、オボンのみを食べるので、2発目に1.5倍が掛からない",
                "Sturdy",
                SECOND_HIT_NOT_BOOSTED_TOTAL,
            ],
            [
                "クリアボディの相手は、1発目で倒れるので、2発目にも1.5倍が掛かる",
                "Clear-Body",
                BOOSTED_TOTAL,
            ],
        ])("1発目の最小のダメージが最大HPと同じとき、%sこと", (_name, abilityId, total) => {
            const defender = holding("Sitrus-Berry", {
                abilityId,
                realStats: { ...metagross.realStats, h: LOWEST_FIRST_HIT },
                currentHp: LOWEST_FIRST_HIT,
            })
            expect(rangeOn(knockOffBy(gardevoir, defender))).toStrictEqual(
                total,
            )
        })

        it("HPが満タンでないがんじょうの相手は、1発目で倒れるので、2発目にも1.5倍が掛かること", () => {
            const defender = holding("Sitrus-Berry", {
                abilityId: "Sturdy",
                currentHp: LOWEST_FIRST_HIT,
            })
            expect(rangeOn(knockOffBy(gardevoir, defender))).toStrictEqual(
                BOOSTED_TOTAL,
            )
        })

        it("持ち物の無い相手には、2発とも1.5倍が掛からないこと", () => {
            const input = knockOffBy(gardevoir, metagross)
            expect(rangeOn(input)).toStrictEqual({ min: 36, max: 44 })
            expect(powerModifiersOn(input)).toStrictEqual([
                NOT_BOOSTED,
                NOT_BOOSTED,
            ])
        })

        it("おやこあいでない攻撃側では、1発だけ当たること", () => {
            const input = knockOffBy(
                unboostedPokemon("Gardevoir", "Trace"),
                holding("Leftovers"),
            )
            expect(rangeOn(input)).toStrictEqual({ min: 44, max: 52 })
            expect(powerModifiersOn(input)).toStrictEqual([BOOSTED])
        })

        it.each<[string, BattlePokemon]>([
            [
                "オボンのみ",
                holding("Sitrus-Berry", {
                    currentHp: HIGHEST_HP_ALWAYS_EATING,
                }),
            ],
            ["ナモのみ", holding("Colbur-Berry")],
            ["じゃくてんほけん", holding("Weakness-Policy")],
        ])("みがわりが1発目を受けた相手は%sを使わず、2発目に1.5倍が掛かること", (_name, defender) => {
            expect(
                bodyHitRangesBehindSubstitute(knockOffBy(gardevoir, defender)),
            ).toStrictEqual([BOOSTED_SECOND_HIT])
        })

        describe("技を使う前に受けるダメージ", () => {
            const SECOND_HIT_NOT_BOOSTED = { min: 6, max: 8 }
            // メタグロスは、まきびし 3 層で 38、1 層で 19、ステルスロックで 9 を受ける
            const THREE_LAYERS = { spikesLayers: 3 }
            const ONE_LAYER = { spikesLayers: 1 }
            const STEALTH_ROCK = { stealthRock: true }
            const STEALTH_ROCK_DAMAGE = 9
            const HIGHEST_HP_EATING = 77

            it.each<[string, BattlePokemon, ResidualDamageInput, DamageRange]>([
                [
                    "まきびし3層で、1発目のあとに必ずオボンのみを食べる相手には、2発目に1.5倍が掛からない",
                    holding("Sitrus-Berry"),
                    THREE_LAYERS,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    "まきびし3層で、1発目のあとに必ずオレンのみを食べる相手には、2発目に1.5倍が掛からない",
                    holding("Oran-Berry"),
                    THREE_LAYERS,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    "まきびし1層で、食べない乱数がある相手には、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry"),
                    ONE_LAYER,
                    BOOSTED_SECOND_HIT,
                ],
                [
                    "ステルスロックを引くと必ず食べる残りHPの相手には、2発目に1.5倍が掛からない",
                    holding("Sitrus-Berry", {
                        currentHp:
                            HIGHEST_HP_ALWAYS_EATING + STEALTH_ROCK_DAMAGE,
                    }),
                    STEALTH_ROCK,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    "ステルスロックを引いても食べない乱数がある残りHPの相手には、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry", {
                        currentHp:
                            LOWEST_HP_SOMETIMES_NOT_EATING +
                            STEALTH_ROCK_DAMAGE,
                    }),
                    STEALTH_ROCK,
                    BOOSTED_SECOND_HIT,
                ],
                [
                    "ステルスロックだけでオボンのみを食べる相手には、回復する前のHPが1発目のダメージより少なくても、2発目に1.5倍が掛からない",
                    holding("Sitrus-Berry", {
                        currentHp:
                            HP_BELOW_LOWEST_FIRST_HIT + STEALTH_ROCK_DAMAGE,
                    }),
                    STEALTH_ROCK,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    "ばけのかわが残っていても、ステルスロックだけでオボンのみを食べる相手には、2発目に1.5倍が掛からない",
                    holding("Sitrus-Berry", {
                        abilityId: "Disguise",
                        currentHp: HIGHEST_HP_EATING + STEALTH_ROCK_DAMAGE,
                    }),
                    STEALTH_ROCK,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    "ばけのかわが残っていて、ステルスロックだけではオボンのみを食べない相手には、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry", {
                        abilityId: "Disguise",
                        currentHp: HIGHEST_HP_EATING + STEALTH_ROCK_DAMAGE + 1,
                    }),
                    STEALTH_ROCK,
                    BOOSTED_SECOND_HIT,
                ],
                [
                    "まきびしでHPが満タンでなくなったがんじょうの相手は、1発目で倒れるので、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry", {
                        abilityId: "Sturdy",
                        realStats: {
                            ...metagross.realStats,
                            h: LOWEST_FIRST_HIT,
                        },
                        currentHp: LOWEST_FIRST_HIT,
                    }),
                    ONE_LAYER,
                    BOOSTED_SECOND_HIT,
                ],
                [
                    "まきびしでHPが満タンでなくなったマルチスケイルの相手は、半減しない1発目のあとに必ずオボンのみを食べるので、2発目に1.5倍が掛からない",
                    holding("Sitrus-Berry", { abilityId: "Multiscale" }),
                    THREE_LAYERS,
                    SECOND_HIT_NOT_BOOSTED,
                ],
                [
                    // 1 発目は半減すると 22〜26 で残り HP が 44 を超え、半減しなければ必ず 44 以下になる
                    "HPが満タンのままのマルチスケイルの相手は、半減した1発目のあとにオボンのみを食べないので、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry", {
                        abilityId: "Multiscale",
                        realStats: {
                            ...metagross.realStats,
                            h: LOWEST_FIRST_HIT * 2,
                        },
                    }),
                    {},
                    BOOSTED_SECOND_HIT,
                ],
                [
                    "マジックガードでまきびしのダメージを受けない相手には、2発目にも1.5倍が掛かる",
                    holding("Sitrus-Berry", { abilityId: "Magic-Guard" }),
                    THREE_LAYERS,
                    BOOSTED_SECOND_HIT,
                ],
            ])("確定数では、%sこと", (_name, defender, residualDamage, expected) => {
                const [, secondHit] = hitRangesOn({
                    ...knockOffBy(gardevoir, defender),
                    residualDamage,
                })
                expect(secondHit).toStrictEqual(expected)
            })

            it("乱数16個と途中の値は、まきびしがあっても変わらないこと", () => {
                const input = knockOffBy(gardevoir, holding("Sitrus-Berry"))
                const withSpikes = { ...input, residualDamage: THREE_LAYERS }
                expect(rangeOn(withSpikes)).toStrictEqual(BOOSTED_TOTAL)
                expect(calculateDamage(withSpikes)).toStrictEqual(
                    calculateDamage(input),
                )
                expect(powerModifiersOn(withSpikes)).toStrictEqual([
                    BOOSTED,
                    BOOSTED,
                ])
            })
        })

        it("急所を混ぜる確定数では、急所でない1発目で食べない乱数があれば、急所の2発目にも1.5倍が掛かること", () => {
            const input = knockOffBy(
                gardevoir,
                holding("Sitrus-Berry", {
                    currentHp: LOWEST_HP_SOMETIMES_NOT_EATING,
                }),
            )
            // 急所の 1 発目は 66〜78 で必ず食べるが、急所でない 1 発目では食べないことがある
            const [, secondHit] = hitRangesOn({
                ...input,
                isCriticalByChance: true,
            })
            const HIGHEST_BOOSTED_CRITICAL_SECOND_HIT = 18
            expect(secondHit).toStrictEqual({
                min: BOOSTED_SECOND_HIT.min,
                max: HIGHEST_BOOSTED_CRITICAL_SECOND_HIT,
            })
        })
    })

    it("途中で天候が変わっても、ふくろだたきは発の順番に合う参加者の威力を使うこと", () => {
        const PARTY_POWERS = [15, 18, 11]
        const factors = calculateDamageFactors({
            moveId: "Beat-Up",
            attacker: physicalAttacker("Falinks", "Defiant"),
            defender: unboostedPokemon("Sandaconda", "Sand-Spit"),
            party: ["Falinks", "Garchomp", "Gardevoir"],
        })
        expect(factors?.formula?.hits.map(({ power }) => power)).toStrictEqual(
            PARTY_POWERS,
        )
    })

    // ダメージに関わる効果を持たないとくせいに替え、発のあとに何も変わらない計算の比較相手にする
    const withStench = (defender: BattlePokemon): BattlePokemon => ({
        ...defender,
        abilityId: "Stench",
    })

    it.each<[string, CalculateDamageInput, BattlePokemon]>([
        [
            "すなはき",
            { ...waterShuriken, moveId: "Surf", hits: ONE_HIT },
            withStench(waterShuriken.defender),
        ],
        [
            "こぼれダネ",
            { ...bulletSeed, moveId: "Seed-Bomb", hits: ONE_HIT },
            withStench(bulletSeed.defender),
        ],
        [
            "ぬめぬめ",
            { ...dualWingbeat, moveId: "Close-Combat" },
            withStench(gooeyGoodra),
        ],
        [
            // でんじふゆうは、技を受けても接地しないままになる
            "ふうせん",
            { ...scaleShot, moveId: "Dragon-Claw", hits: ONE_HIT },
            {
                ...unboostedPokemon("Heatran", "Flash-Fire"),
                magnetRisen: true,
            },
        ],
        [
            "ゴツゴツメット",
            {
                ...reversal(90, helmetCorviknight),
                attacker: {
                    ...physicalAttacker("Lucario", "Inner-Focus"),
                    currentHp: 60,
                },
            },
            unboostedPokemon("Corviknight", "Pressure"),
        ],
    ])("%sの相手でも、1発だけの技の乱数は変わらないこと", (_name, input, unchangedDefender) => {
        expect(calculateDamage(input)).toStrictEqual(
            calculateDamage({ ...input, defender: unchangedDefender }),
        )
    })
})

describe("calculateDamage: ふくろだたき", () => {
    const soloHippowdon = [
        12, 12, 12, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 16,
    ]

    it("ふくろだたきは参加者ごとの威力で合算されること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            party: ["Hippowdon", "Corviknight", "Espathra"],
        })
        const expected = [
            32, 34, 34, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 36, 42,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("参加者を省いたふくろだたきは使用者だけの1発であること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(soloHippowdon)
    })

    it("使用者だけを指定したふくろだたきは省略時と一致すること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            party: ["Hippowdon"],
        })
        expect(actual).toStrictEqual(soloHippowdon)
    })

    it("アーマーガアが加わったふくろだたきは種族値87ぶんの威力が足されること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            party: ["Hippowdon", "Corviknight"],
        })
        const expected = [
            22, 24, 24, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 26, 30,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("クエスパトラが加わったふくろだたきは種族値60ぶんの威力が足されること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            party: ["Hippowdon", "Espathra"],
        })
        const expected = [
            22, 22, 22, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 24, 28,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのふくろだたきは発が増えないこと", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(
            calculateDamage({
                moveId: "Beat-Up",
                attacker: asMegaKangaskhan({ abilityId: "Speed-Boost" }),
                defender: hdHippowdon(),
            }),
        )
    })

    it("メガガルーラのふくろだたきはメガシンカ前の種族値95ぶんの威力で合算されること", () => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: adamantMegaKangaskhan(),
            defender: flashFireChandelure(),
            party: ["Mega-Kangaskhan", "Garchomp", "Dragonite"],
        })
        const expected = [
            68, 68, 72, 72, 72, 72, 72, 74, 74, 78, 78, 78, 78, 78, 78, 84,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it.each<{
        name: string
        pokemonId: PokemonId
        expected: readonly number[]
    }>([
        {
            name: "イルカマン(マイティ)",
            pokemonId: "Hero-Form-Palafin",
            expected: [
                62, 62, 62, 62, 64, 65, 65, 65, 67, 67, 70, 70, 70, 70, 70, 74,
            ],
        },
        {
            name: "ギルガルド(ブレードフォルム)",
            pokemonId: "Blade-Aegislash",
            expected: [
                59, 59, 59, 59, 61, 62, 64, 64, 64, 64, 67, 67, 67, 67, 67, 71,
            ],
        },
    ])("$nameが加わったふくろだたきは場に出たときの姿の種族値ぶんの威力が足されること", ({
        pokemonId,
        expected,
    }) => {
        const actual = calculateDamage({
            moveId: "Beat-Up",
            attacker: adamantAttacker("Weavile", "Pressure"),
            defender: zeroSpBuild("Gardevoir", "Synchronize"),
            party: ["Weavile", pokemonId, "Garchomp"],
        })
        expect(actual).toStrictEqual(expected)
    })

    it("ふくろだたきにhitsを指定すると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                hits: 3,
            }),
        ).toThrow("Invalid hits: 3")
    })

    it("参加者が空のふくろだたきは例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                party: [],
            }),
        ).toThrow("Invalid party length: 0")
    })

    it("参加者が7匹のふくろだたきは例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                party: [
                    "Hippowdon",
                    "Corviknight",
                    "Espathra",
                    "Pikachu",
                    "Metagross",
                    "Scizor",
                    "Tyranitar",
                ],
            }),
        ).toThrow("Invalid party length: 7")
    })

    it("参加者が6匹のふくろだたきは例外にならないこと", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                party: [
                    "Hippowdon",
                    "Corviknight",
                    "Espathra",
                    "Pikachu",
                    "Metagross",
                    "Scizor",
                ],
            }),
        ).not.toThrow()
    })

    it("使用者を含まない参加者は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                party: ["Corviknight"],
            }),
        ).toThrow("Invalid party: missing Hippowdon")
    })

    it("未登録の参加者は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Beat-Up",
                attacker: hdHippowdon(),
                defender: asMetagross(),
                party: [uncheckedId("Unknown")],
            }),
        ).toThrow("Invalid party: Unknown")
    })
})

describe("calculateDamage: はきだす", () => {
    const noDamage = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

    it("たくわえ1回のはきだすは威力100で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            stockpileCount: 1,
        })
        const expected = [
            37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("たくわえ2回のはきだすは威力200で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            stockpileCount: 2,
        })
        const expected = [
            73, 74, 75, 76, 77, 78, 79, 80, 80, 81, 82, 83, 84, 85, 86, 87,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("たくわえ3回のはきだすは威力300で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            stockpileCount: 3,
        })
        const expected = [
            110, 111, 113, 114, 115, 117, 118, 119, 120, 122, 123, 124, 126,
            127, 128, 130,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("たくわえ0回のはきだすは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            stockpileCount: 0,
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("たくわえた回数を省いたはきだすも失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("たくわえ4回のはきだすは例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Spit-Up",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                stockpileCount: 4,
            }),
        ).toThrow("Invalid stockpileCount: 4")
    })

    it("はきだすはおやこあいで2発になること", () => {
        const actual = calculateDamage({
            moveId: "Spit-Up",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
            stockpileCount: 1,
        })
        const expected = [
            40, 43, 43, 43, 45, 45, 45, 45, 46, 46, 46, 46, 48, 48, 48, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: なげつける", () => {
    const noDamage = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]

    it("くろいてっきゅうのなげつけるは威力130で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Iron-Ball",
            }),
            defender: hdHippowdon(),
        })
        const expected = [
            64, 65, 66, 66, 67, 68, 69, 69, 70, 71, 72, 72, 73, 74, 75, 76,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("オボンのみのなげつけるは威力10で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Sitrus-Berry",
            }),
            defender: hdHippowdon(),
        })
        const expected = [5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7]
        expect(actual).toStrictEqual(expected)
    })

    it("ゴツゴツメットのなげつけるは威力60で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Rocky-Helmet",
            }),
            defender: hdHippowdon(),
        })
        const expected = [
            30, 30, 31, 31, 32, 32, 32, 33, 33, 33, 34, 34, 34, 35, 35, 36,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("対応しない種のメガストーンのなげつけるは威力80で計算されること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Metagrossite",
            }),
            defender: hdHippowdon(),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("対応する種のメガストーンのなげつけるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Scizorite",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("持ち物が無いなげつけるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("ノーマルジュエルのなげつけるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Normal-Gem",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(noDamage)
    })

    it("メガシンカ後の種も自分のメガストーンを投げられないこと", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asMegaScizor({
                abilityId: "Light-Metal",
                itemId: "Scizorite",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(noDamage)
    })
})

describe("resolveHitPowers", () => {
    const flingContext = resolveCombatContext({
        moveId: "Fling",
        attacker: asScizor({ abilityId: "Light-Metal", itemId: "Iron-Ball" }),
        defender: hdHippowdon(),
    })

    it("未知の発ごとの威力の式は例外になること", () => {
        expect(() =>
            resolveHitPowers(
                {
                    ...flingContext,
                    move: {
                        ...flingContext.move,
                        hitPowerFormula: uncheckedId("unknown"),
                    },
                },
                1,
            ),
        ).toThrow("Invalid hitPowerFormula: unknown")
    })

    describe("ふくろだたき", () => {
        const beatUpPowers = (
            pokemonId: PokemonId,
            attackerParty: readonly PokemonId[] = [pokemonId],
        ) =>
            resolveHitPowers(
                resolveCombatContext({
                    moveId: "Beat-Up",
                    attacker: { ...hdHippowdon(), pokemonId },
                    defender: asMetagross(),
                    attackerParty,
                }),
                attackerParty.length,
            )

        it.each<{ name: string; pokemonId: PokemonId; power: number }>([
            { name: "メガガルーラ", pokemonId: "Mega-Kangaskhan", power: 14 },
            {
                name: "メガリザードンX",
                pokemonId: "Mega-Charizard-X",
                power: 13,
            },
            {
                name: "メガリザードンY",
                pokemonId: "Mega-Charizard-Y",
                power: 13,
            },
            { name: "メガズルズキン", pokemonId: "Mega-Scrafty", power: 14 },
            { name: "メガガメノデス", pokemonId: "Mega-Barbaracle", power: 15 },
            { name: "メガタイレーツ", pokemonId: "Mega-Falinks", power: 15 },
            { name: "メガカイリュー", pokemonId: "Mega-Dragonite", power: 18 },
        ])("$name の威力はメガシンカ前の種族値で決まること", ({
            pokemonId,
            power,
        }) => {
            expect(beatUpPowers(pokemonId)).toStrictEqual([power])
        })

        it.each<{ name: string; pokemonId: PokemonId; power: number }>([
            { name: "メガゲッコウガ", pokemonId: "Mega-Greninja", power: 14 },
            { name: "メガカエンジシ", pokemonId: "Mega-Pyroar", power: 11 },
            { name: "メガシャリタツ", pokemonId: "Mega-Tatsugiri", power: 10 },
        ])("メガシンカ前の姿が複数ある$nameの威力もメガシンカ前の種族値で決まること", ({
            pokemonId,
            power,
        }) => {
            expect(beatUpPowers(pokemonId)).toStrictEqual([power])
        })

        it.each<{ name: string; pokemonId: PokemonId; power: number }>([
            { name: "ガルーラ", pokemonId: "Kangaskhan", power: 14 },
            { name: "ガブリアス", pokemonId: "Garchomp", power: 18 },
            { name: "カイリュー", pokemonId: "Dragonite", power: 18 },
        ])("メガシンカしていない$nameの威力はそのポケモンの種族値で決まること", ({
            pokemonId,
            power,
        }) => {
            expect(beatUpPowers(pokemonId)).toStrictEqual([power])
        })

        it.each<{ name: string; pokemonId: PokemonId; power: number }>([
            { name: "ヤドラン", pokemonId: "Slowbro", power: 12 },
            {
                name: "ガラルヤドラン",
                pokemonId: "Galarian-Slowbro",
                power: 15,
            },
            { name: "イダイトウ(オス)", pokemonId: "Basculegion", power: 16 },
            {
                name: "イダイトウ(メス)",
                pokemonId: "Female-Basculegion",
                power: 14,
            },
            {
                name: "パンプジン(こだましゅ)",
                pokemonId: "Gourgeist-Small-Size",
                power: 13,
            },
            {
                name: "パンプジン(ギガだましゅ)",
                pokemonId: "Gourgeist-Super-Size",
                power: 15,
            },
        ])("対戦中に姿が変わらない$nameの威力はその姿の種族値で決まること", ({
            pokemonId,
            power,
        }) => {
            expect(beatUpPowers(pokemonId)).toStrictEqual([power])
        })

        it.each<{
            name: string
            pokemonIds: readonly PokemonId[]
            power: number
        }>([
            {
                name: "ギルガルド",
                pokemonIds: ["Aegislash-Shield-Forme", "Blade-Aegislash"],
                power: 10,
            },
            {
                name: "イルカマン",
                pokemonIds: ["Palafin-Zero-Form", "Hero-Form-Palafin"],
                power: 12,
            },
            {
                name: "モルペコ",
                pokemonIds: ["Morpeko", "Morpeko-Hangry-Mode"],
                power: 14,
            },
            {
                name: "ポワルン",
                pokemonIds: [
                    "Castform",
                    "Sunny-Castform",
                    "Rainy-Castform",
                    "Snowy-Castform",
                ],
                power: 12,
            },
        ])("$nameの威力はどの姿でも場に出たときの姿の種族値で決まること", ({
            pokemonIds,
            power,
        }) => {
            expect(
                pokemonIds.map((pokemonId) => beatUpPowers(pokemonId)),
            ).toStrictEqual(pokemonIds.map(() => [power]))
        })

        it("使用者以外の参加者が変化後の姿でも、場に出たときの姿の種族値の威力を参加者の順に返すこと", () => {
            const HIPPOWDON_POWER = 16
            const HERO_FORM_PALAFIN_POWER = 12
            const BLADE_AEGISLASH_POWER = 10
            const MEGA_KANGASKHAN_POWER = 14
            expect(
                beatUpPowers("Hippowdon", [
                    "Hippowdon",
                    "Hero-Form-Palafin",
                    "Blade-Aegislash",
                    "Mega-Kangaskhan",
                ]),
            ).toStrictEqual([
                HIPPOWDON_POWER,
                HERO_FORM_PALAFIN_POWER,
                BLADE_AEGISLASH_POWER,
                MEGA_KANGASKHAN_POWER,
            ])
        })

        it("使用者以外の参加者がメガシンカ後の姿でも、メガシンカ前の種族値の威力を参加者の順に返すこと", () => {
            const HIPPOWDON_POWER = 16
            const MEGA_KANGASKHAN_POWER = 14
            const GARCHOMP_POWER = 18
            expect(
                beatUpPowers("Hippowdon", [
                    "Hippowdon",
                    "Mega-Kangaskhan",
                    "Garchomp",
                ]),
            ).toStrictEqual([
                HIPPOWDON_POWER,
                MEGA_KANGASKHAN_POWER,
                GARCHOMP_POWER,
            ])
        })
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

    it("グラスフィールドでは威力55のグラススライダーが威力72になること", () => {
        const actual = calculateDamage({
            moveId: "Grassy-Glide",
            attacker: pokemon({
                pokemonId: "Rillaboom",
                sp: { h: 32, a: 32, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Adamant",
                abilityId: "Grassy-Surge",
            }) as PokemonReal,
            defender: pokemon({
                pokemonId: "Primarina",
                sp: { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
                natureId: "Bold",
                abilityId: "Torrent",
            }) as PokemonReal,
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            116, 116, 120, 120, 120, 122, 122, 126, 126, 128, 128, 132, 132,
            134, 134, 138,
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

    it("グラスフィールドでは受けるじならしの威力が0.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Bulldoze",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            32, 32, 32, 32, 32, 34, 34, 34, 34, 34, 36, 36, 36, 36, 36, 38,
        ]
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

    it("リフレクターでもかわらわりは半減されないこと", () => {
        const actual = calculateDamage({
            moveId: "Brick-Break",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
            screens: { isReflect: true },
        })
        const expected = [
            41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かわらわりは壁の有無でダメージが変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Brick-Break",
                attacker: myTyranitar(),
                defender: hdCorviknight(),
                screens: { isReflect: true },
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Brick-Break",
                attacker: myTyranitar(),
                defender: hdCorviknight(),
            }),
        )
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

    describe("かたやぶり", () => {
        // こうげき 205 → ぼうぎょ 98 のいわなだれは 22 × 75 × 205 / 98 / 50 + 2 = 71、
        // ダブルの範囲技で 71 × 0.75 = 53。乱数で 45〜53 になり、いわ → ほのお・ひこうの 4 倍で 180〜212
        const unguardedRockSlide = [
            180, 180, 184, 184, 188, 188, 192, 192, 196, 196, 200, 200, 204,
            204, 208, 212,
        ]
        // 上の値の 0.75 倍
        const guardedRockSlide = [
            135, 135, 138, 138, 141, 141, 144, 144, 147, 147, 150, 150, 153,
            153, 156, 159,
        ]
        const rockSlide = (
            attackerAbilityId: AbilityId,
            defender: BattlePokemon = zeroSpBuild("Charizard", "Blaze"),
        ): CalculateDamageInput => ({
            moveId: "Rock-Slide",
            attacker: haExcadrill({
                sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                abilityId: attackerAbilityId,
            }),
            defender,
            battleFormat: "doubles",
            isFriendGuarded: true,
        })

        it("かたやぶりの攻撃はフレンドガードで軽減されないこと", () => {
            expect(calculateDamage(rockSlide("Mold-Breaker"))).toStrictEqual(
                unguardedRockSlide,
            )
        })

        it("かたやぶりでない攻撃はフレンドガードで3/4になること", () => {
            expect(calculateDamage(rockSlide("Sand-Rush"))).toStrictEqual(
                guardedRockSlide,
            )
        })

        it("防御側のかたやぶりではフレンドガードが消えないこと", () => {
            expect(
                calculateDamage(
                    rockSlide(
                        "Sand-Rush",
                        zeroSpBuild("Charizard", "Mold-Breaker"),
                    ),
                ),
            ).toStrictEqual(guardedRockSlide)
        })

        it("防御側が特性なしでもフレンドガードが掛かること", () => {
            expect(
                calculateDamage(
                    rockSlide(
                        "Sand-Rush",
                        zeroSpBuild("Charizard", NO_ABILITY_ID),
                    ),
                ),
            ).toStrictEqual(guardedRockSlide)
        })

        it("かたやぶりの攻撃でもリフレクターの軽減は残ること", () => {
            // 180〜212 にダブルの壁の 2732/4096 だけを掛ける
            expect(
                calculateDamage({
                    ...rockSlide("Mold-Breaker"),
                    screens: { isReflect: true },
                }),
            ).toStrictEqual([
                120, 120, 123, 123, 125, 125, 128, 128, 131, 131, 133, 133, 136,
                136, 139, 141,
            ])
        })
    })
})

describe("calculateDamage: てだすけ", () => {
    it("てだすけでバンギラスのドラゴンクローの威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            isHelpingHand: true,
        })
        const expected = [
            59, 60, 60, 61, 62, 63, 63, 64, 65, 65, 66, 67, 67, 68, 69, 70,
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
                defender: hdHippowdon(),
                isHelpingHand: false,
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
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
            defender: { ...adRhyperior(), currentHp: 101 },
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
            defender: { ...adRhyperior(), currentHp: 1 },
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
                defender: { ...adRhyperior(), currentHp: 191 },
            }),
        )
    })

    it("攻撃側の現在 HP が 0 は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: { ...myEspathra(), currentHp: 0 },
                defender: adRhyperior(),
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("防御側の現在 HP が最大 HP を超えると例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: { ...adRhyperior(), currentHp: 192 },
            }),
        ).toThrow("Invalid currentHp: 192")
    })

    it("整数でない現在 HP は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: { ...myEspathra(), currentHp: 1.5 },
                defender: adRhyperior(),
            }),
        ).toThrow("Invalid currentHp: 1.5")
    })

    it("NaN の現在 HP は例外になること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: { ...myEspathra(), currentHp: Number.NaN },
                defender: adRhyperior(),
            }),
        ).toThrow("Invalid currentHp: NaN")
    })

    it("変化技でも現在 HP が検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Protect",
                attacker: { ...myEspathra(), currentHp: 0 },
                defender: adRhyperior(),
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("固定ダメージ技でも現在 HP が検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Seismic-Toss",
                attacker: myEspathra(),
                defender: { ...adRhyperior(), currentHp: 0 },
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
            defender: {
                ...adRhyperior({ abilityId: "Multiscale" }),
                currentHp: 191,
            },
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
            defender: {
                ...adRhyperior({ abilityId: "Multiscale" }),
                currentHp: 190,
            },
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

describe("マルチスケイル: 本体が満タンで1発も受けていないあいだの半減", () => {
    // 能力ポイント HB・がんばりやのカイリューは HP 198・ぼうぎょ 147・とくぼう 120
    const DRAGONITE_MAX_HP = 198
    const THREE_HITS = 3
    const dragonite = (abilityId: AbilityId = "Multiscale", itemId?: ItemId) =>
        pokemon({
            pokemonId: "Dragonite",
            sp: { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId,
            ...(itemId !== undefined && { itemId }),
        }) as PokemonReal
    /** 能力ポイント AS・いじっぱりのガブリアス。こうげき 200 */
    const garchomp = (abilityId: AbilityId = "Rough-Skin") =>
        pokemon({
            pokemonId: "Garchomp",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
            abilityId,
        }) as PokemonReal
    // 基礎ダメージは 16 で、半減なしの 1 発が 76〜96、半減ありが 38〜48
    const icicleSpear = {
        moveId: "Icicle-Spear",
        attacker: asMamoswine(),
        defender: dragonite(),
        hits: THREE_HITS,
    } as const
    // 半減なしが 78〜92、半減ありが 39〜46
    const rockSlide = {
        moveId: "Rock-Slide",
        attacker: garchomp(),
        defender: dragonite(),
    } as const

    const rangeOf = (rolls: readonly number[]) => [
        Math.min(...rolls),
        Math.max(...rolls),
    ]
    const damageRangeOf = (input: CalculateDamageInput) =>
        rangeOf(calculateDamage(input))
    /** 発ごとの分布の、ダメージの最小値と最大値。 */
    const hitRangesOf = (hits: readonly DamageDistribution[] | undefined) =>
        hits?.map(({ outcomes }) =>
            rangeOf(outcomes.map(({ damage }) => damage)),
        )
    const knockOutOf = (input: CalculateDamageInput) =>
        calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.currentHp ?? DRAGONITE_MAX_HP,
        )
    /** 1 回の使用で本体が受けるダメージの最小値と最大値が、期待した範囲と一致することを確かめる。 */
    const expectReceivedInOneUse = (
        input: CalculateDamageInput,
        [minimum, maximum]: readonly [number, number],
    ) => {
        const ONE_USE = 1
        const damage = calculateKnockOutDamage(input)
        expect(
            [minimum, minimum + 1].map((hp) =>
                isKnockOutGuaranteedWithin(
                    { ...damage, maxHp: hp },
                    hp,
                    ONE_USE,
                ),
            ),
        ).toStrictEqual([true, false])
        expect(
            [maximum, maximum + 1].map((hp) =>
                isKnockOutPossibleWithin({ ...damage, maxHp: hp }, hp, ONE_USE),
            ),
        ).toStrictEqual([true, false])
    }
    /** 画面に出る百分率の小数第 1 位までで比べる桁数。 */
    const DISPLAYED_RATIO_DIGITS = 3

    it("連続技のつららばり3発は1発目だけが半減し、190〜240になること", () => {
        // 38 + 76 × 2 = 190、48 + 96 × 2 = 240
        expect(damageRangeOf(icicleSpear)).toStrictEqual([190, 240])
        const { outcomes } = calculateDamageDistribution(icicleSpear)
        expect(rangeOf(outcomes.map(({ damage }) => damage))).toStrictEqual([
            190, 240,
        ])
    })

    it("つららばり3発は確定2発・乱数1発になること", () => {
        const actual = knockOutOf(icicleSpear)
        expect(actual.guaranteedHits).toBe(2)
        expect(actual.possibleHits).toBe(1)
        expect(actual.possibleHitsProbability).toBeCloseTo(
            0.967,
            DISPLAYED_RATIO_DIGITS,
        )
    })

    it("1発だけ当たるいわなだれは39〜46のままで、2回目の使用からは半減せず確定4発・乱数3発になること", () => {
        // 2 回の最大は 46 + 92 = 138、3 回は 39 + 78 × 2 = 195 から 46 + 92 × 2 = 230、4 回の最小は 273
        expect(damageRangeOf(rockSlide)).toStrictEqual([39, 46])
        const actual = knockOutOf(rockSlide)
        expect(actual.guaranteedHits).toBe(4)
        expect(actual.possibleHits).toBe(3)
        expect(actual.possibleHitsProbability).toBeCloseTo(
            0.987,
            DISPLAYED_RATIO_DIGITS,
        )
    })

    it("HPが満タンより1少なければ、連続技の1発目から半減しないこと", () => {
        const input = {
            ...icicleSpear,
            defender: { ...dragonite(), currentHp: DRAGONITE_MAX_HP - 1 },
        }
        // 76 × 3 = 228、96 × 3 = 288
        expect(damageRangeOf(input)).toStrictEqual([228, 288])
        expect(calculateKnockOutDamage(input).fullHpHits).toBeUndefined()
    })

    it("おやこあいの2発目は半減しないこと", () => {
        const input = {
            moveId: "Dragon-Claw",
            attacker: garchomp("Parental-Bond"),
            defender: dragonite(),
        } as const
        // 1 発目は 122〜146 の半分の 61〜73、2 発目は半減なしの 1/4 の 30〜36
        expect(damageRangeOf(input)).toStrictEqual([91, 109])
        const { hits, fullHpHits } = calculateKnockOutDamage(input)
        expect(hitRangesOf(hits)?.[1]).toStrictEqual([30, 36])
        expect(hitRangesOf(fullHpHits)?.[0]).toStrictEqual([61, 73])
    })

    it("みがわりが受ける発は2回目の使用でも半減し、壊れたあとに本体が最初に受ける発も半減すること", () => {
        // みがわりの HP は 198 / 4 = 49 で、39〜46 の 1 回目では壊れず 2 回目で壊れる。
        // 本体はその次から数えて確定 4 発・乱数 3 発
        const actual = knockOutOf({
            ...rockSlide,
            defenderState: { substitute: true },
        })
        expect(actual.guaranteedHits).toBe(6)
        expect(actual.possibleHits).toBe(5)
        expect(actual.possibleHitsProbability).toBeCloseTo(
            0.987,
            DISPLAYED_RATIO_DIGITS,
        )
    })

    it("半減した最小の39でちょうど壊れるみがわりなら、確定5発・乱数4発になること", () => {
        const MINIMUM_HALVED_DAMAGE = 39
        const actual = knockOutOf({
            ...rockSlide,
            defenderState: {
                substitute: true,
                substituteHp: MINIMUM_HALVED_DAMAGE,
            },
        })
        expect(actual.guaranteedHits).toBe(5)
        expect(actual.possibleHits).toBe(4)
    })

    /** 最大 HP の 1/4 の切り捨て。 */
    const SUBSTITUTE_COST = 49
    it.each([
        // 197 は 78〜92 の 3 回で、149 は 2 回で必ず倒れ、それより 1 回少なければ倒れない
        ["満タンより1少ない", DRAGONITE_MAX_HP - 1, 4],
        [
            "みがわりを張るHPを払った直後の",
            DRAGONITE_MAX_HP - SUBSTITUTE_COST,
            3,
        ],
    ])("%s本体なら、みがわりが受ける発も本体が受ける発も半減しないこと", (_name, currentHp, uses) => {
        expect(
            knockOutOf({
                ...rockSlide,
                defender: { ...dragonite(), currentHp },
                defenderState: { substitute: true },
            }),
        ).toStrictEqual({
            guaranteedHits: uses,
            possibleHits: uses,
            possibleHitsProbability: 1,
        })
    })

    it("かたやぶりの攻撃は、みがわりが受ける発も半減しないこと", () => {
        // 1 回目の 78〜92 でみがわりが壊れ、本体は 78〜92 の 3 回で倒れる
        expect(
            knockOutOf({
                ...rockSlide,
                attacker: garchomp("Mold-Breaker"),
                defenderState: { substitute: true },
            }),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("つららばり3発の途中でみがわりが壊れたら、本体は半減した3発目だけを受けること", () => {
        // みがわり 49 は 38〜48 の 1 発目では壊れず、2 発目で壊れる
        expectReceivedInOneUse(
            { ...icicleSpear, defenderState: { substitute: true } },
            [38, 48],
        )
    })

    describe("おやこあいのドラゴンクローとみがわり", () => {
        const dragonClaw = {
            moveId: "Dragon-Claw",
            attacker: garchomp("Parental-Bond"),
            defender: dragonite(),
        } as const

        it("1発目でみがわりが壊れたら、本体が受ける2発目も半減して15〜18になること", () => {
            expectReceivedInOneUse(
                { ...dragonClaw, defenderState: { substitute: true } },
                [15, 18],
            )
        })

        it("みがわりが半減した2発で壊れるなら、本体は2回目の使用から受けて確定3発になること", () => {
            // 1 発目の最大 73 では壊れず、2 発目の 15〜18 で壊れる。
            // 本体は 61〜73 と 30〜36 を受けて 89〜107 が残り、次の 152〜182 で倒れる
            const SUBSTITUTE_HP = 74
            const damage = calculateKnockOutDamage({
                ...dragonClaw,
                defenderState: {
                    substitute: true,
                    substituteHp: SUBSTITUTE_HP,
                },
            })
            expect(calculateKnockOut(damage, DRAGONITE_MAX_HP)).toStrictEqual({
                guaranteedHits: 3,
                possibleHits: 3,
                possibleHitsProbability: 1,
            })
        })
    })

    it("すりぬけはみがわりがあっても1回目から本体に当たり、1回目が半減すること", () => {
        const input = { ...rockSlide, attacker: garchomp("Infiltrator") }
        expect(
            knockOutOf({ ...input, defenderState: { substitute: true } }),
        ).toStrictEqual(knockOutOf(rockSlide))
    })

    it("音の技はみがわりがあっても1回目から本体に当たり、1回目が半減すること", () => {
        const input = { ...rockSlide, moveId: "Hyper-Voice" } as const
        expect(calculateKnockOutDamage(input).fullHpHits).toBeDefined()
        expect(
            knockOutOf({ ...input, defenderState: { substitute: true } }),
        ).toStrictEqual(knockOutOf(input))
    })

    it("ヤチェのみは最初の1発で半減と重なって無くなり、つららばり3発が確定2発・乱数1発になること", () => {
        // 1 発目は 1/4 の 19〜24 で、19 + 76 × 2 = 171、24 + 96 × 2 = 216
        const input = {
            ...icicleSpear,
            defender: dragonite("Multiscale", "Yache-Berry"),
        }
        expect(damageRangeOf(input)).toStrictEqual([171, 216])
        const actual = knockOutOf(input)
        expect(actual.guaranteedHits).toBe(2)
        expect(actual.possibleHits).toBe(1)
        expect(actual.possibleHitsProbability).toBeCloseTo(
            0.159,
            DISPLAYED_RATIO_DIGITS,
        )
    })

    it("みがわりが受ける発は半減だけが掛かり、本体が最初に受ける発でヤチェのみと半減が重なること", () => {
        const input = {
            ...icicleSpear,
            defender: dragonite("Multiscale", "Yache-Berry"),
            defenderState: { substitute: true },
        }
        // みがわり 49 は 38〜48 の 2 発で壊れ、本体は 3 発目を受ける
        expectReceivedInOneUse(input, [19, 24])
        const { hits, item, fullHpHits, fullHpItemHits } =
            calculateKnockOutDamage(input)
        const everyHit = (range: readonly [number, number]) =>
            Array.from({ length: THREE_HITS }, () => range)
        expect(hitRangesOf(hits)).toStrictEqual(everyHit([76, 96]))
        expect(hitRangesOf(fullHpHits)).toStrictEqual(everyHit([38, 48]))
        expect(hitRangesOf(fullHpItemHits)).toStrictEqual(everyHit([19, 24]))
        expect(
            item?.kind === "reduce-hit" && hitRangesOf(item.hits),
        ).toStrictEqual(everyHit([38, 48]))
    })

    it("ステルスロックで減ってから受ける発は半減せず、いわなだれが確定2発になること", () => {
        // 198 - 49 = 149 に、半減なしの 78〜92 が 2 回当たる
        const input = { ...rockSlide, residualDamage: { stealthRock: true } }
        expect(damageRangeOf(input)).toStrictEqual([39, 46])
        expect(knockOutOf(input)).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりがあるあいだにすなあらしで減ったら、みがわりが受ける発も本体が最初に受ける発も半減しないこと", () => {
        // みがわりは 39〜46 を受けて 52〜59 が残り、本体はすなあらしの 12 で減る。
        // 2 回目の 78〜92 でみがわりが壊れ、本体は 174 から 78〜92、12、78〜92 の順に受けて -22〜6 になる。
        // みがわりが 2 回目も半減すると壊れるのは 3 回目になる
        const SUBSTITUTE_HP = 98
        const actual = knockOutOf({
            ...rockSlide,
            weatherId: "Sandstorm",
            defenderState: { substitute: true, substituteHp: SUBSTITUTE_HP },
            residualDamage: {},
        })
        expect(actual.guaranteedHits).toBe(5)
        expect(actual.possibleHits).toBe(4)
    })

    it("みがわりがあるあいだの回復で満タンに戻ったら、本体が最初に受ける発が半減すること", () => {
        // 1 回目でみがわりが壊れ、186 の本体はたべのこしの 12 で満タンの 198 に戻る。
        // 39〜46 と 78〜92 を受けるたびに 12 回復し、4 回目の前に 84〜105、5 回目の前に多くても 39 が残る。
        // 半減しなければ 4 回目までに必ず倒れる
        const LEFTOVERS_RECOVERY = 12
        const actual = knockOutOf({
            ...rockSlide,
            defender: {
                ...dragonite("Multiscale", "Leftovers"),
                currentHp: DRAGONITE_MAX_HP - LEFTOVERS_RECOVERY,
            },
            defenderState: { substitute: true },
            residualDamage: {},
        })
        expect(actual.guaranteedHits).toBe(5)
        expect(actual.possibleHits).toBe(4)
    })

    it("交代で出てきた相手へのしっぺがえしは、1回目の威力の変化と半減が別々に掛かること", () => {
        const { hits, firstUse } = calculateKnockOutDamage({
            moveId: "Payback",
            attacker: garchomp(),
            defender: dragonite(),
            isDefenderSwitchedIn: true,
            isAttackerMovingAfterDefender: true,
        })
        // 威力 50 は半減して 13〜15、威力 100 は半減なしで 51〜61
        expect(hitRangesOf(firstUse?.fullHpHits)).toStrictEqual([[13, 15]])
        expect(hitRangesOf(hits)).toStrictEqual([[51, 61]])
    })

    it("メテオビームは、使うたびに上がるとくこうを保ったまま最初の発だけが半減すること", () => {
        // とくこう 194 はランク +1 で 291、+2 で 388、基礎ダメージは 130 と 172 で、効果抜群の 2 倍が掛かる
        const { firstUse, laterUses } = calculateKnockOutDamage({
            moveId: "Meteor-Beam",
            attacker: pokemon({
                pokemonId: "Archaludon",
                sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
                natureId: "Modest",
                abilityId: "Stamina",
            }) as PokemonReal,
            defender: dragonite(),
        })
        expect(hitRangesOf(firstUse?.fullHpHits)).toStrictEqual([[110, 130]])
        expect(hitRangesOf(laterUses?.[0]?.hits)).toStrictEqual([[292, 344]])
    })

    it("急所を混ぜる確定数でも、半減は最初の発だけに掛かること", () => {
        // 急所の基礎ダメージは 24 で、半減なしが 120〜144、半減ありが 60〜72
        const { hits, fullHpHits } = calculateKnockOutDamage({
            ...icicleSpear,
            isCriticalByChance: true,
        })
        expect(hitRangesOf(hits)?.[0]).toStrictEqual([76, 144])
        expect(hitRangesOf(fullHpHits)?.[0]).toStrictEqual([38, 72])
    })

    describe("サイコフィールドでの先制技", () => {
        const extremeSpeed = (): CalculateDamageInput => ({
            moveId: "Extreme-Speed",
            attacker: garchomp(),
            defender: dragonite(),
            terrainId: "Psychic-Terrain",
        })

        it("じゅうりょくで接地して防がれるときは、どの発も0で、半減する発が無く倒せないこと", () => {
            const input = { ...extremeSpeed(), isGravity: true }
            const damage = calculateKnockOutDamage(input)
            expect(hitRangesOf(damage.hits)).toStrictEqual([
                [NO_DAMAGE, NO_DAMAGE],
            ])
            expect(damage).not.toHaveProperty("fullHpHits")
            expect(knockOutOf(input)).toStrictEqual({
                guaranteedHits: MAXIMUM_HIT_COUNT,
                possibleHits: MAXIMUM_HIT_COUNT,
                possibleHitsProbability: 0,
            })
        })

        it("接地していなければ防がれず、最初の発だけが半減すること", () => {
            // 基礎ダメージは 49 で 41〜49、半減すると 20〜24
            const { hits, fullHpHits } = calculateKnockOutDamage(extremeSpeed())
            expect(hitRangesOf(hits)).toStrictEqual([[41, 49]])
            expect(hitRangesOf(fullHpHits)).toStrictEqual([[20, 24]])
        })
    })

    it("フィルターは2発目以降にも掛かること", () => {
        // 1 発は 76〜96 の 3/4 の 57〜72
        const input = { ...icicleSpear, defender: dragonite("Filter") }
        expect(damageRangeOf(input)).toStrictEqual([171, 216])
        const { hits, fullHpHits } = calculateKnockOutDamage(input)
        expect(hitRangesOf(hits)).toStrictEqual(
            Array.from({ length: THREE_HITS }, () => [57, 72]),
        )
        expect(fullHpHits).toBeUndefined()
    })

    it.each([
        DRAGONITE_MAX_HP,
        DRAGONITE_MAX_HP - 1,
    ])("かたやぶりのドラゴンクローは、残りHPが%iでも半減せず122〜146になること", (currentHp) => {
        const input = {
            moveId: "Dragon-Claw",
            attacker: garchomp("Mold-Breaker"),
            defender: { ...dragonite(), currentHp },
        } as const
        expect(damageRangeOf(input)).toStrictEqual([122, 146])
        expect(calculateKnockOutDamage(input).fullHpHits).toBeUndefined()
    })

    it("固定ダメージのいかりのまえばは、確定数でも半減しないこと", () => {
        expect(
            calculateKnockOutDamage({ ...rockSlide, moveId: "Super-Fang" })
                .fullHpHits,
        ).toBeUndefined()
    })
})

describe("calculateDamage: ピンチ特性", () => {
    it("もうかはHPが最大の1/3以下でかえんほうしゃの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: { ...myEspathra({ abilityId: "Blaze" }), currentHp: 67 },
            defender: adRhyperior(),
        })
        const expected = [
            28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もうかはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: { ...myEspathra({ abilityId: "Blaze" }), currentHp: 68 },
            defender: adRhyperior(),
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
            attacker: { ...myEspathra({ abilityId: "Blaze" }), currentHp: 67 },
            defender: myEspathra(),
        })
        const expected = [
            34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 39, 40, 41,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しんりょくはHPが最大の1/3以下でエナジーボールの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: {
                ...myEspathra({ abilityId: "Overgrow" }),
                currentHp: 67,
            },
            defender: adRhyperior(),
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
            attacker: {
                ...myEspathra({ abilityId: "Overgrow" }),
                currentHp: 68,
            },
            defender: adRhyperior(),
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
            attacker: {
                ...myTyranitar({ abilityId: "Torrent" }),
                currentHp: 69,
            },
            defender: asMetagross(),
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
            attacker: {
                ...myTyranitar({ abilityId: "Torrent" }),
                currentHp: 70,
            },
            defender: asMetagross(),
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
            attacker: {
                ...asBasculegion({ abilityId: "Torrent" }),
                currentHp: 65,
            },
            defender: adRhyperior(),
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
            attacker: { ...myEspathra({ abilityId: "Swarm" }), currentHp: 67 },
            defender: adRhyperior(),
        })
        const expected = [
            57, 58, 59, 59, 60, 61, 61, 62, 63, 63, 64, 65, 65, 66, 67, 68,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("むしのしらせはHPが最大の1/3を超えると働かないこと", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: { ...myEspathra({ abilityId: "Swarm" }), currentHp: 68 },
            defender: adRhyperior(),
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
            attacker: { ...myEspathra({ abilityId: "Blaze" }), currentHp: 67 },
            defender: adRhyperior(),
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
            attacker: { ...myTyranitar(), status: "poison" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("もうどくのからげんきは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: { ...myTyranitar(), status: "badly-poisoned" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("まひのからげんきは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: { ...myTyranitar(), status: "paralysis" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("やけどのからげんきは2倍になりやけどの半減も受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: { ...myTyranitar(), status: "burn" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeDoubled)
    })

    it("ねむりのからげんきは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: { ...myTyranitar(), status: "sleep" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("こおりのからげんきは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: { ...myTyranitar(), status: "freeze" },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(facadeBase)
    })

    it("からげんきは相手の状態異常では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: myTyranitar(),
            defender: { ...hdHippowdon(), status: "poison" },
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
            defender: { ...hdHippowdon(), status: "poison" },
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("ねむりの相手へのたたりめも威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), status: "sleep" },
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("こおりの相手へのたたりめも威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), status: "freeze" },
        })
        expect(actual).toStrictEqual(hexDoubled)
    })

    it("たたりめは自分の状態異常では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Hex",
            attacker: { ...myEspathra(), status: "poison" },
            defender: hdHippowdon(),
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
            defender: { ...hdHippowdon(), status: "poison" },
        })
        expect(actual).toStrictEqual(venoshockDoubled)
    })

    it("もうどくの相手へのベノムショックは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), status: "badly-poisoned" },
        })
        expect(actual).toStrictEqual(venoshockDoubled)
    })

    it("やけどの相手へのベノムショックは素の威力のままであること", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), status: "burn" },
        })
        expect(actual).toStrictEqual(venoshockBase)
    })

    it("状態依存でない技は相手の状態異常で威力が変わらないこと", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra(),
                defender: { ...hdHippowdon(), status: "poison" },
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
        42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50,
    ]
    const bodySlamDoubled = [
        84, 86, 86, 88, 88, 90, 90, 92, 92, 94, 94, 96, 96, 98, 98, 100,
    ]
    const dragonClawBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]

    it("ちいさくなる状態でなければのしかかりは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodySlamBase)
    })

    it("ちいさくなる状態の相手にのしかかりは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            defenderState: { minimized: true },
        })
        expect(actual).toStrictEqual(bodySlamDoubled)
    })

    it("ちいさくなる状態でもドラゴンクローは素のダメージのままであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            defenderState: { minimized: true },
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("リフレクターとちいさくなるは補正値の積で1回だけ丸められること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            defenderState: { minimized: true },
            screens: { isReflect: true },
        })
        expect(actual).toStrictEqual(bodySlamBase)
    })
})

describe("calculateDamage: まもり状態", () => {
    const a238MegaExcadrill = () =>
        megaPokemon({
            pokemonId: "Excadrill",
            sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Adamant",
            abilityId: NO_ABILITY_ID,
            itemId: "Excadrite",
        }) as PokemonReal
    const b80Vaporeon = () =>
        pokemon({
            pokemonId: "Vaporeon",
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId: NO_ABILITY_ID,
        }) as PokemonReal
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

    it("かんつうドリルはダブルの壁と合算して1/4を掛け、実機の27が最大乱数で出ること", () => {
        // 実機での検証結果の条件。A238 のメガドリュウズのあなをほるを、B80 のシャワーズへ。ダブルでリフレクターあり
        const attacker = a238MegaExcadrill()
        const defender = b80Vaporeon()
        expect(attacker.realStats.a).toBe(238)
        expect(defender.realStats.b).toBe(80)

        const actual = calculateDamage({
            moveId: "Dig",
            attacker,
            defender,
            battleFormat: "doubles",
            screens: { isReflect: true },
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual([
            23, 23, 23, 23, 24, 24, 24, 24, 25, 25, 25, 25, 26, 26, 26, 27,
        ])
    })

    it("かんつうドリルはほかのダメージ補正が無ければ1/4だけを掛け、実機の35が出ること", () => {
        // 実機での検証結果の条件。A238 のメガドリュウズのあなをほるを、B80 のシャワーズへ
        const attacker = a238MegaExcadrill()
        const defender = b80Vaporeon()
        expect(attacker.realStats.a).toBe(238)
        expect(defender.realStats.b).toBe(80)

        const actual = calculateDamage({
            moveId: "Dig",
            attacker,
            defender,
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual([
            34, 34, 34, 35, 35, 35, 36, 36, 37, 37, 37, 38, 38, 38, 39, 40,
        ])
    })

    it.each([
        {
            name: "ルカリオのフェイント",
            moveId: "Feint",
            attacker: unboostedPokemon("Lucario", "Steadfast"),
            expected: [
                13, 13, 13, 14, 14, 14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16,
            ],
        },
        {
            name: "ドラパルトのゴーストダイブ",
            moveId: "Phantom-Force",
            attacker: unboostedPokemon("Dragapult", "Clear-Body"),
            expected: [
                63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75,
            ],
        },
        {
            name: "サーナイトのみらいよち",
            moveId: "Future-Sight",
            attacker: unboostedPokemon("Gardevoir", "Synchronize"),
            expected: [
                82, 82, 84, 85, 85, 87, 88, 88, 90, 91, 91, 93, 94, 94, 96, 97,
            ],
        },
        {
            name: "ふかしのこぶしのメガゴルーグのゴーストダイブ",
            moveId: "Phantom-Force",
            attacker: megaGolurk(),
            expected: [
                79, 81, 81, 82, 84, 84, 85, 85, 87, 88, 88, 90, 91, 91, 93, 94,
            ],
        },
    ] as const)("$name は、まもり状態の相手にもまもっていない相手と同じダメージになること", ({
        moveId,
        attacker,
        expected,
    }) => {
        const input = {
            moveId,
            attacker,
            defender: unboostedPokemon("Dragonite", "Inner-Focus"),
        }
        expect(
            calculateDamage({ ...input, defenderState: { protected: true } }),
        ).toStrictEqual(expected)
        expect(calculateDamage(input)).toStrictEqual(expected)
    })

    it("ふかしのこぶしのメガゴルーグのシャドーパンチは、まもり状態の相手に1/4になること", () => {
        const actual = calculateDamage({
            moveId: "Shadow-Punch",
            attacker: megaGolurk(),
            defender: unboostedPokemon("Dragonite", "Inner-Focus"),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual([
            13, 13, 14, 14, 14, 14, 14, 14, 14, 15, 15, 15, 15, 16, 16, 16,
        ])
    })

    it("まもり状態のノーマルタイプにゴーストダイブは効かないこと", () => {
        const actual = calculateDamage({
            moveId: "Phantom-Force",
            attacker: unboostedPokemon("Dragapult", "Clear-Body"),
            defender: unboostedPokemon("Snorlax", "Immunity"),
            defenderState: { protected: true },
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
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
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]

    it("無防備状態でなければドラゴンクローは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("無防備状態の相手にドラゴンクローは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            defenderState: { defenseless: true },
        })
        const expected = [
            79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94,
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

describe("calculateDamage: はりこみ", () => {
    const dragonClawBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]
    const luminaCrashBase = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]

    it("交代で出てきた対象へのドラゴンクローは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
            isDefenderSwitchedIn: true,
        })
        const expected = [
            78, 79, 80, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("交代で出てきていない対象へのドラゴンクローは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
            isDefenderSwitchedIn: false,
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("交代の指定が無いドラゴンクローも素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("交代で出てきた対象へのルミナコリジョンも2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
            isDefenderSwitchedIn: true,
        })
        const expected = [
            88, 90, 90, 91, 93, 94, 94, 96, 97, 97, 99, 100, 100, 102, 103, 105,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("交代で出てきていない対象へのルミナコリジョンは素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
            isDefenderSwitchedIn: false,
        })
        expect(actual).toStrictEqual(luminaCrashBase)
    })

    it("交代の指定が無いルミナコリジョンも素のダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(luminaCrashBase)
    })

    it("防御側のはりこみは攻撃を2倍にしないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Stakeout" }),
            isDefenderSwitchedIn: true,
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("はりこみの2倍はてだすけで上がった威力ではなく攻撃に掛かること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: asMetagross({ abilityId: "Stakeout" }),
            defender: hdHippowdon(),
            isDefenderSwitchedIn: true,
            isHelpingHand: true,
        })
        const expected = [
            127, 129, 130, 132, 133, 135, 136, 138, 139, 141, 142, 144, 145,
            147, 148, 150,
        ]
        expect(actual).toStrictEqual(expected)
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

    it("自分のメガストーンを持つメガシンカ後の相手へのはたきおとすは持ち物が無いときと同じダメージであること", () => {
        const holdingOwnMegaStone = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: salamenceOf("Mega-Salamence", "Aerilate", "Salamencite"),
        })
        const holdingNothing = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: salamenceOf("Mega-Salamence", "Aerilate"),
        })
        expect(holdingOwnMegaStone).toStrictEqual(holdingNothing)
    })

    it("はたきおとすの1.5倍とてだすけは掛け合わせて2.25倍になること", () => {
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

describe("calculateDamage: このターンの状況で威力が2倍になる技", () => {
    const assuranceBase = [
        42, 42, 42, 44, 44, 44, 44, 46, 46, 46, 46, 48, 48, 48, 48, 50,
    ]

    it("相手がまだダメージを受けていないダメおしは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Assurance",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(assuranceBase)
    })

    it("相手がこのターン既にダメージを受けたダメおしは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Assurance",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            isDefenderDamagedThisTurn: true,
        })
        const expected = [
            80, 82, 82, 84, 84, 86, 86, 88, 88, 90, 90, 92, 92, 94, 94, 96,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ダメおしは自分の被弾では2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Assurance",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            isAttackerDamagedThisTurn: true,
        })
        expect(actual).toStrictEqual(assuranceBase)
    })

    it("能力が下がっていないうっぷんばらしは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        const expected = [
            52, 52, 52, 54, 54, 54, 56, 56, 56, 58, 58, 58, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("このターン能力を下げられたうっぷんばらしは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            isAttackerRanksLoweredThisTurn: true,
        })
        const expected = [
            102, 102, 104, 104, 106, 108, 108, 110, 110, 112, 114, 114, 116,
            116, 118, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("他のポケモンが使っていないりんしょうは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Round",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            22, 23, 23, 23, 24, 24, 24, 24, 25, 25, 25, 25, 26, 26, 26, 27,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("他のポケモンが先に使ったりんしょうは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Round",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            isMoveAlreadyUsedThisTurn: true,
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("おやこあいのダメおし", () => {
    /** 能力ポイント 0・がんばりやのメガガルーラ。こうげき 145 */
    const megaKangaskhan = (abilityId: AbilityId) =>
        pokemon({
            pokemonId: "Mega-Kangaskhan",
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    /** 能力ポイント 0・がんばりやのカイリュー。HP 166・ぼうぎょ 115 */
    const dragonite = pokemon({
        pokemonId: "Dragonite",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Inner-Focus",
    }) as PokemonReal
    const assurance = {
        moveId: "Assurance",
        attacker: megaKangaskhan("Parental-Bond"),
        defender: dragonite,
    } as const
    const knockOutOf = (input: CalculateDamageInput) =>
        calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.realStats.h,
        )

    it("1発目が本体に当たると、2発目だけ威力が2倍になること", () => {
        // 威力 60 の基礎ダメージは 35 で、1 発目は 29〜35。威力 120 の基礎ダメージは 68 で、2 発目は 1/4 の 14〜17
        const expected = [
            43, 44, 44, 44, 46, 46, 46, 47, 47, 47, 49, 49, 49, 50, 50, 52,
        ]
        expect(calculateDamage(assurance)).toStrictEqual(expected)
    })

    it("2回目以降の使用でも1発目は等倍、2発目は2倍で数え、確定4発になること", () => {
        // 3 回の最大 52 × 3 = 156 は HP 166 に届かず、4 回の最小 43 × 4 = 172 で必ず倒れる
        expect(knockOutOf(assurance)).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("2発目の威力だけが120になり、威力補正は変わらないこと", () => {
        const BASE_POWER = 60
        const DOUBLED_POWER = 120
        const NO_POWER_MODIFIER = 1
        expect(calculateDamageFactors(assurance)?.formula?.hits).toStrictEqual([
            { power: BASE_POWER, powerModifier: NO_POWER_MODIFIER },
            { power: DOUBLED_POWER, powerModifier: NO_POWER_MODIFIER },
        ])
    })

    describe("みがわり", () => {
        /** 張った直後のみがわりの残り HP。最大 HP 166 の 1/4 */
        const FRESH_SUBSTITUTE_HP = 41
        const ROLL_COMBINATIONS = ROLL_COUNT ** 2
        /** 1 発目の最小 29 は乱数 16 個のうち 1 個、2 発目の最小 7 は 4 個 */
        const SURVIVING_COMBINATIONS = 4
        const behindSubstitute = (substituteHp: number) => ({
            ...assurance,
            defenderState: { substitute: true, substituteHp },
        })

        it.each([
            {
                // 1 回目に本体が受けるのは 7〜9 で、4 回の最大 9 + 52 × 3 = 165 は HP 166 に 1 足りず、5 回の最小 7 + 43 × 4 = 179 で必ず倒れる
                name: "1発目で必ず壊れるみがわりなら、本体が受ける2発目は等倍になること",
                substituteHp: 1,
                guaranteedHits: 5,
                possibleHits: 5,
                probability: 1,
            },
            {
                // 等倍の 2 発の最小は 29 + 7 = 36
                name: "等倍の2発の最小と同じ残りHPのみがわりは、1回目の使用で必ず壊れること",
                substituteHp: 36,
                guaranteedHits: 5,
                possibleHits: 5,
                probability: 1,
            },
            {
                // 1 回目に残るのは 2 発とも最小の組み合わせだけで、残った次の使用から数えると 5 回では倒れない
                name: "等倍の2発の最小より残りHPが1多いみがわりは、1回目の使用で残ることがあること",
                substituteHp: 37,
                guaranteedHits: 6,
                possibleHits: 5,
                probability: 1 - SURVIVING_COMBINATIONS / ROLL_COMBINATIONS,
            },
            {
                // 確率は、みがわりの残り HP・本体の残り HP・本体が 1 発目を受けたかを状態に持つ別の計算で求めた
                name: "張った直後のみがわりなら、確定6発・乱数5発になること",
                substituteHp: FRESH_SUBSTITUTE_HP,
                guaranteedHits: 6,
                possibleHits: 5,
                probability: 0.33984375,
            },
        ])("$name", ({
            substituteHp,
            guaranteedHits,
            possibleHits,
            probability,
        }) => {
            const PROBABILITY_DIGITS = 12
            const knockOut = knockOutOf(behindSubstitute(substituteHp))
            expect(knockOut.guaranteedHits).toBe(guaranteedHits)
            expect(knockOut.possibleHits).toBe(possibleHits)
            expect(knockOut.possibleHitsProbability).toBeCloseTo(
                probability,
                PROBABILITY_DIGITS,
            )
        })

        it("みがわりがあるときだけ、みがわりが受けた発の数で分布を分けること", () => {
            expect(
                calculateKnockOutDamage(behindSubstitute(FRESH_SUBSTITUTE_HP)),
            ).toHaveProperty("usesBySubstituteHits")
            expect(calculateKnockOutDamage(assurance)).not.toHaveProperty(
                "usesBySubstituteHits",
            )
        })

        it("相手がすでにダメージを受けていれば、みがわりがあっても分布を分けないこと", () => {
            expect(
                calculateKnockOutDamage({
                    ...behindSubstitute(FRESH_SUBSTITUTE_HP),
                    isDefenderDamagedThisTurn: true,
                }),
            ).not.toHaveProperty("usesBySubstituteHits")
        })
    })

    it("相手がすでにダメージを受けていれば、1発目も2発目も威力が2倍になること", () => {
        // 威力 120 の基礎ダメージは 68 で、1 発目は 57〜68、2 発目は 1/4 の 14〜17。
        // 2 回の最大 170 は HP 166 に届き、3 回の最小 213 で必ず倒れる
        const input = { ...assurance, isDefenderDamagedThisTurn: true }
        const expected = [
            71, 72, 73, 73, 75, 76, 76, 77, 78, 78, 80, 81, 81, 82, 83, 85,
        ]
        expect(calculateDamage(input)).toStrictEqual(expected)
        expect(knockOutOf(input)).toMatchObject({
            guaranteedHits: 3,
            possibleHits: 2,
        })
    })

    it("おやこあい以外のとくせいなら、威力60の1発だけになり、みがわりが受けた発の数で分布を分けないこと", () => {
        // 威力 60 の基礎ダメージは 35
        const input = {
            ...assurance,
            attacker: megaKangaskhan("Scrappy"),
            defenderState: { substitute: true },
        }
        const expected = [
            29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 33, 34, 34, 35,
        ]
        expect(calculateDamage(input)).toStrictEqual(expected)
        expect(calculateKnockOutDamage(input)).not.toHaveProperty(
            "usesBySubstituteHits",
        )
    })
})

describe("calculateDamage: うっぷんばらしの接触", () => {
    // 能力ポイント 0・がんばりやのガブリアス（A150）が、能力ポイント 0・がんばりやのカビゴン（B85）に撃つ。
    // タイプ一致でも抜群でもない
    const ZERO_STAT_POINTS = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const build = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({
            pokemonId,
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal

    it("かたいツメのうっぷんばらしは威力が1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: build("Garchomp", "Tough-Claws"),
            defender: build("Snorlax", "Immunity"),
        })
        const expected = [
            66, 67, 67, 68, 69, 70, 70, 71, 72, 73, 74, 74, 75, 76, 77, 78,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("このターン能力を下げられたかたいツメのうっぷんばらしは、2倍と1.3倍の両方が掛かること", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: build("Garchomp", "Tough-Claws"),
            defender: build("Snorlax", "Immunity"),
            isAttackerRanksLoweredThisTurn: true,
        })
        const expected = [
            130, 131, 133, 134, 136, 137, 139, 140, 142, 143, 145, 146, 148,
            149, 151, 153,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もふもふの相手にはうっぷんばらしが半減すること", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: build("Garchomp", "Rough-Skin"),
            defender: build("Snorlax", "Fluffy"),
        })
        const expected = [
            25, 25, 26, 26, 26, 27, 27, 27, 27, 28, 28, 28, 29, 29, 29, 30,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("えんかくのうっぷんばらしは接触しないので、もふもふの相手にも半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Lash-Out",
            attacker: build("Garchomp", "Long-Reach"),
            defender: build("Snorlax", "Fluffy"),
        })
        const expected = [
            51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 前のターンの失敗で威力が2倍になる技", () => {
    it("前のターンに失敗していないじだんだは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Stomping-Tantrum",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("前のターンに技が失敗したじだんだは2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Stomping-Tantrum",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            isAttackerMoveFailedLastTurn: true,
        })
        const expected = [
            152, 152, 156, 156, 158, 162, 162, 164, 164, 168, 170, 170, 174,
            174, 176, 180,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("前のターンに失敗していないやけっぱちは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Temper-Flare",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        const expected = [
            52, 52, 52, 54, 54, 54, 56, 56, 56, 58, 58, 58, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("前のターンに技が失敗したやけっぱちも2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Temper-Flare",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            isAttackerMoveFailedLastTurn: true,
        })
        const expected = [
            102, 102, 104, 104, 106, 108, 108, 110, 110, 112, 114, 114, 116,
            116, 118, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 回数で威力が上がる技", () => {
    const rageFistBase = [
        34, 36, 36, 36, 36, 36, 38, 38, 38, 38, 38, 40, 40, 40, 40, 42,
    ]
    const rageFistMaxPower = [
        232, 234, 238, 240, 242, 246, 248, 252, 254, 256, 260, 262, 264, 268,
        270, 274,
    ]
    const lastRespectsBase = [
        34, 36, 36, 36, 36, 36, 38, 38, 38, 38, 38, 40, 40, 40, 40, 42,
    ]

    it("被弾回数の指定が無いふんどのこぶしは威力50であること", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(rageFistBase)
    })

    it("被弾回数が0のふんどのこぶしも威力50であること", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            timesHit: 0,
        })
        expect(actual).toStrictEqual(rageFistBase)
    })

    it("被弾回数が1のふんどのこぶしは威力100になること", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            timesHit: 1,
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("被弾回数が6のふんどのこぶしは威力350になること", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            timesHit: 6,
        })
        expect(actual).toStrictEqual(rageFistMaxPower)
    })

    it("被弾回数が7でもふんどのこぶしは威力350で頭打ちになること", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            timesHit: 7,
        })
        expect(actual).toStrictEqual(rageFistMaxPower)
    })

    it("ふんどのこぶしはひんし数では威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Rage-Fist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            faintedAllies: 2,
        })
        expect(actual).toStrictEqual(rageFistBase)
    })

    it("ひんし数の指定が無いおはかまいりは威力50であること", () => {
        const actual = calculateDamage({
            moveId: "Last-Respects",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(lastRespectsBase)
    })

    it("ひんし数が1のおはかまいりは威力100になること", () => {
        const actual = calculateDamage({
            moveId: "Last-Respects",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            faintedAllies: 1,
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ひんし数が2のおはかまいりは威力150になること", () => {
        const actual = calculateDamage({
            moveId: "Last-Respects",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            faintedAllies: 2,
        })
        const expected = [
            102, 102, 104, 104, 106, 108, 108, 110, 110, 112, 114, 114, 116,
            116, 118, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おはかまいりは被弾回数では威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Last-Respects",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            timesHit: 1,
        })
        expect(actual).toStrictEqual(lastRespectsBase)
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
            attacker: { ...myEspathra(), currentHp: 101 },
            defender: hdHippowdon(),
        })
        const expected = [
            28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が67のふんかは威力が49になること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: { ...myEspathra(), currentHp: 67 },
            defender: hdHippowdon(),
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が1のふんかは威力が下限の1になること", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: { ...myEspathra(), currentHp: 1 },
            defender: hdHippowdon(),
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]
        expect(actual).toStrictEqual(expected)
    })

    it("ふんかは相手の残り HP では威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Eruption",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), currentHp: 1 },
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
            attacker: { ...myEspathra(), currentHp: 101 },
            defender: hdHippowdon(),
        })
        const expected = [
            56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64, 64, 64, 66, 66, 68,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("満タンのドサイドンへのハードプレスは威力100であること", () => {
        const actual = calculateDamage({
            moveId: "Hard-Press",
            attacker: myTyranitar(),
            defender: adRhyperior(),
        })
        const expected = [
            100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114,
            114, 116, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が100のドサイドンへのハードプレスは威力が52になること", () => {
        const actual = calculateDamage({
            moveId: "Hard-Press",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), currentHp: 100 },
        })
        const expected = [
            54, 54, 54, 56, 56, 56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP が1のドサイドンへのハードプレスは威力が下限の1になること", () => {
        const actual = calculateDamage({
            moveId: "Hard-Press",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), currentHp: 1 },
        })
        const expected = [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 残り HP の段階で威力が変わる技", () => {
    const reversalPower20 = [
        12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 15,
    ]
    const reversalPower40 = [
        24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28,
    ]
    const reversalPower80 = [
        46, 46, 48, 48, 48, 49, 49, 51, 51, 51, 52, 52, 52, 54, 54, 55,
    ]
    const reversalPower100 = [
        58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69,
    ]
    const reversalPower150 = [
        85, 87, 88, 88, 90, 91, 91, 93, 94, 94, 96, 97, 97, 99, 100, 102,
    ]
    const reversalPower200 = [
        114, 115, 117, 118, 120, 121, 121, 123, 124, 126, 127, 129, 130, 132,
        133, 135,
    ]

    it("残り HP の指定が無いきしかいせいは威力20であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: hdSirfetchd(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower20)
    })

    it("残り HP が117のきしかいせいも威力20であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 117 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower20)
    })

    it("残り HP が116のきしかいせいは威力40になること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 116 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower40)
    })

    it("残り HP が60のきしかいせいも威力40であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 60 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower40)
    })

    it("残り HP が59のきしかいせいは威力80になること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 59 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower80)
    })

    it("残り HP が36のきしかいせいも威力80であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 36 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower80)
    })

    it("残り HP が35のきしかいせいは威力100になること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 35 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower100)
    })

    it("残り HP が18のきしかいせいも威力100であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 18 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower100)
    })

    it("残り HP が17のきしかいせいは威力150になること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 17 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower150)
    })

    it("残り HP が8のきしかいせいも威力150であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 8 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower150)
    })

    it("残り HP が7のきしかいせいは威力200になること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 7 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower200)
    })

    it("残り HP が1のきしかいせいも威力200であること", () => {
        const actual = calculateDamage({
            moveId: "Reversal",
            attacker: { ...hdSirfetchd(), currentHp: 1 },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(reversalPower200)
    })

    it("残り HP が1のじたばたは威力200になること", () => {
        const actual = calculateDamage({
            moveId: "Flail",
            attacker: {
                ...asScizor({ abilityId: "Light-Metal" }),
                currentHp: 1,
            },
            defender: hdHippowdon(),
        })
        const expected = [
            98, 99, 100, 102, 103, 104, 105, 106, 107, 109, 110, 111, 112, 113,
            114, 116,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("残り HP の指定が無いじたばたは威力20であること", () => {
        const actual = calculateDamage({
            moveId: "Flail",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
        })
        const expected = [
            11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 13,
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
            attacker: { ...csPikachu(), ranks: { s: -6 } },
            defender: hdCorviknight(),
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まひした攻撃側のエレキボールは素早さが半分になること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: { ...csPikachu(), status: "paralysis" },
            defender: hdCorviknight(),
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
            defender: { ...hdCorviknight(), status: "paralysis" },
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
            defender: { ...hdCorviknight(), ranks: { s: -6 } },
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

describe("calculateDamage: イッカネズミの 2 つのすがた", () => {
    const asMaushold = (pokemonId: PokemonId) =>
        pokemon({
            pokemonId,
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Jolly",
            abilityId: "Technician",
        }) as PokemonReal

    it("体重に関係しない技を撃つとき 4 ひきかぞくのダメージが 3 びきかぞくと同じであること", () => {
        const damageFrom = (pokemonId: PokemonId) =>
            calculateDamage({
                moveId: "Double-Edge",
                attacker: asMaushold(pokemonId),
                defender: hdHippowdon(),
            })
        expect(damageFrom("Maushold-Family-of-Four")).toStrictEqual(
            damageFrom("Maushold"),
        )
    })

    it("体重に関係しない技を受けるとき 4 ひきかぞくのダメージが 3 びきかぞくと同じであること", () => {
        const damageTo = (pokemonId: PokemonId) =>
            calculateDamage({
                moveId: "Earthquake",
                attacker: myTyranitar(),
                defender: asMaushold(pokemonId),
            })
        expect(damageTo("Maushold-Family-of-Four")).toStrictEqual(
            damageTo("Maushold"),
        )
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
            attacker: { ...myEspathra(), ranks: { c: 2 } },
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("下がった能力ランクはアシストパワーの威力を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Stored-Power",
            attacker: { ...myEspathra(), ranks: { c: 2, b: -2 } },
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 技の性質で威力が上がるとくせい", () => {
    it("がんじょうあごバンギラスのかみくだくは1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Crunch",
            attacker: myTyranitar({ abilityId: "Strong-Jaw" }),
            defender: hdHippowdon(),
        })
        const expected = [
            88, 90, 90, 91, 93, 94, 94, 96, 97, 97, 99, 100, 100, 102, 103, 105,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガランチャークエスパトラのはどうだんは1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Aura-Sphere",
            attacker: myEspathra({ abilityId: "Mega-Launcher" }),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きれあじメタグロスのサイコカッターは1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Psycho-Cut",
            attacker: asMetagross({ abilityId: "Sharpness" }),
            defender: hdHippowdon(),
        })
        const expected = [
            79, 81, 81, 82, 84, 84, 85, 85, 87, 88, 88, 90, 91, 91, 93, 94,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てつのこぶしバンギラスのドレインパンチは1.2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Drain-Punch",
            attacker: myTyranitar({ abilityId: "Iron-Fist" }),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すてみバンギラスのウェーブタックルは1.2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar({ abilityId: "Reckless" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
        })
        const expected = [
            216, 219, 219, 222, 225, 228, 231, 234, 237, 237, 240, 243, 246,
            249, 252, 255,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すてみバンギラスのとびひざげりは1.2倍になること", () => {
        const actual = calculateDamage({
            moveId: "High-Jump-Kick",
            attacker: myTyranitar({ abilityId: "Reckless" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
        })
        const expected = [
            117, 118, 120, 120, 121, 123, 124, 126, 127, 129, 130, 132, 133,
            135, 136, 138,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたいツメバンギラスのドラゴンクローは1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Tough-Claws" }),
            defender: adRhyperior({ abilityId: "Solid-Rock" }),
        })
        const expected = [
            52, 53, 53, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60, 60, 61, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("パンクロッククエスパトラのハイパーボイスは1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Punk-Rock" }),
            defender: hdHippowdon(),
        })
        const expected = [
            44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちからずくクエスパトラのかえんほうしゃは1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Sheer-Force" }),
            defender: hdCorviknight(),
        })
        const expected = [
            78, 80, 80, 82, 82, 84, 84, 86, 86, 88, 88, 90, 90, 92, 92, 94,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちからずくクエスパトラのぶきみなじゅもんは1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Eerie-Spell",
            attacker: myEspathra({ abilityId: "Sheer-Force" }),
            defender: hdHippowdon(),
        })
        const expected = [
            58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなのちからバンギラスのじしんはすなあらしで1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar({ abilityId: "Sand-Force" }),
            defender: hdHippowdon(),
            weatherId: "Sandstorm",
        })
        const expected = [
            63, 64, 65, 66, 66, 67, 68, 69, 69, 70, 71, 72, 72, 73, 74, 75,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなあらしでないすなのちからは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar({ abilityId: "Sand-Force" }),
            defender: hdHippowdon(),
        })
        const expected = [
            49, 49, 50, 51, 51, 52, 52, 53, 53, 54, 55, 55, 56, 56, 57, 58,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: ちからずくのいっちょうあがり", () => {
    // こうげき 120 → ぼうぎょ 115。どの計算もドラゴン → ドラゴン・じめんの 2 倍
    const orderUp = (abilityId: AbilityId, itemId?: ItemId) =>
        calculateDamage({
            moveId: "Order-Up",
            attacker: {
                ...zeroSpBuild("Dondozo", abilityId),
                ...(itemId !== undefined && { itemId }),
            },
            defender: zeroSpBuild("Garchomp", "Rough-Skin"),
        })

    it("ちからずくのいっちょうあがりは威力が1.3倍になること", () => {
        // 威力 80 × 1.3 = 104。22 × 104 × 120 / 115 / 50 + 2 = 49
        expect(orderUp("Sheer-Force")).toStrictEqual([
            82, 84, 84, 86, 86, 88, 88, 90, 90, 92, 92, 94, 94, 96, 96, 98,
        ])
    })

    it("ちからずくのいっちょうあがりには、いのちのたまの1.3倍も重ねて掛かること", () => {
        // 上の値の 5324/4096 倍
        expect(orderUp("Sheer-Force", "Life-Orb")).toStrictEqual([
            107, 109, 109, 112, 112, 114, 114, 117, 117, 120, 120, 122, 122,
            125, 125, 127,
        ])
    })

    it("ちからずくでなければ、いのちのたまの1.3倍だけが掛かること", () => {
        // 威力 80 で 22 × 80 × 120 / 115 / 50 + 2 = 38。2 倍の 64〜76 に 5324/4096 を掛ける
        expect(orderUp("Unaware", "Life-Orb")).toStrictEqual([
            83, 83, 86, 86, 86, 88, 88, 88, 91, 91, 94, 94, 94, 96, 96, 99,
        ])
    })
})

describe("calculateDamage: ちからずくの対象外の技", () => {
    // 能力ポイント 0・がんばりやのガブリアス（A150 C100）が、
    // 能力ポイント 0・がんばりやのカビゴン（B85 D130）に撃つ。どちらの技もタイプ一致でも抜群でもない
    const ZERO_STAT_POINTS = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const build = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({
            pokemonId,
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal

    it("ちからずくのくちばしキャノンは威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Beak-Blast",
            attacker: build("Garchomp", "Sheer-Force"),
            defender: build("Snorlax", "Immunity"),
        })
        const expected = [
            80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちからずくのクリアスモッグは威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Clear-Smog",
            attacker: build("Garchomp", "Sheer-Force"),
            defender: build("Snorlax", "Immunity"),
        })
        const expected = [
            15, 15, 15, 15, 16, 16, 16, 16, 16, 16, 17, 17, 17, 17, 17, 18,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: テクニシャン", () => {
    it("テクニシャンハッサムのねこだましは威力60以下で1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        const expected = [
            30, 30, 31, 31, 32, 32, 32, 33, 33, 33, 34, 34, 34, 35, 35, 36,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("テクニシャンハッサムのサイコカッターは威力70なので素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Psycho-Cut",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        const expected = [
            35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 40, 40, 41, 41, 42,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("テクニシャンのトリプルアクセルは3回とも1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Triple-Axel",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        const expected = [
            182, 182, 186, 186, 190, 192, 194, 196, 198, 198, 204, 204, 206,
            208, 210, 216,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("テクニシャンのゆきなだれは威力60で1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        const expected = [
            90, 90, 92, 92, 94, 94, 96, 96, 98, 98, 100, 100, 102, 102, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("被弾して威力120になったゆきなだれは1.5倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: asScizor(),
            defender: hdHippowdon(),
            isAttackerDamagedThisTurn: true,
        })
        const expected = [
            118, 120, 120, 122, 124, 126, 126, 128, 130, 130, 132, 134, 134,
            136, 138, 140,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: こんじょう", () => {
    const gutsBoosted = [
        60, 61, 61, 62, 63, 63, 64, 65, 66, 66, 67, 68, 68, 69, 70, 71,
    ]
    const burnedSpecial = [
        17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20,
    ]

    it("やけどのこんじょうはドラゴンクローの攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: { ...myTyranitar({ abilityId: "Guts" }), status: "burn" },
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(gutsBoosted)
    })

    it("どくのこんじょうも攻撃を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: {
                ...myTyranitar({ abilityId: "Guts" }),
                status: "poison",
            },
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(gutsBoosted)
    })

    it("状態異常でないこんじょうは攻撃を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Guts" }),
            defender: adRhyperior(),
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こんじょうは特殊技の攻撃を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: { ...myTyranitar({ abilityId: "Guts" }), status: "burn" },
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(burnedSpecial)
    })

    it("やけどは特殊技のダメージを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: { ...myTyranitar(), status: "burn" },
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(burnedSpecial)
    })
})

describe("calculateDamage: ちからもち・ヨガパワー", () => {
    const doubledAttack = [
        79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94,
    ]
    const specialBase = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]

    it("ちからもちはドラゴンクローの攻撃を2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Huge-Power" }),
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(doubledAttack)
    })

    it("ヨガパワーも攻撃を2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Pure-Power" }),
            defender: adRhyperior(),
        })
        expect(actual).toStrictEqual(doubledAttack)
    })

    it("ちからもちは特殊技の攻撃を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Huge-Power" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(specialBase)
    })

    it("ヨガパワーも特殊技の攻撃を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Pure-Power" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(specialBase)
    })
})

describe("calculateDamage: サンパワー", () => {
    const specialBase = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]

    it("にほんばれのサンパワーはルミナコリジョンの特攻を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Solar-Power" }),
            defender: hdHippowdon(),
            weatherId: "Sunny",
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("天候が無いサンパワーは特攻を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Solar-Power" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(specialBase)
    })

    it("あめのサンパワーは特攻を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Solar-Power" }),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        expect(actual).toStrictEqual(specialBase)
    })

    it("にほんばれのサンパワーは物理技の攻撃を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Solar-Power" }),
            defender: adRhyperior(),
            weatherId: "Sunny",
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: すいほう", () => {
    it("すいほうはウェーブタックルのこうげきを2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar({ abilityId: "Water-Bubble" }),
            defender: hdHippowdon(),
        })
        const expected = [
            234, 236, 240, 242, 244, 248, 250, 252, 256, 258, 262, 264, 266,
            270, 272, 276,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すいほうを持たないウェーブタックルは素の威力であること", () => {
        const actual = calculateDamage({
            moveId: "Wave-Crash",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        const expected = [
            118, 120, 120, 122, 124, 126, 126, 128, 130, 130, 132, 134, 134,
            136, 138, 140,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すいほうはみず以外の技のこうげきを上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Water-Bubble" }),
            defender: hdHippowdon(),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })

    describe("オニシズクモの技", () => {
        const aAraquanid = (itemId?: ItemId) =>
            pokemon({
                pokemonId: "Araquanid",
                sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Adamant",
                abilityId: "Water-Bubble",
                ...(itemId !== undefined && { itemId }),
            }) as PokemonReal
        const kingambit = zeroSpBuild("Kingambit", "Defiant")

        it("てだすけの1.5倍は威力に、すいほうの2倍はこうげきに掛けて別々に丸めること", () => {
            // 威力 85 × 1.5 = 127.5 → 127、こうげき 134 × 2 = 268、ぼうぎょ 140。
            // 22 × 127 × 268 / 140 / 50 + 2 = 108。乱数のあとにタイプ一致の 1.5 倍で 136〜162
            expect(
                calculateDamage({
                    moveId: "Liquidation",
                    attacker: aAraquanid(),
                    defender: kingambit,
                    battleFormat: "doubles",
                    isHelpingHand: true,
                }),
            ).toStrictEqual([
                136, 138, 139, 142, 144, 145, 147, 148, 150, 151, 153, 154, 156,
                157, 159, 162,
            ])
        })

        it("てだすけが無ければ威力85とこうげき2倍で計算すること", () => {
            // 22 × 85 × 268 / 140 / 50 + 2 = 73
            expect(
                calculateDamage({
                    moveId: "Liquidation",
                    attacker: aAraquanid(),
                    defender: kingambit,
                }),
            ).toStrictEqual([
                93, 93, 94, 96, 96, 97, 99, 100, 100, 102, 103, 105, 105, 106,
                108, 109,
            ])
        })

        it("こだわりハチマキの1.5倍とすいほうの2倍はこうげきにまとめて掛かること", () => {
            // こうげき 134 × 1.5 × 2 = 402、威力 127。22 × 127 × 402 / 140 / 50 + 2 = 162
            expect(
                calculateDamage({
                    moveId: "Liquidation",
                    attacker: aAraquanid("Choice-Band"),
                    defender: kingambit,
                    battleFormat: "doubles",
                    isHelpingHand: true,
                }),
            ).toStrictEqual([
                205, 208, 210, 213, 216, 217, 220, 223, 225, 228, 229, 232, 235,
                237, 240, 243,
            ])
        })

        it("あめのウェザーボールはとくこうが2倍になること", () => {
            // 威力 100、とくこう 70 × 2 = 140、とくぼう 105。22 × 100 × 140 / 105 / 50 + 2 = 60、
            // あめの 1.5 倍で 90。乱数のあとにタイプ一致の 1.5 倍で 114〜135
            expect(
                calculateDamage({
                    moveId: "Weather-Ball",
                    attacker: zeroSpBuild("Araquanid", "Water-Bubble"),
                    defender: kingambit,
                    weatherId: "Rain",
                }),
            ).toStrictEqual([
                114, 115, 117, 118, 120, 121, 121, 123, 124, 126, 127, 129, 130,
                132, 133, 135,
            ])
        })

        it("天候の無いウェザーボールはみずタイプでないので、とくこうが2倍にならないこと", () => {
            // 威力 50、とくこう 70、とくぼう 105。22 × 50 × 70 / 105 / 50 + 2 = 16。
            // 乱数で 13〜16 になり、ノーマル → はがね・あく の 0.5 倍で 6〜8
            expect(
                calculateDamage({
                    moveId: "Weather-Ball",
                    attacker: zeroSpBuild("Araquanid", "Water-Bubble"),
                    defender: kingambit,
                }),
            ).toStrictEqual([6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 8])
        })
    })

    it("すいほうは受けるほのお技の攻撃を半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Water-Bubble" }),
        })
        const expected = [
            17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20, 20, 20, 20, 21,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すいほうはこおり技の攻撃を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Freeze-Dry",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Water-Bubble" }),
        })
        const expected = [
            54, 54, 54, 56, 56, 56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: あついしぼう", () => {
    it("あついしぼうはかえんほうしゃの攻撃を半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20, 20, 20, 20, 21,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("あついしぼうを持たないかえんほうしゃは半減されないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            34, 34, 34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 38, 39, 39, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("あついしぼうはフリーズドライの攻撃も半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Freeze-Dry",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            26, 26, 26, 28, 28, 28, 28, 28, 28, 30, 30, 30, 30, 30, 30, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("あついしぼうはほのお・こおり以外の技の攻撃を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("サンパワーとあついしぼうは補正値の積で1回だけ丸められること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Solar-Power" }),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
            weatherId: "Sunny",
        })
        const expected = [
            39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フリーズスキンで変わったこおり技もあついしぼうで半減されること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Refrigerate" }),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            40, 40, 40, 42, 42, 42, 42, 44, 44, 44, 44, 46, 46, 46, 46, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("あついしぼうは物理のこおり技の攻撃も半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Avalanche",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            30, 30, 30, 30, 32, 32, 32, 32, 32, 32, 34, 34, 34, 34, 34, 36,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: プラス・マイナス", () => {
    const alliedBoosted = [
        67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
    ]
    const specialBase = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]

    it("味方がいるプラスはルミナコリジョンの特攻を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Plus" }),
            defender: hdHippowdon(),
            hasPlusMinusAlly: true,
        })
        expect(actual).toStrictEqual(alliedBoosted)
    })

    it("味方がいるマイナスも特攻を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Minus" }),
            defender: hdHippowdon(),
            hasPlusMinusAlly: true,
        })
        expect(actual).toStrictEqual(alliedBoosted)
    })

    it("味方がいないプラスは特攻を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Plus" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(specialBase)
    })

    it("味方がいないマイナスは特攻を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ abilityId: "Minus" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(specialBase)
    })
})

describe("calculateDamage: ふしぎなうろこ", () => {
    const marvelScaleBoosted = [
        27, 27, 27, 28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32,
    ]
    const marvelScaleBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]

    it("まひのふしぎなうろこはドラゴンクローの防御を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: {
                ...hdHippowdon({ abilityId: "Marvel-Scale" }),
                status: "paralysis",
            },
        })
        expect(actual).toStrictEqual(marvelScaleBoosted)
    })

    it("やけどのふしぎなうろこも防御を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: {
                ...hdHippowdon({ abilityId: "Marvel-Scale" }),
                status: "burn",
            },
        })
        expect(actual).toStrictEqual(marvelScaleBoosted)
    })

    it("ねむりのふしぎなうろこも防御を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: {
                ...hdHippowdon({ abilityId: "Marvel-Scale" }),
                status: "sleep",
            },
        })
        expect(actual).toStrictEqual(marvelScaleBoosted)
    })

    it("状態異常でないふしぎなうろこは防御を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Marvel-Scale" }),
        })
        expect(actual).toStrictEqual(marvelScaleBase)
    })

    it("ふしぎなうろこは攻撃側の状態異常では防御を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: { ...myTyranitar(), status: "paralysis" },
            defender: hdHippowdon({ abilityId: "Marvel-Scale" }),
        })
        expect(actual).toStrictEqual(marvelScaleBase)
    })

    it("ふしぎなうろこは特殊技の防御を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: {
                ...hdHippowdon({ abilityId: "Marvel-Scale" }),
                status: "paralysis",
            },
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: ファーコート", () => {
    it("ファーコートはドラゴンクローの防御を2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Fur-Coat" }),
        })
        const expected = [
            20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ファーコートは特殊技の防御を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Fur-Coat" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: くさのけがわ", () => {
    it("グラスフィールドのくさのけがわはドラゴンクローの防御を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Grass-Pelt" }),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            27, 27, 27, 28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドがないくさのけがわは防御を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Grass-Pelt" }),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: フィルター", () => {
    it("フィルターは効果抜群で受けるダメージを3/4にすること", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Filter" }),
        })
        const expected = [
            51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィルターは等倍のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Filter" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィルターはいまひとつのダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Venoshock",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Filter" }),
        })
        const expected = [
            12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14, 14, 14, 14,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: はどうのぼうご", () => {
    it("はどうのぼうごは接触技で受けるダメージを半減すること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Aura-Guard" }),
        })
        const expected = [
            19, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("はどうのぼうごは接触しない技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Aura-Guard" }),
        })
        const expected = [
            49, 49, 50, 51, 51, 52, 52, 53, 53, 54, 55, 55, 56, 56, 57, 58,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: パンクロックの受け側", () => {
    const halvedBySound = [
        17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20,
    ]

    it("パンクロックは音技で受けるダメージを半減すること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
        })
        expect(actual).toStrictEqual(halvedBySound)
    })

    it("パンクロックはむしのさざめきも半減すること", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
        })
        expect(actual).toStrictEqual(halvedBySound)
    })

    it("パンクロックは音技でない技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("パンクロックは接触技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("攻撃側と受け側がどちらもパンクロックなら威力1.3倍と半減が両方乗ること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Punk-Rock" }),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
        })
        const expected = [
            22, 22, 22, 22, 23, 23, 23, 23, 24, 24, 24, 24, 25, 25, 25, 26,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("パンクロックとダブルのひかりのかべが両方乗ること", () => {
        const actual = calculateDamage({
            moveId: "Bug-Buzz",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Punk-Rock" }),
            battleFormat: "doubles",
            screens: { isLightScreen: true },
        })
        const expected = [
            11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: タイプ強化のもちもの", () => {
    it("りゅうのキバはドラゴンクローを1.2倍にすること", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar({ itemId: "Dragon-Fang" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            47, 48, 48, 49, 49, 50, 50, 51, 52, 52, 53, 53, 54, 54, 55, 56,
        ])
    })

    it("かたいいしはドラゴン技の威力を上げないこと", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar({ itemId: "Hard-Stone" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ])
    })

    it("するどいくちばしはスカイスキン後のひこうタイプに乗ること", () => {
        expect(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: hdCorviknight({
                    abilityId: "Aerilate",
                    itemId: "Sharp-Beak",
                }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            39, 39, 39, 40, 40, 40, 42, 42, 42, 43, 43, 43, 45, 45, 45, 46,
        ])
    })
})

describe("calculateDamage: ものしりメガネ", () => {
    it("ものしりメガネクエスパトラのルミナコリジョンは1.1倍になること", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ itemId: "Wise-Glasses" }),
            defender: hdHippowdon(),
        })
        const expected = [
            49, 49, 49, 51, 51, 52, 52, 52, 54, 54, 55, 55, 55, 57, 57, 58,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ものしりメガネは物理技の威力を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ itemId: "Wise-Glasses" }),
            defender: hdHippowdon(),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: わるあがき", () => {
    /** ゴーストタイプの防御側。ノーマルタイプの技は効かない */
    const hdGengar = () =>
        pokemon({
            pokemonId: "Gengar",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            natureId: "Impish",
            abilityId: "Cursed-Body",
        }) as PokemonReal
    /** ノーマルタイプの技をフェアリータイプに変えるフェアリースキンを持つ攻撃側 */
    const asSylveon = () =>
        pokemon({
            pokemonId: "Sylveon",
            sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Adamant",
            abilityId: "Pixilate",
        }) as PokemonReal
    // 威力 50 の物理技を、タイプ一致もタイプ相性も掛けずに計算した値。
    // ケンタロスの こうげき 167 で、アーマーガアの ぼうぎょ 139 に当てる
    const TAUROS_TO_CORVIKNIGHT = [
        23, 24, 24, 24, 24, 25, 25, 25, 26, 26, 26, 26, 27, 27, 27, 28,
    ]

    it("ノーマルタイプのケンタロスが使ってもタイプ一致にならず、はがねタイプにも等倍で当たること", () => {
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asTauros(),
                defender: hdCorviknight(),
            }),
        ).toStrictEqual(TAUROS_TO_CORVIKNIGHT)
    })

    it("ゴーストタイプにも等倍で当たること", () => {
        // ゲンガーの ぼうぎょ 90 に当てる
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asTauros(),
                defender: hdGengar(),
            }),
        ).toStrictEqual([
            35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 40, 40, 41, 41, 42,
        ])
    })

    it("やけどで半減すること", () => {
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: { ...asTauros(), status: "burn" },
                defender: hdCorviknight(),
            }),
        ).toStrictEqual([
            11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14,
        ])
    })

    it("リフレクターで半減すること", () => {
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asTauros(),
                defender: hdCorviknight(),
                screens: { isReflect: true },
            }),
        ).toStrictEqual([
            11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14,
        ])
    })

    it("フェアリースキンでフェアリータイプにならず、1.2倍も掛からないこと", () => {
        // ニンフィアの こうげき 128 で、アーマーガアの ぼうぎょ 139 に当てる
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asSylveon(),
                defender: hdCorviknight(),
            }),
        ).toStrictEqual([
            18, 18, 19, 19, 19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22,
        ])
    })

    it.each<[string, ItemId]>([
        ["シルクのスカーフ", "Silk-Scarf"],
        ["ノーマルジュエル", "Normal-Gem"],
    ])("ノーマルタイプの技を強める%sが掛からないこと", (_, itemId) => {
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asTauros({ itemId }),
                defender: hdCorviknight(),
            }),
        ).toStrictEqual(TAUROS_TO_CORVIKNIGHT)
    })

    it("ノーマルタイプの技を半減するホズのみが掛からないこと", () => {
        expect(
            calculateDamage({
                moveId: "Struggle",
                attacker: asTauros(),
                defender: hdCorviknight({ itemId: "Chilan-Berry" }),
            }),
        ).toStrictEqual(TAUROS_TO_CORVIKNIGHT)
    })

    it.each<[string, () => PokemonReal]>([
        ["ゴーストタイプ", hdGengar],
        ["はがねタイプ", hdCorviknight],
    ])("%sへのタイプ相性が等倍であること", (_, defender) => {
        expect(
            calculateTypeEffectiveness({
                moveId: "Struggle",
                attacker: asTauros(),
                defender: defender(),
            }),
        ).toBe(1)
    })

    it("途中の値の技のタイプがタイプなしで、タイプ一致にならないこと", () => {
        const factors = calculateDamageFactors({
            moveId: "Struggle",
            attacker: asTauros(),
            defender: hdCorviknight(),
        })
        expect(factors?.moveType).toBe(TYPELESS)
        expect(factors?.isStab).toBe(false)
        expect(factors?.stab).toBe(1)
    })
})

describe("calculateDamage: ノーマルジュエル", () => {
    it("ノーマルジュエルクエスパトラのハイパーボイスは1.3倍になること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ itemId: "Normal-Gem" }),
            defender: hdHippowdon(),
        })
        const expected = [
            44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーマルジュエルはノーマル以外の技の威力を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra({ itemId: "Normal-Gem" }),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーマルジュエルはスカイスキンでひこうになったハイパーボイスには乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: hdCorviknight({
                abilityId: "Aerilate",
                itemId: "Normal-Gem",
            }),
            defender: hdHippowdon(),
        })
        const expected = [
            33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37, 37, 37, 39,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 半減きのみ", () => {
    it("リンドのみは効果バツグンのエナジーボールを半減すること", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon({ itemId: "Rindo-Berry" }),
        })
        const expected = [
            34, 34, 34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 38, 39, 39, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きのみを持たないカバルドンはエナジーボールを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ウタンのみは効果バツグンでないエスパー技には乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ itemId: "Payapa-Berry" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ヤチェのみは効果バツグンでもタイプが違えば乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon({ itemId: "Yache-Berry" }),
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ロゼルのみはフェアリースキンで変わったハイパーボイスを半減すること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Pixilate" }),
            defender: hdSirfetchd({ itemId: "Roseli-Berry" }),
        })
        const expected = [
            37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ヤチェのみはつららばりの1発目だけを半減すること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdHippowdon({ itemId: "Yache-Berry" }),
            hits: 3,
        })
        const expected = [
            65, 65, 65, 70, 70, 70, 70, 70, 70, 75, 75, 75, 75, 75, 75, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きのみを持たないカバルドンはつららばりを3発とも半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross(),
            defender: hdHippowdon(),
            hits: 3,
        })
        const expected = [
            78, 78, 78, 84, 84, 84, 84, 84, 84, 90, 90, 90, 90, 90, 90, 96,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きのみを持たないネギガナイトはフェアリースキンのハイパーボイスを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Pixilate" }),
            defender: hdSirfetchd(),
        })
        const expected = [
            74, 74, 76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: ホズのみ", () => {
    it("ホズのみは効果バツグンでないノーマル技も半減すること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: hdHippowdon({ itemId: "Chilan-Berry" }),
        })
        const expected = [
            17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きのみを持たないカバルドンはハイパーボイスを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            34, 34, 34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 38, 39, 39, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ホズのみはおやこあいの2発目のねこだましには乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon({ itemId: "Chilan-Berry" }),
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 21, 21, 21, 21, 21, 21, 21, 21, 21, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きのみを持たないカバルドンはおやこあいのねこだましを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 36, 37, 37, 37, 37, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ホズのみはノーマル以外の技には乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ itemId: "Chilan-Berry" }),
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ホズのみはフェアリースキンで変わったハイパーボイスには乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra({ abilityId: "Pixilate" }),
            defender: hdHippowdon({ itemId: "Chilan-Berry" }),
        })
        const expected = [
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: メトロノーム", () => {
    // 期待値は、最終ダメージの補正を掛けるたびに四捨五入し、ダメージへ掛けるときに五捨五超入する仕様から手で計算した
    const SECOND_CONSECUTIVE_USE = 2
    const THIRD_CONSECUTIVE_USE = 3
    /** 能力ポイント AS・いじっぱりのガブリアス。こうげき 200 */
    const metronomeGarchomp = () =>
        pokemon({
            pokemonId: "Garchomp",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
            abilityId: "Sand-Veil",
            itemId: "Metronome",
        }) as PokemonReal
    const thirdDragonClaw = (
        dragoniteAbilityId: AbilityId = "Inner-Focus",
    ): CalculateDamageInput => ({
        moveId: "Dragon-Claw",
        attacker: metronomeGarchomp(),
        defender: unboostedPokemon("Dragonite", dragoniteAbilityId),
        consecutiveUses: THIRD_CONSECUTIVE_USE,
    })
    const baseRolls = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]
    const sixthUseRolls = [
        78, 80, 80, 82, 82, 84, 84, 86, 86, 88, 88, 90, 90, 92, 92, 94,
    ]
    const metronomeDragonClaw = (consecutiveUses?: number) =>
        calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ itemId: "Metronome" }),
            defender: hdHippowdon(),
            ...(consecutiveUses !== undefined && { consecutiveUses }),
        })

    it("1回目はメトロノームを持たないときと同じダメージであること", () => {
        expect(metronomeDragonClaw(1)).toStrictEqual(baseRolls)
    })

    it("回数を省略すると1回目と同じであること", () => {
        expect(metronomeDragonClaw()).toStrictEqual(baseRolls)
    })

    it("2回目は4915/4096倍になること", () => {
        expect(metronomeDragonClaw(2)).toStrictEqual([
            47, 48, 48, 49, 49, 50, 50, 52, 52, 53, 53, 54, 54, 55, 55, 56,
        ])
    })

    it("3回目は5734/4096倍になること", () => {
        expect(metronomeDragonClaw(3)).toStrictEqual([
            55, 56, 56, 57, 57, 59, 59, 60, 60, 62, 62, 63, 63, 64, 64, 66,
        ])
    })

    it("4回目は6553/4096倍になること", () => {
        expect(metronomeDragonClaw(4)).toStrictEqual([
            62, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72, 72, 74, 74, 75,
        ])
    })

    it("5回目は7372/4096倍になること", () => {
        expect(metronomeDragonClaw(5)).toStrictEqual([
            70, 72, 72, 74, 74, 76, 76, 77, 77, 79, 79, 81, 81, 83, 83, 85,
        ])
    })

    it("6回目は2倍になること", () => {
        expect(metronomeDragonClaw(6)).toStrictEqual(sixthUseRolls)
    })

    it("7回目は6回目から上がらないこと", () => {
        expect(metronomeDragonClaw(7)).toStrictEqual(sixthUseRolls)
    })

    it("メトロノームを持たなければ連続使用回数でダメージが変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
            consecutiveUses: 6,
        })
        expect(actual).toStrictEqual(baseRolls)
    })

    it("2回目のじしんは、威力ではなく最終ダメージが4915/4096倍になること", () => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: metronomeGarchomp(),
                defender: unboostedPokemon("Tyranitar", "Sand-Stream"),
                consecutiveUses: SECOND_CONSECUTIVE_USE,
            }),
        ).toStrictEqual([
            209, 211, 216, 216, 218, 223, 223, 226, 230, 230, 233, 238, 238,
            240, 245, 247,
        ])
    })

    it("3回目のドラゴンクローは、威力ではなく最終ダメージが5734/4096倍になること", () => {
        expect(calculateDamage(thirdDragonClaw())).toStrictEqual([
            221, 227, 227, 230, 235, 235, 238, 238, 244, 246, 246, 252, 255,
            255, 260, 263,
        ])
    })

    it("リフレクターの半減と合成した補正が掛かること", () => {
        // 2048 → 2867
        expect(
            calculateDamage({
                ...thirdDragonClaw(),
                screens: { isReflect: true },
            }),
        ).toStrictEqual([
            111, 113, 113, 115, 118, 118, 119, 119, 122, 123, 123, 126, 127,
            127, 130, 132,
        ])
    })

    it("半減きのみより先に掛けること", () => {
        const input = thirdDragonClaw()
        // 3072 → 4300.5 → 4301 → 2150.5 → 2151
        expect(
            calculateDamage({
                ...input,
                defender: { ...input.defender, itemId: "Haban-Berry" },
                isFriendGuarded: true,
            }),
        ).toStrictEqual([
            83, 85, 85, 86, 88, 88, 89, 89, 91, 92, 92, 95, 96, 96, 98, 99,
        ])
    })

    it("フレンドガードより後に掛けること", () => {
        // 2048 → 1536 → 1843.1 → 1843
        expect(
            calculateDamage({
                ...thirdDragonClaw(),
                consecutiveUses: SECOND_CONSECUTIVE_USE,
                screens: { isReflect: true },
                isFriendGuarded: true,
            }),
        ).toStrictEqual([
            71, 73, 73, 74, 76, 76, 76, 76, 78, 79, 79, 81, 82, 82, 84, 85,
        ])
    })

    it("マルチスケイルより後に掛けること", () => {
        // 3072 → 1536 → 2150.25 → 2150
        expect(
            calculateDamage({
                ...thirdDragonClaw("Multiscale"),
                isFriendGuarded: true,
            }),
        ).toStrictEqual([
            83, 85, 85, 86, 88, 88, 89, 89, 91, 92, 92, 94, 96, 96, 98, 99,
        ])
    })

    it("威力60の技は、メトロノームで1.2倍になる2回目もテクニシャンの対象であること", () => {
        const BUG_BITE_POWER = 60
        const TECHNICIAN_MODIFIER = 1.5
        const input: CalculateDamageInput = {
            moveId: "Bug-Bite",
            attacker: asScizor({ itemId: "Metronome" }),
            defender: unboostedPokemon("Garchomp", "Rough-Skin"),
            consecutiveUses: SECOND_CONSECUTIVE_USE,
        }
        expect(calculateDamageFactors(input)?.formula?.hits).toStrictEqual([
            { power: BUG_BITE_POWER, powerModifier: TECHNICIAN_MODIFIER },
        ])
        expect(calculateDamage(input)).toStrictEqual([
            106, 108, 108, 109, 112, 113, 113, 115, 116, 116, 119, 120, 120,
            122, 124, 126,
        ])
    })

    it("連続使用回数は連続技の回数と別に扱われること", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Spear",
            attacker: asMetagross({ itemId: "Metronome" }),
            defender: hdCorviknight(),
            hits: 3,
            consecutiveUses: 2,
        })
        const expected = [
            54, 54, 54, 54, 57, 57, 57, 57, 57, 57, 60, 60, 60, 60, 60, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it.each([
        [0, "Invalid consecutiveUses: 0"],
        [2.5, "Invalid consecutiveUses: 2.5"],
        [Number.NaN, "Invalid consecutiveUses: NaN"],
    ])("不正な連続使用回数%sは例外になること", (consecutiveUses, message) => {
        expect(() => metronomeDragonClaw(consecutiveUses)).toThrow(message)
    })

    it("変化技でも連続使用回数が検証されること", () => {
        expect(() =>
            calculateDamage({
                moveId: "Protect",
                attacker: myEspathra(),
                defender: hdHippowdon(),
                consecutiveUses: 0,
            }),
        ).toThrow("Invalid consecutiveUses: 0")
    })
})

describe("isSpreadHit", () => {
    const earthquake = getMoves("Earthquake") as Move
    const hyperVoice = getMoves("Hyper-Voice") as Move
    const perishSong = getMoves("Perish-Song") as Move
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

    it("ダブルでも使ったポケモンを含む全員が対象の技は複数対象にならないこと", () => {
        expect(isSpreadHit(perishSong, "doubles")).toBe(false)
    })

    it("ダブルでも対象範囲を持たない技は複数対象にならないこと", () => {
        expect(isSpreadHit(luminaCrash, "doubles")).toBe(false)
    })

    it("ダブルでも対象が場に1体だけなら複数対象にならないこと", () => {
        expect(isSpreadHit(earthquake, "doubles", true)).toBe(false)
    })

    it("未対応の対象範囲は複数対象にならないこと", () => {
        const allAllies: Move = {
            ...luminaCrash,
            range: uncheckedId("all-allies"),
        }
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
                side: uncheckedId("unknown"),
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
    attacker: BattlePokemon,
    defender: BattlePokemon = hdCorviknight(),
    state: Omit<CombatContext, "moveId" | "attacker" | "defender"> = {},
): ResolvedCombatContext =>
    resolveCombatContext({
        moveId,
        attacker,
        defender,
        ...state,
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

    it.each<[MoveId, number]>([
        ["Scale-Shot", 2],
        ["Scale-Shot", 5],
        ["Population-Bomb", 1],
        ["Population-Bomb", 10],
    ])("%s は %i 回を指定できること", (moveId, hits) => {
        expect(resolveHitCount(contextOf(moveId, asMetagross()), hits)).toBe(
            hits,
        )
    })

    it.each<[MoveId, number]>([
        ["Scale-Shot", 1],
        ["Scale-Shot", 6],
        ["Population-Bomb", 0],
        ["Population-Bomb", 11],
    ])("%s に %i 回を指定すると例外になること", (moveId, hits) => {
        expect(() =>
            resolveHitCount(contextOf(moveId, asMetagross()), hits),
        ).toThrow(`Invalid hits: ${hits}`)
    })

    it("ネズミざんはhits省略時に最小回数の1回になること", () => {
        expect(
            resolveHitCount(contextOf("Population-Bomb", asMetagross())),
        ).toBe(1)
    })

    it("スケイルショットはhits省略時に最小回数の2回になること", () => {
        expect(resolveHitCount(contextOf("Scale-Shot", asMetagross()))).toBe(2)
    })

    it("スケイルショットはスキルリンクで5回になること", () => {
        const ctx = contextOf(
            "Scale-Shot",
            asMetagross({ abilityId: "Skill-Link" }),
        )
        expect(resolveHitCount(ctx)).toBe(5)
    })

    it("スケイルショットは5回とも威力25のままであること", () => {
        // 自分のぼうぎょ・すばやさのランクはこの技のダメージの式に入らないので、ランクが変わる時点はここでは確かめられない
        const ctx = contextOf("Scale-Shot", asMetagross())
        expect(resolveHitPowers(ctx, 5)).toStrictEqual([25, 25, 25, 25, 25])
    })
})

describe("resolvePower", () => {
    it("条件を持たない技は技威力そのままであること", () => {
        const ctx = contextOf("Lumina-Crash", myEspathra())
        expect(resolvePower(ctx)).toBe(80)
    })

    it("失敗条件を持つ技は技威力そのままであること", () => {
        expect(resolvePower(contextOf("Burn-Up", csCharizard()))).toBe(130)
        expect(resolvePower(contextOf("Double-Shock", csPikachu()))).toBe(120)
        expect(resolvePower(contextOf("Poltergeist", hdHippowdon()))).toBe(110)
    })

    it("持ち物が無いアクロバットは2倍になること", () => {
        const ctx = contextOf("Acrobatics", hdCorviknight())
        expect(resolvePower(ctx)).toBe(110)
    })

    it("持ち物があるアクロバットは素の威力であること", () => {
        const ctx = contextOf(
            "Acrobatics",
            hdCorviknight({ itemId: "Leftovers" }),
        )
        expect(resolvePower(ctx)).toBe(55)
    })

    it("相手より先に攻撃するしっぺがえしは素の威力であること", () => {
        const ctx = contextOf("Payback", myTyranitar())
        expect(resolvePower(ctx)).toBe(50)
    })

    it("相手より後に攻撃するしっぺがえしは2倍になること", () => {
        const ctx = contextOf("Payback", myTyranitar(), hdCorviknight(), {
            attackerMovingAfterDefender: true,
        })
        expect(resolvePower(ctx)).toBe(100)
    })

    it("交代で出てきた相手へのしっぺがえしは、相手より後に攻撃しても素の威力であること", () => {
        const ctx = contextOf("Payback", myTyranitar(), hdCorviknight(), {
            attackerMovingAfterDefender: true,
            defenderSwitchedIn: true,
        })
        expect(resolvePower(ctx)).toBe(50)
    })

    it("被弾していないゆきなだれは素の威力であること", () => {
        const ctx = contextOf("Avalanche", myTyranitar())
        expect(resolvePower(ctx)).toBe(60)
    })

    it("このターン被弾したゆきなだれは2倍になること", () => {
        const ctx = contextOf("Avalanche", myTyranitar(), hdCorviknight(), {
            attackerDamagedThisTurn: true,
        })
        expect(resolvePower(ctx)).toBe(120)
    })

    it("残り HP の指定が無いふんかは最大 HP として扱われること", () => {
        const ctx = contextOf("Eruption", myEspathra())
        expect(resolvePower(ctx)).toBe(150)
    })

    it("残り HP が半分のふんかは威力も半分になること", () => {
        const ctx = contextOf("Eruption", { ...myEspathra(), currentHp: 101 })
        expect(resolvePower(ctx)).toBe(75)
    })

    it("残り HP が1でもふんかの威力は1になること", () => {
        const ctx = contextOf("Eruption", { ...myEspathra(), currentHp: 1 })
        expect(resolvePower(ctx)).toBe(1)
    })

    it("満タンの相手へのハードプレスは威力が上限の100になること", () => {
        const ctx = contextOf("Hard-Press", myTyranitar(), adRhyperior())
        expect(resolvePower(ctx)).toBe(100)
    })

    it("最大 HP 191 で残り HP が128の相手へのハードプレスは、割合を 4096 分率に切り捨ててから掛けるので威力66になること", () => {
        // 割合をそのまま掛けると 100 * 128 / 191 = 67.01… で威力67になる
        const ctx = contextOf("Hard-Press", myTyranitar(), {
            ...adRhyperior(),
            currentHp: 128,
        })
        expect(resolvePower(ctx)).toBe(66)
    })

    it("相手の残り HP が1でもハードプレスの威力は1になること", () => {
        const ctx = contextOf("Hard-Press", myTyranitar(), {
            ...adRhyperior(),
            currentHp: 1,
        })
        expect(resolvePower(ctx)).toBe(1)
    })

    it("満タンの相手へのにぎりつぶすは威力が上限の120になること", () => {
        const ctx = contextOf("Crush-Grip", myTyranitar(), adRhyperior())
        expect(resolvePower(ctx)).toBe(120)
    })

    it("最大 HP 191 で残り HP が100の相手へのにぎりつぶすは威力62になること", () => {
        const ctx = contextOf("Crush-Grip", myTyranitar(), {
            ...adRhyperior(),
            currentHp: 100,
        })
        expect(resolvePower(ctx)).toBe(62)
    })

    it("最大 HP 191 で残り HP が78の相手へのにぎりつぶすは、割合を 4096 分率に切り捨ててから掛けるので威力48になること", () => {
        // 割合をそのまま掛けると 120 * 78 / 191 = 49.00… で威力49になる
        const ctx = contextOf("Crush-Grip", myTyranitar(), {
            ...adRhyperior(),
            currentHp: 78,
        })
        expect(resolvePower(ctx)).toBe(48)
    })

    it("相手の残り HP が1でもにぎりつぶすの威力は1になること", () => {
        const ctx = contextOf("Crush-Grip", myTyranitar(), {
            ...adRhyperior(),
            currentHp: 1,
        })
        expect(resolvePower(ctx)).toBe(1)
    })

    // 割合 r は残り HP × 4096 / 191 の切り捨て。威力は 最大威力 × 100 × r / 4096 を五捨五超入し、100 で割って切り捨てる
    it.each<[MoveId, number, number]>([
        // r = 4074。100 × 100 × 4074 / 4096 = 9946.2… → 99
        ["Hard-Press", 190, 99],
        // r = 85。100 × 100 × 85 / 4096 = 207.5… → 208 → 2
        ["Hard-Press", 4, 2],
        // r = 64。100 × 100 × 64 / 4096 = 156.25 → 156 → 1
        ["Hard-Press", 3, 1],
        // r = 4074。120 × 100 × 4074 / 4096 = 11935.5… → 11936 → 119
        ["Crush-Grip", 190, 119],
        // r = 85。120 × 100 × 85 / 4096 = 249.0… → 249 → 2
        ["Crush-Grip", 4, 2],
        // r = 64。120 × 100 × 64 / 4096 = 187.5 → 187 → 1
        ["Crush-Grip", 3, 1],
    ])("%s: 最大 HP 191 の相手の残り HP が %i なら威力 %i になること", (moveId, currentHp, expected) => {
        const ctx = contextOf(moveId, myTyranitar(), {
            ...adRhyperior(),
            currentHp,
        })
        expect(resolvePower(ctx)).toBe(expected)
    })

    it("残り HP が満タンのドラゴンエナジーは威力150であること", () => {
        const ctx = contextOf("Dragon-Energy", myEspathra())
        expect(resolvePower(ctx)).toBe(150)
    })

    it("最大 HP 202 で残り HP が101のドラゴンエナジーは威力75になること", () => {
        const ctx = contextOf("Dragon-Energy", {
            ...myEspathra(),
            currentHp: 101,
        })
        expect(resolvePower(ctx)).toBe(75)
    })

    it("未知の威力の式は例外になること", () => {
        const ctx = contextOf("Eruption", myEspathra())
        const move = {
            ...ctx.move,
            powerFormula: "unknown" as unknown as PowerFormulaId,
        }
        expect(() => resolvePower({ ...ctx, move })).toThrow(
            "Invalid powerFormula: unknown",
        )
    })
})

describe("getConditionalPowerModifier", () => {
    it("威力補正を持たない技は1.0であること", () => {
        const ctx = contextOf("Lumina-Crash", myEspathra())
        expect(getConditionalPowerModifier(ctx)).toBe(1.0)
    })

    it("相手が持ち物を持っているとはたきおとすは1.5になること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            hdHippowdon({ itemId: "Leftovers" }),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.5)
    })

    it("相手が持ち物を持っていなければ1.0であること", () => {
        const ctx = contextOf("Knock-Off", myTyranitar(), hdHippowdon())
        expect(getConditionalPowerModifier(ctx)).toBe(1.0)
    })

    it("自分のメガストーンを持つメガシンカ後の相手へのはたきおとすは1.0であること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            salamenceOf("Mega-Salamence", "Aerilate", "Salamencite"),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.0)
    })

    it("自分のメガストーンを持つメガシンカ前の相手へのはたきおとすは1.0であること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            salamenceOf("Salamence", "Intimidate", "Salamencite"),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.0)
    })

    it("対応しないメガストーンを持つ相手へのはたきおとすは1.5になること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            salamenceOf("Salamence", "Intimidate", "Garchompite"),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.5)
    })

    it("ほかの種のメガストーンを持つメガシンカ後の相手へのはたきおとすは1.5になること", () => {
        const ctx = contextOf(
            "Knock-Off",
            myTyranitar(),
            salamenceOf("Mega-Salamence", "Aerilate", "Garchompite"),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.5)
    })

    it("ポルターガイストは相手が持ち物を持っていても1.0であること", () => {
        const ctx = contextOf(
            "Poltergeist",
            hdHippowdon(),
            asMetagross({ itemId: "Life-Orb" }),
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.0)
    })

    it("Object.prototype 由来のキーは威力条件として扱わないこと", () => {
        const ctx = contextOf("Knock-Off", myTyranitar())
        const move: Move = {
            ...ctx.move,
            conditionalPowerModifier: {
                condition: uncheckedId("constructor"),
                modifier: 1.5,
            },
        }
        expect(() => getConditionalPowerModifier({ ...ctx, move })).toThrow(
            "Invalid powerCondition: constructor",
        )
    })

    it("じゅうりょくならひこうタイプの使用者のワイドフォースにもサイコフィールドの倍率が掛かること", () => {
        const ctx = contextOf(
            "Expanding-Force",
            hdCorviknight(),
            hdHippowdon(),
            { terrainId: "Psychic-Terrain", gravity: true },
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.5)
    })

    it("じゅうりょくならひこうタイプの相手へのライジングボルトにもエレキフィールドの倍率が掛かること", () => {
        const ctx = contextOf("Rising-Voltage", csPikachu(), hdCorviknight(), {
            terrainId: "Electric-Terrain",
            gravity: true,
        })
        expect(getConditionalPowerModifier(ctx)).toBe(2)
    })

    it("じゅうりょくならひこうタイプの使用者のミストバーストにもミストフィールドの倍率が掛かること", () => {
        const ctx = contextOf(
            "Misty-Explosion",
            hdCorviknight(),
            hdHippowdon(),
            { terrainId: "Misty-Terrain", gravity: true },
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1.5)
    })

    describe("じゅうりょく", () => {
        const GRAVITY_POWER_MODIFIER = 1.5
        const NO_POWER_MODIFIER = 1.0

        it.each([
            {
                name: "じゅうりょくのGのちからは1.5であること",
                moveId: "Grav-Apple",
                state: { gravity: true },
                expected: GRAVITY_POWER_MODIFIER,
            },
            {
                name: "じゅうりょくがfalseのGのちからは1.0であること",
                moveId: "Grav-Apple",
                state: { gravity: false },
                expected: NO_POWER_MODIFIER,
            },
            {
                name: "じゅうりょくを省略したGのちからは1.0であること",
                moveId: "Grav-Apple",
                state: {},
                expected: NO_POWER_MODIFIER,
            },
            {
                name: "じゅうりょくでも条件を持たないエナジーボールは1.0であること",
                moveId: "Energy-Ball",
                state: { gravity: true },
                expected: NO_POWER_MODIFIER,
            },
        ] as const)("$name", ({ moveId, state, expected }) => {
            const ctx = contextOf(moveId, asFlapple(), hbGarchomp(), state)
            expect(getConditionalPowerModifier(ctx)).toBe(expected)
        })
    })

    it("でんじふゆうの相手へのライジングボルトにはエレキフィールドの倍率が掛からないこと", () => {
        const ctx = contextOf(
            "Rising-Voltage",
            csPikachu(),
            { ...asMetagross(), magnetRisen: true },
            { terrainId: "Electric-Terrain" },
        )
        expect(getConditionalPowerModifier(ctx)).toBe(1)
    })
})

type SpeedState = Pick<BattlePokemon, "ranks" | "status">

const withSpeed = (speed: number, state: SpeedState = {}): BattlePokemon => {
    const base = hdHippowdon()
    return { ...base, realStats: { ...base.realStats, s: speed }, ...state }
}

describe("resolvePower: 素早さ依存", () => {
    it.each([
        ["Gyro-Ball", 40, 160, 101],
        ["Gyro-Ball", 100, 100, 26],
        ["Gyro-Ball", 200, 1, 1],
        ["Gyro-Ball", 100, 600, 150],
        // 25 × 596 / 100 + 1 = 150 で式の値がちょうど上限に届く。595 では 148.75 を切り捨てた 148 に 1 を足して 149
        ["Gyro-Ball", 100, 596, 150],
        ["Gyro-Ball", 100, 595, 149],
        ["Electro-Ball", 400, 100, 150],
        ["Electro-Ball", 399, 100, 120],
        ["Electro-Ball", 300, 100, 120],
        ["Electro-Ball", 299, 100, 80],
        ["Electro-Ball", 200, 100, 80],
        ["Electro-Ball", 199, 100, 60],
        ["Electro-Ball", 100, 100, 60],
        ["Electro-Ball", 99, 100, 40],
    ])("%s: 攻撃側の素早さ %i、防御側の素早さ %i では威力 %i", (moveId, attackerSpeed, defenderSpeed, expected) => {
        const ctx = contextOf(
            moveId as MoveId,
            withSpeed(attackerSpeed),
            withSpeed(defenderSpeed),
        )
        expect(resolvePower(ctx)).toBe(expected)
    })

    // エレキボールは素早さの比がちょうど 1 なら威力 60、1 未満なら 40。相手の素早さを 1 ずらして比べる値を特定する
    it.each<[string, number, number, SpeedState]>([
        ["ランク+1", 156, 234, { ranks: { s: 1 } }],
        ["ランク-6", 156, 39, { ranks: { s: -6 } }],
        ["まひ", 156, 78, { status: "paralysis" }],
        ["ランク-6 とまひ", 156, 19, { ranks: { s: -6 }, status: "paralysis" }],
        // ランク補正を切り捨ててから半減する。逆の順序だと 64 になる
        ["ランク+1 とまひ", 87, 65, { ranks: { s: 1 }, status: "paralysis" }],
        ["まひ以外の状態異常", 156, 156, { status: "burn" }],
    ])("%s: 素早さ %i を %i として比べること", (_case, speed, expected, state) => {
        const powerAgainst = (defenderSpeed: number) => {
            const ctx = contextOf(
                "Electro-Ball",
                withSpeed(speed, state),
                withSpeed(defenderSpeed),
            )
            return resolvePower(ctx)
        }
        expect(powerAgainst(expected)).toBe(60)
        expect(powerAgainst(expected + 1)).toBe(40)
    })

    it("防御側の素早さにもランク補正とまひを反映すること", () => {
        const powerFrom = (attackerSpeed: number) => {
            const ctx = contextOf(
                "Electro-Ball",
                withSpeed(attackerSpeed),
                withSpeed(87, { ranks: { s: 1 }, status: "paralysis" }),
            )
            return resolvePower(ctx)
        }
        expect(powerFrom(65)).toBe(60)
        expect(powerFrom(64)).toBe(40)
    })

    const withSlowStart = (
        speed: number,
        slowStartEnded?: boolean,
    ): BattlePokemon => ({
        ...withSpeed(speed),
        abilityId: "Slow-Start",
        ...(slowStartEnded !== undefined && { slowStartEnded }),
    })

    it("スロースタートで半分になった自分の素早さでジャイロボールの威力が上がること", () => {
        // 自分の素早さ 100 が 50 になり、25 × 100 / 50 + 1 = 51
        const ctx = contextOf("Gyro-Ball", withSlowStart(100), withSpeed(100))
        expect(resolvePower(ctx)).toBe(51)
    })

    it("解除されたスロースタートはジャイロボールの素早さを変えないこと", () => {
        // 25 × 100 / 100 + 1 = 26
        const ctx = contextOf(
            "Gyro-Ball",
            withSlowStart(100, true),
            withSpeed(100),
        )
        expect(resolvePower(ctx)).toBe(26)
    })

    it("スロースタートで半分になった相手の素早さでエレキボールの威力が上がること", () => {
        // 相手の素早さ 100 が 50 になり、比 100 / 50 = 2 で威力 80
        const ctx = contextOf(
            "Electro-Ball",
            withSpeed(100),
            withSlowStart(100),
        )
        expect(resolvePower(ctx)).toBe(80)
    })
})

const withWeight = (kilograms: number): PokemonReal => ({
    ...hdHippowdon(),
    weightHg: toWeightHg(kilograms),
})

describe("resolvePower: 体重依存", () => {
    it.each([
        [200, 120],
        [199.9, 100],
        [100, 100],
        [99.9, 80],
        [50, 80],
        [49.9, 60],
        [25, 60],
        [24.9, 40],
        [10, 40],
        [9.9, 20],
    ])("けたぐり: 相手が %f kg なら威力 %i", (weight, expected) => {
        const ctx = contextOf("Low-Kick", myTyranitar(), withWeight(weight))
        expect(resolvePower(ctx)).toBe(expected)
    })

    it.each([
        [100, 20, 120],
        [100, 20.1, 100],
        [100, 25, 100],
        // 100 / 25.1 は 3.98… で 4 倍に届かず、3 倍以上の 80
        [100, 25.1, 80],
        [300, 100, 80],
        // 100 / 33.4 は 2.99… で 3 倍に届かず、2 倍以上の 60
        [100, 33.4, 60],
        // kg の小数どうしで割ると、比がちょうど 1/3 でも誤差で境界を外れる
        [3.3, 1.1, 80],
        [282.9, 94.3, 80],
        [100, 50, 60],
        [100, 50.1, 40],
    ])("ヘビーボンバー: 自分が %f kg、相手が %f kg なら威力 %i", (attackerWeight, defenderWeight, expected) => {
        const ctx = contextOf(
            "Heavy-Slam",
            withWeight(attackerWeight),
            withWeight(defenderWeight),
        )
        expect(resolvePower(ctx)).toBe(expected)
    })
})

describe("resolvePower: pokemons.json の体重で決まる威力の段", () => {
    const realOf = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({
            pokemonId,
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Serious",
            abilityId,
        }) as PokemonReal
    const toxicroak = () => realOf("Toxicroak", "Dry-Skin")
    const megaSalamence = () => realOf("Mega-Salamence", "Aerilate")
    const megaCrabominable = () => realOf("Mega-Crabominable", "Iron-Fist")
    const megaDrampa = () => realOf("Mega-Drampa", "Berserk")
    const snorlax = () => realOf("Snorlax", "Thick-Fat")
    const aurorus = () => realOf("Aurorus", "Refrigerate")

    it.each<[string, number, MoveId, () => PokemonReal]>([
        ["ドクロッグ（44.4kg）へのくさむすび", 60, "Grass-Knot", toxicroak],
        [
            "メガボーマンダ（112.6kg）へのくさむすび",
            100,
            "Grass-Knot",
            megaSalamence,
        ],
        [
            "メガケケンカニ（252.8kg）へのくさむすび",
            120,
            "Grass-Knot",
            megaCrabominable,
        ],
        [
            "メガケケンカニ（252.8kg）へのけたぐり",
            120,
            "Low-Kick",
            megaCrabominable,
        ],
        [
            "メガジジーロン（240.5kg）へのくさむすび",
            120,
            "Grass-Knot",
            megaDrampa,
        ],
        ["メガジジーロン（240.5kg）へのけたぐり", 120, "Low-Kick", megaDrampa],
    ])("%s は威力 %i の段になること", (_case, expected, moveId, defender) => {
        const ctx = contextOf(moveId, myTyranitar(), defender())
        expect(resolvePower(ctx)).toBe(expected)
    })

    it.each<[string, number, () => PokemonReal, () => PokemonReal]>([
        // 460kg は 252.8kg の 2 倍に届かない
        [
            "カビゴン（460kg）からメガケケンカニ（252.8kg）",
            40,
            snorlax,
            megaCrabominable,
        ],
        // 460kg は 240.5kg の 2 倍の 481kg に届かない
        [
            "カビゴン（460kg）からメガジジーロン（240.5kg）",
            40,
            snorlax,
            megaDrampa,
        ],
        // 225kg は 112.6kg の 2 倍の 225.2kg にわずかに届かない
        [
            "アマルルガ（225kg）からメガボーマンダ（112.6kg）",
            40,
            aurorus,
            megaSalamence,
        ],
    ])("ヘビーボンバー: %s は威力 %i になること", (_case, expected, attacker, defender) => {
        const ctx = contextOf("Heavy-Slam", attacker(), defender())
        expect(resolvePower(ctx)).toBe(expected)
    })

    it("ヒートスタンプ: メガヒードラン（570kg）からメガジジーロン（240.5kg）は威力 60 になること", () => {
        // 570kg は 240.5kg の 2 倍の 481kg 以上で、3 倍の 721.5kg に届かない
        const TWICE_AS_HEAVY_POWER = 60
        const megaHeatran = realOf("Mega-Heatran", "Water-Compaction")
        const ctx = contextOf("Heat-Crash", megaHeatran, megaDrampa())
        expect(resolvePower(ctx)).toBe(TWICE_AS_HEAVY_POWER)
    })

    const mausholdOfThree = () => realOf("Maushold", "Technician")
    const mausholdOfFour = () => realOf("Maushold-Family-of-Four", "Technician")

    it.each<[number, number, number]>([
        // 11.4kg は 2.3kg の 5 倍の 11.5kg に届かない
        [11.4, 100, 100],
        [11.5, 120, 100],
        [13.9, 120, 100],
        // 14kg は 2.8kg のちょうど 5 倍
        [14, 120, 120],
    ])("ヘビーボンバー: %f kg からイッカネズミへは 3 びきかぞくで威力 %i、4 ひきかぞくで威力 %i になること", (attackerWeight, againstThree, againstFour) => {
        const attacker = withWeight(attackerWeight)
        expect([
            resolvePower(contextOf("Heavy-Slam", attacker, mausholdOfThree())),
            resolvePower(contextOf("Heavy-Slam", attacker, mausholdOfFour())),
        ]).toStrictEqual([againstThree, againstFour])
    })
})

describe("resolvePower: 能力ランク依存", () => {
    it.each<[string, number, Ranks | undefined]>([
        ["指定なし", 20, undefined],
        ["上昇なし", 20, { a: 0, s: 0 }],
        ["1 段階上昇", 40, { c: 1 }],
        ["5 つの能力が 1 段階ずつ上昇", 120, { a: 1, b: 1, c: 1, d: 1, s: 1 }],
        ["下降したランクで打ち消さない", 80, { a: 2, b: -1, s: 1 }],
    ])("アシストパワー: %s → 威力 %i", (_case, expected, ranks) => {
        const ctx = contextOf(
            "Stored-Power",
            { ...myEspathra(), ranks },
            hdHippowdon(),
        )
        expect(resolvePower(ctx)).toBe(expected)
    })

    it("発動したシードで上がったランクもアシストパワーに数えること", () => {
        const ctx = contextOf(
            "Stored-Power",
            myEspathra({ itemId: "Psychic-Seed" }),
            hdHippowdon(),
            { terrainId: "Psychic-Terrain" },
        )
        expect(resolvePower(ctx)).toBe(40)
    })
})

describe("resolvePower: 残り HP の段階依存", () => {
    // 段階は最大 HP に対する割合で決まるので、残り HP は hdSirfetchd の 169 に対する値
    it.each([
        [169, 20],
        [117, 20],
        [116, 40],
        [60, 40],
        [59, 80],
        [36, 80],
        [35, 100],
        [18, 100],
        [17, 150],
        [8, 150],
        [7, 200],
        [1, 200],
    ])("きしかいせい: 残り HP %i なら威力 %i", (currentHp, expected) => {
        const ctx = contextOf(
            "Reversal",
            { ...hdSirfetchd(), currentHp },
            hdHippowdon(),
        )
        expect(resolvePower(ctx)).toBe(expected)
    })

    it("じたばたも最大 HP に対する割合で段階が決まること", () => {
        const ctx = contextOf(
            "Flail",
            { ...asScizor(), currentHp: 1 },
            hdHippowdon(),
        )
        expect(resolvePower(ctx)).toBe(200)
    })
})

describe("resolvePower: 回数依存", () => {
    it.each([
        [0, 50],
        [1, 100],
        [6, 350],
        [7, 350],
    ])("ふんどのこぶし: 被弾回数 %i なら威力 %i", (attackerTimesHit, expected) => {
        const ctx = contextOf("Rage-Fist", hdHippowdon(), asMetagross(), {
            attackerTimesHit,
        })
        expect(resolvePower(ctx)).toBe(expected)
    })

    it.each([
        [0, 50],
        [1, 100],
        [2, 150],
    ])("おはかまいり: ひんし数 %i なら威力 %i", (attackerFaintedAllies, expected) => {
        const ctx = contextOf("Last-Respects", hdHippowdon(), asMetagross(), {
            attackerFaintedAllies,
        })
        expect(resolvePower(ctx)).toBe(expected)
    })

    it("おはかまいりのひんし数には上限が無いこと", () => {
        const ctx = contextOf("Last-Respects", hdHippowdon(), asMetagross(), {
            attackerFaintedAllies: 7,
        })
        expect(resolvePower(ctx)).toBe(400)
    })
})

describe("calculateDamage: 技タイプ変換", () => {
    const damageWith = (
        moveId: MoveId,
        abilityId: AbilityId,
        weatherId?: WeatherId,
    ) =>
        calculateDamage({
            moveId,
            attacker: myEspathra({ abilityId }),
            defender: myTyranitar(),
            weatherId,
        })

    it("スキン系特性はノーマル技のタイプを変え、威力補正を掛けること", () => {
        expect(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: myEspathra({ abilityId: "Pixilate" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48,
        ])
    })

    it("ウェザーボールは天候下でタイプが変わり、威力が2倍になること", () => {
        expect(damageWith("Weather-Ball", "Speed-Boost", "Rain")).toStrictEqual(
            [
                116, 118, 120, 120, 122, 124, 124, 126, 128, 128, 130, 132, 132,
                134, 136, 138,
            ],
        )
    })

    it("天候で変化したウェザーボールにはスキン系特性が乗らないこと", () => {
        expect(damageWith("Weather-Ball", "Aerilate", "Rain")).toStrictEqual([
            116, 118, 120, 120, 122, 124, 124, 126, 128, 128, 130, 132, 132,
            134, 136, 138,
        ])
    })

    it("無天候のウェザーボールにはスキン系特性が乗らずノーマルタイプのままであること", () => {
        // とくこう 121 → とくぼう 120 の威力 50 で (22 × 50 × 121 / 120 / 50 + 2) = 24。
        // 乱数で 20〜24 になり、ノーマル → いわ・あく の 0.5 倍で 10〜12
        expect(damageWith("Weather-Ball", "Aerilate")).toStrictEqual([
            10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 12,
        ])
    })
})

describe("calculateDamage: メガソーラー", () => {
    const sunnyFlamethrower = [
        51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60,
    ]

    it("メガソーラーはあめをにほんばれとして扱うこと", () => {
        expect(
            calculateDamage({
                moveId: "Flamethrower",
                attacker: myEspathra({ abilityId: "Mega-Sol" }),
                defender: hdHippowdon(),
                weatherId: "Rain",
            }),
        ).toStrictEqual(sunnyFlamethrower)
    })

    it("メガソーラーはウェザーボールをほのお威力100にすること", () => {
        expect(
            calculateDamage({
                moveId: "Weather-Ball",
                attacker: myEspathra({ abilityId: "Mega-Sol" }),
                defender: hdHippowdon(),
                weatherId: "Sandstorm",
            }),
        ).toStrictEqual([
            56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66,
        ])
    })

    describe("ノーてんき", () => {
        // とくこう 214 → とくぼう 125 の威力 100 で 22 × 100 × 214 / 125 / 50 + 2 = 77、晴れの 1.5 倍で 115。
        // 乱数で 97〜115 になり、ほのお → ドラゴン・ひこうの 0.5 倍で 48〜57
        const sunnyWeatherBall = [
            48, 49, 50, 50, 51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 56, 57,
        ]
        const weatherBall = (
            defenderAbilityId: AbilityId,
        ): CalculateDamageInput => ({
            moveId: "Weather-Ball",
            attacker: pokemon({
                pokemonId: "Mega-Meganium",
                sp: { h: 32, a: 0, b: 2, c: 32, d: 0, s: 0 },
                natureId: "Modest",
                abilityId: "Mega-Sol",
            }) as PokemonReal,
            defender: zeroSpBuild("Altaria", defenderAbilityId),
        })

        it("防御側がノーてんきでも、メガソーラーのウェザーボールはほのお威力100になること", () => {
            expect(calculateDamage(weatherBall("Cloud-Nine"))).toStrictEqual(
                sunnyWeatherBall,
            )
        })

        it("場の天候が打ち消されていても、メガソーラーのウェザーボールはほのお威力100になること", () => {
            expect(
                calculateDamage({
                    ...weatherBall("Natural-Cure"),
                    isWeatherNegated: true,
                }),
            ).toStrictEqual(sunnyWeatherBall)
        })
    })

    it("防御側のメガソーラーは攻撃側の天候を変えないこと", () => {
        expect(
            calculateDamage({
                moveId: "Flamethrower",
                attacker: myEspathra(),
                defender: hdHippowdon({ abilityId: "Mega-Sol" }),
                weatherId: "Rain",
            }),
        ).toStrictEqual([
            17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20,
        ])
    })
})

describe("calculateDamage: リベロ・へんげんじざい", () => {
    const dragonClawStab = [
        58, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70,
    ]
    const dragonClawBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]
    const knockOffBase = [
        48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57,
    ]

    it("へんげんじざいのバンギラスのドラゴンクローはタイプ一致1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Protean" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dragonClawStab)
    })

    it("リベロのバンギラスのドラゴンクローも同じ値になること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar({ abilityId: "Libero" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dragonClawStab)
    })

    it("とくせいを持たないバンギラスのドラゴンクローはタイプ一致しないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("へんげんじざいは元から一致する技のタイプ一致を二重にしないこと", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar({ abilityId: "Protean" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(knockOffBase)
    })

    it("とくせいを持たないバンギラスのはたきおとすも同じ値であること", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(knockOffBase)
    })

    it("リベロは特殊技でもタイプ一致1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: myEspathra({ abilityId: "Libero" }),
            defender: hdHippowdon(),
        })
        const expected = [
            51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("防御側のリベロは何も起きないこと", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: hdHippowdon({ abilityId: "Libero" }),
        })
        expect(actual).toStrictEqual(dragonClawBase)
    })

    it("にほんばれのウェザーボールはへんげんじざいでほのおのタイプ一致になること", () => {
        const actual = calculateDamage({
            moveId: "Weather-Ball",
            attacker: myEspathra({ abilityId: "Protean" }),
            defender: hdHippowdon(),
            weatherId: "Sunny",
        })
        const expected = [
            84, 84, 85, 87, 87, 88, 90, 90, 91, 93, 93, 94, 96, 96, 97, 99,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("リベロでくさタイプになったアーマーガアはグラスフィールドの1.3倍を受けること", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Libero" }),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            92, 92, 96, 96, 96, 98, 98, 102, 102, 102, 104, 104, 104, 108, 108,
            110,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドが無ければリベロのくさむすびに1.3倍は乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Libero" }),
            defender: hdHippowdon(),
        })
        const expected = [
            72, 72, 74, 74, 74, 78, 78, 78, 78, 80, 80, 80, 84, 84, 84, 86,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とくせいを持たないアーマーガアはひこうのままグラスフィールドの影響を受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            48, 48, 50, 50, 50, 52, 52, 52, 52, 54, 54, 54, 56, 56, 56, 58,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: はがねのせいしん", () => {
    const heavySlamBase = [
        20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24,
    ]
    const heavySlamBoosted = [
        30, 30, 31, 31, 32, 32, 32, 33, 33, 33, 34, 34, 34, 35, 35, 36,
    ]
    const heavySlamStacked = [
        45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
    ]
    const dragonClawBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]

    it("はがねのせいしんバンギラスのヘビーボンバーは1.5倍になること", () => {
        expect(
            calculateDamage({
                moveId: "Heavy-Slam",
                attacker: myTyranitar({ abilityId: "Steely-Spirit" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual(heavySlamBoosted)
    })

    it("味方のはがねのせいしんは特性を持たないバンギラスのヘビーボンバーにも乗ること", () => {
        expect(
            calculateDamage({
                moveId: "Heavy-Slam",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
                hasSteelySpiritAlly: true,
            }),
        ).toStrictEqual(heavySlamBoosted)
    })

    it("自分と味方の両方のはがねのせいしんは重複すること", () => {
        expect(
            calculateDamage({
                moveId: "Heavy-Slam",
                attacker: myTyranitar({ abilityId: "Steely-Spirit" }),
                defender: hdHippowdon(),
                hasSteelySpiritAlly: true,
            }),
        ).toStrictEqual(heavySlamStacked)
    })

    it("はがねのせいしんを持たないヘビーボンバーは素の威力であること", () => {
        expect(
            calculateDamage({
                moveId: "Heavy-Slam",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual(heavySlamBase)
    })

    it("はがねのせいしんははがね以外の技には乗らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar({ abilityId: "Steely-Spirit" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual(dragonClawBase)
    })

    it("味方のはがねのせいしんもはがね以外の技には乗らないこと", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
                hasSteelySpiritAlly: true,
            }),
        ).toStrictEqual(dragonClawBase)
    })
})

describe("calculateDamage: はりきり", () => {
    const dragonClawBase = [
        39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
    ]

    it("はりきりバンギラスのドラゴンクローは攻撃が1.5倍になること", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar({ abilityId: "Hustle" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            59, 60, 60, 61, 62, 63, 63, 64, 65, 65, 66, 67, 67, 68, 69, 70,
        ])
    })

    it("はりきりを持たないドラゴンクローは素の攻撃であること", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual(dragonClawBase)
    })

    it("はりきりはランク補正後の攻撃に掛かること", () => {
        expect(
            calculateDamage({
                moveId: "Dragon-Claw",
                attacker: {
                    ...myTyranitar({ abilityId: "Hustle" }),
                    ranks: { a: 1 },
                },
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 104,
        ])
    })

    it("はりきりは特殊技の攻撃を上げないこと", () => {
        expect(
            calculateDamage({
                moveId: "Lumina-Crash",
                attacker: myEspathra({ abilityId: "Hustle" }),
                defender: hdHippowdon(),
            }),
        ).toStrictEqual([
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ])
    })

    it("はりきりとあついしぼうは丸めの位置が違うので独立に掛かること", () => {
        expect(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross({ abilityId: "Hustle" }),
                defender: hdHippowdon({ abilityId: "Thick-Fat" }),
            }),
        ).toStrictEqual([
            40, 40, 40, 40, 40, 40, 40, 44, 44, 44, 44, 44, 44, 44, 44, 48,
        ])
    })

    it("はりきりを持たないつららばりはあついしぼうだけを受けること", () => {
        expect(
            calculateDamage({
                moveId: "Icicle-Spear",
                attacker: asMetagross(),
                defender: hdHippowdon({ abilityId: "Thick-Fat" }),
            }),
        ).toStrictEqual([
            28, 28, 28, 28, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 32, 36,
        ])
    })
})

describe("calculateDamage: ボディプレス", () => {
    const bodyPressBase = [
        28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33,
    ]
    const bodyPressDoubledAttack = [
        55, 55, 56, 57, 57, 58, 59, 59, 60, 61, 61, 62, 63, 63, 64, 65,
    ]

    it("ボディプレスは攻撃側のぼうぎょで計算すること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodyPressBase)
    })

    it("ボディプレスは攻撃側のこうげきランクを見ないこと", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), ranks: { a: 6 } },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodyPressBase)
    })

    it("ボディプレスは攻撃側のぼうぎょランクを見ること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), ranks: { b: 2 } },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodyPressDoubledAttack)
    })

    it("急所のボディプレスは攻撃側のぼうぎょの負ランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), ranks: { b: -1 } },
            defender: hdHippowdon(),
            isCritical: true,
        })
        const expected = [
            41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("やけどのボディプレスは半減すること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), status: "burn" },
            defender: hdHippowdon(),
        })
        const expected = [
            14, 14, 14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちからもちはボディプレスのこうげき補正に乗ること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdCorviknight({ abilityId: "Huge-Power" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodyPressDoubledAttack)
    })

    it("攻撃側のファーコートはボディプレスのぼうぎょを上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdCorviknight({ abilityId: "Fur-Coat" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(bodyPressBase)
    })

    it("ゆきの攻撃側のぼうぎょ上昇はボディプレスに乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdAvalugg(),
            defender: hdHippowdon(),
            weatherId: "Snow",
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: イカサマ", () => {
    const foulPlayBase = [
        100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114, 114,
        116, 118,
    ]
    const foulPlayBoostedAttack = [
        196, 198, 200, 204, 206, 208, 210, 212, 214, 218, 220, 222, 224, 226,
        228, 232,
    ]

    it("イカサマは対象のこうげきで計算すること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(foulPlayBase)
    })

    it("イカサマは対象のこうげきランクを見ること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: { ...asMetagross(), ranks: { a: 2 } },
        })
        expect(actual).toStrictEqual(foulPlayBoostedAttack)
    })

    it("イカサマは使用者のこうげきランクを見ないこと", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: { ...hdHippowdon(), ranks: { a: 2 } },
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(foulPlayBase)
    })

    it("急所のイカサマは対象のこうげきの負ランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: { ...asMetagross(), ranks: { a: -2 } },
            isCritical: true,
        })
        const expected = [
            148, 150, 152, 154, 156, 158, 160, 160, 162, 164, 166, 168, 170,
            172, 174, 176,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("使用者のちからもちはイカサマのこうげき補正に乗ること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon({ abilityId: "Huge-Power" }),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(foulPlayBoostedAttack)
    })

    it("対象のちからもちはイカサマのこうげきを上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: asMetagross({ abilityId: "Huge-Power" }),
        })
        expect(actual).toStrictEqual(foulPlayBase)
    })

    it("やけどのイカサマは半減すること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: { ...hdHippowdon(), status: "burn" },
            defender: asMetagross(),
        })
        const expected = [
            50, 50, 51, 51, 52, 53, 53, 54, 54, 55, 56, 56, 57, 57, 58, 59,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こんじょうのイカサマはやけどでも1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: {
                ...hdHippowdon({ abilityId: "Guts" }),
                status: "burn",
            },
            defender: asMetagross(),
        })
        const expected = [
            146, 148, 150, 152, 154, 156, 158, 160, 160, 162, 164, 166, 168,
            170, 172, 174,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: シェルアームズ", () => {
    // 期待値は docs/research/tricky-moves.md のシェルアームズの事実から手で計算した。
    // 物理と特殊の比べる値は (22 × 90 × 攻撃側の能力 ÷ 防御側の能力) ÷ 50 を段ごとに切り捨てた値
    const DAMAGE_ROLL_COUNT = 16
    const zeroSp = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const build = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
        itemId?: ItemId,
    ): PokemonReal =>
        pokemon({
            pokemonId,
            sp: zeroSp,
            natureId: "Hardy",
            abilityId,
            ...(itemId !== undefined && { itemId }),
        }) as PokemonReal
    /** A120 C120。カビゴンには物理 55・特殊 36 で物理技になる */
    const galarianSlowbro = (
        abilityId: AbilityId = "Own-Tempo",
        itemId?: ItemId,
    ) => build("Galarian-Slowbro", abilityId, itemId)
    /** H235 B85 D130 */
    const snorlax = (abilityId: AbilityId = "Immunity", itemId?: ItemId) =>
        build("Snorlax", abilityId, itemId)
    /** A150 C100。カビゴンには物理 69・特殊 30 で物理技になる */
    const garchomp = () => build("Garchomp", "Sand-Veil")
    /** A85 C150。カビゴンには物理 39・特殊 45 で特殊技になる */
    const gengar = (itemId?: ItemId) => build("Gengar", "Cursed-Body", itemId)

    const slowbroPhysical = [
        72, 73, 73, 75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 82, 84, 85,
    ]
    /** 物理技のダメージを半分にした値。やけど・リフレクター・もふもふで同じになる */
    const slowbroPhysicalHalved = [
        36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 40, 40, 41, 41, 42, 42,
    ]
    const gengarSpecial = [
        58, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70,
    ]

    it("こうげきのほうが有利なポケモンが使うと、こうげきとぼうぎょで計算すること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: garchomp(),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual([
            60, 61, 61, 62, 63, 63, 64, 65, 66, 66, 67, 68, 68, 69, 70, 71,
        ])
    })

    it("とくこうのほうが有利なポケモンが使うと、とくこうととくぼうで計算すること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar(),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual(gengarSpecial)
    })

    it("ぼうぎょが 1 段階上がっても物理の値が 1 大きければ物理技のままであること", () => {
        // 物理は 22 × 90 × 120 ÷ 127 で 37、特殊は 36
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: { ...snorlax(), ranks: { b: 1 } },
        })
        expect(actual).toStrictEqual([
            49, 49, 49, 51, 51, 52, 52, 52, 54, 54, 55, 55, 55, 57, 57, 58,
        ])
    })

    it("ぼうぎょが 2 段階上がって物理の値が特殊より小さくなると特殊技になること", () => {
        // 物理は 22 × 90 × 120 ÷ 170 で 27、特殊は 36
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: { ...snorlax(), ranks: { b: 2 } },
        })
        expect(actual).toStrictEqual([
            48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57,
        ])
    })

    it("切り捨てたあとの値が等しいと特殊技として計算すること", () => {
        // こうげき -4 で 40、とくこう -2 で 60。物理は 931 ÷ 50、特殊は 913 ÷ 50 で、どちらも 18 になる。
        // 等しいときの分類は実機ではランダムなので、データの分類の特殊技にする。やけどの半減が掛からないことで分類を確かめる
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: {
                ...galarianSlowbro(),
                ranks: { a: -4, c: -2 },
                status: "burn",
            },
            defender: snorlax(),
        })
        expect(actual).toStrictEqual([
            25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28, 28, 28, 28, 28, 30,
        ])
    })

    it("こだわりハチマキのこうげきの補正では物理技にならないこと", () => {
        // ハチマキを比べる値に入れると、物理は 22 × 90 × 127 ÷ 85 で 59 になり、特殊の 45 より大きくなる
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar("Choice-Band"),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual(gengarSpecial)
    })

    it("ファーコートのぼうぎょの補正では特殊技にならず、2 倍のぼうぎょで物理技として受けること", () => {
        // ファーコートを比べる値に入れると、物理は 22 × 90 × 120 ÷ 170 で 27 になり、特殊の 36 より小さくなる
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: snorlax("Fur-Coat"),
        })
        expect(actual).toStrictEqual([
            36, 36, 37, 37, 37, 39, 39, 39, 39, 40, 40, 40, 42, 42, 42, 43,
        ])
    })

    it("物理技になるとこだわりハチマキでこうげきが 1.5 倍になること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro("Own-Tempo", "Choice-Band"),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual([
            108, 109, 109, 111, 112, 114, 115, 117, 118, 118, 120, 121, 123,
            124, 126, 127,
        ])
    })

    it("物理技になるととつげきチョッキが掛からないこと", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: snorlax("Immunity", "Assault-Vest"),
        })
        expect(actual).toStrictEqual(slowbroPhysical)
    })

    it("特殊技のときはとつげきチョッキでとくぼうが 1.5 倍になること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar(),
            defender: snorlax("Immunity", "Assault-Vest"),
        })
        expect(actual).toStrictEqual([
            40, 40, 40, 42, 42, 42, 43, 43, 43, 45, 45, 45, 46, 46, 46, 48,
        ])
    })

    it("物理技になるとやけどで半減すること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: { ...galarianSlowbro(), status: "burn" },
            defender: snorlax(),
        })
        expect(actual).toStrictEqual(slowbroPhysicalHalved)
    })

    it("特殊技のときはやけどで半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: { ...gengar(), status: "burn" },
            defender: snorlax(),
        })
        expect(actual).toStrictEqual(gengarSpecial)
    })

    it("物理技になるとリフレクターで半減し、ひかりのかべでは半減しないこと", () => {
        const reflect = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: snorlax(),
            screens: { isReflect: true },
        })
        const lightScreen = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: snorlax(),
            screens: { isLightScreen: true },
        })
        expect(reflect).toStrictEqual(slowbroPhysicalHalved)
        expect(lightScreen).toStrictEqual(slowbroPhysical)
    })

    it("特殊技のときはひかりのかべで半減し、リフレクターでは半減しないこと", () => {
        const reflect = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar(),
            defender: snorlax(),
            screens: { isReflect: true },
        })
        const lightScreen = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar(),
            defender: snorlax(),
            screens: { isLightScreen: true },
        })
        expect(reflect).toStrictEqual(gengarSpecial)
        expect(lightScreen).toStrictEqual([
            29, 30, 30, 30, 30, 31, 31, 32, 32, 33, 33, 33, 33, 34, 34, 35,
        ])
    })

    it("物理技になると接触するので、かたいツメの補正が掛かること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro("Tough-Claws"),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual([
            93, 94, 96, 97, 97, 99, 100, 102, 102, 103, 105, 106, 106, 108, 109,
            111,
        ])
    })

    it("特殊技のときは接触しないので、かたいツメの補正が掛からないこと", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: build("Gengar", "Tough-Claws"),
            defender: snorlax(),
        })
        expect(actual).toStrictEqual(gengarSpecial)
    })

    it("物理技になると接触するので、もふもふで半減すること", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro(),
            defender: snorlax("Fluffy"),
        })
        expect(actual).toStrictEqual(slowbroPhysicalHalved)
    })

    it("えんかくなら物理技になっても接触しないので、もふもふで半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: galarianSlowbro("Long-Reach"),
            defender: snorlax("Fluffy"),
        })
        expect(actual).toStrictEqual(slowbroPhysical)
    })

    it("特殊技のときは接触しないので、もふもふで半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Shell-Side-Arm",
            attacker: gengar(),
            defender: snorlax("Fluffy"),
        })
        expect(actual).toStrictEqual(gengarSpecial)
    })

    it("はがねタイプには物理技でも特殊技でも 0 になること", () => {
        const metagross = build("Metagross", "Clear-Body")
        const zero = Array.from({ length: DAMAGE_ROLL_COUNT }, () => 0)
        expect(
            calculateDamage({
                moveId: "Shell-Side-Arm",
                attacker: garchomp(),
                defender: metagross,
            }),
        ).toStrictEqual(zero)
        expect(
            calculateDamage({
                moveId: "Shell-Side-Arm",
                attacker: gengar(),
                defender: metagross,
            }),
        ).toStrictEqual(zero)
    })
})

describe("calculateDamage: サイコショック", () => {
    const psyshockBase = [
        36, 36, 37, 37, 37, 39, 39, 39, 39, 40, 40, 40, 42, 42, 42, 43,
    ]
    const psyshockDoubledDefense = [
        18, 18, 19, 19, 19, 19, 19, 19, 19, 21, 21, 21, 21, 21, 21, 22,
    ]
    const psyshockBoostedDefense = [
        25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28, 28, 28, 28, 28, 30,
    ]

    it("サイコショックは対象のぼうぎょで計算すること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(psyshockBase)
    })

    it("サイコショックは対象のとくぼうランクを見ないこと", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), ranks: { d: 6 } },
        })
        expect(actual).toStrictEqual(psyshockBase)
    })

    it("サイコショックは対象のぼうぎょランクを見ること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), ranks: { b: 2 } },
        })
        expect(actual).toStrictEqual(psyshockDoubledDefense)
    })

    it("急所のサイコショックは対象のぼうぎょの正ランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: { ...hdHippowdon(), ranks: { b: 2 } },
            isCritical: true,
        })
        const expected = [
            54, 54, 55, 55, 57, 57, 58, 58, 58, 60, 60, 61, 61, 63, 63, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ファーコートはサイコショックのぼうぎょを2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Fur-Coat" }),
        })
        expect(actual).toStrictEqual(psyshockDoubledDefense)
    })

    it("ふしぎなうろこはサイコショックのぼうぎょを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: {
                ...hdHippowdon({ abilityId: "Marvel-Scale" }),
                status: "paralysis",
            },
        })
        expect(actual).toStrictEqual(psyshockBoostedDefense)
    })

    it("くさのけがわはサイコショックのぼうぎょを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Grass-Pelt" }),
            terrainId: "Grassy-Terrain",
        })
        expect(actual).toStrictEqual(psyshockBoostedDefense)
    })

    it("ゆきのこおりタイプはサイコショックのぼうぎょが1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdAvalugg(),
            weatherId: "Snow",
        })
        const expected = [
            16, 18, 18, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 19, 19, 21,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("天候が無ければサイコショックのぼうぎょは上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdAvalugg(),
        })
        expect(actual).toStrictEqual(psyshockBoostedDefense)
    })

    it("サイコショックはひかりのかべで半減すること", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            screens: { isLightScreen: true },
        })
        const expected = [
            18, 18, 18, 18, 18, 19, 19, 19, 19, 20, 20, 20, 21, 21, 21, 21,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("サイコショックはリフレクターで半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            screens: { isReflect: true },
        })
        expect(actual).toStrictEqual(psyshockBase)
    })

    it("ゆきのルミナコリジョンはとくぼう参照なので上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdAvalugg(),
            weatherId: "Snow",
        })
        const expected = [
            57, 57, 58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("くさのけがわはルミナコリジョンのとくぼうを上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Grass-Pelt" }),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 相手のぼうぎょランクを無視する技", () => {
    const MINIMUM_RANK = -6
    const MAXIMUM_RANK = 6
    const RAISED_RANK = 2
    const LOWERED_RANK = -1
    const UNCHANGED_RANK = 0
    const DEFENDER_RANKS = [
        MINIMUM_RANK,
        LOWERED_RANK,
        UNCHANGED_RANK,
        RAISED_RANK,
        MAXIMUM_RANK,
    ]
    // こうげき 183
    const incineroar = (options?: buildOptions) =>
        pokemon({
            pokemonId: "Incineroar",
            sp: { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 },
            natureId: "Adamant",
            abilityId: options?.abilityId ?? "Intimidate",
        }) as PokemonReal
    // こうげき 194
    const gallade = pokemon({
        pokemonId: "Gallade",
        sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: "Sharpness",
    }) as PokemonReal
    const hbDefender = (
        pokemonId: PokemonId,
        abilityId: AbilityId,
        b: number,
    ): BattlePokemon => ({
        ...(pokemon({
            pokemonId,
            sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal),
        ranks: { b },
    })
    // HP 194、ぼうぎょ 147
    const gholdengo = (b: number) => hbDefender("Gholdengo", "Good-as-Gold", b)
    // ぼうぎょ 172
    const kingambit = (b: number) =>
        hbDefender("Kingambit", "Supreme-Overlord", b)
    const lariatOnGholdengo = (b: number) =>
        ({
            moveId: "Darkest-Lariat",
            attacker: incineroar(),
            defender: gholdengo(b),
        }) as const
    const swordOnKingambit = (b: number) =>
        ({
            moveId: "Sacred-Sword",
            attacker: gallade,
            defender: kingambit(b),
        }) as const

    it.each(
        DEFENDER_RANKS,
    )("DDラリアットは相手のぼうぎょランクが%iでもランク0と同じダメージになること", (b) => {
        expect(calculateDamage(lariatOnGholdengo(b))).toStrictEqual([
            120, 122, 122, 126, 126, 128, 128, 132, 132, 134, 134, 138, 138,
            140, 140, 144,
        ])
    })

    it.each(
        DEFENDER_RANKS,
    )("せいなるつるぎは相手のぼうぎょランクが%iでもランク0と同じダメージになること", (b) => {
        expect(calculateDamage(swordOnKingambit(b))).toStrictEqual([
            340, 348, 352, 352, 360, 364, 364, 372, 376, 376, 384, 388, 388,
            396, 400, 408,
        ])
    })

    it.each(
        DEFENDER_RANKS,
    )("急所のDDラリアットは相手のぼうぎょランクが%iでもランク0の急所と同じダメージになること", (b) => {
        expect(
            calculateDamage({ ...lariatOnGholdengo(b), isCritical: true }),
        ).toStrictEqual([
            182, 182, 186, 188, 192, 192, 194, 198, 198, 200, 204, 206, 206,
            210, 212, 216,
        ])
    })

    it.each(
        DEFENDER_RANKS,
    )("急所のせいなるつるぎは相手のぼうぎょランクが%iでもランク0の急所と同じダメージになること", (b) => {
        expect(
            calculateDamage({ ...swordOnKingambit(b), isCritical: true }),
        ).toStrictEqual([
            516, 520, 528, 532, 540, 544, 552, 556, 564, 568, 576, 580, 588,
            592, 600, 612,
        ])
    })

    it("攻撃側のこうげきランクはダメージに反映されること", () => {
        const RAISED_ATTACK_RANK = 1
        expect(
            calculateDamage({
                ...lariatOnGholdengo(RAISED_RANK),
                attacker: { ...incineroar(), ranks: { a: RAISED_ATTACK_RANK } },
            }),
        ).toStrictEqual([
            180, 182, 182, 186, 188, 188, 192, 194, 198, 198, 200, 204, 204,
            206, 210, 212,
        ])
    })

    it("ほかの物理技では相手のぼうぎょランクがダメージに反映されること", () => {
        expect(
            calculateDamage({
                ...lariatOnGholdengo(RAISED_RANK),
                moveId: "Flare-Blitz",
            }),
        ).toStrictEqual([
            84, 86, 86, 86, 90, 90, 90, 92, 92, 92, 96, 96, 96, 98, 98, 102,
        ])
    })

    it.each([
        LOWERED_RANK,
        RAISED_RANK,
    ])("相手のぼうぎょランクが%iでも確定2発になること", (b) => {
        // 1 回の最大 144 では HP 194 を倒せず、2 回の最小 120 + 120 = 240 で倒せる
        const GHOLDENGO_MAX_HP = 194
        expect(
            calculateKnockOut(
                calculateKnockOutDamage(lariatOnGholdengo(b)),
                GHOLDENGO_MAX_HP,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("おやこあいの2発目も、くだけるよろいで下がったぼうぎょランクを無視すること", () => {
        // エアームドのぼうぎょは 192。1 発目は 46〜55 で、2 発目もぼうぎょ 192 のまま 1/4 になり 10〜13
        expect(
            calculateDamage({
                moveId: "Darkest-Lariat",
                attacker: incineroar({ abilityId: "Parental-Bond" }),
                defender: hbDefender("Skarmory", "Weak-Armor", UNCHANGED_RANK),
            }),
        ).toStrictEqual([
            56, 56, 58, 58, 60, 61, 61, 63, 63, 63, 64, 64, 64, 66, 66, 68,
        ])
    })

    it("おやこあいの2発目も、じきゅうりょくで上がったぼうぎょランクを無視すること", () => {
        // ブリジュラスのぼうぎょは 182 で、基礎ダメージは 39。1 発目は 49〜58、2 発目もぼうぎょ 182 のまま 1/4 になり 12〜15。
        // 2 発目のランクが 1 段階上がると 7〜10 になる
        const rolls = calculateDamage({
            moveId: "Darkest-Lariat",
            attacker: incineroar({ abilityId: "Parental-Bond" }),
            defender: hbDefender("Archaludon", "Stamina", UNCHANGED_RANK),
        })
        expect([Math.min(...rolls), Math.max(...rolls)]).toStrictEqual([61, 73])
    })

    it("ぼうぎょランクだけを無視し、ファーコートの2倍は掛かること", () => {
        const ctx = resolveCombatContext({
            moveId: "Darkest-Lariat",
            attacker: incineroar(),
            defender: hbDefender("Gholdengo", "Fur-Coat", RAISED_RANK),
        })
        expect(resolveCombatStats(ctx, { isCriticalHit: false })).toStrictEqual(
            { attack: 183, defense: 294 },
        )
    })
})

describe("calculateDamage: ソーラービーム・ソーラーブレード", () => {
    const solarBeamFull = [
        90, 90, 92, 92, 94, 94, 96, 96, 98, 98, 100, 100, 102, 102, 104, 106,
    ]
    const solarBeamHalved = [
        44, 46, 46, 46, 48, 48, 48, 48, 50, 50, 50, 50, 52, 52, 52, 54,
    ]

    it("天候が無ければソーラービームは半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(solarBeamFull)
    })

    it("にほんばれのソーラービームは半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            weatherId: "Sunny",
        })
        expect(actual).toStrictEqual(solarBeamFull)
    })

    it("あめのソーラービームは半減すること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        expect(actual).toStrictEqual(solarBeamHalved)
    })

    it("すなあらしのソーラービームも半減すること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            weatherId: "Sandstorm",
        })
        expect(actual).toStrictEqual(solarBeamHalved)
    })

    it("ゆきのソーラービームも半減すること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            weatherId: "Snow",
        })
        expect(actual).toStrictEqual(solarBeamHalved)
    })

    it("天候が無ければソーラーブレードは半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Solar-Blade",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        const expected = [
            124, 124, 126, 128, 128, 130, 132, 134, 134, 136, 138, 140, 140,
            142, 144, 146,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなあらしのソーラーブレードは半減すること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Blade",
            attacker: asScizor(),
            defender: hdHippowdon(),
            weatherId: "Sandstorm",
        })
        const expected = [
            62, 62, 64, 64, 64, 66, 66, 68, 68, 68, 70, 70, 70, 72, 72, 74,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガソルのソーラービームはあめでも半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra({ abilityId: "Mega-Sol" }),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        expect(actual).toStrictEqual(solarBeamFull)
    })

    it("あめでもエナジーボールの威力は変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("テクニシャンはソーラービームの半減前の威力を見ること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: myEspathra({ abilityId: "Technician" }),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        expect(actual).toStrictEqual(solarBeamHalved)
    })
})

describe("calculateDamage: 力をためるときにとくこうが上がる技", () => {
    // 能力ポイント 0・がんばりやのガブリアス（C100）のメテオビーム（威力 120）とエレクトロビーム（威力 130）を、
    // 能力ポイント 0・がんばりやのカビゴン（D130）に撃つ。どちらもタイプ一致でも抜群でもない。
    // メテオビームの基礎ダメージは floor(floor(22 × 120 × とくこう / 130) / 50) + 2 で、
    // とくこうはランク 0 で 100、+1 で 150、+6 で 400、-1 で 66、-6 で 25 になる
    const ZERO_STAT_POINTS = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const garchomp = (abilityId: AbilityId, ranks?: Ranks) => ({
        ...(pokemon({
            pokemonId: "Garchomp",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal),
        ...(ranks !== undefined && { ranks }),
    })
    const snorlax = (abilityId: AbilityId) =>
        pokemon({
            pokemonId: "Snorlax",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    /** 基礎ダメージ 42。とくこうランク 0 */
    const meteorBeamAtRank0 = [
        35, 36, 36, 36, 37, 37, 38, 38, 39, 39, 39, 40, 40, 41, 41, 42,
    ]
    /** 基礎ダメージ 62。とくこうランク +1 */
    const meteorBeamAtRank1 = [
        52, 53, 53, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60, 60, 61, 62,
    ]
    /** 基礎ダメージ 164。とくこうランク +6 */
    const meteorBeamAtRank6 = [
        139, 141, 142, 144, 145, 147, 149, 150, 152, 154, 155, 157, 159, 160,
        162, 164,
    ]
    /** 基礎ダメージ 28。とくこうランク -1 */
    const meteorBeamAtRankMinus1 = [
        23, 24, 24, 24, 24, 25, 25, 25, 26, 26, 26, 26, 27, 27, 27, 28,
    ]
    /** 基礎ダメージ 12。とくこうランク -6 */
    const meteorBeamAtRankMinus6 = [
        10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 12,
    ]
    /** 基礎ダメージ 68。とくこうランク +1 */
    const electroShotAtRank1 = [
        57, 58, 59, 59, 60, 61, 61, 62, 63, 63, 64, 65, 65, 66, 67, 68,
    ]
    /** 基礎ダメージ 42 の急所 1.5 倍で 63。とくこうランク 0 */
    const criticalMeteorBeamAtRank0 = [
        53, 54, 54, 55, 56, 56, 57, 57, 58, 59, 59, 60, 61, 61, 62, 63,
    ]
    /** 基礎ダメージ 62 の急所 1.5 倍で 93。とくこうランク +1 */
    const criticalMeteorBeamAtRank1 = [
        79, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93,
    ]

    it("とくこうランク0のメテオビームは、とくこうが1段階上がった+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank1)
    })

    it("とくこうランク0のエレクトロビームは、とくこうが1段階上がった+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Shot",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(electroShotAtRank1)
    })

    it("あめで力をためずに撃つエレクトロビームも、とくこうが1段階上がった+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Shot",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
            weatherId: "Rain",
        })
        expect(actual).toStrictEqual(electroShotAtRank1)
    })

    it("とくこうランク+5のメテオビームは+6で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: 5 }),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank6)
    })

    it("とくこうランク+6のメテオビームは上限の+6のまま計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: 6 }),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank6)
    })

    it("とくこうランク-1のメテオビームは0で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: -1 }),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank0)
    })

    it("急所のメテオビームは、上がったあとのとくこうランク+1を使うこと", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
            isCritical: true,
        })
        expect(actual).toStrictEqual(criticalMeteorBeamAtRank1)
    })

    it("急所のメテオビームは、上がったあとも下がっているとくこうランクを無視すること", () => {
        // -2 から 1 段階上がって -1 になり、急所で下がったランクを無視して 0 で計算する
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: -2 }),
            defender: snorlax("Immunity"),
            isCritical: true,
        })
        expect(actual).toStrictEqual(criticalMeteorBeamAtRank0)
    })

    it("相手がてんねんなら、上がったとくこうランクごと無視して0で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: 2 }),
            defender: snorlax("Unaware"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank0)
    })

    it("かたやぶりなら、相手のてんねんを無視して上がったとくこうランク+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Mold-Breaker"),
            defender: snorlax("Unaware"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank1)
    })

    it("あまのじゃくなら、とくこうが1段階下がった-1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Contrary"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRankMinus1)
    })

    it("あまのじゃくでとくこうランク-6なら、下限の-6のまま計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Contrary", { c: -6 }),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRankMinus6)
    })

    it("あまのじゃくの急所のメテオビームは、下がったとくこうランクを無視して0で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Contrary"),
            defender: snorlax("Immunity"),
            isCritical: true,
        })
        expect(actual).toStrictEqual(criticalMeteorBeamAtRank0)
    })

    it("ちからずくのメテオビームは威力が上がらず、とくこうは1段階上がった+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Sheer-Force"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank1)
    })

    it("ちからずくのエレクトロビームは威力が上がらず、とくこうは1段階上がった+1で計算すること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Shot",
            attacker: garchomp("Sheer-Force"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(electroShotAtRank1)
    })

    it("ちからずくでとくこうランク+6のメテオビームは、威力が上がらず上限の+6のまま計算すること", () => {
        const actual = calculateDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Sheer-Force", { c: 6 }),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank6)
    })

    it("力をためるソーラービームでは、とくこうが上がらないこと", () => {
        // ソーラービームも威力 120 で、くさタイプはカビゴンに等倍なので、とくこうランク 0 のメテオビームと同じ乱数になる
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
        })
        expect(actual).toStrictEqual(meteorBeamAtRank0)
    })
})

describe("calculateDamage: ワイドフォース", () => {
    const expandingForceBase = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    const expandingForceBoosted = [
        85, 87, 88, 88, 90, 91, 91, 93, 94, 94, 96, 97, 97, 99, 100, 102,
    ]
    const expandingForceUngrounded = [
        17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20,
    ]

    it("フィールドが無ければワイドフォースの威力は上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(expandingForceBase)
    })

    it("サイコフィールドのワイドフォースは威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
        })
        expect(actual).toStrictEqual(expandingForceBoosted)
    })

    it("サイコフィールドのワイドフォースはダブルで相手全体に当たること", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
            battleFormat: "doubles",
        })
        const expected = [
            64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 76,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手が1体ならサイコフィールドでも複数対象補正が掛からないこと", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
            battleFormat: "doubles",
            isLoneTarget: true,
        })
        expect(actual).toStrictEqual(expandingForceBoosted)
    })

    it("フィールドが無ければワイドフォースはダブルでも単体技のままであること", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            battleFormat: "doubles",
        })
        expect(actual).toStrictEqual(expandingForceBase)
    })

    it("地面にいない使用者のワイドフォースはサイコフィールドでも威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
        })
        expect(actual).toStrictEqual(expandingForceUngrounded)
    })

    it("地面にいない使用者のワイドフォースはダブルでも相手全体にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
            battleFormat: "doubles",
        })
        expect(actual).toStrictEqual(expandingForceUngrounded)
    })

    it("対象が地面にいなくてもサイコフィールドのワイドフォースは相手全体に当たること", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdCorviknight(),
            terrainId: "Psychic-Terrain",
            battleFormat: "doubles",
        })
        const expected = [
            29, 29, 30, 30, 30, 30, 30, 31, 31, 32, 32, 33, 33, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドが無ければ対象が地面にいなくても単体技のままであること", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdCorviknight(),
            battleFormat: "doubles",
        })
        const expected = [
            21, 21, 21, 21, 21, 21, 22, 22, 22, 23, 23, 23, 24, 24, 24, 24,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("反応しない種類のフィールドではワイドフォースの威力も範囲も変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Expanding-Force",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Electric-Terrain",
            battleFormat: "doubles",
        })
        expect(actual).toStrictEqual(expandingForceBase)
    })
})

describe("calculateDamage: ライジングボルト", () => {
    it("フィールドが無ければライジングボルトの威力は上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: csPikachu(),
            defender: asMetagross(),
        })
        const expected = [
            37, 37, 39, 39, 39, 40, 40, 40, 40, 42, 42, 42, 43, 43, 43, 45,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("エレキフィールドで相手が地面にいるとライジングボルトの威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: csPikachu(),
            defender: asMetagross(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108, 108, 109, 111,
            112, 114,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手が地面にいなければライジングボルトは2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("使用者が地面にいなくても相手が地面にいれば2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: hdCorviknight(),
            defender: asMetagross(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            32, 32, 33, 33, 33, 34, 34, 34, 35, 35, 36, 36, 36, 37, 37, 38,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("反応しない種類のフィールドではライジングボルトの威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: csPikachu(),
            defender: asMetagross(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            37, 37, 39, 39, 39, 40, 40, 40, 40, 42, 42, 42, 43, 43, 43, 45,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりでふゆうを無視した相手はライジングボルトの威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Rising-Voltage",
            attacker: csPikachu({ abilityId: "Mold-Breaker" }),
            defender: asMetagross({ abilityId: "Levitate" }),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108, 108, 109, 111,
            112, 114,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: だいちのはどう", () => {
    const terrainPulseGrassy = [
        96, 98, 98, 100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 110, 112,
        114,
    ]

    it("フィールドが無ければだいちのはどうはノーマルのままであること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            19, 19, 20, 20, 20, 20, 20, 21, 21, 21, 21, 22, 22, 22, 22, 23,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("グラスフィールドのだいちのはどうはくさタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        expect(actual).toStrictEqual(terrainPulseGrassy)
    })

    it("ミストフィールドのだいちのはどうはフェアリータイプになること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("サイコフィールドのだいちのはどうはエスパータイプになること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            72, 73, 73, 75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 82, 84, 85,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("エレキフィールドのだいちのはどうはじめんタイプに無効になること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("地面にいない使用者のだいちのはどうはタイプが変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フェアリースキンでも、フィールドが無いだいちのはどうはノーマルタイプのタイプ一致で計算すること", () => {
        // とくこう 110 → とくぼう 105 の威力 50 で 22 × 50 × 110 / 105 / 50 + 2 = 25。
        // 乱数で 21〜25 になり、ノーマルのタイプ一致の 1.5 倍で 31〜37
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: zeroSpBuild("Oranguru", "Pixilate"),
            defender: zeroSpBuild("Garchomp", "Rough-Skin"),
        })
        const expected = [
            31, 31, 31, 33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("テクニシャンはだいちのはどうの2倍後の威力を見ること", () => {
        const actual = calculateDamage({
            moveId: "Terrain-Pulse",
            attacker: myEspathra({ abilityId: "Technician" }),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        expect(actual).toStrictEqual(terrainPulseGrassy)
    })
})

describe("calculateDamage: ミストバースト・アイアンローラー", () => {
    it("フィールドが無ければミストバーストの威力は上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Misty-Explosion",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = [
            37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ミストフィールドのミストバーストは威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Misty-Explosion",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("地面にいない使用者のミストバーストはミストフィールドでも変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Misty-Explosion",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            terrainId: "Misty-Terrain",
        })
        const expected = [
            21, 21, 21, 22, 22, 22, 22, 23, 23, 23, 23, 24, 24, 24, 24, 25,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("反応しない種類のフィールドではミストバーストの威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Misty-Explosion",
            attacker: myEspathra(),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドがあればアイアンローラーは通常どおりダメージを与えること", () => {
        const actual = calculateDamage({
            moveId: "Steel-Roller",
            attacker: asScizor(),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108, 108, 109, 111,
            112, 114,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フィールドが無ければアイアンローラーは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Steel-Roller",
            attacker: asScizor(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })
})

describe("calculateDamageDistribution", () => {
    it("ダブルウイングは2発の独立した乱数の分布になること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Dual-Wingbeat",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
        })
        const expected = {
            outcomes: [
                { damage: 40, count: 9n },
                { damage: 41, count: 24n },
                { damage: 42, count: 40n },
                { damage: 43, count: 56n },
                { damage: 44, count: 54n },
                { damage: 45, count: 40n },
                { damage: 46, count: 24n },
                { damage: 47, count: 8n },
                { damage: 48, count: 1n },
            ],
            total: 256n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("ダブルウイングの合算16通りは今までどおりであること", () => {
        const actual = calculateDamage({
            moveId: "Dual-Wingbeat",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
        })
        const expected = [
            40, 40, 40, 42, 42, 42, 42, 44, 44, 44, 44, 46, 46, 46, 46, 48,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("トリプルアクセルは発ごとに威力が上がった分布になること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Triple-Axel",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
        })
        const expected = {
            outcomes: [
                { damage: 122, count: 48n },
                { damage: 124, count: 154n },
                { damage: 126, count: 304n },
                { damage: 128, count: 485n },
                { damage: 130, count: 628n },
                { damage: 132, count: 690n },
                { damage: 134, count: 655n },
                { damage: 136, count: 526n },
                { damage: 138, count: 347n },
                { damage: 140, count: 180n },
                { damage: 142, count: 65n },
                { damage: 144, count: 13n },
                { damage: 146, count: 1n },
            ],
            total: 4096n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいの2発目も独立した乱数として畳み込まれること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Fake-Out",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = {
            outcomes: [
                { damage: 33, count: 30n },
                { damage: 34, count: 62n },
                { damage: 35, count: 4n },
                { damage: 36, count: 75n },
                { damage: 37, count: 65n },
                { damage: 38, count: 4n },
                { damage: 39, count: 15n },
                { damage: 40, count: 1n },
            ],
            total: 256n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("タネマシンガンの5発は各発が独立した乱数になること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Bullet-Seed",
            attacker: asScizor({ abilityId: "Light-Metal" }),
            defender: hdHippowdon(),
            hits: 5,
        })
        const expected = {
            outcomes: [
                { damage: 130, count: 243n },
                { damage: 132, count: 2430n },
                { damage: 134, count: 12150n },
                { damage: 136, count: 39285n },
                { damage: 138, count: 90720n },
                { damage: 140, count: 156816n },
                { damage: 142, count: 207630n },
                { damage: 144, count: 212220n },
                { damage: 146, count: 166860n },
                { damage: 148, count: 99450n },
                { damage: 150, count: 43776n },
                { damage: 152, count: 13680n },
                { damage: 154, count: 2895n },
                { damage: 156, count: 390n },
                { damage: 158, count: 30n },
                { damage: 160, count: 1n },
            ],
            total: 1048576n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("単発技の分布は16通りをまとめたものになること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        const expected = {
            outcomes: [
                { damage: 45, count: 2n },
                { damage: 46, count: 2n },
                { damage: 48, count: 3n },
                { damage: 49, count: 3n },
                { damage: 51, count: 3n },
                { damage: 52, count: 2n },
                { damage: 54, count: 1n },
            ],
            total: 16n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("固定ダメージ技の分布は1つの合計だけになること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Night-Shade",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = {
            outcomes: [{ damage: 50, count: 16n }],
            total: 16n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいの固定ダメージは2発ぶんの母数を持つこと", () => {
        const actual = calculateDamageDistribution({
            moveId: "Seismic-Toss",
            attacker: asMegaKangaskhan(),
            defender: adRhyperior(),
        })
        const expected = {
            outcomes: [{ damage: 100, count: 256n }],
            total: 256n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("相性で無効な技の分布は0だけになること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Lumina-Crash",
            attacker: myEspathra(),
            defender: myTyranitar(),
        })
        const expected = {
            outcomes: [{ damage: 0, count: 16n }],
            total: 16n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("ネズミざん10発でも直積を列挙せずに分布が求まること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Population-Bomb",
            attacker: asMegaKangaskhan(),
            defender: hdCorviknight(),
            hits: 10,
        })
        const expected = {
            outcomes: [
                { damage: 80, count: 1073741824n },
                { damage: 81, count: 10737418240n },
                { damage: 82, count: 48318382080n },
                { damage: 83, count: 128849018880n },
                { damage: 84, count: 225485783040n },
                { damage: 85, count: 270582939648n },
                { damage: 86, count: 225485783040n },
                { damage: 87, count: 128849018880n },
                { damage: 88, count: 48318382080n },
                { damage: 89, count: 10737418240n },
                { damage: 90, count: 1073741824n },
            ],
            total: 1099511627776n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("変化技の分布は0だけになること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Protect",
            attacker: myEspathra(),
            defender: adRhyperior(),
        })
        const expected = {
            outcomes: [{ damage: 0, count: 16n }],
            total: 16n,
        }
        expect(actual).toStrictEqual(expected)
    })

    it("まもられた技の分布は0だけになること", () => {
        const actual = calculateDamageDistribution({
            moveId: "Dragon-Claw",
            attacker: myTyranitar(),
            defender: adRhyperior(),
            defenderState: { protected: true },
        })
        const expected = {
            outcomes: [{ damage: 0, count: 16n }],
            total: 16n,
        }
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: レイジングブル", () => {
    const ragingBullPaldeanNeutral = [
        58, 60, 60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70,
    ]

    it("パルデアケンタロス(かくとう)のレイジングブルはかくとうタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Raging-Bull",
            attacker: asTaurosCombat(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(ragingBullPaldeanNeutral)
    })

    it("パルデアケンタロス(ほのお)のレイジングブルはほのおタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Raging-Bull",
            attacker: asTaurosBlaze(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(ragingBullPaldeanNeutral)
    })

    it("パルデアケンタロス(みず)のレイジングブルはみずタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Raging-Bull",
            attacker: asTaurosAqua(),
            defender: hdHippowdon(),
        })
        const expected = [
            116, 120, 120, 122, 122, 126, 126, 128, 128, 132, 132, 134, 134,
            138, 138, 140,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ケンタロスのレイジングブルはノーマルタイプのままであること", () => {
        const actual = calculateDamage({
            moveId: "Raging-Bull",
            attacker: asTauros(),
            defender: hdHippowdon(),
        })
        const expected = [
            55, 55, 57, 57, 58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("対応の無い使用者のレイジングブルはノーマルタイプのままであること", () => {
        const actual = calculateDamage({
            moveId: "Raging-Bull",
            attacker: asMetagross(),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 46, 46, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 52, 53, 54,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: オーラぐるま", () => {
    it("まんぷくもようのオーラぐるまはじめんタイプに無効であること", () => {
        const actual = calculateDamage({
            moveId: "Aura-Wheel",
            attacker: asMorpeko(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("はらぺこもようのオーラぐるまはあくタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Aura-Wheel",
            attacker: asMorpekoHangry(),
            defender: hdHippowdon(),
        })
        const expected = [
            66, 66, 67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 78,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まんぷくもようのオーラぐるまはでんきタイプのままであること", () => {
        const actual = calculateDamage({
            moveId: "Aura-Wheel",
            attacker: asMorpeko(),
            defender: asMetagross(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: いびき", () => {
    const snorlax = () => zeroSpBuild("Snorlax", "Immunity")
    const clefable = () => zeroSpBuild("Clefable", "Cute-Charm")

    it("ねむり状態の使用者のいびきは通常どおりダメージを与えること", () => {
        const actual = calculateDamage({
            moveId: "Snore",
            attacker: { ...snorlax(), status: "sleep" },
            defender: clefable(),
        })
        const expected = [
            24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("状態異常の無い使用者のいびきは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Snore",
            attacker: snorlax(),
            defender: clefable(),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it.each<[string, StatusCondition]>([
        ["やけど", "burn"],
        ["どく", "poison"],
        ["もうどく", "badly-poisoned"],
        ["まひ", "paralysis"],
        ["こおり", "freeze"],
    ])("%s状態の使用者のいびきは失敗すること", (_name, status) => {
        const actual = calculateDamage({
            moveId: "Snore",
            attacker: { ...snorlax(), status },
            defender: clefable(),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it("相手だけがねむり状態のときのいびきは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Snore",
            attacker: snorlax(),
            defender: { ...clefable(), status: "sleep" },
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it("ねむり状態の使用者のいびきもゴーストタイプの相手には効かないこと", () => {
        const actual = calculateDamage({
            moveId: "Snore",
            attacker: { ...snorlax(), status: "sleep" },
            defender: zeroSpBuild("Gengar", "Cursed-Body"),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })
})

describe("calculateDamage: もえつきる", () => {
    const charizardRolls = [
        96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108, 108, 109, 111, 112,
        114,
    ]

    it("ほのおタイプのリザードンのもえつきるは通常どおりダメージを与えること", () => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: csCharizard(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(charizardRolls)
    })

    it("ほのおタイプを失ったリザードンのもえつきるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: { ...csCharizard(), types: ["Flying"] },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("ほのおタイプでない使用者のもえつきるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: myEspathra(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameでも、元からほのおタイプの使用者のもえつきるはもうかのときと同じダメージになること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: csCharizard({ abilityId }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(charizardRolls)
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameでも、ほのおタイプでない使用者のもえつきるは失敗すること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: mixedAttacker("Greninja", abilityId),
            defender: zeroSpBuild("Metagross", "Clear-Body"),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameでも、タイプをすべて失った使用者のもえつきるは失敗すること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Burn-Up",
            attacker: { ...csCharizard({ abilityId }), types: [] },
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameの、ほのおタイプでない使用者のもえつきるでは何回使っても倒せないこと", ({
        abilityId,
    }) => {
        const defender = zeroSpBuild("Metagross", "Clear-Body")
        const damage = calculateKnockOutDamage({
            moveId: "Burn-Up",
            attacker: mixedAttacker("Greninja", abilityId),
            defender,
        })
        expect(calculateKnockOut(damage, defender.realStats.h)).toStrictEqual({
            guaranteedHits: MAXIMUM_HIT_COUNT,
            possibleHits: MAXIMUM_HIT_COUNT,
            possibleHitsProbability: 0,
        })
    })

    describe("へんげんじざい・リベロが発動済みのとき", () => {
        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameのゲッコウガのもえつきるは失敗すること", ({ abilityId }) => {
            const actual = calculateDamage({
                moveId: "Burn-Up",
                attacker: mixedAttacker("Greninja", abilityId),
                defender: zeroSpBuild("Metagross", "Clear-Body"),
                isAttackerLiberoOrProteanUsed: true,
            })
            expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
        })

        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameのリザードンのもえつきるはもうかのときと同じダメージになること", ({
            abilityId,
        }) => {
            const actual = calculateDamage({
                moveId: "Burn-Up",
                attacker: csCharizard({ abilityId }),
                defender: hdHippowdon(),
                isAttackerLiberoOrProteanUsed: true,
            })
            expect(actual).toStrictEqual(charizardRolls)
        })

        it.each(
            TYPE_CHANGING_ABILITIES,
        )("$nameでほのおタイプに変わっているゲッコウガのもえつきるはタイプ一致で当たること", ({
            abilityId,
        }) => {
            const input: CalculateDamageInput = {
                moveId: "Burn-Up",
                attacker: {
                    ...mixedAttacker("Greninja", abilityId),
                    types: ["Fire"],
                },
                defender: zeroSpBuild("Metagross", "Clear-Body"),
                isAttackerLiberoOrProteanUsed: true,
            }
            expect(calculateDamage(input)).toStrictEqual([
                206, 210, 212, 216, 216, 218, 222, 224, 228, 230, 230, 234, 236,
                240, 242, 246,
            ])
            expect(calculateDamageFactors(input)?.isStab).toBe(true)
        })
    })
})

describe("calculateDamage: でんこうそうげき", () => {
    const pikachuRolls = [
        31, 31, 31, 33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37,
    ]

    it("でんきタイプのピカチュウのでんこうそうげきは通常どおりダメージを与えること", () => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: csPikachu(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(pikachuRolls)
    })

    it("でんきタイプでない使用者のでんこうそうげきは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: asMetagross(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameでも、元からでんきタイプの使用者のでんこうそうげきは同じダメージになること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: csPikachu({ abilityId }),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(pikachuRolls)
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameのエモンガはでんきタイプだけになって接地し、でんこうそうげきにエレキフィールドの補正が掛かること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: mixedAttacker("Emolga", abilityId),
            defender: zeroSpBuild("Metagross", "Clear-Body"),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual([
            76, 76, 78, 78, 79, 81, 81, 82, 82, 84, 85, 85, 87, 87, 88, 90,
        ])
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameでも、でんきタイプでない使用者のでんこうそうげきは失敗すること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: mixedAttacker("Greninja", abilityId),
            defender: zeroSpBuild("Metagross", "Clear-Body"),
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it.each(
        TYPE_CHANGING_ABILITIES,
    )("$nameが発動済みのゲッコウガのでんこうそうげきは失敗すること", ({
        abilityId,
    }) => {
        const actual = calculateDamage({
            moveId: "Double-Shock",
            attacker: mixedAttacker("Greninja", abilityId),
            defender: zeroSpBuild("Metagross", "Clear-Body"),
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(NO_DAMAGE_ROLLS)
    })
})

describe("calculateDamage: ポルターガイスト", () => {
    it("相手が持ち物を持っていればポルターガイストはダメージを与えること", () => {
        const actual = calculateDamage({
            moveId: "Poltergeist",
            attacker: hdHippowdon(),
            defender: asMetagross({ itemId: "Life-Orb" }),
        })
        const expected = [
            74, 74, 76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("自分のメガストーンを持つメガシンカ後の相手にもポルターガイストは成功すること", () => {
        const actual = calculateDamage({
            moveId: "Poltergeist",
            attacker: hdHippowdon(),
            defender: salamenceOf("Mega-Salamence", "Aerilate", "Salamencite"),
        })
        expect(actual.every((damage) => damage > 0)).toBe(true)
    })

    it("相手が持ち物を持っていなければポルターガイストは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Poltergeist",
            attacker: hdHippowdon(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })
})

describe("calculateDamage: おやこあいが乗らない技", () => {
    it("おやこあいメガガルーラのいのちがけは自分の残り HP 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Final-Gambit",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            182, 182, 182, 182, 182, 182, 182, 182, 182, 182, 182, 182, 182,
            182, 182, 182,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("現在 HP を指定したおやこあいのいのちがけもその値 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Final-Gambit",
            attacker: { ...asMegaKangaskhan(), currentHp: 100 },
            defender: hdHippowdon(),
        })
        const expected = [
            100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
            100, 100, 100,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのがむしゃらは HP の差 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Endeavor",
            attacker: { ...asMegaKangaskhan(), currentHp: 50 },
            defender: { ...hdHippowdon(), currentHp: 215 },
        })
        const expected = [
            165, 165, 165, 165, 165, 165, 165, 165, 165, 165, 165, 165, 165,
            165, 165, 165,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのじわれは相手の残り HP と同値であること", () => {
        const actual = calculateDamage({
            moveId: "Fissure",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            215, 215, 215, 215, 215, 215, 215, 215, 215, 215, 215, 215, 215,
            215, 215, 215,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのだいばくはつは 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Explosion",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            162, 165, 166, 168, 169, 172, 174, 175, 178, 180, 181, 183, 186,
            187, 189, 192,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのじばくも 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Self-Destruct",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            130, 132, 133, 135, 136, 138, 139, 141, 142, 144, 145, 147, 148,
            150, 151, 154,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのソーラービームは 1 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            54, 54, 54, 56, 56, 56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("おやこあいメガガルーラのちきゅうなげは対象外でないので 2 発分であること", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        const expected = [
            100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
            100, 100, 100,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: メガストーン経由の新メガ", () => {
    it("メガアブソルZのきれあじが切る技を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Night-Slash",
            attacker: asMegaAbsolZ(),
            defender: hdHippowdon(),
        })
        const expected = [
            87, 88, 90, 90, 91, 93, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガボーマンダのスカイスキンがノーマル技をひこうにして1.2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Double-Edge",
            attacker: asMegaSalamence(),
            defender: hdHippowdon(),
        })
        const expected = [
            114, 115, 117, 118, 120, 121, 121, 123, 124, 126, 127, 129, 130,
            132, 133, 135,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガガブリアスZのふゆうがじめん技を無効にすること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon(),
            defender: asMegaGarchompZ(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("メガガブリアスZはじめん以外の技をメガシンカ後のぼうぎょで受けること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: hdHippowdon(),
            defender: asMegaGarchompZ(),
        })
        const expected = [
            41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガルカリオZのはどうのぼうごが接触技を半減すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: csMegaLucarioZ(),
        })
        const expected = [
            51, 52, 53, 54, 54, 54, 55, 56, 57, 57, 57, 58, 59, 60, 60, 61,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガルカリオZのはどうのぼうごは非接触技を半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Psycho-Cut",
            attacker: asMetagross(),
            defender: csMegaLucarioZ(),
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガグソクムシャのかたいツメが接触技を1.3倍にすること", () => {
        const actual = calculateDamage({
            moveId: "First-Impression",
            attacker: asMegaGolisopod(),
            defender: hdHippowdon(),
        })
        const expected = [
            106, 108, 109, 109, 111, 112, 114, 115, 117, 117, 118, 120, 121,
            123, 124, 126,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガセグレイブのねつこうかんはダメージに補正を掛けないこと", () => {
        const actual = calculateDamage({
            moveId: "Icicle-Crash",
            attacker: asMegaBaxcalibur(),
            defender: hdHippowdon(),
        })
        const expected = [
            156, 158, 158, 162, 164, 164, 168, 170, 170, 174, 174, 176, 180,
            180, 182, 186,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガカエンジシのほのおのたてがみがほのお技を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csMegaPyroarFromMale(),
            defender: hdHippowdon(),
        })
        const expected = [
            123, 124, 126, 127, 129, 130, 132, 133, 135, 136, 138, 139, 141,
            142, 144, 145,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガカエンジシのほのおのたてがみはほのお以外の技を1.5倍にしないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: csMegaPyroarFromMale(),
            defender: hdHippowdon(),
        })
        const expected = [
            82, 82, 84, 85, 85, 87, 88, 88, 90, 91, 91, 93, 94, 94, 96, 97,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メスのカエンジシからメガシンカしてもほのおのたてがみが乗ること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csMegaPyroarFromFemale(),
            defender: hdHippowdon(),
        })
        const expected = [
            123, 124, 126, 127, 129, 130, 132, 133, 135, 136, 138, 139, 141,
            142, 144, 145,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガカエンジシのほのおのたてがみは物理のほのお技も1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flame-Charge",
            attacker: csMegaPyroarFromMale(),
            defender: hdHippowdon(),
        })
        const expected = [
            27, 27, 28, 28, 28, 28, 30, 30, 30, 30, 30, 31, 31, 31, 31, 33,
        ]
        expect(actual).toStrictEqual(expected)
    })

    describe("ほのおのたてがみの端数の処理", () => {
        // 期待値は、1.5 倍を技の威力に掛けて五捨五超入する仕様から手で計算した。
        // どの組み合わせも、1.5 倍をこうげき・とくこうに掛けると乱数が変わる
        const MAX_SP = 32
        const FLAMETHROWER_ATTACKER_SP = 17
        const HEAT_WAVE_ATTACKER_SP = 9
        const VENUSAUR_SPECIAL_DEFENSE_SP = 10
        /** 16 個の乱数を 2 回引く組み合わせの数。 */
        const TWO_USE_COMBINATIONS = ROLL_COUNT ** 2
        /** 2 回の合計が最大 HP 187 に届かない、92 + 92 の組み合わせの数。 */
        const SURVIVING_COMBINATIONS = 4

        const modestMegaPyroar = (specialAttackSp: number) =>
            pokemon({
                pokemonId: "Mega-Pyroar",
                sp: { h: 0, a: 0, b: 0, c: specialAttackSp, d: 0, s: MAX_SP },
                natureId: "Modest",
                abilityId: "Fire-Mane",
            }) as PokemonReal
        const galarianSlowking = () =>
            pokemon({
                pokemonId: "Galarian-Slowking",
                sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Serious",
                abilityId: "Own-Tempo",
            }) as PokemonReal
        const thickFatMegaVenusaur = () =>
            pokemon({
                pokemonId: "Mega-Venusaur",
                sp: {
                    h: MAX_SP,
                    a: 0,
                    b: 0,
                    c: 0,
                    d: VENUSAUR_SPECIAL_DEFENSE_SP,
                    s: 0,
                },
                natureId: "Serious",
                abilityId: "Thick-Fat",
            }) as PokemonReal

        it("ほのおのキバのダメージが実機での検証結果と一致すること", () => {
            const FIRE_FANG_ATTACKER_SP = 12
            const RAICHU_DEFENSE_SP = 8
            const VERIFIED_DAMAGES = [
                84, 85, 87, 88, 90, 91, 93, 94, 96, 97, 99, 100,
            ]
            const rolls = calculateDamage({
                moveId: "Fire-Fang",
                attacker: pokemon({
                    pokemonId: "Mega-Pyroar",
                    sp: {
                        h: 0,
                        a: FIRE_FANG_ATTACKER_SP,
                        b: 0,
                        c: 0,
                        d: 0,
                        s: 0,
                    },
                    natureId: "Bold",
                    abilityId: "Fire-Mane",
                }) as PokemonReal,
                defender: pokemon({
                    pokemonId: "Alolan-Raichu",
                    sp: { h: 0, a: 0, b: RAICHU_DEFENSE_SP, c: 0, d: 0, s: 0 },
                    natureId: "Lonely",
                    abilityId: "Surge-Surfer",
                }) as PokemonReal,
            })
            expect(rolls).toStrictEqual([
                84, 85, 87, 87, 88, 90, 90, 91, 93, 93, 94, 96, 96, 97, 99, 100,
            ])
            expect([...new Set(rolls)]).toStrictEqual(VERIFIED_DAMAGES)
        })

        it.each<{ name: string; input: CalculateDamageInput; rolls: number[] }>(
            [
                {
                    name: "特殊技のだいもんじ",
                    input: {
                        moveId: "Fire-Blast",
                        attacker: modestMegaPyroar(MAX_SP),
                        defender: galarianSlowking(),
                    },
                    rolls: [
                        144, 145, 147, 148, 150, 151, 153, 154, 157, 159, 160,
                        162, 163, 165, 166, 169,
                    ],
                },
                {
                    name: "物理技のニトロチャージ",
                    input: {
                        moveId: "Flame-Charge",
                        attacker: modestMegaPyroar(MAX_SP),
                        defender: galarianSlowking(),
                    },
                    rolls: [
                        42, 43, 43, 43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49,
                        49, 51,
                    ],
                },
            ],
        )("$nameは、威力に1.5倍を掛けて丸めたダメージになること", ({
            input,
            rolls,
        }) => {
            expect(calculateDamage(input)).toStrictEqual(rolls)
        })

        it.each<{
            name: string
            moveId: MoveId
            specialAttackSp: number
            rolls: number[]
            knockOut: {
                guaranteedHits: number
                possibleHits: number
                possibleHitsProbability: number
            }
        }>([
            {
                name: "ねっぷうは92〜110で、確定3発・乱数2発",
                moveId: "Heat-Wave",
                specialAttackSp: HEAT_WAVE_ATTACKER_SP,
                rolls: [
                    92, 92, 96, 96, 96, 98, 98, 102, 102, 102, 104, 104, 104,
                    108, 108, 110,
                ],
                knockOut: {
                    guaranteedHits: 3,
                    possibleHits: 2,
                    possibleHitsProbability:
                        (TWO_USE_COMBINATIONS - SURVIVING_COMBINATIONS) /
                        TWO_USE_COMBINATIONS,
                },
            },
            {
                name: "かえんほうしゃは96〜114で、確定2発",
                moveId: "Flamethrower",
                specialAttackSp: FLAMETHROWER_ATTACKER_SP,
                rolls: [
                    96, 96, 98, 98, 98, 102, 102, 102, 104, 104, 108, 108, 108,
                    110, 110, 114,
                ],
                knockOut: {
                    guaranteedHits: 2,
                    possibleHits: 2,
                    possibleHitsProbability: 1,
                },
            },
        ])("あついしぼうの0.5倍と重なる$nameになること", ({
            moveId,
            specialAttackSp,
            rolls,
            knockOut,
        }) => {
            const defender = thickFatMegaVenusaur()
            const input: CalculateDamageInput = {
                moveId,
                attacker: modestMegaPyroar(specialAttackSp),
                defender,
            }
            expect(calculateDamage(input)).toStrictEqual(rolls)
            expect(
                calculateKnockOut(
                    calculateKnockOutDamage(input),
                    defender.realStats.h,
                ),
            ).toStrictEqual(knockOut)
        })
    })

    it("メガシビルドンのうなぎのぼりがじめん技を無効にすること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon(),
            defender: csMegaEelektross(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("メガシビルドンはじめん以外の技をメガシンカ後のぼうぎょで受けること", () => {
        const actual = calculateDamage({
            moveId: "Body-Slam",
            attacker: hdHippowdon(),
            defender: csMegaEelektross(),
        })
        const expected = [
            43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 51,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("メガシビルドンのうなぎのぼりはエレキフィールドの威力上昇を受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csMegaEelektross(),
            defender: asMetagross(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            94, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108, 108, 109,
            111, 112,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: たいねつ・きよめのしお", () => {
    it("たいねつはほのお技の攻撃を半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Heatproof" }),
        })
        const expected = [
            33, 34, 34, 34, 36, 36, 36, 36, 37, 37, 37, 37, 39, 39, 39, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("たいねつはほのお以外の技の攻撃を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Air-Slash",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Heatproof" }),
        })
        const expected = [
            55, 55, 57, 57, 58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きよめのしおはゴースト技の攻撃を半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Phantom-Force",
            attacker: asBasculegion(),
            defender: hdHippowdon({ abilityId: "Purifying-Salt" }),
        })
        const expected = [
            28, 28, 30, 30, 30, 30, 30, 31, 31, 31, 31, 33, 33, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きよめのしおはゴースト以外の技の攻撃を下げないこと", () => {
        const actual = calculateDamage({
            moveId: "Liquidation",
            attacker: asBasculegion(),
            defender: hdHippowdon({ abilityId: "Purifying-Salt" }),
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: もふもふ", () => {
    it("もふもふは接触技のダメージを半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            30, 30, 30, 31, 31, 32, 32, 33, 33, 33, 33, 34, 34, 35, 35, 36,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もふもふはほのお技のダメージを2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            134, 134, 138, 138, 140, 140, 144, 144, 146, 146, 150, 150, 152,
            152, 156, 158,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もふもふは接触するほのお技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Flare-Blitz",
            attacker: asTaurosBlaze(),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            79, 81, 81, 82, 84, 84, 85, 85, 87, 88, 88, 90, 91, 91, 93, 94,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もふもふは接触しないほのお以外の技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: asMetagross(),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: そうだいしょう", () => {
    it("そうだいしょうはひんしの味方の入力が無ければ威力を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Supreme-Overlord" }),
            defender: hdHippowdon(),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("そうだいしょうはひんしの味方1匹で威力を1.1倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Supreme-Overlord" }),
            defender: hdHippowdon(),
            faintedAllies: 1,
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("そうだいしょうはひんしの味方2匹で威力を1.2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Supreme-Overlord" }),
            defender: hdHippowdon(),
            faintedAllies: 2,
        })
        const expected = [
            73, 73, 75, 76, 76, 78, 78, 79, 79, 81, 82, 82, 84, 84, 85, 87,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("そうだいしょうはひんしの味方5匹で威力を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Supreme-Overlord" }),
            defender: hdHippowdon(),
            faintedAllies: 5,
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("そうだいしょうはひんしの味方6匹でも1.5倍で頭打ちになること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Supreme-Overlord" }),
            defender: hdHippowdon(),
            faintedAllies: 6,
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: とうそうしん", () => {
    const rivalryBase = [
        60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
    ]
    const rivalrySameGender = [
        76, 76, 78, 78, 79, 81, 81, 82, 82, 84, 85, 85, 87, 87, 88, 90,
    ]

    it("とうそうしんは性別の入力が無ければ威力を変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Rivalry" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(rivalryBase)
    })

    it("とうそうしんは同性の相手に威力を1.25倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Rivalry" }),
                gender: "male",
            },
            defender: { ...hdHippowdon(), gender: "male" },
        })
        expect(actual).toStrictEqual(rivalrySameGender)
    })

    it("とうそうしんは雌どうしでも威力を1.25倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Rivalry" }),
                gender: "female",
            },
            defender: { ...hdHippowdon(), gender: "female" },
        })
        expect(actual).toStrictEqual(rivalrySameGender)
    })

    it("とうそうしんは異性の相手に威力を0.75倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Rivalry" }),
                gender: "male",
            },
            defender: { ...hdHippowdon(), gender: "female" },
        })
        const expected = [
            46, 46, 48, 48, 48, 49, 49, 51, 51, 51, 52, 52, 52, 54, 54, 55,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とうそうしんは相手が無性別なら威力を変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Rivalry" }),
                gender: "male",
            },
            defender: { ...hdHippowdon(), gender: "genderless" },
        })
        expect(actual).toStrictEqual(rivalryBase)
    })
})

describe("calculateDamage: アナライズ", () => {
    it("アナライズは最後に行動しなければ威力を上げないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Analytic" }),
            defender: hdHippowdon(),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("アナライズは最後に行動すると威力を1.3倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Analytic" }),
            defender: hdHippowdon(),
            isAttackerMovingLast: true,
        })
        const expected = [
            78, 79, 79, 81, 82, 82, 84, 85, 85, 87, 87, 88, 90, 90, 91, 93,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手より後に動くアナライズのしっぺがえしは、技威力の2倍と威力補正の1.3倍が両方掛かること", () => {
        const PAYBACK_POWER = 50
        const PAYBACK_MULTIPLIER = 2
        const ANALYTIC_POWER_MODIFIER = 5325 / 4096
        const hit = calculateDamageFactors({
            moveId: "Payback",
            attacker: asMetagross({ abilityId: "Analytic" }),
            defender: hdHippowdon(),
            isAttackerMovingAfterDefender: true,
            isAttackerMovingLast: true,
        })?.formula?.hits[0]
        expect(hit?.power).toBe(PAYBACK_POWER * PAYBACK_MULTIPLIER)
        expect(hit?.powerModifier).toBe(ANALYTIC_POWER_MODIFIER)
    })
})

describe("calculateKnockOutDamage: 交代で出てきた相手", () => {
    // 能力ポイント 0・がんばりやのバンギラス（A154）のしっぺがえしを、アーマーガア（H173 B125）に後から撃つ。
    // 威力 50 は (22 × 50 × 154 / 125 / 50 + 2) = 29 で、乱数とタイプ一致 1.5 倍で 36〜43。
    // 威力 100 は (22 × 100 × 154 / 125 / 50 + 2) = 56 で、乱数とタイプ一致 1.5 倍で 70〜84
    const ZERO_STAT_POINTS = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const input = {
        moveId: "Payback",
        attacker: pokemon({
            pokemonId: "Tyranitar",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId: "Sand-Stream",
        }) as PokemonReal,
        defender: pokemon({
            pokemonId: "Corviknight",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId: "Pressure",
        }) as PokemonReal,
        isAttackerMovingAfterDefender: true,
    } as const
    const CORVIKNIGHT_MAX_HP = 173

    it("交代で出てきた相手へのしっぺがえしは、2回目以降の使用を2倍の威力で数えて確定3発になること", () => {
        // 2 回の最大は 43 + 84 = 127 で倒せず、3 回の最小は 36 + 70 + 70 = 176 で倒せる
        expect(
            calculateKnockOut(
                calculateKnockOutDamage({
                    ...input,
                    isDefenderSwitchedIn: true,
                }),
                CORVIKNIGHT_MAX_HP,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("交代で出てきた相手へのしっぺがえしは、1回目の使用だけを素の威力で数えること", () => {
        // 残り HP 130 なら、1 回目が 36〜43 で 2 回の最大 127 では倒せず、3 回で倒せる。
        // どの使用も 70〜84 なら 2 回の最小 140 で倒せ、どの使用も 36〜43 なら 3 回の最大 129 で倒せない
        const REMAINING_HP = 130
        expect(
            calculateKnockOut(
                calculateKnockOutDamage({
                    ...input,
                    isDefenderSwitchedIn: true,
                }),
                REMAINING_HP,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("はりこみの2倍は、交代で出てきた相手への1回目の使用だけに掛かること", () => {
        // こうげき 199 のバンギラスのドラゴンクローを、交代で出てきたカバルドン（H215 B154）に撃つ。
        // はりこみの 2 倍は (22 × 80 × 398 / 154 / 50 + 2) = 92 で 78〜92、素の威力は (22 × 80 × 199 / 154 / 50 + 2) = 47 で 39〜47。
        // 4 回の最大 92 + 47 × 3 = 233 で倒せる組み合わせがあり、4 回の最小 78 + 39 × 3 = 195 では倒せず、5 回の最小 234 で倒せる。
        // どの使用も 2 倍なら、2 回の最大 184 で倒せず、3 回の最小 234 で倒せるので確定 3 発になる
        const HIPPOWDON_MAX_HP = 215
        const actual = calculateKnockOut(
            calculateKnockOutDamage({
                moveId: "Dragon-Claw",
                attacker: myTyranitar({ abilityId: "Stakeout" }),
                defender: hdHippowdon(),
                isDefenderSwitchedIn: true,
            }),
            HIPPOWDON_MAX_HP,
        )
        expect(actual.guaranteedHits).toBe(5)
        expect(actual.possibleHits).toBe(4)
    })

    it("交代で出てきていない相手では1回目の使用だけ違う分布を持たないこと", () => {
        expect(calculateKnockOutDamage(input).firstUse).toBeUndefined()
    })
})

describe("calculateKnockOutDamage: まもるの効果を受けない技", () => {
    const DRAGONITE_MAX_HP = 166
    const knockOutProtectedDragonite = (
        input: Pick<CalculateDamageInput, "moveId" | "attacker">,
    ) =>
        calculateKnockOut(
            calculateKnockOutDamage({
                ...input,
                defender: unboostedPokemon("Dragonite", "Inner-Focus"),
                defenderState: { protected: true },
            }),
            DRAGONITE_MAX_HP,
        )

    it("まもり状態の相手へのゴーストダイブは確定3発になること", () => {
        // 63〜75 なので、2 回の最大 150 では倒せず、3 回の最小 189 で倒せる
        expect(
            knockOutProtectedDragonite({
                moveId: "Phantom-Force",
                attacker: unboostedPokemon("Dragapult", "Clear-Body"),
            }),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("まもり状態の相手へのみらいよちは確定3発、乱数2発になること", () => {
        // 82〜97 の 2 回の組み合わせ 256 通りのうち、合計が 165 以下で倒せないのは 82 + 82 の 4 通り
        const ROLL_PAIR_COUNT = ROLL_COUNT ** 2
        const SURVIVING_PAIR_COUNT = 4
        expect(
            knockOutProtectedDragonite({
                moveId: "Future-Sight",
                attacker: unboostedPokemon("Gardevoir", "Synchronize"),
            }),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability:
                (ROLL_PAIR_COUNT - SURVIVING_PAIR_COUNT) / ROLL_PAIR_COUNT,
        })
    })
})

describe("calculateKnockOutDamage: 使うたびにとくこうが上がる技", () => {
    // 能力ポイント 0・がんばりやのガブリアス（C100）のメテオビームを、能力ポイント 0・がんばりやのカビゴン（H235 D130）に撃つ。
    // 力をためるたびにとくこうが 1 段階上がるので、n 回目の使用はためる前のランクに n を足したランクで計算し、+6 で止まる。
    // 基礎ダメージは floor(floor(22 × 120 × とくこう / 130) / 50) + 2 で、とくこうはランク +1 で 150、+2 で 200、+3 で 250、+4 で 300、+6 で 400 になる
    const ZERO_STAT_POINTS = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const SNORLAX_MAX_HP = 235
    const garchomp = (abilityId: AbilityId, ranks?: Ranks) => ({
        ...(pokemon({
            pokemonId: "Garchomp",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal),
        ...(ranks !== undefined && { ranks }),
    })
    const snorlax = (abilityId: AbilityId) =>
        pokemon({
            pokemonId: "Snorlax",
            sp: ZERO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    /** 基礎ダメージ 62。とくこうランク +1 */
    const meteorBeamAtRank1 = [
        52, 53, 53, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60, 60, 61, 62,
    ]
    /** 基礎ダメージ 83。とくこうランク +2 */
    const meteorBeamAtRank2 = [
        70, 71, 72, 73, 73, 74, 75, 76, 77, 78, 78, 79, 80, 81, 82, 83,
    ]
    /** 基礎ダメージ 164。とくこうランク +6 */
    const meteorBeamAtRank6 = [
        139, 141, 142, 144, 145, 147, 149, 150, 152, 154, 155, 157, 159, 160,
        162, 164,
    ]
    /** 基礎ダメージ 12。とくこうランク -6 */
    const meteorBeamAtRankMinus6 = [
        10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 11, 11, 11, 11, 11, 12,
    ]

    it("とくこうランク0から撃つメテオビームは、使うたびに上がるとくこうで数えて確定4発・乱数3発になること", () => {
        // 1〜4 回目は +1 の 52〜62、+2 の 70〜83、+3 の 87〜103、+4 の 104〜123。
        // 3 回の最大 62 + 83 + 103 = 248 で倒せる組み合わせがあり、3 回の最小 52 + 70 + 87 = 209 では倒せず、4 回の最小 313 で倒せる。
        // どの使用も +1 のままなら、4 回の最大 248 で乱数 4 発、5 回の最小 260 で確定 5 発になる
        const actual = calculateKnockOut(
            calculateKnockOutDamage({
                moveId: "Meteor-Beam",
                attacker: garchomp("Rough-Skin"),
                defender: snorlax("Immunity"),
            }),
            SNORLAX_MAX_HP,
        )
        expect(actual.guaranteedHits).toBe(4)
        expect(actual.possibleHits).toBe(3)
    })

    it("とくこうランク0から撃つと、1回目は+1、2〜5回目は+2〜+5、6回目からは+6の分布を使うこと", () => {
        const actual = calculateKnockOutDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Immunity"),
        })
        expect(actual.firstUse?.hits).toStrictEqual([
            toDamageDistribution([meteorBeamAtRank1]),
        ])
        expect(actual.laterUses).toHaveLength(4)
        expect(actual.laterUses?.[0]?.hits).toStrictEqual([
            toDamageDistribution([meteorBeamAtRank2]),
        ])
        expect(actual.hits).toStrictEqual([
            toDamageDistribution([meteorBeamAtRank6]),
        ])
    })

    it("1回目で+6になるとくこうランク+5からは、どの使用も同じ分布を使うこと", () => {
        const actual = calculateKnockOutDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin", { c: 5 }),
            defender: snorlax("Immunity"),
        })
        expect(actual.firstUse).toBeUndefined()
        expect(actual.laterUses).toBeUndefined()
        expect(actual.hits).toStrictEqual([
            toDamageDistribution([meteorBeamAtRank6]),
        ])
    })

    it("あまのじゃくなら使うたびにとくこうが下がり、6回目からは-6の分布を使うこと", () => {
        const actual = calculateKnockOutDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Contrary"),
            defender: snorlax("Immunity"),
        })
        expect(actual.laterUses).toHaveLength(4)
        expect(actual.hits).toStrictEqual([
            toDamageDistribution([meteorBeamAtRankMinus6]),
        ])
    })

    it("相手がてんねんなら上がったとくこうランクを無視するので、どの使用も同じ分布を使うこと", () => {
        const actual = calculateKnockOutDamage({
            moveId: "Meteor-Beam",
            attacker: garchomp("Rough-Skin"),
            defender: snorlax("Unaware"),
        })
        expect(actual.firstUse).toBeUndefined()
        expect(actual.laterUses).toBeUndefined()
    })

    it("交代で出てきた相手へのはりこみは1回目の使用だけに掛け、とくこうは使うたびに上げて数えること", () => {
        // はりこみの 2 倍で 1 回目は とくこう 300 の 104〜123、2 回目と 3 回目は +2 の 70〜83 と +3 の 87〜103。
        // 2 回の最大 123 + 83 = 206 で倒せず、3 回の最小 104 + 70 + 87 = 261 で倒せる。
        // はりこみがどの使用にも掛かると 2 回の最小 104 + 139 = 243 で確定 2 発、2 回目から +1 のままだと 3 回の最小 208 で倒せない
        const actual = calculateKnockOut(
            calculateKnockOutDamage({
                moveId: "Meteor-Beam",
                attacker: garchomp("Stakeout"),
                defender: snorlax("Immunity"),
                isDefenderSwitchedIn: true,
            }),
            SNORLAX_MAX_HP,
        )
        expect(actual.guaranteedHits).toBe(3)
        expect(actual.possibleHits).toBe(3)
    })

    it("力をためるソーラービームは、2回目からの使用ごとの分布を持たないこと", () => {
        expect(
            calculateKnockOutDamage({
                moveId: "Solar-Beam",
                attacker: garchomp("Rough-Skin"),
                defender: snorlax("Immunity"),
            }).laterUses,
        ).toBeUndefined()
    })
})

describe("calculateKnockOutDamage: メトロノーム", () => {
    // 能力ポイント 0・がんばりやのガブリアス（A150）のじしんを、HP とぼうぎょの能力ポイント 32・がんばりやのカビゴン（H267 B117）に撃つ。1 回目は 73〜87 になる
    const SECOND_CONSECUTIVE_USE = 2
    const SIXTH_CONSECUTIVE_USE = 6
    const metronomeGarchomp = (
        abilityId: AbilityId = "Rough-Skin",
    ): PokemonReal => ({
        ...zeroSpBuild("Garchomp", abilityId),
        itemId: "Metronome",
    })
    const bulkySnorlax = pokemon({
        pokemonId: "Snorlax",
        sp: {
            h: MAXIMUM_STAT_POINT,
            a: 0,
            b: MAXIMUM_STAT_POINT,
            c: 0,
            d: 0,
            s: 0,
        },
        natureId: "Hardy",
        abilityId: "Immunity",
    }) as PokemonReal
    const earthquake: CalculateDamageInput = {
        moveId: "Earthquake",
        attacker: metronomeGarchomp(),
        defender: bulkySnorlax,
    }
    const knockOutOf = (input: CalculateDamageInput) =>
        calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.currentHp ?? input.defender.realStats.h,
        )

    it.each<[string, Partial<CalculateDamageInput>, number]>([
        // 倒せない計算の発数は上限になる
        [
            "効果なしのじしん",
            { defender: zeroSpBuild("Corviknight", "Pressure") },
            MAXIMUM_HIT_COUNT,
        ],
        // 固定の 50 ずつなので、5 回の 250 で倒れず 6 回の 300 で倒れる
        ["固定ダメージのちきゅうなげ", { moveId: "Seismic-Toss" }, 6],
        ["一撃必殺のじわれ", { moveId: "Fissure" }, 1],
        // どの使用も 73〜87 なので、3 回の最大 261 で倒れず 4 回の最小 292 で倒れる
        [
            "ぶきようの攻撃側のじしん",
            { attacker: metronomeGarchomp("Klutz") },
            4,
        ],
        // どの使用も 146〜174 なので、2 回の最小 292 で倒れる
        [
            "2倍に達した6回目から数えるじしん",
            { consecutiveUses: SIXTH_CONSECUTIVE_USE },
            2,
        ],
        [
            "2倍に達したあとの7回目から数えるじしん",
            { consecutiveUses: SIXTH_CONSECUTIVE_USE + 1 },
            2,
        ],
        // メトロノームが無ければ、続けて使った回数を渡しても 73〜87 のままになる
        [
            "メトロノームを持たない攻撃側のじしん",
            {
                attacker: zeroSpBuild("Garchomp", "Rough-Skin"),
                consecutiveUses: SECOND_CONSECUTIVE_USE,
            },
            4,
        ],
    ])("%sは、どの使用も同じ分布で数えること", (_name, input, expected) => {
        const changed = { ...earthquake, ...input }
        const { firstUse, laterUses } = calculateKnockOutDamage(changed)
        expect(firstUse).toBeUndefined()
        expect(laterUses).toBeUndefined()
        const { guaranteedHits, possibleHits } = knockOutOf(changed)
        expect(guaranteedHits).toBe(expected)
        expect(possibleHits).toBe(expected)
    })

    // 使用ごとの範囲は、1 回目の乱数に 4915/4096、5734/4096、6553/4096、7372/4096、2 を掛けて五捨五超入した値から求める
    const earthquakeRanges = [
        [73, 87],
        [88, 104],
        [102, 122],
        [117, 139],
        [131, 157],
        [146, 174],
    ]
    const rangesOf = (use: { hits: readonly DamageDistribution[] }) =>
        use.hits.map(({ outcomes }) => {
            const damages = outcomes.map(({ damage }) => damage)
            return [Math.min(...damages), Math.max(...damages)]
        })
    /** 使用ごとの、1 発目の範囲。最後の要素は、それより後の使用にも使う */
    const firstHitRangesByUse = (input: CalculateDamageInput) => {
        const damage = calculateKnockOutDamage(input)
        return [
            damage.firstUse ?? damage,
            ...(damage.laterUses ?? []),
            damage,
        ].map((use) => rangesOf(use)[0])
    }

    it("使うたびに倍率を上げ、6回目からは2倍のまま数えること", () => {
        expect(firstHitRangesByUse(earthquake)).toStrictEqual(earthquakeRanges)
    })

    it("使うたびに上がるダメージで数えて確定4発・乱数3発になること", () => {
        // 3 回の最小は 73 + 88 + 102 = 263 で 267 に届かず、最大は 313 で届く。4 回の最小は 380 で必ず倒れる
        const COUNTED_USES = 3
        const SURVIVING_COMBINATIONS = 36
        const { guaranteedHits, possibleHits, possibleHitsProbability } =
            knockOutOf(earthquake)
        expect(guaranteedHits).toBe(4)
        expect(possibleHits).toBe(3)
        expect(possibleHitsProbability).toBe(
            1 - SURVIVING_COMBINATIONS / ROLL_COUNT ** COUNTED_USES,
        )
    })

    it("2回目の使用から数えると、1回目が1.2倍、2回目が1.4倍になること", () => {
        expect(
            firstHitRangesByUse({
                ...earthquake,
                consecutiveUses: SECOND_CONSECUTIVE_USE,
            }),
        ).toStrictEqual(earthquakeRanges.slice(1))
    })

    it("2倍に達する直前の5回目から数えると、2回目の使用から2倍になること", () => {
        expect(
            firstHitRangesByUse({
                ...earthquake,
                consecutiveUses: SIXTH_CONSECUTIVE_USE - 1,
            }),
        ).toStrictEqual(earthquakeRanges.slice(-2))
    })

    const ROCK_BLAST_HITS = 3
    const SNORLAX_SUBSTITUTE_HP = 66
    const PARENTAL_BOND_TARGET_HP = 230

    it.each<[string, Partial<CalculateDamageInput>, number, number]>([
        // 2 回の最大 104 + 122 = 226、3 回の最小 88 + 102 + 117 = 307
        [
            "2回目から数えるじしん",
            { consecutiveUses: SECOND_CONSECUTIVE_USE },
            3,
            3,
        ],
        // 2 回の最小 131 + 146 = 277
        [
            "5回目から数えるじしん",
            { consecutiveUses: SIXTH_CONSECUTIVE_USE - 1 },
            2,
            2,
        ],
        // 1 回目は 20〜24。8 回の最小は 260、9 回の最小は 300。7 回目以降も上がり続けると 8 回で必ず倒れる
        ["6回より多く使うねこだまし", { moveId: "Fake-Out" }, 9, 8],
        // 1 発は 13〜16、16〜19、18〜22、21〜26、23〜29 と上がる。4 回の最大は 3 × 83 = 249、5 回の最小は 3 × 91 = 273
        [
            "3発の連続技のロックブラスト",
            { moveId: "Rock-Blast", hits: ROCK_BLAST_HITS },
            5,
            5,
        ],
        // 2 発の和は、1 回目が 89〜108、2 回目が 107〜129。2 回の最小は 196、最大は 237
        [
            "2発とも倍率が掛かるおやこあい",
            {
                attacker: metronomeGarchomp("Parental-Bond"),
                defender: {
                    ...bulkySnorlax,
                    currentHp: PARENTAL_BOND_TARGET_HP,
                },
            },
            3,
            2,
        ],
        // 1 回目はみがわりが受けて壊れる。本体は 2 回目から受け、3 回目までの最大は 226、4 回目までの最小は 307
        [
            "1回目をみがわりが受けるじしん",
            {
                defenderState: {
                    substitute: true,
                    substituteHp: SNORLAX_SUBSTITUTE_HP,
                },
            },
            4,
            4,
        ],
        // 使用のあいだに 16 ずつ減る。2 回の最大は 191 + 16 = 207、3 回の最小は 263 + 32 = 295
        [
            "すなあらしの定数ダメージを受ける相手へのじしん",
            { weatherId: "Sandstorm", residualDamage: {} },
            3,
            3,
        ],
        // 急所の最大は 1 回目が 130、2 回目が 156 で、2 回の最大は 286
        ["急所率を混ぜるじしん", { isCriticalByChance: true }, 4, 2],
        // とくこうランクと倍率がどちらも上がり、52〜62、84〜100、122〜144 になる。HP は 235 で、2 回の最大は 162、3 回の最小は 258
        [
            "使うたびにとくこうも上がるメテオビーム",
            {
                moveId: "Meteor-Beam",
                defender: zeroSpBuild("Snorlax", "Immunity"),
            },
            3,
            3,
        ],
        // はりこみの 2 倍は 1 回目だけで 144〜171、2 回目は 88〜104。2 回の最小は 232、最大は 275
        [
            "交代で出てきた相手へのはりこみ",
            {
                attacker: metronomeGarchomp("Stakeout"),
                isDefenderSwitchedIn: true,
            },
            3,
            2,
        ],
    ])("%sは、使用ごとの倍率で数えること", (_name, input, guaranteed, possible) => {
        const { guaranteedHits, possibleHits } = knockOutOf({
            ...earthquake,
            ...input,
        })
        expect(guaranteedHits).toBe(guaranteed)
        expect(possibleHits).toBe(possible)
    })

    it("メテオビームのとくこうが1回目で上限に達しても、倍率は6回目まで上げること", () => {
        const RANK_BEFORE_MAXIMUM = 5
        // とくこうランク +6 の 139〜164 に、使用ごとの倍率を掛ける
        expect(
            firstHitRangesByUse({
                moveId: "Meteor-Beam",
                attacker: {
                    ...metronomeGarchomp(),
                    ranks: { c: RANK_BEFORE_MAXIMUM },
                },
                defender: zeroSpBuild("Snorlax", "Immunity"),
            }),
        ).toStrictEqual([
            [139, 164],
            [167, 197],
            [195, 230],
            [222, 262],
            [250, 295],
            [278, 328],
        ])
    })

    it("倍率が先に上限に達しても、メテオビームのとくこうは上限まで上げること", () => {
        // ランク +1〜+6 の等倍のダメージはそれぞれ 52〜62、70〜83、87〜103、104〜123、122〜144、139〜164 で、どれも 2 倍になる
        expect(
            firstHitRangesByUse({
                moveId: "Meteor-Beam",
                attacker: metronomeGarchomp(),
                defender: zeroSpBuild("Snorlax", "Immunity"),
                consecutiveUses: SIXTH_CONSECUTIVE_USE,
            }),
        ).toStrictEqual([
            [104, 124],
            [140, 166],
            [174, 206],
            [208, 246],
            [244, 288],
            [278, 328],
        ])
    })
})

describe("calculateKnockOutDamage: ぶきようの攻撃側のメトロノーム", () => {
    // こうげきの能力ポイント 32・がんばりやのミミロップ（A128）のトリプルアクセルを、HP とぼうぎょの能力ポイント 32・がんばりやのデスカーン（H165 B197）に撃つ。倍率が掛からなければ 5〜7、11〜13、16〜19 で、和は 32〜39 になる
    const SINGLE_HIT = 1
    const TWO_HITS = 2
    const ROCK_BLAST_HITS = 3
    const SECOND_CONSECUTIVE_USE = 2
    const SIXTH_CONSECUTIVE_USE = 6
    const BROKEN_BY_FIRST_HIT_HP = 1
    const BROKEN_BY_LAST_HIT_HP = 32
    const lopunny = pokemon({
        pokemonId: "Lopunny",
        sp: { h: 0, a: MAXIMUM_STAT_POINT, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Klutz",
        itemId: "Metronome",
    }) as PokemonReal
    const bulky = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({
            pokemonId,
            sp: {
                h: MAXIMUM_STAT_POINT,
                a: 0,
                b: MAXIMUM_STAT_POINT,
                c: 0,
                d: 0,
                s: 0,
            },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    const tripleAxel: CalculateDamageInput = {
        moveId: "Triple-Axel",
        attacker: lopunny,
        defender: bulky("Cofagrigus", "Mummy"),
    }
    const knockOutOf = (input: CalculateDamageInput) =>
        calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.realStats.h,
        )

    it.each<[string, Partial<CalculateDamageInput>, number, number]>([
        // どの使用も 5〜7 なので、33 回の最小 165 で必ず倒れ、24 回の最大 168 で初めて倒れうる
        [
            "ぶきようが無くなったあとの攻撃が無い、1発だけのトリプルアクセル",
            { hits: SINGLE_HIT },
            33,
            24,
        ],
        // 6 回の最小は 192、5 回の最大は 195
        [
            "ミイラでもさまようたましいでもない相手へのトリプルアクセル",
            { defender: bulky("Cofagrigus", "Pressure") },
            6,
            5,
        ],
        // 1 発は 7〜9 で、3 発の和は 21〜27。8 回の最小は 168、7 回の最大は 189
        [
            "接触しないロックブラスト",
            { moveId: "Rock-Blast", hits: ROCK_BLAST_HITS },
            8,
            7,
        ],
        [
            "効果なしのダブルアタック",
            { moveId: "Double-Hit" },
            MAXIMUM_HIT_COUNT,
            MAXIMUM_HIT_COUNT,
        ],
        [
            "まもるを使った相手へのトリプルアクセル",
            { defenderState: { protected: true } },
            MAXIMUM_HIT_COUNT,
            MAXIMUM_HIT_COUNT,
        ],
        // どの使用も 5 + 22 + 32 = 59 から 7 + 26 + 38 = 71 なので、2 回の最大 142 で倒れず 3 回の最小 177 で倒れる
        [
            "倍率が2倍に達した6回目から数えるトリプルアクセル",
            { consecutiveUses: SIXTH_CONSECUTIVE_USE },
            3,
            3,
        ],
        [
            "倍率が2倍に達したあとの7回目から数えるトリプルアクセル",
            { consecutiveUses: SIXTH_CONSECUTIVE_USE + 1 },
            3,
            3,
        ],
    ])("%sは、どの使用も同じ分布で数えること", (_name, input, guaranteed, possible) => {
        const changed = { ...tripleAxel, ...input }
        const { firstUse, laterUses } = calculateKnockOutDamage(changed)
        expect(firstUse).toBeUndefined()
        expect(laterUses).toBeUndefined()
        const { guaranteedHits, possibleHits } = knockOutOf(changed)
        expect(guaranteedHits).toBe(guaranteed)
        expect(possibleHits).toBe(possible)
    })

    // 2 発目と 3 発目の範囲は、11〜13 と 16〜19 に 4915/4096、5734/4096、6553/4096、7372/4096、2 を掛けて五捨五超入した値から求める
    const tripleAxelRanges = [
        [
            [5, 7],
            [11, 13],
            [16, 19],
        ],
        [
            [5, 7],
            [13, 16],
            [19, 23],
        ],
        [
            [5, 7],
            [15, 18],
            [22, 27],
        ],
        [
            [5, 7],
            [18, 21],
            [26, 30],
        ],
        [
            [5, 7],
            [20, 23],
            [29, 34],
        ],
        [
            [5, 7],
            [22, 26],
            [32, 38],
        ],
    ]
    const rangesOf = (use: { hits: readonly DamageDistribution[] }) =>
        use.hits.map(({ outcomes }) => {
            const damages = outcomes.map(({ damage }) => damage)
            return [Math.min(...damages), Math.max(...damages)]
        })
    /** 使用ごとの、発ごとの範囲。最後の要素は、それより後の使用にも使う */
    const hitRangesByUse = (input: CalculateDamageInput) => {
        const damage = calculateKnockOutDamage(input)
        return [
            damage.firstUse ?? damage,
            ...(damage.laterUses ?? []),
            damage,
        ].map(rangesOf)
    }

    it("どの使用でも、1発目には倍率を掛けず、ぶきようが無くなったあとの2発目と3発目にだけ使用ごとの倍率を掛けること", () => {
        expect(hitRangesByUse(tripleAxel)).toStrictEqual(tripleAxelRanges)
    })

    it("2回目の使用から数えると、2回目の倍率から上げること", () => {
        expect(
            hitRangesByUse({
                ...tripleAxel,
                consecutiveUses: SECOND_CONSECUTIVE_USE,
            }),
        ).toStrictEqual(tripleAxelRanges.slice(1))
    })

    it("2倍に達する直前の5回目から数えると、2回目の使用から2倍になること", () => {
        expect(
            hitRangesByUse({
                ...tripleAxel,
                consecutiveUses: SIXTH_CONSECUTIVE_USE - 1,
            }),
        ).toStrictEqual(tripleAxelRanges.slice(-2))
    })

    it("ぶきようが無くなったあとの攻撃が1発だけでも、その攻撃の倍率を使用ごとに上げること", () => {
        expect(hitRangesByUse({ ...tripleAxel, hits: TWO_HITS })).toStrictEqual(
            tripleAxelRanges.map((hitRanges) => hitRanges.slice(0, TWO_HITS)),
        )
    })

    it("1発目をみがわりが受けると、ぶきようが無くなるのが1発遅れ、3発目にだけその使用の倍率を掛けること", () => {
        const { laterUses } = calculateKnockOutDamage({
            ...tripleAxel,
            defenderState: { substitute: true },
        })
        const secondUse = laterUses?.[0]?.usesBySubstituteHits?.[0]
        expect(secondUse && rangesOf(secondUse)).toStrictEqual([
            [5, 7],
            [11, 13],
            [19, 23],
        ])
    })

    it.each<[string, Partial<CalculateDamageInput>, number, number]>([
        // 使用ごとの和は 32〜39、37〜46、42〜52、49〜58、54〜64。3 回の最大は 137、4 回は 160〜195、5 回の最小は 214
        ["ミイラの相手へのトリプルアクセル", {}, 5, 4],
        // 3 回の最大は 156、4 回の最小は 182
        [
            "2回目から数えるトリプルアクセル",
            { consecutiveUses: SECOND_CONSECUTIVE_USE },
            4,
            4,
        ],
        // 効果抜群で、使用ごとの和は 64〜78、74〜91、86〜103。2 回は 138〜169、3 回の最小は 224
        [
            "さまようたましいの相手へのトリプルアクセル",
            { defender: bulky("Runerigus", "Wandering-Spirit") },
            3,
            2,
        ],
        // 1 回目は 2 発目から本体が受けて 27〜32 になる。3 回の最大は 130、4 回は 155〜188、5 回の最小は 209
        [
            "1発目でみがわりが壊れるトリプルアクセル",
            {
                defenderState: {
                    substitute: true,
                    substituteHp: BROKEN_BY_FIRST_HIT_HP,
                },
            },
            5,
            4,
        ],
        // 2 発の最大 20 で壊れず 3 発の最小 32 で壊れるので、本体は 2 回目から受ける。4 回目までの最大は 156、5 回目までの最小は 182
        [
            "1回目のすべてをみがわりが受けるトリプルアクセル",
            {
                defenderState: {
                    substitute: true,
                    substituteHp: BROKEN_BY_LAST_HIT_HP,
                },
            },
            5,
            5,
        ],
    ])("%sは、使用ごとの倍率で数えること", (_name, input, guaranteed, possible) => {
        const { guaranteedHits, possibleHits } = knockOutOf({
            ...tripleAxel,
            ...input,
        })
        expect(guaranteedHits).toBe(guaranteed)
        expect(possibleHits).toBe(possible)
    })

    it("倒せる確率も、使用ごとの倍率で数えること", () => {
        // 3 回の最大は 137、4 回は 160〜195。生き残る組は、12 発の乱数 16 個ずつの組のうち和が 165 に届かないもの
        const COUNTED_USES = 4
        const HITS_IN_COUNTED_USES = 12
        const SURVIVING_COMBINATIONS = 370_967_226_000
        const damage = calculateKnockOutDamage(tripleAxel)
        const hp = tripleAxel.defender.realStats.h
        expect(calculateKnockOutProbability(damage, hp, COUNTED_USES - 1)).toBe(
            0,
        )
        expect(calculateKnockOutProbability(damage, hp, COUNTED_USES)).toBe(
            1 - SURVIVING_COMBINATIONS / ROLL_COUNT ** HITS_IN_COUNTED_USES,
        )
        expect(calculateKnockOutProbability(damage, hp, COUNTED_USES + 1)).toBe(
            1,
        )
    })
})

describe("calculateKnockOutDamage: がんじょう", () => {
    const pikachuMaxHp = 112
    const sturdyPikachu = csPikachu({ abilityId: "Sturdy" })
    // ちきゅうなげ 1 発で倒れる HP を作り、おやこあいの 2 発目まで処理されることを検証する
    const sturdyPikachuWith40Hp = {
        ...sturdyPikachu,
        realStats: { ...sturdyPikachu.realStats, h: 40 },
    }
    const sturdyPikachuWith80Hp = {
        ...sturdyPikachu,
        realStats: { ...sturdyPikachu.realStats, h: 80 },
    }
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)

    it("とくせいが無ければ確定1発になること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu(),
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうはHP満タンなら1発耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: sturdyPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうは乱数16個を変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: sturdyPikachu,
        })
        const expected = [
            154, 156, 159, 160, 162, 163, 166, 168, 169, 171, 172, 175, 177,
            178, 180, 183,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("がんじょうはHPが満タンでなければ効かないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: { ...sturdyPikachu, currentHp: 111 },
                },
                111,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("撃破判定のHPが防御側の最大HPを超えると例外になること", () => {
        expect(() =>
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu(),
                },
                pikachuMaxHp + 1,
            ),
        ).toThrow("Invalid hp: 113")
    })

    it("がんじょうは一撃必殺技を0ダメージにすること", () => {
        const actual = calculateDamage({
            moveId: "Fissure",
            attacker: asMetagross(),
            defender: sturdyPikachu,
        })
        const expected = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
        expect(actual).toStrictEqual(expected)
    })

    it("無効にした一撃必殺技では倒せないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Fissure",
                    attacker: asMetagross(),
                    defender: sturdyPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("がんじょうは1発目で倒れない連続技を止めないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Bullet-Seed",
                    hits: 5,
                    attacker: asMetagross(),
                    defender: sturdyPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうはおやこあいの2発目を止めないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Body-Slam",
                    attacker: asMegaKangaskhan(),
                    defender: sturdyPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうはおやこあいのちきゅうなげの2発目を止めないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: sturdyPikachuWith40Hp,
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("がんじょうは1発目で倒れないおやこあいのちきゅうなげの2発目を止めないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: sturdyPikachuWith80Hp,
                },
                80,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOutDamage: ばけのかわ", () => {
    const pikachuMaxHp = 112
    const disguisedPikachu = csPikachu({ abilityId: "Disguise" })
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)

    it("ばけのかわは1発目を防いで2発目で倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: disguisedPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("ばけのかわは乱数16個を変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: disguisedPikachu,
        })
        const expected = [
            154, 156, 159, 160, 162, 163, 166, 168, 169, 171, 172, 175, 177,
            178, 180, 183,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("皮が剥がれていれば確定1発になること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: disguisedPikachu,
                    isDefenderDisguiseBroken: true,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("ばけのかわは連続技の2発目以降を防がないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Bullet-Seed",
                    hits: 5,
                    attacker: asMetagross(),
                    defender: disguisedPikachu,
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("ばけのかわはおやこあいの2発目を防がないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Body-Slam",
                    attacker: asMegaKangaskhan(),
                    defender: { ...disguisedPikachu, currentHp: 56 },
                },
                56,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 1 / 16,
        })
    })

    it("ばけのかわはおやこあいのちきゅうなげの2発目を防がないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: { ...disguisedPikachu, currentHp: 40 },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("ばけのかわは1発目で倒れないおやこあいのちきゅうなげの2発目を防がないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: { ...disguisedPikachu, currentHp: 60 },
                },
                60,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("ばけのかわに防がれた1発目もダメージに数え、おやこあいのダメおしの2発目は威力が2倍になること", () => {
        // 1 回目は皮の消費 16 と 2 発目の 16〜19 で 32〜35、2 回目からは 50〜59 を受ける。
        // 2 回の最大 94 は HP 130 に届かず、3 回の最小 132 で必ず倒れる
        const noStatPoints = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
        const mimikyu = pokemon({
            pokemonId: "Mimikyu",
            sp: noStatPoints,
            natureId: "Hardy",
            abilityId: "Disguise",
        }) as PokemonReal
        const attacker = pokemon({
            pokemonId: "Mega-Kangaskhan",
            sp: noStatPoints,
            natureId: "Hardy",
            abilityId: "Parental-Bond",
        }) as PokemonReal
        expect(
            knockOutOf(
                { moveId: "Assurance", attacker, defender: mimikyu },
                mimikyu.realStats.h,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("残りHPが皮の消費と同じなら皮が剥がれた時点で倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: { ...disguisedPikachu, currentHp: 14 },
                },
                14,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("変化技では皮が剥がれないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...disguisedPikachu, currentHp: 14 },
                },
                14,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })
})

describe("calculateDamage: 体重を変えるとくせい", () => {
    it("体重を変えるとくせいが無ければけたぐりは素の体重で決まること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: asMetagross(),
            defender: hdCorviknight(),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ヘビーメタルの相手はけたぐりの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: asMetagross(),
            defender: hdCorviknight({ abilityId: "Heavy-Metal" }),
        })
        const expected = [
            56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64, 64, 65, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりの攻撃側のけたぐりは、ヘビーメタルの相手でも素の体重で威力が決まること", () => {
        // アーマーガアの素の体重 75kg で威力 80。ヘビーメタルの 150kg なら威力 100 になる
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
            defender: hdCorviknight({ abilityId: "Heavy-Metal" }),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ライトメタルの相手はけたぐりの威力が下がること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: asMetagross(),
            defender: hdCorviknight({ abilityId: "Light-Metal" }),
        })
        const expected = [
            34, 34, 34, 35, 35, 36, 36, 36, 37, 37, 38, 38, 38, 39, 39, 40,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("体重を変えるとくせいが無ければヘビーボンバーは素の体重比で決まること", () => {
        const actual = calculateDamage({
            moveId: "Heavy-Slam",
            attacker: asMetagross(),
            defender: hdHippowdon(),
        })
        const expected = [
            31, 31, 31, 33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ヘビーメタルの自分はヘビーボンバーの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Heavy-Slam",
            attacker: asMetagross({ abilityId: "Heavy-Metal" }),
            defender: hdHippowdon(),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ライトメタルの相手はヘビーボンバーの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Heavy-Slam",
            attacker: asMetagross(),
            defender: hdHippowdon({ abilityId: "Light-Metal" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: かたやぶり", () => {
    const zero = Array.from({ length: 16 }, () => 0)

    it("かたやぶりはふゆうの無効を貫いて当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: adRhyperior({ abilityId: "Levitate" }),
        })
        const expected = [
            102, 102, 102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114,
            116, 116, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりは防御側のぼうぎょ補正を無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Fur-Coat" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりは防御側のこうげき補正を無視すること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Thick-Fat" }),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりは防御側の威力補正を無視すること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Dry-Skin" }),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりは防御側のダメージ補正を無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりはシェルアーマーを無視して急所になること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Shell-Armor" }),
            isCritical: true,
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("防御側のかたやぶりは何も無視しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Tough-Claws" }),
            defender: hdHippowdon({ abilityId: "Mold-Breaker" }),
        })
        const expected = [
            78, 79, 79, 81, 82, 82, 84, 85, 85, 87, 87, 88, 90, 90, 91, 93,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりで無視した相手はフィールドに接地している扱いになること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: adRhyperior({ abilityId: "Levitate" }),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりは相手のおもさを変えるとくせいを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Low-Kick",
            attacker: asMetagross({ abilityId: "Mold-Breaker" }),
            defender: hdCorviknight({ abilityId: "Heavy-Metal" }),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりでもふうせんを持つ相手にはじしんが当たらないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: adRhyperior({ itemId: "Air-Balloon" }),
        })
        expect(actual).toStrictEqual(zero)
    })

    it("かたやぶりでもひこうタイプにはじしんが当たらないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: hdCorviknight(),
        })
        expect(actual).toStrictEqual(zero)
    })

    it("かたやぶりでもでんじふゆうの相手にはじしんが当たらないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: { ...adRhyperior(), magnetRisen: true },
        })
        expect(actual).toStrictEqual(zero)
    })
})

describe("calculateKnockOutDamage: かたやぶり", () => {
    const pikachuMaxHp = 112

    it("かたやぶりはがんじょうを無視して1発で倒せること", () => {
        expect(
            calculateKnockOut(
                calculateKnockOutDamage({
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross({ abilityId: "Mold-Breaker" }),
                    defender: csPikachu({ abilityId: "Sturdy" }),
                }),
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOutDamage: みがわり", () => {
    const pikachuMaxHp = 112
    const pikachuHpBehindSubstitute = 84
    const hippowdonHpBehindSubstitute = 162
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const knockOutProbabilityOf = (
        input: CalculateDamageInput,
        hp: number,
        hits: number,
    ) => calculateKnockOutProbability(calculateKnockOutDamage(input), hp, hits)
    const pikachuBehindSubstitute: CalculateDamageInput = {
        moveId: "Zen-Headbutt",
        attacker: asMetagross(),
        defender: { ...csPikachu(), currentHp: pikachuHpBehindSubstitute },
        defenderState: { substitute: true },
    }
    const hippowdonBehindSubstitute: CalculateDamageInput = {
        moveId: "Lumina-Crash",
        attacker: myEspathra(),
        defender: { ...hdHippowdon(), currentHp: hippowdonHpBehindSubstitute },
        defenderState: { substitute: true },
    }

    it("みがわりは単発技を受け止め壊れた余りは本体に及ばないこと", () => {
        expect(
            knockOutOf(pikachuBehindSubstitute, pikachuHpBehindSubstitute),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりがあると1回目の使用では倒せないこと", () => {
        expect(
            knockOutProbabilityOf(
                pikachuBehindSubstitute,
                pikachuHpBehindSubstitute,
                1,
            ),
        ).toBe(0)
    })

    it("1回で壊れないみがわりは次の使用も攻撃を受けること", () => {
        expect(
            knockOutOf(hippowdonBehindSubstitute, hippowdonHpBehindSubstitute),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 4,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("みがわりの残りHPを指定できること", () => {
        expect(
            knockOutOf(
                {
                    ...hippowdonBehindSubstitute,
                    defenderState: { substitute: true, substituteHp: 10 },
                },
                hippowdonHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 1 / 4096,
        })
    })

    it("受け取ったみがわりは最大HPの1/4を超える残りHPでも計算できること", () => {
        expect(
            knockOutOf(
                {
                    ...hippowdonBehindSubstitute,
                    defenderState: { substitute: true, substituteHp: 60 },
                },
                hippowdonHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 5,
            possibleHitsProbability: 1 / 4096,
        })
    })

    it("連続技はみがわりが壊れた後の発が本体に当たること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Icicle-Spear",
                    hits: 5,
                    attacker: asMetagross(),
                    defender: { ...hdCorviknight(), currentHp: 30 },
                    defenderState: { substitute: true },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 213 / 2048,
        })
    })

    it("みがわりが次の使用の途中で壊れると残りの発が本体に当たること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Dual-Wingbeat",
                    attacker: asScizor({ abilityId: "Light-Metal" }),
                    defender: { ...hdHippowdon(), currentHp: 64 },
                    defenderState: { substitute: true },
                },
                64,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 3,
            possibleHitsProbability: 3249 / 4096,
        })
    })

    it("音の技はみがわりを無視して本体に当たること", () => {
        expect(
            knockOutOf(
                { ...hippowdonBehindSubstitute, moveId: "Hyper-Voice" },
                hippowdonHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 5,
            possibleHitsProbability: 1,
        })
    })

    it("すりぬけはみがわりを無視して本体に当たること", () => {
        expect(
            knockOutOf(
                {
                    ...hippowdonBehindSubstitute,
                    attacker: myEspathra({ abilityId: "Infiltrator" }),
                },
                hippowdonHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 3,
            possibleHitsProbability: 1 / 4096,
        })
    })

    it("すじがねいりはみがわりを無視して本体に当たること", () => {
        expect(
            knockOutOf(
                {
                    ...hippowdonBehindSubstitute,
                    attacker: myEspathra({ abilityId: "Stalwart" }),
                },
                hippowdonHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 3,
            possibleHitsProbability: 1 / 4096,
        })
    })

    it("みがわり中はばけのかわが剥がれず壊れた後に剥がれること", () => {
        expect(
            knockOutOf(
                {
                    ...pikachuBehindSubstitute,
                    defender: {
                        ...csPikachu({ abilityId: "Disguise" }),
                        currentHp: pikachuHpBehindSubstitute,
                    },
                },
                pikachuHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("連続技でみがわりが壊れると次の発でばけのかわが剥がれること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Bullet-Seed",
                    hits: 4,
                    attacker: asMetagross(),
                    defender: {
                        ...csPikachu({ abilityId: "Disguise" }),
                        currentHp: 99,
                    },
                    defenderState: { substitute: true },
                },
                99,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりを無視する攻撃ではばけのかわが1発目で剥がれること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Hyper-Voice",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ abilityId: "Disguise" }),
                        currentHp: pikachuHpBehindSubstitute,
                    },
                    defenderState: { substitute: true },
                },
                pikachuHpBehindSubstitute,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 1 / 16,
        })
    })

    it("がんじょうはみがわりが壊れた後に本体が最初に受ける発に効くこと", () => {
        expect(
            knockOutOf(
                {
                    ...pikachuBehindSubstitute,
                    defender: csPikachu({ abilityId: "Sturdy" }),
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりは乱数16個を変えないこと", () => {
        const actual = calculateDamage(pikachuBehindSubstitute)
        const expected = [
            154, 156, 159, 160, 162, 163, 166, 168, 169, 171, 172, 175, 177,
            178, 180, 183,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateKnockOutDamage: こらえる", () => {
    const pikachuMaxHp = 112
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const knockOutProbabilityOf = (
        input: CalculateDamageInput,
        hp: number,
        hits: number,
    ) => calculateKnockOutProbability(calculateKnockOutDamage(input), hp, hits)
    const pikachuEnduring: CalculateDamageInput = {
        moveId: "Zen-Headbutt",
        attacker: asMetagross(),
        defender: csPikachu(),
        defenderState: { endured: true },
    }

    it("こらえるは単発技をHP1で耐えること", () => {
        expect(knockOutOf(pikachuEnduring, pikachuMaxHp)).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるは2回目以降の使用には効かないこと", () => {
        expect(knockOutProbabilityOf(pikachuEnduring, pikachuMaxHp, 2)).toBe(1)
    })

    it("こらえるは連続技のすべての発でHP1を残すこと", () => {
        expect(
            knockOutOf(
                { ...pikachuEnduring, moveId: "Bullet-Seed", hits: 5 },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるはHPが満タンでなくても効くこと", () => {
        expect(
            knockOutOf(
                {
                    ...pikachuEnduring,
                    defender: { ...csPikachu(), currentHp: 50 },
                },
                50,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるとがんじょうが重なっても連続技をHP1で耐えること", () => {
        expect(
            knockOutOf(
                {
                    ...pikachuEnduring,
                    moveId: "Bullet-Seed",
                    hits: 5,
                    defender: csPikachu({ abilityId: "Sturdy" }),
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるは乱数16個を変えないこと", () => {
        const actual = calculateDamage(pikachuEnduring)
        const expected = [
            154, 156, 159, 160, 162, 163, 166, 168, 169, 171, 172, 175, 177,
            178, 180, 183,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こらえるはみがわりが壊れた後の発もHP1で止めること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Icicle-Spear",
                    hits: 5,
                    attacker: asMetagross(),
                    defender: { ...hdCorviknight(), currentHp: 30 },
                    defenderState: { substitute: true, endured: true },
                },
                30,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるとばけのかわの消費でもそのターンは倒れないこと", () => {
        expect(
            knockOutOf(
                {
                    ...pikachuEnduring,
                    defender: {
                        ...csPikachu({ abilityId: "Disguise" }),
                        currentHp: 14,
                    },
                },
                14,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOutDamage: みがわり・こらえるの入力", () => {
    const pikachuMaxHp = 112
    const espathraMaxHp = 202
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const zenHeadbuttOnPikachu: CalculateDamageInput = {
        moveId: "Zen-Headbutt",
        attacker: asMetagross(),
        defender: csPikachu(),
    }

    it("みがわりが無いのに残りHPを渡すと例外になること", () => {
        expect(() =>
            calculateKnockOutDamage({
                ...zenHeadbuttOnPikachu,
                defenderState: { substituteHp: 10 },
            }),
        ).toThrow("Invalid substituteHp: no substitute")
    })

    it("みがわりの残りHPが上限を超えると例外になること", () => {
        expect(() =>
            calculateKnockOutDamage({
                ...zenHeadbuttOnPikachu,
                defenderState: { substitute: true, substituteHp: 1000 },
            }),
        ).toThrow("Invalid substituteHp: 1000")
    })

    it("みがわりの残りHPが0は例外になること", () => {
        expect(() =>
            calculateKnockOutDamage({
                ...zenHeadbuttOnPikachu,
                defenderState: { substitute: true, substituteHp: 0 },
            }),
        ).toThrow("Invalid substituteHp: 0")
    })

    it("みがわりの残りHPが1なら例外にならないこと", () => {
        expect(
            knockOutOf(
                {
                    ...zenHeadbuttOnPikachu,
                    defenderState: { substitute: true, substituteHp: 1 },
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("整数でないみがわりの残りHPは例外になること", () => {
        expect(() =>
            calculateKnockOutDamage({
                ...zenHeadbuttOnPikachu,
                defenderState: { substitute: true, substituteHp: 1.5 },
            }),
        ).toThrow("Invalid substituteHp: 1.5")
    })

    it("みがわりの残りHPの既定値は最大HPの1/4の切り捨てであること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: myEspathra(),
                    defenderState: { substitute: true },
                },
                espathraMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 6,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりを無視する攻撃でもみがわりの残りHPを検証すること", () => {
        expect(() =>
            calculateKnockOutDamage({
                moveId: "Hyper-Voice",
                attacker: myEspathra(),
                defender: csPikachu(),
                defenderState: { substitute: true, substituteHp: 1000 },
            }),
        ).toThrow("Invalid substituteHp: 1000")
    })

    it("みがわりとこらえるの明示的なfalseは無指定と一致すること", () => {
        expect(
            knockOutOf(
                {
                    ...zenHeadbuttOnPikachu,
                    defenderState: { substitute: false, endured: false },
                },
                pikachuMaxHp,
            ),
        ).toStrictEqual(knockOutOf(zenHeadbuttOnPikachu, pikachuMaxHp))
    })
})

/** ちきゅうなげ（攻撃側はクエスパトラ）を既定にして定数ダメージを求める。 */
const residualOf = (
    input: Omit<CalculateDamageInput, "moveId" | "attacker"> &
        Partial<Pick<CalculateDamageInput, "attacker">>,
) =>
    calculateResidualDamage({
        moveId: "Seismic-Toss",
        attacker: myEspathra(),
        ...input,
    })

/** 最大 HP を差し替える。既存のがんじょうのテストと同じく、ちきゅうなげ（50）で倒れる場面を作るのに使う */
const withMaxHp = (base: PokemonReal, h: number): PokemonReal => ({
    ...base,
    realStats: { ...base.realStats, h },
})

describe("calculateResidualDamage: 設置技", () => {
    it("定数ダメージを入れない入力はundefinedを返すこと", () => {
        expect(residualOf({ defender: csPikachu() })).toBe(undefined)
    })

    it("設置技が無ければ場に出たときに何も受けないこと", () => {
        expect(
            residualOf({ defender: csPikachu(), residualDamage: {} })
                ?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("等倍のステルスロックを受けること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -14 }])
    })

    it("4倍のステルスロックは相性を掛けてから切り捨てること", () => {
        expect(
            residualOf({
                defender: csCharizard(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -77 }])
    })

    it("2倍のステルスロックを受けること", () => {
        expect(
            residualOf({
                defender: hdAvalugg(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -50 }])
    })

    it("半減のステルスロックを受けること", () => {
        expect(
            residualOf({
                defender: hdHippowdon(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -13 }])
    })

    it("1/4倍のステルスロックを受けること", () => {
        expect(
            residualOf({
                defender: haExcadrill(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -6 }])
    })

    it("接地していなくてもステルスロックを受けること", () => {
        expect(
            residualOf({
                defender: hdCorviknight(),
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -25 }])
    })

    it("ぎたいは設置技を受けたあとにタイプを変えること", () => {
        expect(
            residualOf({
                defender: hdHippowdon({ abilityId: "Mimicry" }),
                terrainId: "Electric-Terrain",
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -13 }])
    })

    it("まきびしの接地はぎたいで変わる前の場に出たときのタイプで見ること", () => {
        expect(
            residualOf({
                defender: hdCorviknight({ abilityId: "Mimicry" }),
                terrainId: "Electric-Terrain",
                residualDamage: { spikesLayers: 1 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("まきびし1層を受けること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 1 },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "spikes", hpChange: -14 }])
    })

    it("まきびし2層を受けること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 2 },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "spikes", hpChange: -18 }])
    })

    it("まきびし3層を受けること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "spikes", hpChange: -28 }])
    })

    it("接地していなければまきびしを受けないこと", () => {
        expect(
            residualOf({
                defender: hdCorviknight(),
                residualDamage: { spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("じゅうりょくで接地すればまきびしを受けること", () => {
        expect(
            residualOf({
                defender: hdCorviknight(),
                isGravity: true,
                residualDamage: { spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "spikes", hpChange: -51 }])
    })

    it("ふゆうはまきびしを受けないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Levitate" }),
                residualDamage: { spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("かたやぶりの攻撃でもふゆうはまきびしを受けないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({ abilityId: "Levitate" }),
                residualDamage: { spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("ステルスロックのあとにまきびしを受けること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { stealthRock: true, spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([
            { effectId: "stealth-rock", hpChange: -14 },
            { effectId: "spikes", hpChange: -28 },
        ])
    })

    it("マジックガードは設置技を受けないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Magic-Guard" }),
                residualDamage: { stealthRock: true, spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("かたやぶりの攻撃でもマジックガードは設置技を受けないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({ abilityId: "Magic-Guard" }),
                residualDamage: { stealthRock: true, spikesLayers: 3 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("まきびし0層はまきびしが無いこと", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 0 },
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("まきびしの層が上限を超えると例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 4 },
            }),
        ).toThrow("Invalid spikesLayers: 4")
    })

    it("負のまきびしの層は例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: -1 },
            }),
        ).toThrow("Invalid spikesLayers: -1")
    })

    it("整数でないまきびしの層は例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: 1.5 },
            }),
        ).toThrow("Invalid spikesLayers: 1.5")
    })

    it("nullのまきびしの層は例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { spikesLayers: null as unknown as number },
            }),
        ).toThrow("Invalid spikesLayers: null")
    })

    it("撃破判定でも効果の出ないとくせいでも定数ダメージの入力を検証すること", () => {
        expect(() =>
            calculateKnockOutDamage({
                moveId: "Seismic-Toss",
                attacker: myEspathra(),
                defender: csPikachu({ abilityId: "Magic-Guard" }),
                residualDamage: { spikesLayers: 4 },
            }),
        ).toThrow("Invalid spikesLayers: 4")
    })

    it("乱数16個の計算は定数ダメージの入力を読まないこと", () => {
        const actual = calculateDamage({
            moveId: "Seismic-Toss",
            attacker: myEspathra(),
            defender: csPikachu(),
            residualDamage: { spikesLayers: 4 },
        })
        const expected = [
            50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it.each([
        false,
        null,
    ])("定数ダメージの入力が%sなら例外になること", (residualDamage) => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage:
                    residualDamage as unknown as ResidualDamageInput,
            }),
        ).toThrow(`Invalid residualDamage: ${residualDamage}`)
    })
})

describe("calculateKnockOutDamage: 設置技", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)

    it("定数ダメージを入れてもHPが減らなければがんじょうが効くこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(csPikachu({ abilityId: "Sturdy" }), 40),
                    residualDamage: {},
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("等倍のステルスロックでがんじょうが消えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(csPikachu({ abilityId: "Sturdy" }), 40),
                    residualDamage: { stealthRock: true },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("4倍のステルスロックでがんじょうが消えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(
                        csCharizard({ abilityId: "Sturdy" }),
                        40,
                    ),
                    residualDamage: { stealthRock: true },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("1/4倍のステルスロックでもがんじょうが消えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(
                        haExcadrill({ abilityId: "Sturdy" }),
                        40,
                    ),
                    residualDamage: { stealthRock: true },
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("しねんのずつきでもステルスロックでがんじょうが消えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ abilityId: "Sturdy" }),
                    residualDamage: { stealthRock: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("場に出たときに倒れると変化技でも1回目の使用で倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), currentHp: 14 },
                    residualDamage: { stealthRock: true },
                },
                14,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateResidualDamage: ターン終わり", () => {
    it("すなあらしでターン終わりに削られること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "sandstorm", hpChange: -7 }])
    })

    it.each([
        ["じめん", hdHippowdon()],
        ["いわ", myTyranitar()],
        ["はがね", asMetagross()],
    ] as const)("%sタイプはすなあらしで削られないこと", (_, defender) => {
        expect(
            residualOf({ defender, weatherId: "Sandstorm", residualDamage: {} })
                ?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("ぎたいで変わったタイプですなあらしを受けるか見ること", () => {
        expect(
            residualOf({
                defender: hdHippowdon({ abilityId: "Mimicry" }),
                terrainId: "Electric-Terrain",
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "sandstorm", hpChange: -13 }])
    })

    it.each([
        "Sand-Veil",
        "Sand-Rush",
        "Sand-Force",
        "Overcoat",
        "Magic-Guard",
    ] as const)("%sはすなあらしで削られないこと", (abilityId) => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId }),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("かたやぶりの攻撃でもすながくれはすなあらしで削られないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({ abilityId: "Sand-Veil" }),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("防御側のノーてんきですなあらしで削られないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Cloud-Nine" }),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("攻撃側のノーてんきですなあらしで削られないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Cloud-Nine" }),
                defender: csPikachu(),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("場の第三者のノーてんきですなあらしで削られないこと", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                weatherId: "Sandstorm",
                isWeatherNegated: true,
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("攻撃側のメガソーラーでもすなあらしで削られること", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mega-Sol" }),
                defender: csPikachu(),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "sandstorm", hpChange: -7 }])
    })

    it("攻撃側のメガソーラーの晴れではサンパワーで削られないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mega-Sol" }),
                defender: csPikachu({ abilityId: "Solar-Power" }),
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("あめうけざらはあめで回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Rain-Dish" }),
                weatherId: "Rain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Rain-Dish", hpChange: 7 }])
    })

    it("かたやぶりの攻撃でもあめうけざらはあめで回復すること", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({ abilityId: "Rain-Dish" }),
                weatherId: "Rain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Rain-Dish", hpChange: 7 }])
    })

    it("アイスボディはゆきで回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Ice-Body" }),
                weatherId: "Snow",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Ice-Body", hpChange: 7 }])
    })

    it("かんそうはだはあめで回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Dry-Skin" }),
                weatherId: "Rain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Dry-Skin", hpChange: 14 }])
    })

    it("かんそうはだはにほんばれで削られること", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Dry-Skin" }),
                weatherId: "Sunny",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Dry-Skin", hpChange: -14 }])
    })

    it("サンパワーはにほんばれで削られること", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Solar-Power" }),
                weatherId: "Sunny",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Solar-Power", hpChange: -14 }])
    })

    it("あめうけざらはにほんばれで回復しないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Rain-Dish" }),
                weatherId: "Sunny",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("グラスフィールドで接地していれば回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                terrainId: "Grassy-Terrain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "grassy-terrain", hpChange: 7 }])
    })

    it("接地していなければグラスフィールドで回復しないこと", () => {
        expect(
            residualOf({
                defender: hdCorviknight(),
                terrainId: "Grassy-Terrain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("じゅうりょくで接地すればグラスフィールドで回復すること", () => {
        expect(
            residualOf({
                defender: hdCorviknight(),
                terrainId: "Grassy-Terrain",
                isGravity: true,
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "grassy-terrain", hpChange: 12 }])
    })

    it("グラスフィールドの接地はぎたいで変わったタイプで見ること", () => {
        expect(
            residualOf({
                defender: hdCorviknight({ abilityId: "Mimicry" }),
                terrainId: "Grassy-Terrain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "grassy-terrain", hpChange: 12 }])
    })

    it("かたやぶりの攻撃でもふゆうはグラスフィールドで回復しないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({ abilityId: "Levitate" }),
                terrainId: "Grassy-Terrain",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("たべのこしで回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu({ itemId: "Leftovers" }),
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Leftovers", hpChange: 7 }])
    })

    it("ぶきようはたべのこしで回復しないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({
                    abilityId: "Klutz",
                    itemId: "Leftovers",
                }),
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("すなあらしのあとにたべのこしで回復すること", () => {
        expect(
            residualOf({
                defender: csPikachu({ itemId: "Leftovers" }),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "sandstorm", hpChange: -7 },
            { itemId: "Leftovers", hpChange: 7 },
        ])
    })

    it("どくで削られること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "poison" },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "poison", hpChange: -14 }])
    })

    it("やけどで削られること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "burn" },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "burn", hpChange: -7 }])
    })

    it.each([
        ["まひ", "paralysis"],
        ["ねむり", "sleep"],
        ["こおり", "freeze"],
    ] as const)("%sはターン終わりに削られないこと", (_, status) => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("たいねつはやけどで削られる量が半分になること", () => {
        expect(
            residualOf({
                defender: {
                    ...csPikachu({ abilityId: "Heatproof" }),
                    status: "burn",
                },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Heatproof", hpChange: -3 }])
    })

    it("ポイズンヒールはどくで回復すること", () => {
        expect(
            residualOf({
                defender: {
                    ...csPikachu({ abilityId: "Poison-Heal" }),
                    status: "poison",
                },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Poison-Heal", hpChange: 14 }])
    })

    it("かたやぶりの攻撃でもポイズンヒールはどくで回復すること", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: {
                    ...csPikachu({ abilityId: "Poison-Heal" }),
                    status: "poison",
                },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Poison-Heal", hpChange: 14 }])
    })

    it("ポイズンヒールはもうどくでも増えずに回復すること", () => {
        expect(
            residualOf({
                defender: {
                    ...csPikachu({ abilityId: "Poison-Heal" }),
                    status: "badly-poisoned",
                },
                residualDamage: {},
            })?.betweenUses,
        ).toStrictEqual([
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
            [{ abilityId: "Poison-Heal", hpChange: 14 }],
        ])
    })

    it("マジックガードはどくで削られないこと", () => {
        expect(
            residualOf({
                defender: {
                    ...csPikachu({ abilityId: "Magic-Guard" }),
                    status: "poison",
                },
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("マジックガードはたべのこしの回復は受けること", () => {
        expect(
            residualOf({
                defender: csPikachu({
                    abilityId: "Magic-Guard",
                    itemId: "Leftovers",
                }),
                weatherId: "Sandstorm",
                residualDamage: {},
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Leftovers", hpChange: 7 }])
    })

    it("もうどくは1ターンごとに増え15/16で止まること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: {},
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "badly-poisoned", hpChange: -7 }],
            [{ effectId: "badly-poisoned", hpChange: -14 }],
            [{ effectId: "badly-poisoned", hpChange: -21 }],
            [{ effectId: "badly-poisoned", hpChange: -28 }],
            [{ effectId: "badly-poisoned", hpChange: -35 }],
            [{ effectId: "badly-poisoned", hpChange: -42 }],
            [{ effectId: "badly-poisoned", hpChange: -49 }],
            [{ effectId: "badly-poisoned", hpChange: -56 }],
            [{ effectId: "badly-poisoned", hpChange: -63 }],
            [{ effectId: "badly-poisoned", hpChange: -70 }],
            [{ effectId: "badly-poisoned", hpChange: -77 }],
            [{ effectId: "badly-poisoned", hpChange: -84 }],
            [{ effectId: "badly-poisoned", hpChange: -91 }],
            [{ effectId: "badly-poisoned", hpChange: -98 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
        ])
    })

    it("もうどくの経過ターンを指定できること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 14 },
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "badly-poisoned", hpChange: -98 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
        ])
    })

    it("もうどくの経過ターンが上限ならずっと15/16であること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 15 },
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
            [{ effectId: "badly-poisoned", hpChange: -105 }],
        ])
    })

    it("もうどくは1/16を切り捨ててから経過ターン数を掛けること", () => {
        expect(
            residualOf({
                defender: { ...myEspathra(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 2 },
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "badly-poisoned", hpChange: -24 }])
    })

    it("バインドは既定で4ターン削られること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true },
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
        ])
    })

    it("バインドの残りターンを指定できること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true, boundTurns: 1 },
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "bind", hpChange: -14 }],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
        ])
    })

    it("バインドの残りターンが上限なら5ターン削られること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true, boundTurns: 5 },
            })?.betweenUses,
        ).toStrictEqual([
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [{ effectId: "bind", hpChange: -14 }],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
        ])
    })

    it("攻撃側のしめつけバンドでバインドの量が変わること", () => {
        expect(
            residualOf({
                attacker: myEspathra({ itemId: "Binding-Band" }),
                defender: csPikachu(),
                residualDamage: { bound: true },
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Binding-Band", hpChange: -18 }])
    })

    it("ぶきようの攻撃側のしめつけバンドはバインドの量を変えないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({
                    abilityId: "Klutz",
                    itemId: "Binding-Band",
                }),
                defender: csPikachu(),
                residualDamage: { bound: true },
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "bind", hpChange: -14 }])
    })

    it("しめつけバンド以外のもちものではバインドの出どころが変わらないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ itemId: "Leftovers" }),
                defender: csPikachu(),
                residualDamage: { bound: true },
            })?.betweenUses[0],
        ).toStrictEqual([{ effectId: "bind", hpChange: -14 }])
    })

    it("マジックガードはバインドで削られないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Magic-Guard" }),
                residualDamage: { bound: true },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("ターン終わりは天候・グラスフィールド・たべのこし・状態異常・バインドの順に受けること", () => {
        expect(
            residualOf({
                defender: {
                    ...csPikachu({ itemId: "Leftovers" }),
                    status: "poison",
                },
                weatherId: "Sandstorm",
                terrainId: "Grassy-Terrain",
                residualDamage: { bound: true },
            })?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "sandstorm", hpChange: -7 },
            { effectId: "grassy-terrain", hpChange: 7 },
            { itemId: "Leftovers", hpChange: 7 },
            { effectId: "poison", hpChange: -14 },
            { effectId: "bind", hpChange: -14 },
        ])
    })

    it("何も無ければ使用のあいだに何も受けないこと", () => {
        expect(
            residualOf({ defender: csPikachu(), residualDamage: {} })
                ?.betweenUses,
        ).toStrictEqual([
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
            [],
        ])
    })

    it("バインドと設置技の明示的なfalseは省略と同じであること", () => {
        expect(
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: false, stealthRock: false },
            }),
        ).toStrictEqual(
            residualOf({ defender: csPikachu(), residualDamage: {} }),
        )
    })

    it("もうどくでないのに経過ターンを渡すと例外になること", () => {
        expect(() =>
            residualOf({
                defender: { ...csPikachu(), status: "poison" },
                residualDamage: { toxicTurns: 2 },
            }),
        ).toThrow("Invalid toxicTurns: not badly poisoned")
    })

    it("状態異常が無いのにもうどくの経過ターンを渡すと例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { toxicTurns: 2 },
            }),
        ).toThrow("Invalid toxicTurns: not badly poisoned")
    })

    it("もうどくの経過ターンが0は例外になること", () => {
        expect(() =>
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 0 },
            }),
        ).toThrow("Invalid toxicTurns: 0")
    })

    it("もうどくの経過ターンに下限の1を渡すと省略と同じであること", () => {
        expect(
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 1 },
            }),
        ).toStrictEqual(
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: {},
            }),
        )
    })

    it("もうどくの経過ターンが上限を超えると例外になること", () => {
        expect(() =>
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 16 },
            }),
        ).toThrow("Invalid toxicTurns: 16")
    })

    it("整数でないもうどくの経過ターンは例外になること", () => {
        expect(() =>
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: 1.5 },
            }),
        ).toThrow("Invalid toxicTurns: 1.5")
    })

    it("nullのもうどくの経過ターンは例外になること", () => {
        expect(() =>
            residualOf({
                defender: { ...csPikachu(), status: "badly-poisoned" },
                residualDamage: { toxicTurns: null as unknown as number },
            }),
        ).toThrow("Invalid toxicTurns: null")
    })

    it("バインドでないのに残りターンを渡すと例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { boundTurns: 3 },
            }),
        ).toThrow("Invalid boundTurns: not bound")
    })

    it("バインドの残りターンが0は例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true, boundTurns: 0 },
            }),
        ).toThrow("Invalid boundTurns: 0")
    })

    it("バインドの残りターンが上限を超えると例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true, boundTurns: 6 },
            }),
        ).toThrow("Invalid boundTurns: 6")
    })

    it("整数でないバインドの残りターンは例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { bound: true, boundTurns: 1.5 },
            }),
        ).toThrow("Invalid boundTurns: 1.5")
    })

    it("nullのバインドの残りターンは例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: {
                    bound: true,
                    boundTurns: null as unknown as number,
                },
            }),
        ).toThrow("Invalid boundTurns: null")
    })
})

describe("calculateKnockOutDamage: ターン終わりの定数ダメージ", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const knockOutProbabilityOf = (
        input: CalculateDamageInput,
        hp: number,
        hits: number,
    ) => calculateKnockOutProbability(calculateKnockOutDamage(input), hp, hits)
    const seismicTossOnPikachu = (currentHp: number): CalculateDamageInput => ({
        moveId: "Seismic-Toss",
        attacker: myEspathra(),
        defender: { ...csPikachu(), currentHp },
    })

    it("定数ダメージを入れなければすなあらしの中でも確定数が変わらないこと", () => {
        expect(
            knockOutOf(
                { ...seismicTossOnPikachu(105), weatherId: "Sandstorm" },
                105,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("定数ダメージを入れるとすなあらしで確定数が減ること", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(105),
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                105,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("使用のあとのすなあらしで倒れる組み合わせは次の使用に数えること", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(55),
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("すなあらしはたべのこしより先に受けること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: {
                        ...csPikachu({ itemId: "Leftovers" }),
                        currentHp: 7,
                    },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                7,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("すなあらしとたべのこしが差し引きで減らなければ倒れないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: {
                        ...csPikachu({ itemId: "Leftovers" }),
                        currentHp: 8,
                    },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                8,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("どくだけで倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), status: "poison" },
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 9,
            possibleHits: 9,
            possibleHitsProbability: 1,
        })
    })

    it("もうどくは増えながら倒すこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), status: "badly-poisoned" },
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 7,
            possibleHits: 7,
            possibleHitsProbability: 1,
        })
    })

    it("もうどくの経過ターンを指定すると早く倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), status: "badly-poisoned" },
                    residualDamage: { toxicTurns: 3 },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 5,
            possibleHitsProbability: 1,
        })
    })

    it("やけどだけで倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), status: "burn" },
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 17,
            possibleHits: 17,
            possibleHitsProbability: 1,
        })
    })

    it("たいねつはやけどで倒れるまでが長くなること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: {
                        ...csPikachu({ abilityId: "Heatproof" }),
                        status: "burn",
                    },
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 39,
            possibleHits: 39,
            possibleHitsProbability: 1,
        })
    })

    it("ポイズンヒールの回復で確定数が増えること", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(100),
                    defender: {
                        ...csPikachu({ abilityId: "Poison-Heal" }),
                        status: "poison",
                        currentHp: 100,
                    },
                    residualDamage: {},
                },
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("マジックガードはどくとすなあらしで確定数が変わらないこと", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(100),
                    defender: {
                        ...csPikachu({ abilityId: "Magic-Guard" }),
                        status: "poison",
                        currentHp: 100,
                    },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("バインドは残りターンで解けること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), currentHp: 60 },
                    residualDamage: { bound: true },
                },
                60,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 100,
            possibleHitsProbability: 0,
        })
    })

    it("しめつけバンドのバインドで倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Recover",
                    attacker: asMetagross({ itemId: "Binding-Band" }),
                    defender: { ...csPikachu(), currentHp: 60 },
                    residualDamage: { bound: true },
                },
                60,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 5,
            possibleHitsProbability: 1,
        })
    })

    it("グラスフィールドの回復で確定数が増えること", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(100),
                    terrainId: "Grassy-Terrain",
                    residualDamage: {},
                },
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("回復で満タンに戻るとがんじょうが再び効くこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(
                        asLucario({ abilityId: "Sturdy", itemId: "Leftovers" }),
                        48,
                    ),
                    defenderState: { substitute: true },
                    residualDamage: { stealthRock: true },
                },
                48,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("満タンに戻らなければがんじょうは効かないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(asLucario({ abilityId: "Sturdy" }), 48),
                    defenderState: { substitute: true },
                    residualDamage: { stealthRock: true },
                },
                48,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりが残っていても本体が定数ダメージで倒れること", () => {
        expect(
            knockOutOf(
                {
                    ...seismicTossOnPikachu(20),
                    defenderState: { substitute: true, substituteHp: 999 },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                20,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("こらえた後のすなあらしで倒れること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu(),
                    defenderState: { endured: true },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえた後のすなあらしで倒れても1回目の使用までには倒れないこと", () => {
        expect(
            knockOutProbabilityOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu(),
                    defenderState: { endured: true },
                    weatherId: "Sandstorm",
                    residualDamage: {},
                },
                112,
                1,
            ),
        ).toBe(0)
    })
})

/** 能力ポイントが HP とぼうぎょに 32 ずつのシャワーズ。最大 HP 237・ぼうぎょ 112 */
const hbVaporeon = (options?: buildOptions) =>
    pokemon({
        pokemonId: "Vaporeon",
        sp: options?.sp ?? { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: options?.abilityId ?? "Hydration",
        ...(options?.itemId !== undefined && { itemId: options.itemId }),
    }) as PokemonReal

/** シャワーズの最大 HP の 1/8 と 1/16 の切り捨て */
const VAPOREON_ONE_EIGHTH_HP = 29
const VAPOREON_ONE_SIXTEENTH_HP = 14
const MINIMUM_TOXIC_TURNS = 1
const MAXIMUM_TOXIC_TURNS = 15
/** betweenUses に並べる使用の回数。 */
const RESIDUAL_USE_COUNT = 15
/** すべての使用のあとに同じ増減を受ける betweenUses */
const everyUse = <T>(changes: readonly T[]) =>
    Array.from({ length: RESIDUAL_USE_COUNT }, () => changes)
/** バインドの残りターンを省略したときのターン数 */
const DEFAULT_BOUND_TURNS = 4
const DAMAGING_STATUSES = [
    ["どく", "poison"],
    ["もうどく", "badly-poisoned"],
    ["やけど", "burn"],
] as const

/** じしん（攻撃側はこうげき 150 のガブリアス）を、うるおいボディのシャワーズに使う。 */
const earthquakeOnHydration = (
    status: StatusCondition | undefined,
    input: Partial<CalculateDamageInput> = {},
): CalculateDamageInput => ({
    moveId: "Earthquake",
    attacker: zeroSpBuild("Garchomp", "Rough-Skin"),
    defender: { ...hbVaporeon(), ...(status !== undefined && { status }) },
    weatherId: "Rain",
    residualDamage: {},
    ...input,
})

describe("calculateResidualDamage: うるおいボディ", () => {
    it.each(
        DAMAGING_STATUSES,
    )("あめでは%sのダメージをどの使用のあとにも受けないこと", (_, status) => {
        expect(
            calculateResidualDamage(earthquakeOnHydration(status)),
        ).toStrictEqual({ beforeFirstUse: [], betweenUses: everyUse([]) })
    })

    it.each([
        ["下限", MINIMUM_TOXIC_TURNS],
        ["上限", MAXIMUM_TOXIC_TURNS],
    ])("あめではもうどくの経過ターンが%sの%dでも受けないこと", (_, toxicTurns) => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("badly-poisoned", {
                    residualDamage: { toxicTurns },
                }),
            )?.betweenUses,
        ).toStrictEqual(everyUse([]))
    })

    it.each([
        ["かたやぶり", "Mold-Breaker"],
        ["メガソーラー", "Mega-Sol"],
    ] as const)("攻撃側が%sでもあめではどくを受けないこと", (_, abilityId) => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    attacker: zeroSpBuild("Garchomp", abilityId),
                }),
            )?.betweenUses,
        ).toStrictEqual(everyUse([]))
    })

    it("あめでも状態異常でない増減は受けること", () => {
        const leftovers = {
            itemId: "Leftovers",
            hpChange: VAPOREON_ONE_SIXTEENTH_HP,
        }
        const bind = { effectId: "bind", hpChange: -VAPOREON_ONE_EIGHTH_HP }
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    defender: {
                        ...hbVaporeon({ itemId: "Leftovers" }),
                        status: "poison",
                    },
                    residualDamage: { stealthRock: true, bound: true },
                }),
            ),
        ).toStrictEqual({
            beforeFirstUse: [
                { effectId: "stealth-rock", hpChange: -VAPOREON_ONE_EIGHTH_HP },
            ],
            betweenUses: [
                ...everyUse([leftovers, bind]).slice(0, DEFAULT_BOUND_TURNS),
                ...everyUse([leftovers]).slice(DEFAULT_BOUND_TURNS),
            ],
        })
    })

    it("ミイラの攻撃側に接触してもうるおいボディが続くものとして数えること", () => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    attacker: zeroSpBuild("Garchomp", "Mummy"),
                    residualDamage: {
                        defenderAttacks: true,
                        defenderContacts: true,
                    },
                }),
            )?.betweenUses,
        ).toStrictEqual(everyUse([]))
    })

    it("攻撃側のうるおいボディがさまようたましいの防御側に移る場面ではどくを数え続けること", () => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    moveId: "Zen-Headbutt",
                    attacker: zeroSpBuild("Garchomp", "Hydration"),
                    defender: {
                        ...hbVaporeon({ abilityId: "Wandering-Spirit" }),
                        status: "poison",
                    },
                }),
            )?.betweenUses,
        ).toStrictEqual(
            everyUse([
                { effectId: "poison", hpChange: -VAPOREON_ONE_EIGHTH_HP },
            ]),
        )
    })

    it.each<[string, Partial<CalculateDamageInput>]>([
        ["天候が無い", { weatherId: undefined }],
        ["にほんばれの", { weatherId: "Sunny" }],
        ["ゆきの", { weatherId: "Snow" }],
        [
            "攻撃側のノーてんきであめの効果が消えた",
            { attacker: zeroSpBuild("Garchomp", "Cloud-Nine") },
        ],
        [
            "場の第三者のノーてんきであめの効果が消えた",
            { isWeatherNegated: true },
        ],
    ])("%sときはどくで削られること", (_, input) => {
        expect(
            calculateResidualDamage(earthquakeOnHydration("poison", input))
                ?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "poison", hpChange: -VAPOREON_ONE_EIGHTH_HP },
        ])
    })

    it("すなあらしのときはすなあらしとどくで削られること", () => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", { weatherId: "Sandstorm" }),
            )?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "sandstorm", hpChange: -VAPOREON_ONE_SIXTEENTH_HP },
            { effectId: "poison", hpChange: -VAPOREON_ONE_EIGHTH_HP },
        ])
    })

    it("ほかのとくせいはあめでもどくで削られること", () => {
        expect(
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    defender: {
                        ...hbVaporeon({ abilityId: "Water-Absorb" }),
                        status: "poison",
                    },
                }),
            )?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "poison", hpChange: -VAPOREON_ONE_EIGHTH_HP },
        ])
    })

    it.each([
        ["まひ", "paralysis"],
        ["ねむり", "sleep"],
        ["こおり", "freeze"],
    ] as const)("あめで%sのときは何も受けないこと", (_, status) => {
        expect(
            calculateResidualDamage(earthquakeOnHydration(status))
                ?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("定数ダメージを入れない入力はundefinedを返すこと", () => {
        const { residualDamage: _, ...input } = earthquakeOnHydration("poison")
        expect(calculateResidualDamage(input)).toBe(undefined)
    })

    it("あめでももうどくでないのに経過ターンを渡すと例外になること", () => {
        expect(() =>
            calculateResidualDamage(
                earthquakeOnHydration("poison", {
                    residualDamage: { toxicTurns: MINIMUM_TOXIC_TURNS },
                }),
            ),
        ).toThrow("Invalid toxicTurns: not badly poisoned")
    })

    it.each([
        MINIMUM_TOXIC_TURNS - 1,
        MAXIMUM_TOXIC_TURNS + 1,
    ])("あめでももうどくの経過ターンが範囲の外の%dは例外になること", (toxicTurns) => {
        expect(() =>
            calculateResidualDamage(
                earthquakeOnHydration("badly-poisoned", {
                    residualDamage: { toxicTurns },
                }),
            ),
        ).toThrow(`Invalid toxicTurns: ${toxicTurns}`)
    })
})

describe("calculateKnockOutDamage: うるおいボディ", () => {
    const VAPOREON_MAX_HP = 237
    /** じしんの 76〜90 の乱数 3 回の合計が 237 以上になる組み合わせの割合 */
    const THREE_USES_PROBABILITY = 3792 / 4096
    const withoutStatusDamage = {
        guaranteedHits: 4,
        possibleHits: 3,
        possibleHitsProbability: THREE_USES_PROBABILITY,
    }

    it.each(
        DAMAGING_STATUSES,
    )("あめでは%sのダメージを数えないこと", (_, status) => {
        expect(
            calculateKnockOut(
                calculateKnockOutDamage(earthquakeOnHydration(status)),
                VAPOREON_MAX_HP,
            ),
        ).toStrictEqual(withoutStatusDamage)
    })

    it("定数ダメージを入れなければどくでも確定数が変わらないこと", () => {
        const { residualDamage: _, ...input } = earthquakeOnHydration("poison")
        expect(
            calculateKnockOut(calculateKnockOutDamage(input), VAPOREON_MAX_HP),
        ).toStrictEqual(withoutStatusDamage)
    })

    it("あめの効果が消えていればどくを数えて確定3発になること", () => {
        expect(
            calculateKnockOut(
                calculateKnockOutDamage(
                    earthquakeOnHydration("poison", { isWeatherNegated: true }),
                ),
                VAPOREON_MAX_HP,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateResidualDamage: 防御側の行動", () => {
    const rockyHelmetAttacker = myEspathra({ itemId: "Rocky-Helmet" })
    const contacting = {
        defenderAttacks: true,
        defenderContacts: true,
    } as const

    it("後に動く防御側は接触したあとにゴツゴツメットで削られること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Rocky-Helmet", hpChange: -18 }])
    })

    it("後に動く防御側は1回目の使用の前に削られないこと", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                residualDamage: contacting,
            })?.beforeFirstUse,
        ).toStrictEqual([])
    })

    it("接触した防御側はさめはだで削られること", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Rough-Skin" }),
                defender: csPikachu(),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([{ abilityId: "Rough-Skin", hpChange: -14 }])
    })

    it("さめはだ・ゴツゴツメット・いのちのたまの順に受けること", () => {
        expect(
            residualOf({
                attacker: myEspathra({
                    abilityId: "Rough-Skin",
                    itemId: "Rocky-Helmet",
                }),
                defender: csPikachu({ itemId: "Life-Orb" }),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([
            { abilityId: "Rough-Skin", hpChange: -14 },
            { itemId: "Rocky-Helmet", hpChange: -18 },
            { itemId: "Life-Orb", hpChange: -11 },
        ])
    })

    it("接触しない攻撃ではゴツゴツメットで削られないこと", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                residualDamage: { defenderAttacks: true },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("えんかくの防御側は接触せずゴツゴツメットで削られないこと", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu({ abilityId: "Long-Reach" }),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("かたやぶりの攻撃でもえんかくの防御側は接触しないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({
                    abilityId: "Mold-Breaker",
                    itemId: "Rocky-Helmet",
                }),
                defender: csPikachu({ abilityId: "Long-Reach" }),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("攻撃する防御側はいのちのたまで削られること", () => {
        expect(
            residualOf({
                defender: csPikachu({ itemId: "Life-Orb" }),
                residualDamage: { defenderAttacks: true },
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Life-Orb", hpChange: -11 }])
    })

    it("ちからずくの防御側はいのちのたまで削られないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({
                    abilityId: "Sheer-Force",
                    itemId: "Life-Orb",
                }),
                residualDamage: { defenderAttacks: true },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("ちからずくの防御側もゴツゴツメットでは削られること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu({
                    abilityId: "Sheer-Force",
                    itemId: "Life-Orb",
                }),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([{ itemId: "Rocky-Helmet", hpChange: -18 }])
    })

    it("かたやぶりの攻撃でもちからずくの防御側はいのちのたまで削られないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({ abilityId: "Mold-Breaker" }),
                defender: csPikachu({
                    abilityId: "Sheer-Force",
                    itemId: "Life-Orb",
                }),
                residualDamage: { defenderAttacks: true },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("マジックガードの防御側は反動で削られないこと", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu({
                    abilityId: "Magic-Guard",
                    itemId: "Life-Orb",
                }),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("ぶきようの攻撃側のゴツゴツメットでは削られないこと", () => {
        expect(
            residualOf({
                attacker: myEspathra({
                    abilityId: "Klutz",
                    itemId: "Rocky-Helmet",
                }),
                defender: csPikachu(),
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("ぶきようの防御側はいのちのたまで削られないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ abilityId: "Klutz", itemId: "Life-Orb" }),
                residualDamage: { defenderAttacks: true },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("先に動く防御側は設置技のあと1回目の使用の前に削られること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                isAttackerMovingAfterDefender: true,
                residualDamage: { ...contacting, stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([
            { effectId: "stealth-rock", hpChange: -14 },
            { itemId: "Rocky-Helmet", hpChange: -18 },
        ])
    })

    it("先に動く防御側はターン終わりのあとに次のターンの行動で削られること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                weatherId: "Sandstorm",
                isAttackerMovingAfterDefender: true,
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([
            { effectId: "sandstorm", hpChange: -7 },
            { itemId: "Rocky-Helmet", hpChange: -18 },
        ])
    })

    it("後に動く防御側はターン終わりの前に行動で削られること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                weatherId: "Sandstorm",
                residualDamage: contacting,
            })?.betweenUses[0],
        ).toStrictEqual([
            { itemId: "Rocky-Helmet", hpChange: -18 },
            { effectId: "sandstorm", hpChange: -7 },
        ])
    })

    it("こらえたターンは後に動く防御側が攻撃しないこと", () => {
        const residual = residualOf({
            defender: csPikachu({ itemId: "Life-Orb" }),
            defenderState: { endured: true },
            residualDamage: { defenderAttacks: true },
        })
        expect(residual?.betweenUses[0]).toStrictEqual([])
        expect(residual?.betweenUses[1]).toStrictEqual([
            { itemId: "Life-Orb", hpChange: -11 },
        ])
    })

    it("こらえたターンは先に動く防御側も攻撃しないこと", () => {
        const residual = residualOf({
            defender: csPikachu({ itemId: "Life-Orb" }),
            defenderState: { endured: true },
            isAttackerMovingAfterDefender: true,
            residualDamage: { defenderAttacks: true },
        })
        expect(residual?.beforeFirstUse).toStrictEqual([])
        expect(residual?.betweenUses[0]).toStrictEqual([
            { itemId: "Life-Orb", hpChange: -11 },
        ])
    })

    it("まもるを指定すると防御側はどのターンも攻撃しないこと", () => {
        const residual = residualOf({
            defender: csPikachu({ itemId: "Life-Orb" }),
            defenderState: { protected: true },
            residualDamage: { defenderAttacks: true },
        })
        expect(residual?.betweenUses[0]).toStrictEqual([])
        expect(residual?.betweenUses[1]).toStrictEqual([])
    })

    it("先に動く防御側もまもるを指定するとどのターンも攻撃しないこと", () => {
        const residual = residualOf({
            defender: csPikachu({ itemId: "Life-Orb" }),
            defenderState: { protected: true },
            isAttackerMovingAfterDefender: true,
            residualDamage: { defenderAttacks: true },
        })
        expect(residual?.beforeFirstUse).toStrictEqual([])
        expect(residual?.betweenUses[0]).toStrictEqual([])
    })

    it("交代で出てきたターンは防御側が攻撃しないこと", () => {
        const residual = residualOf({
            defender: csPikachu({ itemId: "Life-Orb" }),
            isDefenderSwitchedIn: true,
            residualDamage: { defenderAttacks: true },
        })
        expect(residual?.betweenUses[0]).toStrictEqual([])
        expect(residual?.betweenUses[1]).toStrictEqual([
            { itemId: "Life-Orb", hpChange: -11 },
        ])
    })

    it("攻撃の明示的なfalseは攻撃しないこと", () => {
        expect(
            residualOf({
                defender: csPikachu({ itemId: "Life-Orb" }),
                residualDamage: {
                    defenderAttacks: false,
                    defenderContacts: false,
                },
            })?.betweenUses[0],
        ).toStrictEqual([])
    })

    it("接触の明示的なfalseは省略と同じであること", () => {
        expect(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                residualDamage: {
                    defenderAttacks: true,
                    defenderContacts: false,
                },
            }),
        ).toStrictEqual(
            residualOf({
                attacker: rockyHelmetAttacker,
                defender: csPikachu(),
                residualDamage: { defenderAttacks: true },
            }),
        )
    })

    it("攻撃しないのに接触を渡すと例外になること", () => {
        expect(() =>
            residualOf({
                defender: csPikachu(),
                residualDamage: { defenderContacts: true },
            }),
        ).toThrow("Invalid defenderContacts: no attack")
    })
})

describe("calculateKnockOutDamage: 防御側の行動の反動", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)

    it("先に動いて接触するとゴツゴツメットでがんじょうが消えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross({ itemId: "Rocky-Helmet" }),
                    defender: csPikachu({ abilityId: "Sturdy" }),
                    isAttackerMovingAfterDefender: true,
                    residualDamage: {
                        defenderAttacks: true,
                        defenderContacts: true,
                    },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("後に動けばがんじょうが効いてから削られること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross({ itemId: "Rocky-Helmet" }),
                    defender: csPikachu({ abilityId: "Sturdy" }),
                    residualDamage: {
                        defenderAttacks: true,
                        defenderContacts: true,
                    },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("先に動く防御側はいのちのたまの反動を使用の前に受けること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu({ itemId: "Life-Orb" }),
                    isAttackerMovingAfterDefender: true,
                    residualDamage: { defenderAttacks: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("後に動く防御側はいのちのたまの反動を使用のあとに受けること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu({ itemId: "Life-Orb" }),
                    residualDamage: { defenderAttacks: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("こらえたターンは攻撃しないのでいのちのたまの反動を受けないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ itemId: "Life-Orb" }),
                        currentHp: 105,
                    },
                    defenderState: { endured: true },
                    residualDamage: { defenderAttacks: true },
                },
                105,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("こらえなければ1ターン目からいのちのたまの反動を受けること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ itemId: "Life-Orb" }),
                        currentHp: 105,
                    },
                    residualDamage: { defenderAttacks: true },
                },
                105,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("交代で出てきたターンは攻撃しないのでいのちのたまの反動を受けないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu({ itemId: "Life-Orb" }),
                    isAttackerMovingAfterDefender: true,
                    isDefenderSwitchedIn: true,
                    residualDamage: { defenderAttacks: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("ちからずくの防御側はいのちのたまの反動を数えないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu({
                        abilityId: "Sheer-Force",
                        itemId: "Life-Orb",
                    }),
                    isAttackerMovingAfterDefender: true,
                    residualDamage: { defenderAttacks: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })
})

describe("calculateKnockOutDamage: 持ち物", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const knockOutProbabilityOf = (
        input: CalculateDamageInput,
        hp: number,
        hits: number,
    ) => calculateKnockOutProbability(calculateKnockOutDamage(input), hp, hits)

    it("きあいのタスキは満タンで一撃を耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Sash" }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("きあいのタスキはおやこあいの2発目を止めないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: withMaxHp(
                        csPikachu({ itemId: "Focus-Sash" }),
                        40,
                    ),
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("きあいのタスキはステルスロックで満タンでなくなると効かないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Sash" }),
                    residualDamage: { stealthRock: true },
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("きあいのタスキは固定ダメージも耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: withMaxHp(
                        csPikachu({ itemId: "Focus-Sash" }),
                        40,
                    ),
                },
                40,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("きあいのタスキは一撃必殺も耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Fissure",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Sash" }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("きあいのハチマキは一撃必殺も1/10で耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Fissure",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Band" }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 1,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("きあいのハチマキは一撃を1/10で耐えること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Band" }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 100,
            possibleHits: 1,
            possibleHitsProbability: 9 / 10,
        })
    })

    it("きあいのハチマキはHP1からもまた耐えること", () => {
        expect(
            knockOutProbabilityOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Focus-Band" }),
                },
                112,
                2,
            ),
        ).toBe(99 / 100)
    })

    it("きあいのハチマキはおやこあいの発ごとに耐えるか決まること", () => {
        expect(
            knockOutProbabilityOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: withMaxHp(
                        csPikachu({ itemId: "Focus-Band" }),
                        40,
                    ),
                },
                40,
                1,
            ),
        ).toBe(99 / 100)
    })

    it("オボンのみはおやこあいの発のあいだで食べること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: asMegaKangaskhan(),
                    defender: {
                        ...csPikachu({ itemId: "Sitrus-Berry" }),
                        currentHp: 100,
                    },
                },
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("オボンのみはステルスロックのあとに食べること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ itemId: "Sitrus-Berry" }),
                        currentHp: 60,
                    },
                    residualDamage: { stealthRock: true },
                },
                60,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("オボンのみはターン終わりのどくのあとに食べること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ itemId: "Sitrus-Berry" }),
                        status: "poison",
                    },
                    residualDamage: {},
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるでHP1になったあとにオボンのみを食べること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: {
                        ...hdHippowdon({ itemId: "Sitrus-Berry" }),
                        currentHp: 45,
                    },
                    defenderState: { endured: true },
                },
                45,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 1 / 16,
        })
    })

    it("オボンのみは一撃で倒れる発では食べないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ itemId: "Sitrus-Berry" }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 1,
            possibleHits: 1,
            possibleHitsProbability: 1,
        })
    })

    it("攻撃側のきんちょうかんでオボンのみを食べられないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra({ abilityId: "Unnerve" }),
                    defender: {
                        ...csPikachu({ itemId: "Sitrus-Berry" }),
                        currentHp: 100,
                    },
                },
                100,
            ),
        ).toStrictEqual(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra({ abilityId: "Unnerve" }),
                    defender: { ...csPikachu(), currentHp: 100 },
                },
                100,
            ),
        )
    })

    it("オレンのみは10回復すること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: {
                        ...csPikachu({ itemId: "Oran-Berry" }),
                        currentHp: 100,
                    },
                },
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 3,
            possibleHitsProbability: 1,
        })
    })

    it("ぶきようはきあいのタスキを効かなくすること", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({
                        abilityId: "Klutz",
                        itemId: "Focus-Sash",
                    }),
                },
                112,
            ),
        ).toStrictEqual(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu({ abilityId: "Klutz" }),
                },
                112,
            ),
        )
    })

    it("かたやぶりはがんじょうを消してもきあいのタスキを消さないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross({ abilityId: "Mold-Breaker" }),
                    defender: csPikachu({
                        abilityId: "Sturdy",
                        itemId: "Focus-Sash",
                    }),
                },
                112,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("道具が無くなった防御側は持ち物を数えないこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: { ...csPikachu(), consumedItem: true },
                },
                112,
            ),
        ).toStrictEqual(
            knockOutOf(
                {
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross(),
                    defender: csPikachu(),
                },
                112,
            ),
        )
    })

    it("持ち物の効果は乱数16個を変えないこと", () => {
        expect(
            calculateDamage({
                moveId: "Zen-Headbutt",
                attacker: asMetagross(),
                defender: csPikachu({ itemId: "Focus-Sash" }),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Zen-Headbutt",
                attacker: asMetagross(),
                defender: csPikachu(),
            }),
        )
    })
})

describe("calculateKnockOutDamage: 半減きのみ", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const energyBallOnRindoHippowdon: CalculateDamageInput = {
        moveId: "Energy-Ball",
        attacker: myEspathra(),
        defender: hdHippowdon({ itemId: "Rindo-Berry" }),
    }

    it("半減きのみは2回目の使用では半減しないこと", () => {
        expect(knockOutOf(energyBallOnRindoHippowdon, 215)).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("単発技の分布は半減きのみを持っても乱数16個と同じであること", () => {
        expect(
            calculateDamageDistribution(energyBallOnRindoHippowdon),
        ).toStrictEqual(
            toDamageDistribution([calculateDamage(energyBallOnRindoHippowdon)]),
        )
    })

    it("連続技の分布は半減きのみを1発目にだけ掛けること", () => {
        expect(
            calculateDamageDistribution({
                moveId: "Icicle-Spear",
                hits: 3,
                attacker: asMetagross(),
                defender: hdHippowdon({ itemId: "Yache-Berry" }),
            }),
        ).toStrictEqual({
            outcomes: [
                { damage: 65, count: 27n },
                { damage: 66, count: 54n },
                { damage: 67, count: 162n },
                { damage: 68, count: 225n },
                { damage: 69, count: 432n },
                { damage: 70, count: 468n },
                { damage: 71, count: 666n },
                { damage: 72, count: 540n },
                { damage: 73, count: 612n },
                { damage: 74, count: 366n },
                { damage: 75, count: 324n },
                { damage: 76, count: 120n },
                { damage: 77, count: 75n },
                { damage: 78, count: 18n },
                { damage: 79, count: 6n },
                { damage: 80, count: 1n },
            ],
            total: 4096n,
        })
    })

    it("ばけのかわの次に本体が受ける連続技の発で半減きのみを使うこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Icicle-Spear",
                    hits: 2,
                    attacker: asMetagross(),
                    defender: hdHippowdon({
                        abilityId: "Disguise",
                        itemId: "Yache-Berry",
                    }),
                },
                215,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 19447573 / 67108864,
        })
    })

    it("ばけのかわの次のおやこあいの2発目でホズのみを使うこと", () => {
        expect(
            knockOutOf(
                {
                    moveId: "Fake-Out",
                    attacker: asMegaKangaskhan(),
                    defender: hdHippowdon({
                        abilityId: "Disguise",
                        itemId: "Chilan-Berry",
                    }),
                },
                215,
            ),
        ).toStrictEqual({
            guaranteedHits: 7,
            possibleHits: 6,
            possibleHitsProbability: 13167760805 / 549755813888,
        })
    })

    it("みがわりが受けた発では半減きのみを使わないこと", () => {
        expect(
            knockOutOf(
                {
                    ...energyBallOnRindoHippowdon,
                    defender: {
                        ...hdHippowdon({ itemId: "Rindo-Berry" }),
                        currentHp: 150,
                    },
                    defenderState: { substitute: true },
                },
                150,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 4,
            possibleHitsProbability: 1,
        })
    })

    it("じゅくせいの半減きのみは最初の1発だけ1/4にすること", () => {
        expect(
            knockOutOf(
                {
                    ...energyBallOnRindoHippowdon,
                    defender: {
                        ...hdHippowdon({
                            abilityId: "Ripen",
                            itemId: "Rindo-Berry",
                        }),
                        currentHp: 165,
                    },
                },
                165,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 3,
            possibleHitsProbability: 263 / 512,
        })
    })

    it("攻撃側のきんちょうかんで半減きのみを使わないこと", () => {
        expect(
            knockOutOf(
                {
                    ...energyBallOnRindoHippowdon,
                    attacker: myEspathra({ abilityId: "Unnerve" }),
                },
                215,
            ),
        ).toStrictEqual(
            knockOutOf(
                {
                    ...energyBallOnRindoHippowdon,
                    attacker: myEspathra({ abilityId: "Unnerve" }),
                    defender: hdHippowdon(),
                },
                215,
            ),
        )
    })

    it("撃破判定の発はきのみを持たない防御側と同じであること", () => {
        expect(
            calculateKnockOutDamage(energyBallOnRindoHippowdon).hits,
        ).toStrictEqual(
            calculateKnockOutDamage({
                ...energyBallOnRindoHippowdon,
                defender: hdHippowdon(),
            }).hits,
        )
    })

    it("持ち物の分布は1回の使用の1発目と同じ乱数であること", () => {
        expect(
            calculateKnockOutDamage(energyBallOnRindoHippowdon).item,
        ).toStrictEqual({
            kind: "reduce-hit",
            hits: [
                toDamageDistribution([
                    calculateDamage(energyBallOnRindoHippowdon),
                ]),
            ],
        })
    })

    it("効果抜群でない技には半減きのみを撃破判定に渡さないこと", () => {
        expect(
            Object.hasOwn(
                calculateKnockOutDamage({
                    moveId: "Lumina-Crash",
                    attacker: myEspathra(),
                    defender: hdHippowdon({ itemId: "Payapa-Berry" }),
                }),
                "item",
            ),
        ).toBe(false)
    })

    it("ぶきようの半減きのみは撃破判定に渡さないこと", () => {
        expect(
            Object.hasOwn(
                calculateKnockOutDamage({
                    ...energyBallOnRindoHippowdon,
                    defender: hdHippowdon({
                        abilityId: "Klutz",
                        itemId: "Rindo-Berry",
                    }),
                }),
                "item",
            ),
        ).toBe(false)
    })
})

describe("calculateKnockOutDamage: 急所率で混ぜる急所", () => {
    const knockOutOf = (input: CalculateDamageInput, hp: number) =>
        calculateKnockOut(calculateKnockOutDamage(input), hp)
    const knockOutProbabilityOf = (
        input: CalculateDamageInput,
        hp: number,
        uses: number,
    ) => calculateKnockOutProbability(calculateKnockOutDamage(input), hp, uses)
    const luminaOn = (
        defender: BattlePokemon,
        extra: Omit<
            CalculateDamageInput,
            "moveId" | "attacker" | "defender"
        > = {},
    ): CalculateDamageInput => ({
        moveId: "Lumina-Crash",
        attacker: myEspathra(),
        defender,
        ...extra,
    })
    const chance = (input: CalculateDamageInput): CalculateDamageInput => ({
        ...input,
        isCriticalByChance: true,
    })
    const mrMime = pokemon({
        pokemonId: "Mr-Mime",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Modest",
        abilityId: "Filter",
    }) as PokemonReal
    const steelixHolding = (itemId: ItemId) =>
        pokemon({
            pokemonId: "Steelix",
            sp: { h: 0, a: 0, b: 32, c: 0, d: 0, s: 0 },
            natureId: "Impish",
            abilityId: "Sturdy",
            itemId,
        }) as PokemonReal

    it("急所率1/24の発は急所に当たらない乱数を23、当たる乱数を1の重みで混ぜること", () => {
        expect(
            calculateKnockOutDamage(chance(luminaOn(myEspathra()))).hits,
        ).toStrictEqual([
            {
                outcomes: [
                    { damage: 34, count: 23n },
                    { damage: 35, count: 46n },
                    { damage: 36, count: 69n },
                    { damage: 37, count: 46n },
                    { damage: 38, count: 46n },
                    { damage: 39, count: 92n },
                    { damage: 40, count: 23n },
                    { damage: 41, count: 23n },
                    { damage: 51, count: 1n },
                    { damage: 52, count: 1n },
                    { damage: 53, count: 1n },
                    { damage: 54, count: 3n },
                    { damage: 55, count: 1n },
                    { damage: 56, count: 1n },
                    { damage: 57, count: 3n },
                    { damage: 58, count: 1n },
                    { damage: 59, count: 1n },
                    { damage: 60, count: 2n },
                    { damage: 61, count: 1n },
                ],
                total: 384n,
            },
        ])
    })

    it("急所率1/24で急所の発だけ1回の使用で倒せること", () => {
        expect(
            knockOutOf(
                chance(luminaOn({ ...myEspathra(), currentHp: 55 })),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 5 / 192,
        })
    })

    it("急所ランク1なら急所率1/8で混ぜること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 55 },
                        { criticalStage: 1 },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 5 / 64,
        })
    })

    it("急所ランク2なら急所率1/2で混ぜること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 55 },
                        { criticalStage: 2 },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 5 / 16,
        })
    })

    it("ピントレンズの急所率は急所ランク1の指定と同じであること", () => {
        expect(
            knockOutOf(
                chance({
                    ...luminaOn({ ...myEspathra(), currentHp: 55 }),
                    attacker: myEspathra({ itemId: "Scope-Lens" }),
                }),
                55,
            ),
        ).toStrictEqual(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 55 },
                        { criticalStage: 1 },
                    ),
                ),
                55,
            ),
        )
    })

    it("連続技は発ごとに急所に当たるか決まること", () => {
        expect(
            knockOutOf(
                chance({
                    moveId: "Dual-Wingbeat",
                    attacker: asScizor({ abilityId: "Light-Metal" }),
                    defender: { ...hdHippowdon(), currentHp: 44 },
                }),
                44,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 26405 / 49152,
        })
    })

    it("おやこあいの2発目は1発目と別に急所に当たるか決まること", () => {
        expect(
            knockOutOf(
                chance({
                    moveId: "Body-Slam",
                    attacker: asMegaKangaskhan(),
                    defender: { ...hdHippowdon(), currentHp: 85 },
                }),
                85,
            ),
        ).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 1,
            possibleHitsProbability: 3739 / 73728,
        })
    })

    it("急所の発はみがわりを1発で壊すこと", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 55 },
                        { defenderState: { substitute: true } },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 2,
            possibleHitsProbability: 5 / 4608,
        })
    })

    it("みがわりとばけのかわが重なっても急所を混ぜられること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        {
                            ...myEspathra({ abilityId: "Disguise" }),
                            currentHp: 100,
                        },
                        { defenderState: { substitute: true } },
                    ),
                ),
                100,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 4,
            possibleHitsProbability: 14525 / 589824,
        })
    })

    it("こらえるは急所の発も耐えること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 55 },
                        {
                            screens: { isLightScreen: true },
                            defenderState: { endured: true },
                        },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 2,
            possibleHitsProbability: 47 / 576,
        })
    })

    it("がんじょうは満タンで受ける急所の発も耐えること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        withMaxHp(myEspathra({ abilityId: "Sturdy" }), 55),
                        {
                            screens: { isLightScreen: true },
                        },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 2,
            possibleHitsProbability: 47 / 576,
        })
    })

    it("ばけのかわが受ける発は急所でも皮の消費だけであること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn({
                        ...myEspathra({ abilityId: "Disguise" }),
                        currentHp: 80,
                    }),
                ),
                80,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 5 / 192,
        })
    })

    it("急所の発とターン終わりのどくで早く倒れること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        {
                            ...myEspathra(),
                            status: "poison",
                            currentHp: 120,
                        },
                        { residualDamage: {} },
                    ),
                ),
                120,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 2,
            possibleHitsProbability: 35 / 1024,
        })
    })

    it("きあいのタスキは満タンで受ける急所の発も耐えること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        withMaxHp(myEspathra({ itemId: "Focus-Sash" }), 55),
                        { screens: { isLightScreen: true } },
                    ),
                ),
                55,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 2,
            possibleHitsProbability: 47 / 576,
        })
    })

    it("きあいのハチマキは急所で倒れる発も1/10で耐えること", () => {
        expect(
            knockOutProbabilityOf(
                chance(
                    luminaOn({
                        ...myEspathra({ itemId: "Focus-Band" }),
                        currentHp: 55,
                    }),
                ),
                55,
                1,
            ),
        ).toBe(3 / 128)
    })

    it("オボンのみは急所の発のあとにも食べること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn({
                        ...myEspathra({ itemId: "Sitrus-Berry" }),
                        currentHp: 150,
                    }),
                ),
                150,
            ),
        ).toStrictEqual({
            guaranteedHits: 6,
            possibleHits: 4,
            possibleHitsProbability: 1018729 / 3623878656,
        })
    })

    it("半減きのみは急所の発も半減すること", () => {
        expect(
            knockOutOf(
                chance({
                    moveId: "Energy-Ball",
                    attacker: myEspathra(),
                    defender: hdHippowdon({ itemId: "Rindo-Berry" }),
                }),
                215,
            ),
        ).toStrictEqual({
            guaranteedHits: 4,
            possibleHits: 3,
            possibleHitsProbability: 3635819 / 56623104,
        })
    })

    it("必ず急所なら半減きのみの分布は急所の1発目の乱数16個と同じであること", () => {
        expect(
            calculateKnockOutDamage(
                chance({
                    moveId: "Energy-Ball",
                    attacker: myEspathra(),
                    defender: hdHippowdon({ itemId: "Rindo-Berry" }),
                    criticalStage: 3,
                }),
            ).item,
        ).toStrictEqual({
            kind: "reduce-hit",
            hits: [
                toDamageDistribution([
                    calculateDamage({
                        moveId: "Energy-Ball",
                        attacker: myEspathra(),
                        defender: hdHippowdon({ itemId: "Rindo-Berry" }),
                        isCritical: true,
                    }),
                ]),
            ],
        })
    })

    it("急所に当たる乱数だけがきのみで変わっても半減きのみを撃破判定に渡すこと", () => {
        expect(
            calculateKnockOutDamage(
                chance({
                    moveId: "Bind",
                    attacker: mrMime,
                    defender: steelixHolding("Chilan-Berry"),
                }),
            ).item,
        ).toStrictEqual({
            kind: "reduce-hit",
            hits: [{ outcomes: [{ damage: 1, count: 384n }], total: 384n }],
        })
    })

    it("シェルアーマーの相手には急所を混ぜないこと", () => {
        expect(
            calculateKnockOutDamage(
                chance(luminaOn(myEspathra({ abilityId: "Shell-Armor" }))),
            ),
        ).toStrictEqual(
            calculateKnockOutDamage(
                luminaOn(myEspathra({ abilityId: "Shell-Armor" })),
            ),
        )
    })

    it("固定ダメージの技には急所を混ぜないこと", () => {
        expect(
            calculateKnockOutDamage(
                chance({
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu(),
                }),
            ),
        ).toStrictEqual(
            calculateKnockOutDamage({
                moveId: "Seismic-Toss",
                attacker: myEspathra(),
                defender: csPikachu(),
            }),
        )
    })

    it("必ず急所に当たる技は急所を混ぜない値と同じであること", () => {
        expect(
            calculateKnockOutDamage(
                chance({
                    moveId: "Storm-Throw",
                    attacker: myTyranitar(),
                    defender: hdCorviknight(),
                }),
            ),
        ).toStrictEqual(
            calculateKnockOutDamage({
                moveId: "Storm-Throw",
                attacker: myTyranitar(),
                defender: hdCorviknight(),
            }),
        )
    })

    it("ひとでなしでどく状態の相手は急所を混ぜない値と同じであること", () => {
        expect(
            calculateKnockOutDamage(
                chance({
                    moveId: "Zen-Headbutt",
                    attacker: asMetagross({ abilityId: "Merciless" }),
                    defender: { ...hdHippowdon(), status: "poison" },
                }),
            ),
        ).toStrictEqual(
            calculateKnockOutDamage({
                moveId: "Zen-Headbutt",
                attacker: asMetagross({ abilityId: "Merciless" }),
                defender: { ...hdHippowdon(), status: "poison" },
            }),
        )
    })

    it("急所ランク3の指定は急所を混ぜない値と同じであること", () => {
        expect(
            calculateKnockOutDamage(
                chance(luminaOn(myEspathra(), { criticalStage: 3 })),
            ),
        ).toStrictEqual(
            calculateKnockOutDamage(
                luminaOn(myEspathra(), { criticalStage: 3 }),
            ),
        )
    })

    it("急所の発だけひかりのかべを無視すること", () => {
        expect(
            knockOutOf(
                chance(
                    luminaOn(
                        { ...myEspathra(), currentHp: 50 },
                        { screens: { isLightScreen: true } },
                    ),
                ),
                50,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 1,
            possibleHitsProbability: 1 / 24,
        })
    })

    it("急所の発だけ攻撃側の下がったランクを無視すること", () => {
        expect(
            knockOutOf(
                chance({
                    ...luminaOn({ ...myEspathra(), currentHp: 50 }),
                    attacker: { ...myEspathra(), ranks: { c: -2 } },
                }),
                50,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 1,
            possibleHitsProbability: 1 / 24,
        })
    })

    it("スナイパーの倍率は急所の発にだけ掛かること", () => {
        expect(
            knockOutOf(
                chance({
                    ...luminaOn({ ...myEspathra(), currentHp: 70 }),
                    attacker: myEspathra({ abilityId: "Sniper" }),
                }),
                70,
            ),
        ).toStrictEqual({
            guaranteedHits: 3,
            possibleHits: 1,
            possibleHitsProbability: 1 / 24,
        })
    })

    it("急所を含めてn回の使用までに倒せる確率を出すこと", () => {
        expect(
            knockOutProbabilityOf(
                chance(luminaOn({ ...myEspathra(), currentHp: 100 })),
                100,
                2,
            ),
        ).toBe(127 / 24576)
    })

    it("急所の指定と一緒に急所率で混ぜる指定をすると例外になること", () => {
        expect(() =>
            calculateKnockOutDamage(
                chance({ ...luminaOn(myEspathra()), isCritical: true }),
            ),
        ).toThrow("Invalid isCriticalByChance: always critical")
    })

    it("急所に当たらない相手でも一緒に指定すると例外になること", () => {
        expect(() =>
            calculateKnockOutDamage(
                chance({
                    ...luminaOn(myEspathra({ abilityId: "Shell-Armor" })),
                    isCritical: true,
                }),
            ),
        ).toThrow("Invalid isCriticalByChance: always critical")
    })

    it("固定ダメージの技でも一緒に指定すると例外になること", () => {
        expect(() =>
            calculateKnockOutDamage(
                chance({
                    moveId: "Seismic-Toss",
                    attacker: myEspathra(),
                    defender: csPikachu(),
                    isCritical: true,
                }),
            ),
        ).toThrow("Invalid isCriticalByChance: always critical")
    })

    it("急所の指定の矛盾はみがわりの検証より先に見ること", () => {
        expect(() =>
            calculateKnockOutDamage(
                chance({
                    ...luminaOn(myEspathra()),
                    isCritical: true,
                    defenderState: { substituteHp: 10 },
                }),
            ),
        ).toThrow("Invalid isCriticalByChance: always critical")
    })

    it("急所の指定の矛盾はダメージの計算より先に見ること", () => {
        expect(() =>
            calculateKnockOutDamage(
                chance({
                    ...luminaOn(myEspathra()),
                    isCritical: true,
                    hits: 5,
                }),
            ),
        ).toThrow("Invalid isCriticalByChance: always critical")
    })

    it("急所でない指定は省略と同じに混ぜること", () => {
        expect(
            calculateKnockOutDamage(
                chance({ ...luminaOn(myEspathra()), isCritical: false }),
            ),
        ).toStrictEqual(calculateKnockOutDamage(chance(luminaOn(myEspathra()))))
    })

    it("急所率で混ぜる指定は乱数16個を変えないこと", () => {
        expect(calculateDamage(chance(luminaOn(myEspathra())))).toStrictEqual(
            calculateDamage(luminaOn(myEspathra())),
        )
    })

    it("乱数16個は急所の指定と一緒でも例外にしないこと", () => {
        expect(
            calculateDamage(
                chance({ ...luminaOn(myEspathra()), isCritical: true }),
            ),
        ).toStrictEqual(
            calculateDamage({ ...luminaOn(myEspathra()), isCritical: true }),
        )
    })

    it("急所率で混ぜる指定は1回の使用の分布を変えないこと", () => {
        expect(
            calculateDamageDistribution(
                chance({
                    moveId: "Dual-Wingbeat",
                    attacker: asScizor({ abilityId: "Light-Metal" }),
                    defender: hdHippowdon(),
                }),
            ),
        ).toStrictEqual(
            calculateDamageDistribution({
                moveId: "Dual-Wingbeat",
                attacker: asScizor({ abilityId: "Light-Metal" }),
                defender: hdHippowdon(),
            }),
        )
    })
})

describe("calculateDamage: てんねん", () => {
    it("相手のぼうぎょランクは通常どおり効くこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: { ...hdHippowdon(), ranks: { b: 2 } },
        })
        const expected = [
            31, 31, 31, 33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんは相手のぼうぎょランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Unaware" }),
            defender: { ...hdHippowdon(), ranks: { b: 2 } },
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんは相手の下がったぼうぎょランクも無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Unaware" }),
            defender: { ...hdHippowdon(), ranks: { b: -2 } },
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手のこうげきランクは通常どおり効くこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: { ...asMetagross(), ranks: { a: 2 } },
            defender: hdHippowdon(),
        })
        const expected = [
            120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135, 136, 138,
            139, 141, 142,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんは受けるとき相手のこうげきランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: { ...asMetagross(), ranks: { a: 2 } },
            defender: hdHippowdon({ abilityId: "Unaware" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんは自分のこうげきランクを無視しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Unaware" }),
                ranks: { a: 2 },
            },
            defender: hdHippowdon(),
        })
        const expected = [
            120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135, 136, 138,
            139, 141, 142,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ボディプレスは攻撃側のぼうぎょランクが効くこと", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), ranks: { b: 2 } },
            defender: hdHippowdon(),
        })
        const expected = [
            55, 55, 56, 57, 57, 58, 59, 59, 60, 61, 61, 62, 63, 63, 64, 65,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんはボディプレスの攻撃側のぼうぎょランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: { ...hdCorviknight(), ranks: { b: 2 } },
            defender: hdHippowdon({ abilityId: "Unaware" }),
        })
        const expected = [
            28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32, 32, 32, 33,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("イカサマは相手のこうげきランクとぼうぎょランクが効くこと", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: { ...asMetagross(), ranks: { a: 2, b: 2 } },
        })
        const expected = [
            100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114,
            114, 116, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんがイカサマを使うと相手のこうげきランクは参照してぼうぎょランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon({ abilityId: "Unaware" }),
            defender: { ...asMetagross(), ranks: { a: 2, b: 2 } },
        })
        const expected = [
            196, 198, 200, 204, 206, 208, 210, 212, 214, 218, 220, 222, 224,
            226, 228, 232,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんがイカサマを受けると自分のこうげきランクを無視すること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: hdHippowdon(),
            defender: {
                ...asMetagross({ abilityId: "Unaware" }),
                ranks: { a: 2, b: 2 },
            },
        })
        const expected = [
            50, 50, 52, 52, 52, 54, 54, 54, 54, 56, 56, 56, 58, 58, 58, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("下がったこうげきランクは通常どおり効くこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: { ...asMetagross(), ranks: { a: -2 } },
            defender: hdHippowdon(),
        })
        const expected = [
            31, 31, 31, 33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("てんねんは下がったランクも無視すること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: { ...asMetagross(), ranks: { a: -2 } },
            defender: hdHippowdon({ abilityId: "Unaware" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりの技を受けるとてんねんが無視されること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: {
                ...asMetagross({ abilityId: "Mold-Breaker" }),
                ranks: { a: 2 },
            },
            defender: hdHippowdon({ abilityId: "Unaware" }),
        })
        const expected = [
            120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135, 136, 138,
            139, 141, 142,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: どしょく・でんきエンジン", () => {
    it("どしょくはじめん技を無効にすること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon(),
            defender: asMetagross({ abilityId: "Earth-Eater" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("どしょくはじめん以外の技を変えないこと", () => {
        expect(
            calculateDamage({
                moveId: "Body-Slam",
                attacker: hdHippowdon(),
                defender: asMetagross({ abilityId: "Earth-Eater" }),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Body-Slam",
                attacker: hdHippowdon(),
                defender: asMetagross(),
            }),
        )
    })

    it("どしょくは接地したままなのでエレキフィールドの威力上昇を受けること", () => {
        expect(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu({ abilityId: "Earth-Eater" }),
                defender: hdCorviknight(),
                terrainId: "Electric-Terrain",
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Thunderbolt",
                attacker: csPikachu(),
                defender: hdCorviknight(),
                terrainId: "Electric-Terrain",
            }),
        )
    })

    it("でんきエンジンはでんき技を無効にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: asMetagross({ abilityId: "Motor-Drive" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("でんきエンジンはでんき以外の技を変えないこと", () => {
        expect(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: csPikachu(),
                defender: asMetagross({ abilityId: "Motor-Drive" }),
            }),
        ).toStrictEqual(
            calculateDamage({
                moveId: "Hyper-Voice",
                attacker: csPikachu(),
                defender: asMetagross(),
            }),
        )
    })
})

describe("calculateDamage: うるおいボイス", () => {
    it("うるおいボイスでなければハイパーボイスはノーマルのままであること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: csCharizard(),
            defender: hdHippowdon(),
        })
        const expected = [
            45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 53,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("うるおいボイスは音の技をみずタイプにすること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: csCharizard({ abilityId: "Liquid-Voice" }),
            defender: hdHippowdon(),
        })
        const expected = [
            90, 90, 92, 92, 94, 94, 96, 96, 98, 98, 100, 100, 102, 102, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("うるおいボイスは音でない技のタイプを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Liquid-Voice" }),
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("みずタイプの使用者はうるおいボイスでタイプ一致になること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: asBasculegion({ abilityId: "Liquid-Voice" }),
            defender: hdHippowdon(),
        })
        const expected = [
            74, 74, 78, 78, 78, 80, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: えんかく", () => {
    it("えんかくの接触技はもふもふの半減を受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Long-Reach" }),
            defender: hdHippowdon({ abilityId: "Fluffy" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("えんかくの接触技ははどうのぼうごの半減を受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Long-Reach" }),
            defender: csMegaLucarioZ(),
        })
        const expected = [
            103, 105, 106, 108, 108, 109, 111, 112, 114, 115, 115, 117, 118,
            120, 121, 123,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("えんかくは非接触技のダメージを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Psycho-Cut",
            attacker: asMetagross({ abilityId: "Long-Reach" }),
            defender: csMegaLucarioZ(),
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 天候を無くすとくせい", () => {
    it("晴れはほのお技のダメージを上げること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            weatherId: "Sunny",
        })
        const expected = [
            100, 100, 102, 103, 105, 106, 106, 108, 109, 111, 112, 112, 114,
            115, 117, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("攻撃側のノーてんきは晴れのほのお強化を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Cloud-Nine" }),
            defender: hdHippowdon(),
            weatherId: "Sunny",
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("防御側のノーてんきも晴れのほのお強化を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Cloud-Nine" }),
            weatherId: "Sunny",
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("雨はほのお技のダメージを下げること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        const expected = [
            33, 33, 33, 33, 34, 34, 34, 34, 36, 36, 36, 36, 37, 37, 37, 39,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーてんきは雨のほのお弱化も消すこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Cloud-Nine" }),
            weatherId: "Rain",
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなあらしはいわタイプの特防を上げること", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: myTyranitar(),
            weatherId: "Sandstorm",
        })
        const expected = [
            11, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 14,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーてんきはすなあらしのいわの特防上昇を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: myEspathra(),
            defender: myTyranitar({ abilityId: "Cloud-Nine" }),
            weatherId: "Sandstorm",
        })
        const expected = [
            17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20, 20, 20,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ゆきはこおりタイプの防御を上げること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdAvalugg(),
            weatherId: "Snow",
        })
        const expected = [
            28, 28, 30, 30, 30, 30, 30, 31, 31, 31, 31, 33, 33, 33, 33, 34,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("攻撃側のノーてんきはゆきのこおりの防御上昇を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Cloud-Nine" }),
            defender: hdAvalugg(),
            weatherId: "Snow",
        })
        const expected = [
            42, 42, 42, 43, 43, 43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("場の第三者のノーてんきも晴れのほのお強化を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            weatherId: "Sunny",
            isWeatherNegated: true,
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("場の第三者のノーてんきはメガソーラーの晴れを消さないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Mega-Sol" }),
            defender: hdHippowdon(),
            isWeatherNegated: true,
        })
        const expected = [
            100, 100, 102, 103, 105, 106, 106, 108, 109, 111, 112, 112, 114,
            115, 117, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーてんきの雨ではソーラービームが半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Solar-Beam",
            attacker: csCharizard({ abilityId: "Cloud-Nine" }),
            defender: hdHippowdon(),
            weatherId: "Rain",
        })
        const expected = [
            118, 120, 120, 122, 124, 126, 126, 128, 130, 130, 132, 134, 134,
            136, 138, 140,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateConfusionSelfDamage", () => {
    it("こんらんの自傷が威力40のタイプなし物理攻撃になること", () => {
        const actual = calculateConfusionSelfDamage(hdHippowdon())
        const expected = [
            14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 16, 17,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こうげきのランク補正が自傷ダメージに乗ること", () => {
        const actual = calculateConfusionSelfDamage({
            ...hdHippowdon(),
            ranks: { a: 2 },
        })
        const expected = [
            27, 27, 27, 28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぼうぎょのランク補正が自傷ダメージに乗ること", () => {
        const actual = calculateConfusionSelfDamage({
            ...hdHippowdon(),
            ranks: { b: -2 },
        })
        const expected = [
            27, 27, 27, 28, 28, 28, 29, 29, 29, 30, 30, 30, 31, 31, 31, 32,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こうげきがぼうぎょを上回るポケモンでも実数値どおりに求まること", () => {
        const actual = calculateConfusionSelfDamage(asMetagross())
        const expected = [
            22, 22, 22, 22, 23, 23, 23, 23, 24, 24, 24, 24, 25, 25, 25, 26,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とくこうに振ったポケモンでもこうげきとぼうぎょで求まること", () => {
        const actual = calculateConfusionSelfDamage(csPikachu())
        const expected = [
            17, 18, 18, 18, 18, 18, 19, 19, 19, 19, 19, 20, 20, 20, 20, 21,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぼうぎょがこうげきを上回るポケモンでも実数値どおりに求まること", () => {
        const actual = calculateConfusionSelfDamage(myEspathra())
        const expected = [
            11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("やけどでも自傷ダメージが半減しないこと", () => {
        const actual = calculateConfusionSelfDamage({
            ...hdHippowdon(),
            status: "burn",
        })
        const expected = [
            14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 16, 17,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とくせいと持ち物の補正が自傷ダメージに掛からないこと", () => {
        const actual = calculateConfusionSelfDamage(
            hdHippowdon({ abilityId: "Huge-Power", itemId: "Life-Orb" }),
        )
        const expected = [
            14, 14, 14, 14, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16, 16, 17,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("能力ランクを極端にしても自傷ダメージが1を下回らないこと", () => {
        const actual = calculateConfusionSelfDamage({
            ...hdHippowdon(),
            ranks: { a: -6, b: 6 },
        })
        const expected = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]
        expect(actual).toStrictEqual(expected)
    })

    it("範囲外の能力ランクは例外になること", () => {
        expect(() =>
            calculateConfusionSelfDamage({
                ...hdHippowdon(),
                ranks: { a: 7 },
            }),
        ).toThrow("Invalid selfRanks.a: 7")
    })
})

describe("calculateDamage: 素早さ補正特性", () => {
    it("素早さ補正特性が無ければジャイロボールの威力が変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: hdHippowdon(),
            defender: csPikachu(),
        })
        const expected = [
            25, 25, 25, 25, 26, 26, 26, 27, 27, 27, 28, 28, 28, 28, 29, 29,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すいすいで上がった相手の素早さでジャイロボールの威力が下がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: hdHippowdon(),
            defender: csPikachu({ abilityId: "Swift-Swim" }),
            weatherId: "Rain",
        })
        const expected = [
            48, 49, 50, 50, 51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 56, 57,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなかきで上がった自分の素早さでジャイロボールの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: hdHippowdon({ abilityId: "Sand-Rush" }),
            defender: csPikachu(),
            weatherId: "Sandstorm",
        })
        const expected = [
            13, 13, 13, 13, 13, 13, 14, 14, 14, 14, 14, 14, 15, 15, 15, 15,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりでも相手のすいすいが消えないこと", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: csPikachu({ abilityId: "Swift-Swim" }),
            weatherId: "Rain",
        })
        const expected = [
            48, 49, 50, 50, 51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 56, 57,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("かたやぶりでも相手のはやあしのまひ無視が消えないこと", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: {
                ...csPikachu({ abilityId: "Quick-Feet" }),
                status: "paralysis",
            },
        })
        const expected = [
            36, 37, 37, 38, 38, 39, 39, 40, 40, 40, 41, 41, 42, 42, 43, 43,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("にほんばれのようりょくそでエレキボールの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ abilityId: "Chlorophyll" }),
            defender: hdCorviknight(),
            weatherId: "Sunny",
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("すなかきで上がった相手の素早さでエレキボールの威力が下がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight({ abilityId: "Sand-Rush" }),
            weatherId: "Sandstorm",
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("まひした攻撃側のエレキボールは素早さが半分になること（対照）", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: { ...csPikachu(), status: "paralysis" },
            defender: hdCorviknight(),
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("はやあしはまひでも素早さを半減しないこと", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: {
                ...csPikachu({ abilityId: "Quick-Feet" }),
                status: "paralysis",
            },
            defender: hdCorviknight(),
        })
        const expected = [
            68, 72, 72, 72, 72, 74, 74, 74, 78, 78, 78, 78, 80, 80, 80, 84,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("天候が無いようりょくそは発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ abilityId: "Chlorophyll" }),
            defender: hdCorviknight(),
        })
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ノーてんきはすいすいを打ち消すこと", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ abilityId: "Swift-Swim" }),
            defender: hdCorviknight({ abilityId: "Cloud-Nine" }),
            weatherId: "Rain",
        })
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("道具が無くなったかるわざでエレキボールの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: {
                ...csPikachu({ abilityId: "Unburden" }),
                consumedItem: true,
            },
            defender: hdCorviknight(),
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("道具を消費していないかるわざは発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ abilityId: "Unburden" }),
            defender: hdCorviknight(),
        })
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: メガソーラーの攻撃と相手の素早さ", () => {
    // 素早さは攻撃側 156、防御側 87。156 / 87 は 1 倍以上 2 倍未満なので威力 60
    const rollsAgainstNormalSpeed = [
        50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
    ]
    // 防御側の素早さが 2 倍の 174 になると、156 / 174 は 1 倍未満なので威力 40
    const rollsAgainstDoubledSpeed = [
        36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
    ]
    const electroBall = (
        defenderAbilityId: AbilityId,
        field?: Pick<CalculateDamageInput, "weatherId" | "isWeatherNegated">,
    ) =>
        calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ abilityId: "Mega-Sol" }),
            defender: hdCorviknight({ abilityId: defenderAbilityId }),
            ...field,
        })

    it("場に天候が無ければ、メガソーラーの晴れで相手のようりょくそは発動しないこと", () => {
        expect(electroBall("Chlorophyll")).toStrictEqual(
            rollsAgainstNormalSpeed,
        )
    })

    it("場の晴れが打ち消されていれば、相手のようりょくそは発動しないこと", () => {
        expect(
            electroBall("Chlorophyll", {
                weatherId: "Sunny",
                isWeatherNegated: true,
            }),
        ).toStrictEqual(rollsAgainstNormalSpeed)
    })

    it("場が晴れなら、相手のようりょくそが発動すること", () => {
        expect(
            electroBall("Chlorophyll", { weatherId: "Sunny" }),
        ).toStrictEqual(rollsAgainstDoubledSpeed)
    })

    it("場がすなあらしなら、相手のすなかきが発動すること", () => {
        expect(
            electroBall("Sand-Rush", { weatherId: "Sandstorm" }),
        ).toStrictEqual(rollsAgainstDoubledSpeed)
    })
})

describe("calculateDamage: ひとでなし", () => {
    const criticalRolls = [
        91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106, 108,
    ]
    const nonCriticalRolls = [
        60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
    ]

    it("どく状態の相手にはisCriticalの指定が無くても急所になること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: { ...hdHippowdon(), status: "poison" },
        })
        expect(actual).toStrictEqual(criticalRolls)
    })

    it("isCriticalにfalseを指定しても急所になること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: { ...hdHippowdon(), status: "poison" },
            isCritical: false,
        })
        expect(actual).toStrictEqual(criticalRolls)
    })

    it("もうどく状態の相手にも急所になること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: { ...hdHippowdon(), status: "badly-poisoned" },
        })
        expect(actual).toStrictEqual(criticalRolls)
    })

    it("シェルアーマーの相手には急所にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: {
                ...hdHippowdon({ abilityId: "Shell-Armor" }),
                status: "poison",
            },
        })
        expect(actual).toStrictEqual(nonCriticalRolls)
    })

    it("カブトアーマーの相手にも急所にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: {
                ...hdHippowdon({ abilityId: "Battle-Armor" }),
                status: "poison",
            },
        })
        expect(actual).toStrictEqual(nonCriticalRolls)
    })

    it("状態異常が無ければ発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(nonCriticalRolls)
    })

    it("どく以外の状態異常では発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Merciless" }),
            defender: { ...hdHippowdon(), status: "burn" },
        })
        expect(actual).toStrictEqual(nonCriticalRolls)
    })
})

describe("calculateDamage: ぶきよう", () => {
    const baseZenHeadbutt = [
        60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
    ]
    const acrobaticsWithHeldItem = [
        22, 22, 22, 22, 24, 24, 24, 24, 24, 24, 25, 25, 25, 25, 25, 27,
    ]

    it("いのちのたまはZen-Headbuttのダメージを上げること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ itemId: "Life-Orb" }),
            defender: hdHippowdon(),
        })
        const expected = [
            78, 79, 79, 82, 82, 83, 83, 86, 86, 87, 87, 90, 90, 91, 91, 94,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはいのちのたまの最終ダメージ補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ abilityId: "Klutz", itemId: "Life-Orb" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(baseZenHeadbutt)
    })

    it("ぶきようはなげつけるを失敗させること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({ abilityId: "Klutz", itemId: "Iron-Ball" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("ぶきようで持ち物が無ければアクロバットは2倍のままであること", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight({ abilityId: "Klutz" }),
            defender: hdHippowdon(),
        })
        const expected = [
            43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようでも持ち物を持っていればアクロバットは2倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight({
                abilityId: "Klutz",
                itemId: "Leftovers",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(acrobaticsWithHeldItem)
    })

    it("ぶきようはアクロバットを2倍にせず、いのちのたまも乗せないこと", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight({
                abilityId: "Klutz",
                itemId: "Life-Orb",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(acrobaticsWithHeldItem)
    })

    it("でんきだまはピカチュウのとくこうを2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu({ itemId: "Light-Ball" }),
            defender: hdCorviknight(),
        })
        const expected = [
            152, 152, 156, 156, 158, 162, 162, 164, 164, 168, 170, 170, 174,
            174, 176, 180,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはでんきだまの攻撃補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu({ abilityId: "Klutz", itemId: "Light-Ball" }),
            defender: hdCorviknight(),
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ちからのハチマキは物理技の威力を1.1倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ itemId: "Muscle-Band" }),
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはちからのハチマキの威力補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({
                abilityId: "Klutz",
                itemId: "Muscle-Band",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(baseZenHeadbutt)
    })

    it("相手がぶきようでも持ち物を持っていればポルターガイストは成功すること", () => {
        const actual = calculateDamage({
            moveId: "Poltergeist",
            attacker: hdHippowdon(),
            defender: asMetagross({ abilityId: "Klutz", itemId: "Life-Orb" }),
        })
        const expected = [
            74, 74, 76, 76, 78, 78, 80, 80, 80, 82, 82, 84, 84, 86, 86, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようは防御側のきのみの効果も無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Energy-Ball",
            attacker: myEspathra(),
            defender: hdHippowdon({
                abilityId: "Klutz",
                itemId: "Rindo-Berry",
            }),
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはふうせんの無効化も接地判定も消すこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior({
                abilityId: "Klutz",
                itemId: "Air-Balloon",
            }),
        })
        const expected = [
            100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114,
            114, 116, 118,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: じゅくせい", () => {
    const flamethrowerNoBerry = [
        150, 150, 152, 152, 156, 158, 158, 162, 162, 164, 168, 168, 170, 170,
        174, 176,
    ]
    const flamethrowerQuarteredByRipen = [
        37, 37, 38, 38, 39, 39, 39, 40, 40, 41, 42, 42, 42, 42, 43, 44,
    ]

    it("きのみを持たないメタグロスへのかえんほうしゃはそのままのダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(flamethrowerNoBerry)
    })

    it("オッカのみは効果抜群のほのお技のダメージを0.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ itemId: "Occa-Berry" }),
        })
        const expected = [
            75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 84, 84, 85, 85, 87, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅくせいはオッカのみのダメージ補正を0.25倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ abilityId: "Ripen", itemId: "Occa-Berry" }),
        })
        expect(actual).toStrictEqual(flamethrowerQuarteredByRipen)
    })

    it("じゅくせいでもきのみが無ければ何も起きないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ abilityId: "Ripen" }),
        })
        expect(actual).toStrictEqual(flamethrowerNoBerry)
    })

    it("じゅくせいはかたやぶりでも0.25倍のままであること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Mold-Breaker" }),
            defender: asMetagross({ abilityId: "Ripen", itemId: "Occa-Berry" }),
        })
        expect(actual).toStrictEqual(flamethrowerQuarteredByRipen)
    })
})

describe("calculateDamage: しめりけ", () => {
    it("相手のしめりけでだいばくはつが失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Explosion",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon({ abilityId: "Damp" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("自分のしめりけでもだいばくはつが失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Explosion",
            attacker: asMegaKangaskhan({ abilityId: "Damp" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("かたやぶりならしめりけの相手にもだいばくはつが成功すること", () => {
        const actual = calculateDamage({
            moveId: "Explosion",
            attacker: asMegaKangaskhan({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Damp" }),
        })
        const expected = [
            162, 165, 166, 168, 169, 172, 174, 175, 178, 180, 181, 183, 186,
            187, 189, 192,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("しめりけの相手にはじばくも失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Self-Destruct",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon({ abilityId: "Damp" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("しめりけの相手にはミストバーストも失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Misty-Explosion",
            attacker: myEspathra(),
            defender: hdHippowdon({ abilityId: "Damp" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("爆発しない技はしめりけの影響を受けないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon({ abilityId: "Damp" }),
        })
        const expected = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMegaKangaskhan(),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: きんちょうかん", () => {
    const flamethrowerBerryBlockedByUnnerve = [
        150, 150, 152, 152, 156, 158, 158, 162, 162, 164, 168, 168, 170, 170,
        174, 176,
    ]

    it("オッカのみは効果抜群のほのお技のダメージを0.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ itemId: "Occa-Berry" }),
        })
        const expected = [
            75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 84, 84, 85, 85, 87, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("きんちょうかんは相手のオッカのみを発動させないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Unnerve" }),
            defender: asMetagross({ itemId: "Occa-Berry" }),
        })
        expect(actual).toStrictEqual(flamethrowerBerryBlockedByUnnerve)
    })

    it("防御側のきんちょうかんは攻撃側のもちものに効かないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ itemId: "Life-Orb" }),
            defender: asMetagross({ abilityId: "Unnerve" }),
        })
        const expected = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ itemId: "Life-Orb" }),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(expected)
    })

    it("きんちょうかんはじゅくせいより先に効くこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Unnerve" }),
            defender: asMetagross({
                abilityId: "Ripen",
                itemId: "Occa-Berry",
            }),
        })
        expect(actual).toStrictEqual(flamethrowerBerryBlockedByUnnerve)
    })

    it("防御側のかたやぶりは攻撃側のきんちょうかんを消さないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Unnerve" }),
            defender: asMetagross({
                abilityId: "Mold-Breaker",
                itemId: "Occa-Berry",
            }),
        })
        expect(actual).toStrictEqual(flamethrowerBerryBlockedByUnnerve)
    })

    it.each<[string, buildOptions, buildOptions]>([
        ["オッカのみ", {}, { itemId: "Occa-Berry" }],
        [
            "じゅくせいの相手のオッカのみ",
            {},
            { itemId: "Occa-Berry", abilityId: "Ripen" },
        ],
        [
            "かたやぶりの相手のオッカのみ",
            {},
            { itemId: "Occa-Berry", abilityId: "Mold-Breaker" },
        ],
        [
            "攻撃側もきんちょうかんを持つときのオッカのみ",
            { abilityId: "Unnerve" },
            { itemId: "Occa-Berry" },
        ],
    ])("攻撃側の味方のきんちょうかんは、%sを発動させないこと", (_name, attacker, defender) => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(attacker),
            defender: asMetagross(defender),
            hasUnnerveAlly: true,
        })
        expect(actual).toStrictEqual(flamethrowerBerryBlockedByUnnerve)
    })

    it.each<ItemId>([
        "Life-Orb",
        "Leftovers",
        "Focus-Sash",
    ])("攻撃側の味方のきんちょうかんは、きのみでない%sを持つ相手へのダメージを変えないこと", (itemId) => {
        const input = {
            moveId: "Knock-Off",
            attacker: csCharizard(),
            defender: asMetagross({ itemId }),
        } as const
        expect(
            calculateDamage({ ...input, hasUnnerveAlly: true }),
        ).toStrictEqual(calculateDamage(input))
    })

    it("攻撃側の味方のきんちょうかんにfalseを渡すと省略したときと同じダメージであること", () => {
        const input = {
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ itemId: "Occa-Berry" }),
        } as const
        expect(
            calculateDamage({ ...input, hasUnnerveAlly: false }),
        ).toStrictEqual(calculateDamage(input))
    })
})

describe("calculateDamage: フェアリーオーラ", () => {
    const dazzlingGleamWithFairyAura = [
        52, 53, 53, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60, 60, 61, 62,
    ]

    it("フェアリーオーラを持たなければマジカルシャインはそのままのダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard(),
            defender: hdHippowdon(),
        })
        const expected = [
            39, 40, 40, 41, 41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("攻撃側のフェアリーオーラはフェアリー技の威力を5448/4096倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard({ abilityId: "Fairy-Aura" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(dazzlingGleamWithFairyAura)
    })

    it("防御側のフェアリーオーラも攻撃側のフェアリー技に掛かること", () => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard(),
            defender: hdHippowdon({ abilityId: "Fairy-Aura" }),
        })
        expect(actual).toStrictEqual(dazzlingGleamWithFairyAura)
    })

    it("フェアリーオーラはフェアリー技でなければ掛からないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Fairy-Aura" }),
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("フェアリーオーラはかたやぶりでも消えないこと", () => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard({ abilityId: "Mold-Breaker" }),
            defender: hdHippowdon({ abilityId: "Fairy-Aura" }),
        })
        expect(actual).toStrictEqual(dazzlingGleamWithFairyAura)
    })

    it("フェアリーオーラは両方が持っていても累積しないこと", () => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard({ abilityId: "Fairy-Aura" }),
            defender: hdHippowdon({ abilityId: "Fairy-Aura" }),
        })
        expect(actual).toStrictEqual(dazzlingGleamWithFairyAura)
    })

    it.each<[string, AbilityId, AbilityId]>([
        ["攻守のどちらも持たなければ1回だけ掛かること", "Blaze", "Sand-Stream"],
        ["攻撃側も持っていても累積しないこと", "Fairy-Aura", "Sand-Stream"],
        ["防御側も持っていても累積しないこと", "Blaze", "Fairy-Aura"],
        ["攻守の両方も持っていても累積しないこと", "Fairy-Aura", "Fairy-Aura"],
        ["攻撃側がかたやぶりでも消えないこと", "Mold-Breaker", "Sand-Stream"],
    ])("場のほかのポケモンのフェアリーオーラは、%s", (_name, attackerAbilityId, defenderAbilityId) => {
        const actual = calculateDamage({
            moveId: "Dazzling-Gleam",
            attacker: csCharizard({ abilityId: attackerAbilityId }),
            defender: hdHippowdon({ abilityId: defenderAbilityId }),
            isFairyAuraOnField: true,
        })
        expect(actual).toStrictEqual(dazzlingGleamWithFairyAura)
    })

    it("場のほかのポケモンのフェアリーオーラにfalseを渡すと省略したときと同じダメージであること", () => {
        const input = {
            moveId: "Dazzling-Gleam",
            attacker: csCharizard(),
            defender: hdHippowdon(),
        } as const
        expect(
            calculateDamage({ ...input, isFairyAuraOnField: false }),
        ).toStrictEqual(calculateDamage(input))
    })
})

describe("calculateDamage: じゅうでん状態", () => {
    it("じゅうでん状態でなければ10まんボルトはそのままのダメージであること", () => {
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

    it("じゅうでん状態はでんき技の威力を2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            isAttackerCharged: true,
        })
        const expected = [
            152, 152, 156, 156, 158, 162, 162, 164, 164, 168, 170, 170, 174,
            174, 176, 180,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうでん状態でもでんき技でなければ変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            isAttackerCharged: true,
        })
        const expected = calculateDamage({
            moveId: "Hyper-Voice",
            attacker: csPikachu(),
            defender: hdCorviknight(),
        })
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: ほのお威力アップ状態", () => {
    const flamethrowerFireBoosted = [
        99, 100, 100, 102, 103, 105, 105, 106, 108, 109, 111, 111, 112, 114,
        115, 117,
    ]

    it("ほのお威力アップ状態はほのおの特殊技の特攻を1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            isAttackerFireBoosted: true,
        })
        expect(actual).toStrictEqual(flamethrowerFireBoosted)
    })

    it("ほのお威力アップ状態はほのおの物理技の攻撃も1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Fire-Punch",
            attacker: asLucario(),
            defender: hdHippowdon(),
            isAttackerFireBoosted: true,
        })
        const expected = [
            50, 50, 51, 51, 52, 53, 53, 54, 54, 55, 56, 56, 57, 57, 58, 59,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ほのお威力アップ状態でもほのお技でなければ変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Air-Slash",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            isAttackerFireBoosted: true,
        })
        const expected = [
            55, 55, 57, 57, 58, 58, 60, 60, 60, 61, 61, 63, 63, 64, 64, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("にほんばれでほのおタイプになったウェザーボールにもほのお威力アップ状態が効くこと", () => {
        const actual = calculateDamage({
            moveId: "Weather-Ball",
            attacker: csCharizard(),
            defender: hdHippowdon(),
            weatherId: "Sunny",
            isAttackerFireBoosted: true,
        })
        const expected = [
            165, 166, 169, 171, 172, 175, 177, 178, 180, 183, 184, 186, 189,
            190, 192, 195,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ほのお威力アップ状態はとくせいの攻撃補正と掛け合わせてから一度だけ丸めること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({
                abilityId: "Solar-Power",
                sp: { h: 2, a: 0, b: 0, c: 2, d: 0, s: 32 },
            }),
            defender: hdHippowdon(),
            weatherId: "Sunny",
            isAttackerFireBoosted: true,
        })
        const expected = [
            183, 184, 187, 189, 192, 193, 196, 198, 199, 202, 204, 207, 208,
            211, 213, 216,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もらいびを持っていてもほのお威力アップ状態でなければ変わらないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Flash-Fire" }),
            defender: hdHippowdon(),
        })
        const expected = [
            67, 67, 69, 69, 70, 70, 72, 72, 73, 73, 75, 75, 76, 76, 78, 79,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もらいびを持っていてもほのお威力アップ状態を重ねて掛けないこと", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard({ abilityId: "Flash-Fire" }),
            defender: hdHippowdon(),
            isAttackerFireBoosted: true,
        })
        expect(actual).toStrictEqual(flamethrowerFireBoosted)
    })

    it("メガシンカでもらいびを失った姿でもほのお威力アップ状態が効くこと", () => {
        const megaHoundoom = megaPokemon({
            pokemonId: "Houndoom",
            sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
            natureId: "Timid",
            abilityId: "Flash-Fire",
            itemId: "Houndoominite",
        }) as PokemonReal
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: megaHoundoom,
            defender: hdHippowdon(),
            isAttackerFireBoosted: true,
        })
        const expected = [
            118, 118, 120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135,
            136, 138, 139,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: ぎたい", () => {
    const earthquakeUnaffectedByMimicry = [
        102, 102, 102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116,
        116, 120,
    ]
    const earthquakeAgainstFairyDefender = [
        51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60,
    ]

    it("フィールドがあってもぎたいでなければじめん技はそのままのダメージであること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon(),
            defender: asMetagross(),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(earthquakeUnaffectedByMimicry)
    })

    it("ぎたいは攻撃側をフィールドのタイプにしてタイプ一致を消すこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mimicry" }),
            defender: asMetagross(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            68, 68, 68, 70, 70, 72, 72, 72, 74, 74, 76, 76, 76, 78, 78, 80,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぎたいは防御側をフィールドのタイプにして相性を等倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon(),
            defender: asMetagross({ abilityId: "Mimicry" }),
            terrainId: "Misty-Terrain",
        })
        expect(actual).toStrictEqual(earthquakeAgainstFairyDefender)
    })

    it("フィールドが無ければぎたいは元のタイプのままであること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mimicry" }),
            defender: asMetagross(),
        })
        expect(actual).toStrictEqual(earthquakeUnaffectedByMimicry)
    })

    it("かたやぶりでも防御側のぎたいは元のタイプに戻らないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: hdHippowdon({ abilityId: "Mold-Breaker" }),
            defender: asMetagross({ abilityId: "Mimicry" }),
            terrainId: "Misty-Terrain",
        })
        expect(actual).toStrictEqual(earthquakeAgainstFairyDefender)
    })
})

describe("calculateDamage: てんきや", () => {
    const NO_STAT_POINTS: StatsValues = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    const CASTFORM_MAX_HP = 145
    const plain = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({
            pokemonId,
            sp: NO_STAT_POINTS,
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    const castform = (pokemonId: PokemonId = "Castform") =>
        plain(pokemonId, "Forecast")
    const garchomp = () => plain("Garchomp", "Rough-Skin")
    const samurott = () => plain("Samurott", "Torrent")
    const calmD2Castform = () =>
        pokemon({
            pokemonId: "Castform",
            sp: { ...NO_STAT_POINTS, d: 2 },
            natureId: "Calm",
            abilityId: "Forecast",
        }) as PokemonReal
    const resultOf = (input: CalculateDamageInput) => ({
        rolls: calculateDamage(input),
        typeEffectiveness: calculateTypeEffectiveness(input),
        factors: calculateDamageFactors(input),
        knockOut: calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.realStats.h,
        ),
    })
    const WEATHER_FORMS: readonly (readonly [WeatherId, PokemonId])[] = [
        ["Sunny", "Sunny-Castform"],
        ["Rain", "Rainy-Castform"],
        ["Snow", "Snowy-Castform"],
    ]
    const weatherBallWithoutWeather = [
        25, 25, 25, 25, 25, 27, 27, 27, 27, 27, 28, 28, 28, 28, 28, 30,
    ]

    it("晴れのポワルンのウェザーボールはほのおタイプのタイプ一致でガブリアスに当たること", () => {
        expect(
            calculateDamage({
                moveId: "Weather-Ball",
                attacker: castform(),
                defender: garchomp(),
                weatherId: "Sunny",
            }),
        ).toStrictEqual([
            36, 36, 37, 38, 38, 39, 39, 39, 39, 40, 41, 41, 42, 42, 42, 43,
        ])
    })

    it("雨のポワルンはハイドロカノンをみずタイプとして半減で受けること", () => {
        expect(
            calculateDamage({
                moveId: "Hydro-Cannon",
                attacker: samurott(),
                defender: castform(),
                weatherId: "Rain",
            }),
        ).toStrictEqual([
            90, 91, 92, 93, 94, 95, 96, 97, 99, 99, 100, 102, 102, 104, 105,
            106,
        ])
    })

    it("おだやかでとくぼうに2振った雨のポワルンもハイドロカノンを半減で受けること", () => {
        expect(
            calculateDamage({
                moveId: "Hydro-Cannon",
                attacker: samurott(),
                defender: calmD2Castform(),
                weatherId: "Rain",
            }),
        ).toStrictEqual([
            80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 90, 92, 93, 93, 95,
        ])
    })

    it.each(
        WEATHER_FORMS,
    )("天候が%sのポワルンの攻撃は%sと指定した計算と一致すること", (weatherId, formId) => {
        const attackBy = (pokemonId: PokemonId) =>
            resultOf({
                moveId: "Weather-Ball",
                attacker: castform(pokemonId),
                defender: garchomp(),
                weatherId,
            })
        expect(attackBy("Castform")).toStrictEqual(attackBy(formId))
    })

    it.each(
        WEATHER_FORMS.flatMap(([weatherId, formId]) =>
            (["Hydro-Cannon", "Rock-Slide"] as const).map(
                (moveId) => [weatherId, moveId, formId] as const,
            ),
        ),
    )("天候が%sのポワルンが受ける%sは%sと指定した計算と一致すること", (weatherId, moveId, formId) => {
        const receivedBy = (pokemonId: PokemonId) =>
            resultOf({
                moveId,
                attacker: samurott(),
                defender: castform(pokemonId),
                weatherId,
            })
        expect(receivedBy("Castform")).toStrictEqual(receivedBy(formId))
    })

    it("雪のポワルンはこおりタイプとしてぼうぎょが1.5倍になること", () => {
        const CASTFORM_DEFENSE = 90
        const SNOW_DEFENSE_MODIFIER = 1.5
        expect(
            calculateDamageFactors({
                moveId: "Rock-Slide",
                attacker: samurott(),
                defender: castform(),
                weatherId: "Snow",
            })?.formula?.defense,
        ).toBe(CASTFORM_DEFENSE * SNOW_DEFENSE_MODIFIER)
    })

    it("天候が無ければウェザーボールはノーマルタイプのタイプ一致のままであること", () => {
        expect(
            calculateDamage({
                moveId: "Weather-Ball",
                attacker: castform(),
                defender: garchomp(),
            }),
        ).toStrictEqual(weatherBallWithoutWeather)
    })

    it("天候の効果が消えていれば晴れでも天候が無いときのダメージになること", () => {
        expect(
            calculateDamage({
                moveId: "Weather-Ball",
                attacker: castform(),
                defender: garchomp(),
                weatherId: "Sunny",
                isWeatherNegated: true,
            }),
        ).toStrictEqual(weatherBallWithoutWeather)
    })

    it("すなあらしのウェザーボールはいわタイプになり、ポワルンとタイプが一致しないこと", () => {
        expect(
            calculateDamage({
                moveId: "Weather-Ball",
                attacker: castform(),
                defender: garchomp(),
                weatherId: "Sandstorm",
            }),
        ).toStrictEqual([
            16, 16, 16, 17, 17, 17, 17, 17, 18, 18, 18, 18, 18, 19, 19, 19,
        ])
    })

    it("晴れで交代で出たポワルンはステルスロックをノーマルタイプとして受けること", () => {
        const defender = castform()
        expect(defender.realStats.h).toBe(CASTFORM_MAX_HP)
        // ノーマルタイプにいわは等倍なので最大 HP の 1/8。ほのおタイプなら 1/4 の 36 になる
        expect(
            calculateResidualDamage({
                moveId: "Hydro-Cannon",
                attacker: samurott(),
                defender,
                weatherId: "Sunny",
                isDefenderSwitchedIn: true,
                residualDamage: { stealthRock: true },
            })?.beforeFirstUse,
        ).toStrictEqual([{ effectId: "stealth-rock", hpChange: -18 }])
    })
})

describe("calculateDamage: リベロ・へんげんじざいの 1 回制限", () => {
    const grassKnotStab = [
        72, 72, 74, 74, 74, 78, 78, 78, 78, 80, 80, 80, 84, 84, 84, 86,
    ]
    const grassKnotBase = [
        48, 48, 50, 50, 50, 52, 52, 52, 52, 54, 54, 54, 56, 56, 56, 58,
    ]
    const grassKnotStabOnGrassyTerrain = [
        92, 92, 96, 96, 96, 98, 98, 102, 102, 102, 104, 104, 104, 108, 108, 110,
    ]

    it("発動済みの入力が無ければリベロは技のタイプになること", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Libero" }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(grassKnotStab)
    })

    it("発動済みならリベロは技のタイプにならないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Libero" }),
            defender: hdHippowdon(),
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotBase)
    })

    it("発動済みならへんげんじざいも技のタイプにならないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Protean" }),
            defender: hdHippowdon(),
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotBase)
    })

    it("タイプを変えるとくせいが無ければ発動済みの入力は何も変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight(),
            defender: hdHippowdon(),
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotBase)
    })

    it("発動済みで飛行タイプのままなら接地せずグラスフィールドの威力補正が乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: hdCorviknight({ abilityId: "Libero" }),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotBase)
    })

    it("発動済みでもタイプを差し替えた入力はそのまま使われること", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: {
                ...hdCorviknight({ abilityId: "Libero" }),
                types: ["Grass"] as PokemonReal["types"],
            },
            defender: hdHippowdon(),
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotStab)
    })

    it("発動済みでもくさタイプへ差し替えてあれば接地してグラスフィールドの威力補正が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Grass-Knot",
            attacker: {
                ...hdCorviknight({ abilityId: "Libero" }),
                types: ["Grass"] as PokemonReal["types"],
            },
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
            isAttackerLiberoOrProteanUsed: true,
        })
        expect(actual).toStrictEqual(grassKnotStabOnGrassyTerrain)
    })
})

describe("calculateDamage: じゅうりょく・ねをはる・でんじふゆう", () => {
    const groundedEarthquake = [
        100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114, 114,
        116, 118,
    ]
    const zero = Array.from({ length: 16 }, () => 0)

    it("じゅうりょくならアーマーガアにじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
            isGravity: true,
        })
        const expected = [
            108, 110, 110, 112, 112, 114, 116, 116, 118, 120, 120, 122, 124,
            124, 126, 128,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくならふゆうのドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior({ abilityId: "Levitate" }),
            isGravity: true,
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })

    it("じゅうりょくならふうせんを持つドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior({ itemId: "Air-Balloon" }),
            isGravity: true,
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })

    it("でんじふゆうのドサイドンにはじしんが当たらないこと", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), magnetRisen: true },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("じゅうりょくならでんじふゆうのドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), magnetRisen: true },
            isGravity: true,
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })

    it("ねをはるならふうせんを持つドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: {
                ...adRhyperior({ itemId: "Air-Balloon" }),
                ingrained: true,
            },
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })

    it("じゅうりょくならひこうタイプの攻撃側にもエレキフィールドの威力補正が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csCharizard(),
            defender: hdCorviknight(),
            terrainId: "Electric-Terrain",
            isGravity: true,
        })
        const expected = [
            104, 106, 106, 108, 110, 110, 112, 114, 114, 116, 116, 118, 120,
            120, 122, 124,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくならひこうタイプの防御側にもグラスフィールドのじしん半減が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
            terrainId: "Grassy-Terrain",
            isGravity: true,
        })
        const expected = [
            56, 56, 56, 58, 58, 58, 60, 60, 60, 62, 62, 62, 64, 64, 64, 66,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("でんじふゆうの攻撃側にはエレキフィールドの威力補正が乗らないこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: { ...csPikachu(), magnetRisen: true },
            defender: hdCorviknight(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくならGのちからの威力が1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Grav-Apple",
            attacker: asFlapple(),
            defender: hbGarchomp(),
            isGravity: true,
        })
        const expected = [
            138, 139, 141, 142, 145, 147, 148, 150, 151, 153, 154, 156, 157,
            159, 160, 163,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくでなければGのちからの威力が上がらないこと", () => {
        const actual = calculateDamage({
            moveId: "Grav-Apple",
            attacker: asFlapple(),
            defender: hbGarchomp(),
        })
        const expected = [
            93, 93, 94, 96, 96, 97, 99, 100, 100, 102, 103, 105, 105, 106, 108,
            109,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("グラスフィールドとじゅうりょくが重なったGのちからは威力176になること", () => {
        const actual = calculateDamage({
            moveId: "Grav-Apple",
            attacker: asFlapple(),
            defender: hbGarchomp(),
            terrainId: "Grassy-Terrain",
            isGravity: true,
        })
        const expected = [
            180, 183, 184, 186, 189, 190, 193, 195, 198, 199, 201, 204, 205,
            208, 210, 213,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくの明示的なfalseは無指定と一致すること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight(),
            isGravity: false,
        })
        expect(actual).toStrictEqual(zero)
    })

    it("ねをはるの明示的なfalseは無指定と一致すること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: { ...hdCorviknight(), ingrained: false },
        })
        expect(actual).toStrictEqual(zero)
    })

    it("でんじふゆうの明示的なfalseは無指定と一致すること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: { ...adRhyperior(), magnetRisen: false },
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })
})

describe("calculateDamage: くろいてっきゅう・こだわりスカーフ", () => {
    const groundedEarthquake = [
        100, 100, 102, 102, 104, 106, 106, 108, 108, 110, 112, 112, 114, 114,
        116, 118,
    ]

    it("くろいてっきゅうで遅くなった自分のジャイロボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior({ itemId: "Iron-Ball" }),
            defender: myEspathra(),
        })
        const expected = [
            90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こだわりスカーフで速くなった相手へのジャイロボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: csPikachu({ itemId: "Choice-Scarf" }),
        })
        const expected = [
            65, 65, 66, 67, 68, 68, 69, 70, 71, 71, 72, 73, 74, 74, 75, 76,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こだわりスカーフで速くなった自分のエレキボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({ itemId: "Choice-Scarf" }),
            defender: hdCorviknight(),
        })
        const expected = [
            68, 72, 72, 72, 72, 74, 74, 74, 78, 78, 78, 78, 80, 80, 80, 84,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("くろいてっきゅうで遅くなった相手へのエレキボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight({ itemId: "Iron-Ball" }),
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("くろいてっきゅうだけで接地したアーマーガアにはじしんが等倍で当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight({ itemId: "Iron-Ball" }),
        })
        const expected = [
            54, 55, 55, 56, 56, 57, 58, 58, 59, 60, 60, 61, 62, 62, 63, 64,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("じゅうりょくならくろいてっきゅうを持つアーマーガアへのじしんにはがねの相性が乗ること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: hdCorviknight({ itemId: "Iron-Ball" }),
            isGravity: true,
        })
        const expected = [
            108, 110, 110, 112, 112, 114, 116, 116, 118, 120, 120, 122, 124,
            124, 126, 128,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("くろいてっきゅうを持てばでんじふゆうのドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: {
                ...adRhyperior({ itemId: "Iron-Ball" }),
                magnetRisen: true,
            },
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })

    it("くろいてっきゅうを持てばふゆうのドサイドンにもじしんが当たること", () => {
        const actual = calculateDamage({
            moveId: "Earthquake",
            attacker: myTyranitar(),
            defender: adRhyperior({
                abilityId: "Levitate",
                itemId: "Iron-Ball",
            }),
        })
        expect(actual).toStrictEqual(groundedEarthquake)
    })
})

describe("calculateDamage: おいかぜ・トリックルーム", () => {
    it("相手のおいかぜで速くなった相手へのジャイロボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: myEspathra(),
            isDefenderTailwind: true,
        })
        const expected = [
            90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104,
            106,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("自分のおいかぜで速くなったジャイロボールは威力が下がること", () => {
        const actual = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: myEspathra(),
            isAttackerTailwind: true,
        })
        const expected = [
            23, 24, 24, 24, 24, 25, 25, 25, 26, 26, 26, 26, 27, 27, 27, 28,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("自分のおいかぜで速くなったエレキボールは威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            isAttackerTailwind: true,
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手のおいかぜで速くなった相手へのエレキボールは威力が下がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu(),
            defender: hdCorviknight(),
            isDefenderTailwind: true,
        })
        const expected = [
            36, 36, 38, 38, 38, 38, 38, 38, 38, 42, 42, 42, 42, 42, 42, 44,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("トリックルームはジャイロボールの威力を変えないこと", () => {
        const withTrickRoom = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: myEspathra(),
            isTrickRoom: true,
        })
        const withoutTrickRoom = calculateDamage({
            moveId: "Gyro-Ball",
            attacker: adRhyperior(),
            defender: myEspathra(),
        })
        expect(withTrickRoom).toStrictEqual(withoutTrickRoom)
    })
})

describe("calculateDamage: シード", () => {
    const raisedDefenseZenHeadbutt = [
        42, 42, 42, 43, 43, 43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49,
    ]
    const baseZenHeadbutt = [
        60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
    ]
    const zero = Array.from({ length: 16 }, () => 0)

    it("エレキフィールドではエレキシードを持つ防御側のぼうぎょが1段階上がること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({ itemId: "Electric-Seed" }),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(raisedDefenseZenHeadbutt)
    })

    it("サイコフィールドではサイコシードを持つ防御側のとくぼうが1段階上がること", () => {
        const actual = calculateDamage({
            moveId: "Flamethrower",
            attacker: csCharizard(),
            defender: asMetagross({ itemId: "Psychic-Seed" }),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            102, 102, 102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114,
            116, 116, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("対応しないフィールドではシードが発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({ itemId: "Electric-Seed" }),
            terrainId: "Grassy-Terrain",
        })
        expect(actual).toStrictEqual(baseZenHeadbutt)
    })

    it("ぶきようではシードが発動しないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({
                abilityId: "Klutz",
                itemId: "Electric-Seed",
            }),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(baseZenHeadbutt)
    })

    it("発動後の状態を入力するとエレキシードの発動と同じダメージになること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: { ...hdHippowdon(), consumedItem: true, ranks: { b: 1 } },
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(raisedDefenseZenHeadbutt)
    })

    it("上がる能力がすでに+6ならシードは発動せずはたきおとすが1.5倍になること", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: {
                ...hdHippowdon({ itemId: "Electric-Seed" }),
                ranks: { b: 6 },
            },
            terrainId: "Electric-Terrain",
        })
        const expected = [
            18, 18, 19, 19, 19, 19, 19, 19, 19, 21, 21, 21, 21, 21, 21, 22,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぼうぎょ+5ならシードで+6まで上がって消費され、はたきおとすが1.5倍にならないこと", () => {
        const actual = calculateDamage({
            moveId: "Knock-Off",
            attacker: myTyranitar(),
            defender: {
                ...hdHippowdon({ itemId: "Electric-Seed" }),
                ranks: { b: 5 },
            },
            terrainId: "Electric-Terrain",
        })
        const expected = [
            13, 13, 13, 13, 13, 13, 15, 15, 15, 15, 15, 15, 15, 15, 15, 16,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("シードの消費でかるわざが発動しエレキボールの威力が上がること", () => {
        const actual = calculateDamage({
            moveId: "Electro-Ball",
            attacker: csPikachu({
                abilityId: "Unburden",
                itemId: "Psychic-Seed",
            }),
            defender: hdCorviknight(),
            terrainId: "Psychic-Terrain",
        })
        const expected = [
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("エレキシードで上がった攻撃側のぼうぎょがボディプレスに乗ること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdCorviknight({ itemId: "Electric-Seed" }),
            defender: hdHippowdon(),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            41, 42, 42, 43, 43, 44, 44, 45, 45, 46, 46, 47, 47, 48, 48, 49,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("シードを消費したアクロバットは威力が2倍になること", () => {
        const actual = calculateDamage({
            moveId: "Acrobatics",
            attacker: hdCorviknight({ itemId: "Grassy-Seed" }),
            defender: hdHippowdon(),
            terrainId: "Grassy-Terrain",
        })
        const expected = [
            43, 45, 45, 45, 46, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 52,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("シードを消費した相手へのポルターガイストは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Poltergeist",
            attacker: hdHippowdon(),
            defender: asMetagross({ itemId: "Misty-Seed" }),
            terrainId: "Misty-Terrain",
        })
        expect(actual).toStrictEqual(zero)
    })

    it("シードを消費したなげつけるは失敗すること", () => {
        const actual = calculateDamage({
            moveId: "Fling",
            attacker: asScizor({
                abilityId: "Light-Metal",
                itemId: "Electric-Seed",
            }),
            defender: hdHippowdon(),
            terrainId: "Electric-Terrain",
        })
        expect(actual).toStrictEqual(zero)
    })

    it("あまのじゃくの防御側はエレキシードでぼうぎょが1段階下がること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({
                abilityId: "Contrary",
                itemId: "Electric-Seed",
            }),
            terrainId: "Electric-Terrain",
        })
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: トランジスタ", () => {
    it("トランジスタはでんき技のとくこうを1.3倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: pokemon({
                pokemonId: "Regieleki",
                sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
                natureId: "Timid",
                abilityId: "Transistor",
            }) as PokemonReal,
            defender: hdCorviknight(),
        })
        // とくこう 152 × 5325/4096 = 197.6… を 198 にした値から出す
        const expected = [
            150, 150, 152, 152, 156, 158, 158, 162, 162, 164, 168, 168, 170,
            170, 174, 176,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: りゅうのあぎと", () => {
    it("りゅうのあぎとはドラゴン技のとくこうを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Dragon-Pulse",
            attacker: pokemon({
                pokemonId: "Regidrago",
                sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
                natureId: "Timid",
                abilityId: "Dragons-Maw",
            }) as PokemonReal,
            defender: hdHippowdon(),
        })
        const expected = [
            88, 90, 90, 91, 93, 94, 94, 96, 97, 97, 99, 100, 100, 102, 103, 105,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: どくぼうそう", () => {
    const asZangoose = (options?: Pick<buildOptions, "itemId">) =>
        pokemon({
            pokemonId: "Zangoose",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
            abilityId: "Toxic-Boost",
            ...(options?.itemId !== undefined && { itemId: options.itemId }),
        }) as PokemonReal

    it("どく状態のどくぼうそうは物理技の威力を2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Crush-Claw",
            attacker: { ...asZangoose(), status: "poison" },
            defender: hdHippowdon(),
        })
        const expected = [
            102, 102, 103, 105, 106, 108, 108, 109, 111, 112, 114, 114, 115,
            117, 118, 120,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("もうどく状態のどくぼうそうは状態異常で2倍になったからげんきの威力をさらに2倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Facade",
            attacker: {
                ...asZangoose({ itemId: "Toxic-Orb" }),
                status: "badly-poisoned",
            },
            defender: hbGarchomp(),
        })
        const expected = [
            196, 199, 201, 204, 205, 208, 211, 213, 216, 217, 220, 222, 225,
            226, 229, 232,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: よびみず", () => {
    it("よびみずの相手にみず技は通らないこと", () => {
        const actual = calculateDamage({
            moveId: "Surf",
            attacker: csPikachu(),
            defender: hdCorviknight({ abilityId: "Storm-Drain" }),
        })
        expect(actual).toStrictEqual(Array.from({ length: 16 }, () => 0))
    })

    it("かたやぶりはよびみずを無視してみず技を当てること", () => {
        const actual = calculateDamage({
            moveId: "Surf",
            attacker: csPikachu({ abilityId: "Mold-Breaker" }),
            defender: hdCorviknight({ abilityId: "Storm-Drain" }),
        })
        const expected = [
            26, 26, 26, 27, 27, 27, 28, 28, 28, 29, 29, 29, 30, 30, 30, 31,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: こだわりハチマキ", () => {
    // メタグロスのこうげき 205、カバルドンのぼうぎょ 154 から出した持ち物なしのしねんのずつき
    const baseZenHeadbutt = [
        60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
    ]

    it("こだわりハチマキは物理技のこうげきを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({ itemId: "Choice-Band" }),
            defender: hdHippowdon(),
        })
        // こうげき 205 × 1.5 = 307.5 を五捨五超入で 307 にした値から出す
        const expected = [
            91, 91, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103, 103, 105, 106,
            108,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはこだわりハチマキの攻撃補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross({
                abilityId: "Klutz",
                itemId: "Choice-Band",
            }),
            defender: hdHippowdon(),
        })
        expect(actual).toStrictEqual(baseZenHeadbutt)
    })

    it("こだわりハチマキは相手のこうげきを使うイカサマにも掛かること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: asMetagross({ itemId: "Choice-Band" }),
            defender: hdHippowdon(),
        })
        // カバルドンのこうげき 132 × 1.5 = 198 から出す
        const expected = [
            46, 47, 47, 48, 48, 49, 50, 50, 51, 51, 52, 52, 53, 53, 54, 55,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("こだわりハチマキは技の分類で判定するのでボディプレスにも掛かること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: hdHippowdon({ itemId: "Choice-Band" }),
            defender: hdCorviknight(),
        })
        // カバルドンのぼうぎょ 154 × 1.5 = 231 から出す
        const expected = [
            51, 51, 52, 52, 53, 54, 54, 55, 55, 56, 57, 57, 58, 58, 59, 60,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: こだわりメガネ", () => {
    // ピカチュウのとくこう 102、アーマーガアのとくぼう 137 から出した持ち物なしの10まんボルト
    const baseThunderbolt = [
        78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
    ]

    it("こだわりメガネは特殊技のとくこうを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu({ itemId: "Choice-Specs" }),
            defender: hdCorviknight(),
        })
        const expected = [
            116, 116, 120, 120, 120, 122, 122, 126, 126, 128, 128, 132, 132,
            134, 134, 138,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはこだわりメガネの攻撃補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu({ abilityId: "Klutz", itemId: "Choice-Specs" }),
            defender: hdCorviknight(),
        })
        expect(actual).toStrictEqual(baseThunderbolt)
    })
})

describe("calculateDamage: とつげきチョッキ", () => {
    it("とつげきチョッキは特殊技を受けるときのとくぼうを1.5倍にすること", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: hdCorviknight({ itemId: "Assault-Vest" }),
        })
        // とくぼう 137 × 1.5 = 205.5 を五捨五超入で 205 にした値から出す
        const expected = [
            50, 54, 54, 54, 54, 54, 56, 56, 56, 56, 56, 60, 60, 60, 60, 62,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とつげきチョッキは物理技を受けるときのぼうぎょを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Zen-Headbutt",
            attacker: asMetagross(),
            defender: hdHippowdon({ itemId: "Assault-Vest" }),
        })
        const expected = [
            60, 61, 61, 63, 63, 64, 64, 66, 66, 67, 67, 69, 69, 70, 70, 72,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("とつげきチョッキはぼうぎょで受けるサイコショックに掛からないこと", () => {
        const actual = calculateDamage({
            moveId: "Psyshock",
            attacker: csPikachu(),
            defender: hdCorviknight({ itemId: "Assault-Vest" }),
        })
        // アーマーガアのぼうぎょ 139 のまま出す
        const expected = [
            11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 12, 13, 13, 13, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("ぶきようはとつげきチョッキの防御補正を無くすこと", () => {
        const actual = calculateDamage({
            moveId: "Thunderbolt",
            attacker: csPikachu(),
            defender: hdCorviknight({
                abilityId: "Klutz",
                itemId: "Assault-Vest",
            }),
        })
        const expected = [
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: スロースタート", () => {
    const regigigas = pokemon({
        pokemonId: "Regigigas",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Slow-Start",
    }) as PokemonReal
    const tyranitar = pokemon({
        pokemonId: "Tyranitar",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Sand-Stream",
    }) as PokemonReal

    it("スロースタートは物理技のこうげきを半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Crush-Grip",
            attacker: regigigas,
            defender: tyranitar,
        })
        // こうげき 180 を半分の 90 にした値から出す
        const expected = [
            24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27, 27, 27, 27, 27, 28,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("スロースタートは技の分類で判定するのでボディプレスも半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Body-Press",
            attacker: regigigas,
            defender: tyranitar,
        })
        // ぼうぎょ 130 を半分の 65 にした値から出す
        const expected = [
            64, 64, 64, 64, 64, 68, 68, 68, 68, 68, 72, 72, 72, 72, 72, 76,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("スロースタートは相手のこうげきを使うイカサマも半分にすること", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: regigigas,
            defender: tyranitar,
        })
        // バンギラスのこうげき 154 を半分の 77 にした値から出す
        const expected = [
            11, 11, 11, 11, 11, 11, 11, 11, 12, 12, 12, 12, 12, 12, 12, 13,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("相手のスロースタートは自分のイカサマを半分にしないこと", () => {
        const actual = calculateDamage({
            moveId: "Foul-Play",
            attacker: tyranitar,
            defender: regigigas,
        })
        // スロースタートは使う側のとくせいなので、レジギガスのこうげき 180 のまま出す
        const expected = [
            75, 75, 76, 76, 78, 79, 79, 81, 81, 82, 84, 84, 85, 85, 87, 88,
        ]
        expect(actual).toStrictEqual(expected)
    })

    it("解除されたスロースタートは物理技のこうげきを変えないこと", () => {
        const actual = calculateDamage({
            moveId: "Crush-Grip",
            attacker: { ...regigigas, slowStartEnded: true },
            defender: tyranitar,
        })
        const expected = [
            47, 48, 48, 49, 49, 50, 51, 51, 51, 52, 53, 54, 54, 54, 55, 56,
        ]
        expect(actual).toStrictEqual(expected)
    })
})

describe("calculateDamage: 先制技を防ぐとくせい", () => {
    const hbFarigiraf = (abilityId: AbilityId) =>
        pokemon({
            pokemonId: "Farigiraf",
            sp: { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId,
        }) as PokemonReal
    const aquaJetOnArmorTail: CalculateDamageInput = {
        moveId: "Aqua-Jet",
        attacker: asBasculegion(),
        defender: hbFarigiraf("Armor-Tail"),
    }

    it("テイルアーマーの相手への先制技は乱数がすべて0になること", () => {
        expect(calculateDamage(aquaJetOnArmorTail)).toStrictEqual(
            NO_DAMAGE_ROLLS,
        )
    })

    it("テイルアーマーの相手への先制の連続技は乱数がすべて0になること", () => {
        expect(
            calculateDamage({
                ...aquaJetOnArmorTail,
                moveId: "Water-Shuriken",
            }),
        ).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it("防がれた先制技は何回使っても倒せないこと", () => {
        const { defender } = aquaJetOnArmorTail
        expect(
            calculateKnockOut(
                calculateKnockOutDamage(aquaJetOnArmorTail),
                defender.realStats.h,
            ),
        ).toStrictEqual({
            guaranteedHits: MAXIMUM_HIT_COUNT,
            possibleHits: MAXIMUM_HIT_COUNT,
            possibleHitsProbability: 0,
        })
    })

    it("防がれた先制技のタイプ相性は0になること", () => {
        expect(calculateTypeEffectiveness(aquaJetOnArmorTail)).toBe(NO_EFFECT)
    })

    it("いたずらごころで優先度が上がった変化技のタイプ相性はundefinedのままになること", () => {
        expect(
            calculateTypeEffectiveness({
                ...aquaJetOnArmorTail,
                moveId: "Thunder-Wave",
                attacker: csPikachu({ abilityId: "Prankster" }),
            }),
        ).toBeUndefined()
    })
})

describe("calculateDamage: サイコフィールドの先制技", () => {
    it("サイコフィールドで接地した相手への先制技は乱数がすべて0になること", () => {
        expect(
            calculateDamage({
                moveId: "Sucker-Punch",
                attacker: myTyranitar(),
                defender: hdHippowdon(),
                terrainId: "Psychic-Terrain",
            }),
        ).toStrictEqual(NO_DAMAGE_ROLLS)
    })
})

describe("calculateDamage: バトルスイッチ", () => {
    const AEGISLASH_ATTACKING_MOVE_COUNT = 28
    const FORMS = ["Aegislash-Shield-Forme", "Blade-Aegislash"] as const
    const HC: StatsValues = { h: 32, a: 0, b: 2, c: 32, d: 0, s: 0 }
    const HA: StatsValues = { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }
    const AC: StatsValues = { h: 2, a: 32, b: 0, c: 32, d: 0, s: 0 }
    const aegislash = (
        pokemonId: (typeof FORMS)[number],
        natureId: NatureId,
        sp: StatsValues,
        abilityId: AbilityId = "Stance-Change",
    ) => pokemon({ pokemonId, sp, natureId, abilityId }) as PokemonReal
    const gardevoir = () => zeroSpBuild("Gardevoir", "Synchronize")
    const cofagrigus = () => zeroSpBuild("Cofagrigus", "Mummy")
    const resultOf = (input: CalculateDamageInput) => ({
        rolls: calculateDamage(input),
        typeEffectiveness: calculateTypeEffectiveness(input),
        factors: calculateDamageFactors(input),
        knockOut: calculateKnockOut(
            calculateKnockOutDamage(input),
            input.defender.realStats.h,
        ),
        premise: getDamagePremise(input),
    })
    const attackingMoves = (getLearnset("Aegislash-Shield-Forme") ?? []).filter(
        (moveId) => getMoves(moveId)?.category !== "status",
    )

    it("比べる攻撃技が、ギルガルドの覚える28件であること", () => {
        expect(attackingMoves).toHaveLength(AEGISLASH_ATTACKING_MOVE_COUNT)
    })

    describe.each<[NatureId, StatsValues]>([
        ["Hardy", AC],
        ["Modest", AC],
        ["Adamant", AC],
        ["Quiet", HC],
    ])("性格が %s のとき", (natureId, sp) => {
        it.each(
            attackingMoves,
        )("%s の計算結果が 2 つのフォルムで一致すること", (moveId) => {
            const [shield, blade] = FORMS.map((pokemonId) =>
                resultOf({
                    moveId,
                    // いびきは使用者がねむり状態でないと失敗する
                    attacker: {
                        ...aegislash(pokemonId, natureId, sp),
                        status: "sleep",
                    },
                    // ポルターガイストは相手が持ち物を持たないと失敗する
                    defender: { ...gardevoir(), itemId: "Leftovers" },
                }),
            )
            expect(shield).toStrictEqual(blade)
        })
    })

    it.each(
        FORMS,
    )("%s のシャドーボールは、とくこうの種族値140で計算すること", (pokemonId) => {
        expect(
            calculateDamage({
                moveId: "Shadow-Ball",
                attacker: aegislash(pokemonId, "Modest", HC),
                defender: gardevoir(),
            }),
        ).toStrictEqual([
            144, 146, 146, 150, 150, 152, 152, 156, 158, 158, 162, 162, 164,
            164, 168, 170,
        ])
    })

    it.each(
        FORMS,
    )("%s のシャドークローは、こうげきの種族値140で計算すること", (pokemonId) => {
        expect(
            calculateDamage({
                moveId: "Shadow-Claw",
                attacker: aegislash(pokemonId, "Adamant", HA),
                defender: cofagrigus(),
            }),
        ).toStrictEqual([
            102, 104, 104, 108, 108, 108, 110, 110, 114, 114, 114, 116, 116,
            120, 120, 122,
        ])
    })

    it("バトルスイッチでない特性のシールドフォルムは、とくこうの種族値50のまま計算すること", () => {
        expect(
            calculateDamage({
                moveId: "Shadow-Ball",
                attacker: aegislash(
                    "Aegislash-Shield-Forme",
                    "Modest",
                    HC,
                    "Levitate",
                ),
                defender: gardevoir(),
            }),
        ).toStrictEqual([
            78, 78, 78, 80, 80, 80, 84, 84, 84, 86, 86, 86, 90, 90, 90, 92,
        ])
    })

    it.each<[string, (typeof FORMS)[number], readonly number[]]>([
        [
            "シールドフォルムは、ぼうぎょの種族値140",
            "Aegislash-Shield-Forme",
            [
                144, 146, 146, 150, 150, 152, 152, 156, 158, 158, 162, 162, 164,
                164, 168, 170,
            ],
        ],
        [
            "ブレードフォルムは、ぼうぎょの種族値50",
            "Blade-Aegislash",
            [
                320, 326, 330, 332, 338, 342, 344, 348, 354, 356, 360, 362, 368,
                372, 374, 380,
            ],
        ],
    ])("防御側の%sで受けること", (_name, pokemonId, rolls) => {
        expect(
            calculateDamage({
                moveId: "Earthquake",
                attacker: pokemon({
                    pokemonId: "Garchomp",
                    sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
                    natureId: "Adamant",
                    abilityId: "Rough-Skin",
                }) as PokemonReal,
                defender: zeroSpBuild(pokemonId, "Stance-Change"),
            }),
        ).toStrictEqual(rolls)
    })

    it.each(
        FORMS,
    )("%s の特性が1発目のあとミイラに変わっても、2発目をブレードフォルムの実数値で計算すること", (pokemonId) => {
        // 1 発は 20〜24。シールドフォルムのこうげきでは 11〜13 になる
        const rolls = calculateDamage({
            moveId: "Dual-Wingbeat",
            attacker: aegislash(pokemonId, "Adamant", HA),
            defender: cofagrigus(),
        })
        expect({
            min: Math.min(...rolls),
            max: Math.max(...rolls),
        }).toStrictEqual({ min: 40, max: 48 })
    })

    it("シールドフォルムを参加者に書いたふくろだたきで、使用者として認められること", () => {
        const ctx = resolveCombatContext({
            moveId: "Beat-Up",
            attacker: aegislash("Aegislash-Shield-Forme", "Adamant", HA),
            defender: gardevoir(),
            attackerParty: ["Aegislash-Shield-Forme", "Garchomp"],
        })
        // 使用者はこうげきの種族値 50 から 10、ガブリアスは 130 から 18
        expect(resolveHitPowers(ctx, ctx.attackerParty.length)).toStrictEqual([
            10, 18,
        ])
    })
})

describe("calculateDamage: 確率で威力が2倍になるきまぐレーザー", () => {
    // とくこう 189 のカミツオロチから、HP 185・とくぼう 105 のガブリアスへ、タイプ一致で効果抜群
    const hydrapple = (options?: buildOptions) =>
        pokemon({
            pokemonId: "Hydrapple",
            sp: { h: 32, a: 0, b: 0, c: 32, d: 0, s: 0 },
            natureId: "Modest",
            abilityId: options?.abilityId ?? "Regenerator",
            ...(options?.itemId !== undefined && { itemId: options.itemId }),
        }) as PokemonReal
    const garchomp = () =>
        pokemon({
            pokemonId: "Garchomp",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Hardy",
            abilityId: "Rough-Skin",
        }) as PokemonReal
    const fickleBeam = (
        input: Partial<CalculateDamageInput> = {},
    ): CalculateDamageInput => ({
        moveId: "Fickle-Beam",
        attacker: hydrapple(),
        defender: garchomp(),
        ...input,
    })

    it.each<[string, Partial<CalculateDamageInput>]>([
        ["省略", {}],
        ["false", { isPowerDoubled: false }],
    ])("2倍の指定が%sなら威力80で計算すること", (_name, input) => {
        expect(calculateDamage(fickleBeam(input))).toStrictEqual([
            164, 164, 168, 170, 170, 174, 176, 176, 180, 182, 182, 186, 188,
            188, 192, 194,
        ])
    })

    it("2倍を指定すると威力160で計算すること", () => {
        expect(
            calculateDamage(fickleBeam({ isPowerDoubled: true })),
        ).toStrictEqual([
            324, 330, 332, 336, 338, 344, 348, 350, 356, 360, 362, 366, 372,
            374, 378, 384,
        ])
    })

    it("りゅうのキバの補正と2倍を掛けてから威力を丸めること", () => {
        // 補正は 4915 → 9830。威力は 80 × 9830 / 4096 = 191.99 → 192。
        // りゅうのキバだけの 198〜234 を 2 倍した値にはならない
        expect(
            calculateDamage(
                fickleBeam({
                    attacker: hydrapple({ itemId: "Dragon-Fang" }),
                    isPowerDoubled: true,
                }),
            ),
        ).toStrictEqual([
            390, 396, 398, 404, 410, 414, 420, 422, 428, 432, 438, 440, 446,
            450, 456, 462,
        ])
    })

    it("アナライズの補正と2倍を掛けてから威力を丸めること", () => {
        // 補正は 5325 → 10650。威力は 80 × 10650 / 4096 = 208.01 → 208
        expect(
            calculateDamage(
                fickleBeam({
                    attacker: hydrapple({ abilityId: "Analytic" }),
                    isAttackerMovingLast: true,
                    isPowerDoubled: true,
                }),
            ),
        ).toStrictEqual([
            422, 426, 432, 438, 440, 446, 452, 456, 462, 468, 470, 476, 482,
            486, 492, 498,
        ])
    })

    it("りゅうのキバ・てだすけ・ミストフィールドの補正を丸めながら掛けたあとに2倍にすること", () => {
        // 補正は 4915 → 7372.5 → 7373 → 3686.5 → 3687 → 7374。威力は 80 × 7374 / 4096 = 144.02 → 144
        expect(
            calculateDamage(
                fickleBeam({
                    attacker: hydrapple({ itemId: "Dragon-Fang" }),
                    isHelpingHand: true,
                    terrainId: "Misty-Terrain",
                    isPowerDoubled: true,
                }),
            ),
        ).toStrictEqual([
            294, 296, 300, 306, 308, 312, 314, 318, 320, 326, 330, 332, 336,
            338, 342, 348,
        ])
    })

    it.each<[string, Partial<CalculateDamageInput>]>([
        [
            "効果なしのフェアリータイプの相手",
            { defender: zeroSpBuild("Sylveon", "Cute-Charm") },
        ],
        ["まもるを使った相手", { defenderState: { protected: true } }],
    ])("2倍を指定しても%sには0になること", (_name, input) => {
        expect(
            calculateDamage(fickleBeam({ ...input, isPowerDoubled: true })),
        ).toStrictEqual(NO_DAMAGE_ROLLS)
    })

    it("確定数は2回目以降の使用も2倍で数えること", () => {
        const UMBREON_MAX_HP = 202
        const TWO_USES = 2
        const THREE_USES = 3
        // 乱数 16 個は 85〜102。2 回で 202 以上になるのは 100 と 102、102 と 100、102 と 102 の 3 通り
        const KNOCK_OUT_PAIRS = 3
        const umbreon = pokemon({
            pokemonId: "Umbreon",
            sp: { h: 32, a: 0, b: 0, c: 0, d: 32, s: 0 },
            natureId: "Calm",
            abilityId: "Synchronize",
        }) as PokemonReal

        const actual = calculateKnockOut(
            calculateKnockOutDamage(
                fickleBeam({ defender: umbreon, isPowerDoubled: true }),
            ),
            UMBREON_MAX_HP,
        )

        expect(actual).toMatchObject({
            guaranteedHits: THREE_USES,
            possibleHits: TWO_USES,
            possibleHitsProbability: KNOCK_OUT_PAIRS / ROLL_COUNT ** TWO_USES,
        })
    })
})

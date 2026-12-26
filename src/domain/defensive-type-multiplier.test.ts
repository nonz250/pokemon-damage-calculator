import { describe, expect, it } from "vitest"
import abilitiesJson from "@/data/abilities.json"
import pokemonsJson from "@/data/pokemons.json"
import typesJson from "@/data/types.json"
import {
    type AbilityId,
    getDefenderAttackModifier,
    getDefenderDamageModifier,
    getDefenderPowerModifier,
    getFieldPowerModifier,
} from "@/domain/ability"
import { resolveCombatContext } from "@/domain/combat-context"
import { calculateDamage } from "@/domain/damage"
import { calculateDefensiveTypeMultiplier } from "@/domain/defensive-type-multiplier"
import { LATER_HIT_INDEX } from "@/domain/foundation"
import type { MoveId } from "@/domain/move"
import {
    getPokemonAbilities,
    MINIMUM_STAT_POINT,
    type PokemonId,
    type PokemonReal,
    pokemon,
    type StatPoints,
} from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import { getTypeMatchup, NO_EFFECT, TYPELESS, type TypeId } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

const TYPE_IDS = Object.keys(typesJson) as TypeId[]
const ABILITY_IDS = Object.keys(abilitiesJson) as AbilityId[]
const POKEMON_IDS = Object.keys(pokemonsJson) as PokemonId[]
// どの攻撃のタイプにも弱点・等倍・半減の相手がそろう。ノーマルが弱点のタイプは無い
const DEFENDER_IDS: readonly PokemonId[] = [
    "Venusaur",
    "Tyranitar",
    "Alolan-Ninetales",
    "Metagross",
    "Araquanid",
    "Dragonite",
]
/** 満タンのときだけ働く効果を外すために最大 HP から引く量 */
const HP_BELOW_FULL = 1
const NEUTRAL = 1
/** 等倍で受けるタイプを特性が半減したときの倍率 */
const HALVED_NEUTRAL = 0.5
/** 2 倍で受けるタイプを特性が半減したときの倍率 */
const HALVED_WEAKNESS = 1

const NO_STAT_POINTS: StatPoints = {
    h: MINIMUM_STAT_POINT,
    a: MINIMUM_STAT_POINT,
    b: MINIMUM_STAT_POINT,
    c: MINIMUM_STAT_POINT,
    d: MINIMUM_STAT_POINT,
    s: MINIMUM_STAT_POINT,
}

const build = (pokemonId: PokemonId, abilityId: AbilityId): PokemonReal => {
    const real = pokemon({
        pokemonId,
        sp: NO_STAT_POINTS,
        natureId: "Hardy",
        abilityId,
    })
    if (real === undefined) throw new Error(`No ${pokemonId}`)
    return real
}

const multipliersOf = (pokemonId: PokemonId, abilityId?: AbilityId) =>
    Object.fromEntries(
        TYPE_IDS.map((typeId) => [
            typeId,
            calculateDefensiveTypeMultiplier(pokemonId, typeId, abilityId),
        ]),
    )

describe("calculateDefensiveTypeMultiplier", () => {
    it.each<[PokemonId, TypeId, AbilityId | undefined, number]>([
        ["Wash-Rotom", "Ground", "Levitate", 0],
        ["Wash-Rotom", "Ground", undefined, 2],
        ["Orthworm", "Ground", "Earth-Eater", 0],
        ["Orthworm", "Ground", undefined, 2],
        ["Toxicroak", "Water", "Dry-Skin", 0],
        ["Venusaur", "Water", "Dry-Skin", 0],
    ])("%s が受ける %s は、特性が %s なら無効にする効果を反映して %d 倍であること", (pokemonId, typeId, abilityId, expected) => {
        expect(
            calculateDefensiveTypeMultiplier(pokemonId, typeId, abilityId),
        ).toBe(expected)
    })

    it.each<[PokemonId, TypeId, AbilityId | undefined, number]>([
        ["Snorlax", "Fire", "Thick-Fat", 0.5],
        ["Snorlax", "Fire", undefined, 1],
        ["Snorlax", "Ice", "Thick-Fat", 0.5],
        ["Snorlax", "Ice", undefined, 1],
        ["Toxicroak", "Fire", "Dry-Skin", 1.25],
        ["Venusaur", "Fire", "Dry-Skin", 2.5],
        ["Camerupt", "Water", "Solid-Rock", 3],
        ["Mega-Floette", "Fairy", "Fairy-Aura", 5448 / 4096],
    ])("%s が受ける %s は、特性が %s なら増減の効果を反映して %d 倍であること", (pokemonId, typeId, abilityId, expected) => {
        expect(
            calculateDefensiveTypeMultiplier(pokemonId, typeId, abilityId),
        ).toBe(expected)
    })

    it.each<[PokemonId, TypeId, AbilityId]>([
        ["Snorlax", "Electric", "Volt-Absorb"],
        ["Snorlax", "Electric", "Motor-Drive"],
        ["Snorlax", "Electric", "Lightning-Rod"],
        ["Snorlax", "Water", "Water-Absorb"],
        ["Snorlax", "Water", "Storm-Drain"],
        ["Snorlax", "Fire", "Flash-Fire"],
        ["Snorlax", "Grass", "Sap-Sipper"],
        ["Snorlax", "Ground", "Eelevate"],
    ])("%s が等倍で受ける %s を、%s は無効にすること", (pokemonId, typeId, abilityId) => {
        expect(calculateDefensiveTypeMultiplier(pokemonId, typeId)).toBe(
            NEUTRAL,
        )
        expect(
            calculateDefensiveTypeMultiplier(pokemonId, typeId, abilityId),
        ).toBe(NO_EFFECT)
    })

    it.each<[PokemonId, TypeId, AbilityId, number]>([
        ["Snorlax", "Fire", "Heatproof", HALVED_NEUTRAL],
        ["Snorlax", "Fire", "Water-Bubble", HALVED_NEUTRAL],
        ["Metagross", "Ghost", "Purifying-Salt", HALVED_WEAKNESS],
    ])("%s が受ける %s を、%s は半減して %d 倍にすること", (pokemonId, typeId, abilityId, expected) => {
        expect(
            calculateDefensiveTypeMultiplier(pokemonId, typeId, abilityId),
        ).toBe(expected)
    })

    it("特性を省略すると、すべてのポケモンでタイプごとの相性の積になること", () => {
        const mismatches = POKEMON_IDS.flatMap((pokemonId) =>
            TYPE_IDS.map((typeId) => ({
                pokemonId,
                typeId,
                actual: calculateDefensiveTypeMultiplier(pokemonId, typeId),
                expected: (
                    pokemonsJson[pokemonId].types as readonly TypeId[]
                ).reduce(
                    (product, defenderTypeId) =>
                        product * getTypeMatchup(typeId, defenderTypeId),
                    NEUTRAL,
                ),
            })),
        ).filter(({ actual, expected }) => actual !== expected)

        expect(mismatches).toStrictEqual([])
    })

    it("フィルターは弱点のタイプだけを 0.75 倍にすること", () => {
        expect(multipliersOf("Mr-Mime", "Filter")).toStrictEqual({
            ...multipliersOf("Mr-Mime"),
            Poison: 1.5,
            Ghost: 1.5,
            Steel: 1.5,
        })
    })

    it("もふもふはほのおだけを 2 倍にし、接触技の半減を含めないこと", () => {
        expect(multipliersOf("Houndstone", "Fluffy")).toStrictEqual({
            ...multipliersOf("Houndstone"),
            Fire: 2,
        })
    })

    it.each<[PokemonId, AbilityId]>([
        ["Dragonite", "Multiscale"],
        ["Mr-Mime", "Soundproof"],
        ["Snorlax", "Bulletproof"],
        ["Snorlax", "Punk-Rock"],
        ["Snorlax", "Aura-Guard"],
        ["Snorlax", "Fur-Coat"],
    ])("%s の %s はタイプ以外の条件で決まるので、特性を省略したときと同じ倍率であること", (pokemonId, abilityId) => {
        expect(multipliersOf(pokemonId, abilityId)).toStrictEqual(
            multipliersOf(pokemonId),
        )
    })

    it("ひこうタイプはじめんを、特性を省略しても 0 倍で受けること", () => {
        expect(calculateDefensiveTypeMultiplier("Dragonite", "Ground")).toBe(0)
    })

    it.each([
        "Unknown",
        "constructor",
        "",
    ])("登録されていない ID「%s」は、どの引数に渡しても例外にすること", (id) => {
        expect(() =>
            calculateDefensiveTypeMultiplier(uncheckedId(id), "Fire"),
        ).toThrow(new Error(`Invalid pokemonId: ${id}`))
        expect(() =>
            calculateDefensiveTypeMultiplier("Snorlax", uncheckedId(id)),
        ).toThrow(new Error(`Invalid attackTypeId: ${id}`))
        expect(() =>
            calculateDefensiveTypeMultiplier(
                "Snorlax",
                "Fire",
                uncheckedId(id),
            ),
        ).toThrow(new Error(`Invalid abilityId: ${id}`))
    })

    it("複数の ID が登録されていないときは、ポケモン、タイプ、特性の順で先の ID を例外にすること", () => {
        const unknownId = "Unknown"
        expect(() =>
            calculateDefensiveTypeMultiplier(
                uncheckedId(unknownId),
                uncheckedId(unknownId),
                uncheckedId(unknownId),
            ),
        ).toThrow(new Error(`Invalid pokemonId: ${unknownId}`))
        expect(() =>
            calculateDefensiveTypeMultiplier(
                "Snorlax",
                uncheckedId(unknownId),
                uncheckedId(unknownId),
            ),
        ).toThrow(new Error(`Invalid attackTypeId: ${unknownId}`))
    })

    it("タイプなしは攻撃のタイプとして受け付けないこと", () => {
        expect(() =>
            calculateDefensiveTypeMultiplier("Snorlax", uncheckedId(TYPELESS)),
        ).toThrow(new Error(`Invalid attackTypeId: ${TYPELESS}`))
    })

    it.each<[TypeId, number]>([
        ["Fighting", 2],
        ["Ghost", 0],
        ["Water", 1],
    ])("てんきやのポワルンが受ける %s は、天候を見ないのでノーマルタイプの %d 倍であること", (typeId, expected) => {
        expect(
            calculateDefensiveTypeMultiplier("Castform", typeId, "Forecast"),
        ).toBe(expected)
    })
})

describe("calculateDefensiveTypeMultiplier とダメージ計算の一致", () => {
    // 優先度・固定ダメージ・条件で変わる威力を持たず、接触以外の旗も持たない技
    const PHYSICAL_MOVE_IDS: Readonly<Record<TypeId, MoveId>> = {
        Normal: "Mega-Kick",
        Fire: "Fire-Lash",
        Water: "Waterfall",
        Electric: "Zing-Zap",
        Grass: "Power-Whip",
        Ice: "Icicle-Crash",
        Fighting: "Close-Combat",
        Poison: "Poison-Jab",
        Ground: "High-Horsepower",
        Flying: "Drill-Peck",
        Psychic: "Zen-Headbutt",
        Bug: "Megahorn",
        Rock: "Rock-Tomb",
        Ghost: "Spirit-Shackle",
        Dragon: "Outrage",
        Dark: "Throat-Chop",
        Steel: "Iron-Head",
        Fairy: "Play-Rough",
    }
    // かくとうは条件に合う特殊技が無い
    const SPECIAL_MOVE_IDS: Readonly<
        Record<Exclude<TypeId, "Fighting">, MoveId>
    > = {
        Normal: "Tri-Attack",
        Fire: "Flamethrower",
        Water: "Hydro-Pump",
        Electric: "Thunderbolt",
        Grass: "Giga-Drain",
        Ice: "Ice-Beam",
        Poison: "Belch",
        Ground: "Earth-Power",
        Flying: "Hurricane",
        Psychic: "Psychic",
        Bug: "Struggle-Bug",
        Rock: "Power-Gem",
        Ghost: "Bitter-Malice",
        Dragon: "Draco-Meteor",
        Dark: "Night-Daze",
        Steel: "Flash-Cannon",
        Fairy: "Moonblast",
    }
    const ATTACKS = [PHYSICAL_MOVE_IDS, SPECIAL_MOVE_IDS].flatMap((moveIds) =>
        (Object.entries(moveIds) as [TypeId, MoveId][]).map(
            ([typeId, moveId]) => ({
                typeId,
                moveId,
                isPhysical: moveIds === PHYSICAL_MOVE_IDS,
            }),
        ),
    )
    /** ダメージを整数に丸める影響を小さくするための、こうげきととくこうの実数値 */
    const HUGE_ATTACK = 10_000_000
    /** ダメージ計算の途中の丸めで出る差として許す相対誤差 */
    const ROUNDING_TOLERANCE = 0.01

    // 接触技の半減を外すため、接触しなくなるえんかくを持たせる
    const longReach = build("Espathra", "Long-Reach")
    const attacker: PokemonReal = {
        ...longReach,
        realStats: {
            ...longReach.realStats,
            a: HUGE_ATTACK,
            c: HUGE_ATTACK,
        },
    }
    const maxDamageOf = (moveId: MoveId, defender: PokemonReal): number =>
        Math.max(
            ...calculateDamage({
                moveId,
                attacker,
                defender: {
                    ...defender,
                    currentHp: defender.realStats.h - HP_BELOW_FULL,
                },
            }),
        )
    const damageMultiplierOf = (
        moveId: MoveId,
        pokemonId: PokemonId,
        abilityId: AbilityId,
    ): number =>
        maxDamageOf(moveId, build(pokemonId, abilityId)) /
        // かそくはどの補正も持たない。タイプも無くすと、相性も特性も等倍のダメージになる
        maxDamageOf(moveId, { ...build(pokemonId, "Speed-Boost"), types: [] })
    const agrees = (actual: number, expected: number): boolean =>
        expected === 0
            ? actual === 0
            : Math.abs(actual / expected - 1) <= ROUNDING_TOLERANCE

    it.each(
        ABILITY_IDS,
    )("%s を持つ相手が受けるダメージの比と倍率が一致すること", (abilityId) => {
        const mismatches = DEFENDER_IDS.flatMap((pokemonId) =>
            ATTACKS.filter(
                // 物理技に対してぼうぎょが 2 倍になる効果は、攻撃のタイプでは決まらず倍率に含めない
                ({ isPhysical }) => !(abilityId === "Fur-Coat" && isPhysical),
            )
                .map(({ typeId, moveId }) => ({
                    pokemonId,
                    moveId,
                    multiplier: calculateDefensiveTypeMultiplier(
                        pokemonId,
                        typeId,
                        abilityId,
                    ),
                    damageMultiplier: damageMultiplierOf(
                        moveId,
                        pokemonId,
                        abilityId,
                    ),
                }))
                .filter(
                    ({ multiplier, damageMultiplier }) =>
                        !agrees(damageMultiplier, multiplier),
                ),
        )

        expect(mismatches).toStrictEqual([])
    })
})

describe("calculateDefensiveTypeMultiplier と戦闘状態から求めた倍率の一致", () => {
    const contextMultiplierOf = (
        pokemonId: PokemonId,
        typeId: TypeId,
        abilityId: AbilityId,
    ): number => {
        const target = build(pokemonId, abilityId)
        const resolved = resolveCombatContext({
            moveId: "Struggle",
            // かそくはどの補正も持たない
            attacker: build(pokemonId, "Speed-Boost"),
            defender: {
                ...target,
                currentHp: target.realStats.h - HP_BELOW_FULL,
            },
        })
        const { name, power } = resolved.baseMove
        const ctx = {
            ...resolved,
            // わるあがきの接触の旗が残ると、接触技の半減が倍率に入る
            move: { name, power, type: typeId, category: "special" as const },
        }
        const typeEffectiveness = getFinalTypeEffectiveness(ctx)
        return (
            typeEffectiveness *
            getDefenderPowerModifier(ctx.effectiveDefenderAbilityId, ctx, {
                power,
            }) *
            getFieldPowerModifier(ctx) *
            getDefenderAttackModifier(ctx.effectiveDefenderAbilityId, ctx) *
            getDefenderDamageModifier(
                ctx.effectiveDefenderAbilityId,
                ctx,
                typeEffectiveness,
                LATER_HIT_INDEX,
            )
        )
    }
    const mismatchesOf = (
        pokemonId: PokemonId,
        abilityIds: readonly AbilityId[],
    ) =>
        abilityIds
            .flatMap((abilityId) =>
                TYPE_IDS.map((typeId) => ({
                    pokemonId,
                    abilityId,
                    typeId,
                    actual: calculateDefensiveTypeMultiplier(
                        pokemonId,
                        typeId,
                        abilityId,
                    ),
                    expected: contextMultiplierOf(pokemonId, typeId, abilityId),
                })),
            )
            .filter(({ actual, expected }) => !Object.is(actual, expected))

    it("すべてのポケモンと持てる特性で一致すること", () => {
        const mismatches = POKEMON_IDS.flatMap((pokemonId) =>
            mismatchesOf(pokemonId, getPokemonAbilities(pokemonId) ?? []),
        )

        expect(mismatches).toStrictEqual([])
    })

    it.each(
        DEFENDER_IDS,
    )("%s では、持てない特性を含むすべての特性で一致すること", (pokemonId) => {
        expect(mismatchesOf(pokemonId, ABILITY_IDS)).toStrictEqual([])
    })
})

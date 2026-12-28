import { describe, expect, it } from "vitest"
import movesJson from "@/data/moves.json"
import type { AbilityId } from "@/domain/ability"
import { contextAfterHit } from "@/domain/after-hit"
import {
    type BattlePokemon,
    type CombatContext,
    resolveCombatContext,
} from "@/domain/combat-context"
import {
    type CalculateDamageInput,
    calculateDamageFactors,
    calculateKnockOutDamage,
    resolveCombatStats,
} from "@/domain/damage"
import type { ItemId } from "@/domain/item"
import {
    type CombatSide,
    type CombatStatKey,
    getMoves,
    type MoveId,
    type Moves,
} from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import type { DamageDistribution } from "@/domain/roll"

const NO_POWER_MODIFIER = 1
const FRAGILE_SUBSTITUTE_HP = 1
const SCALE_SHOT_HITS = 2

const zeroSpBuild = (pokemonId: PokemonId, abilityId: AbilityId) =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId,
    }) as PokemonReal

/** こうげき 145・とくこう 80 */
const megaKangaskhan = zeroSpBuild("Mega-Kangaskhan", "Parental-Bond")
/** HP 165・ぼうぎょ 105・とくぼう 110。あくしゅうはダメージに関わらない */
const ampharos = zeroSpBuild("Ampharos", "Stench")

type AttackInput = CombatContext &
    Pick<CalculateDamageInput, "hits" | "terrainId">

const attackOf = (
    moveId: MoveId,
    overrides: Partial<AttackInput> = {},
): AttackInput => ({
    moveId,
    attacker: megaKangaskhan,
    defender: ampharos,
    ...overrides,
})

interface DamageRange {
    readonly min: number
    readonly max: number
}

const rangeOf = ({ outcomes }: DamageDistribution): DamageRange => {
    const damages = outcomes.map(({ damage }) => damage)
    return { min: Math.min(...damages), max: Math.max(...damages) }
}

const hitRangesOf = (input: CalculateDamageInput) =>
    calculateKnockOutDamage(input).hits.map(rangeOf)

const hitRangesAfterSubstituteOf = (input: CalculateDamageInput) => {
    const { hits, usesBySubstituteHits } = calculateKnockOutDamage({
        ...input,
        defenderState: {
            substitute: true,
            substituteHp: FRAGILE_SUBSTITUTE_HP,
        },
    })
    // みがわりが受けても乱数が変わらない技には usesBySubstituteHits が付かない
    const [afterOneSubstituteHit = { hits }] = usesBySubstituteHits ?? []
    return afterOneSubstituteHit.hits.map(rangeOf)
}

const moveNameOf = (moveId: MoveId) => getMoves(moveId)?.name.ja

/** ダメージを計算式で検算するための、2 回目の攻撃の威力と、ランクや特性を反映した実数値 */
interface HitFactors {
    readonly power: number
    /** 省略時は威力の補正が無い */
    readonly powerModifier?: number
    readonly attack: number
    readonly defense: number
}

interface TwoHitDamage {
    readonly firstHit: DamageRange
    readonly secondHit: DamageRange
    /** 1 回目の攻撃をみがわりが受けたときの、2 回目の攻撃のダメージ */
    readonly secondHitAfterSubstitute: DamageRange
    readonly secondHitFactors: HitFactors
}

/** 技の効果が 2 回目の攻撃に反映されたかをダメージで見分けるための条件 */
const OVERRIDES_BY_MOVE: Readonly<
    Partial<Record<MoveId, Partial<AttackInput>>>
> = {
    "Knock-Off": { defender: { ...ampharos, itemId: "Leftovers" } },
    "Clear-Smog": { defender: { ...ampharos, ranks: { d: 2 } } },
    "Ice-Spinner": {
        defender: zeroSpBuild("Ampharos", "Grass-Pelt"),
        terrainId: "Grassy-Terrain",
    },
    "Scale-Shot": { hits: SCALE_SHOT_HITS },
}

// 期待値はダメージ計算式から求めた。相性は、ぶちかましが 2 倍、ゴールドラッシュが 0.5 倍、ほかは等倍である。
// 計算式をテストに書くと、実装と同じ誤りを書いても気付けないので、値で持つ
const DAMAGE_BY_MOVE: Readonly<Partial<Record<MoveId, TwoHitDamage>>> = {
    "Grav-Apple": {
        firstHit: { min: 47, max: 56 },
        secondHit: { min: 17, max: 21 },
        secondHitAfterSubstitute: { min: 11, max: 14 },
        secondHitFactors: { power: 90, attack: 145, defense: 70 },
    },
    "Fire-Lash": {
        firstHit: { min: 47, max: 56 },
        secondHit: { min: 17, max: 21 },
        secondHitAfterSubstitute: { min: 11, max: 14 },
        secondHitFactors: { power: 90, attack: 145, defense: 70 },
    },
    "Acid-Spray": {
        firstHit: { min: 11, max: 14 },
        secondHit: { min: 5, max: 7 },
        secondHitAfterSubstitute: { min: 2, max: 3 },
        secondHitFactors: { power: 40, attack: 80, defense: 55 },
    },
    "Lumina-Crash": {
        firstHit: { min: 22, max: 27 },
        secondHit: { min: 11, max: 13 },
        secondHitAfterSubstitute: { min: 5, max: 7 },
        secondHitFactors: { power: 80, attack: 80, defense: 55 },
    },
    "Apple-Acid": {
        firstHit: { min: 25, max: 30 },
        secondHit: { min: 9, max: 11 },
        secondHitAfterSubstitute: { min: 5, max: 7 },
        secondHitFactors: { power: 90, attack: 80, defense: 73 },
    },
    "Bitter-Malice": {
        firstHit: { min: 22, max: 26 },
        secondHit: { min: 5, max: 6 },
        secondHitAfterSubstitute: { min: 5, max: 6 },
        secondHitFactors: { power: 75, attack: 80, defense: 110 },
    },
    Lunge: {
        firstHit: { min: 42, max: 50 },
        secondHit: { min: 10, max: 12 },
        secondHitAfterSubstitute: { min: 10, max: 12 },
        secondHitFactors: { power: 80, attack: 145, defense: 105 },
    },
    "Trop-Kick": {
        firstHit: { min: 45, max: 53 },
        secondHit: { min: 11, max: 13 },
        secondHitAfterSubstitute: { min: 11, max: 13 },
        secondHitFactors: { power: 85, attack: 145, defense: 105 },
    },
    "Chilling-Water": {
        firstHit: { min: 15, max: 18 },
        secondHit: { min: 3, max: 4 },
        secondHitAfterSubstitute: { min: 3, max: 4 },
        secondHitFactors: { power: 50, attack: 80, defense: 110 },
    },
    "Breaking-Swipe": {
        firstHit: { min: 32, max: 38 },
        secondHit: { min: 7, max: 9 },
        secondHitAfterSubstitute: { min: 7, max: 9 },
        secondHitFactors: { power: 60, attack: 145, defense: 105 },
    },
    "Spirit-Break": {
        firstHit: { min: 39, max: 47 },
        secondHit: { min: 10, max: 12 },
        secondHitAfterSubstitute: { min: 10, max: 12 },
        secondHitFactors: { power: 75, attack: 145, defense: 105 },
    },
    "Skitter-Smack": {
        firstHit: { min: 37, max: 44 },
        secondHit: { min: 9, max: 11 },
        secondHitAfterSubstitute: { min: 9, max: 11 },
        secondHitFactors: { power: 70, attack: 145, defense: 105 },
    },
    Snarl: {
        firstHit: { min: 16, max: 19 },
        secondHit: { min: 4, max: 5 },
        secondHitAfterSubstitute: { min: 4, max: 5 },
        secondHitFactors: { power: 55, attack: 80, defense: 110 },
    },
    "Mystical-Fire": {
        firstHit: { min: 22, max: 26 },
        secondHit: { min: 5, max: 6 },
        secondHitAfterSubstitute: { min: 5, max: 6 },
        secondHitFactors: { power: 75, attack: 80, defense: 110 },
    },
    "Struggle-Bug": {
        firstHit: { min: 15, max: 18 },
        secondHit: { min: 3, max: 4 },
        secondHitAfterSubstitute: { min: 3, max: 4 },
        secondHitFactors: { power: 50, attack: 80, defense: 110 },
    },
    "Torch-Song": {
        firstHit: { min: 22, max: 27 },
        secondHit: { min: 8, max: 10 },
        secondHitAfterSubstitute: { min: 8, max: 10 },
        secondHitFactors: { power: 80, attack: 120, defense: 110 },
    },
    "Psyshield-Bash": {
        firstHit: { min: 47, max: 56 },
        secondHit: { min: 11, max: 14 },
        secondHitAfterSubstitute: { min: 11, max: 14 },
        secondHitFactors: { power: 90, attack: 145, defense: 105 },
    },
    "Draco-Meteor": {
        firstHit: { min: 36, max: 43 },
        secondHit: { min: 4, max: 5 },
        secondHitAfterSubstitute: { min: 4, max: 5 },
        secondHitFactors: { power: 130, attack: 40, defense: 110 },
    },
    Overheat: {
        firstHit: { min: 36, max: 43 },
        secondHit: { min: 4, max: 5 },
        secondHitAfterSubstitute: { min: 4, max: 5 },
        secondHitFactors: { power: 130, attack: 40, defense: 110 },
    },
    "Leaf-Storm": {
        firstHit: { min: 36, max: 43 },
        secondHit: { min: 4, max: 5 },
        secondHitAfterSubstitute: { min: 4, max: 5 },
        secondHitFactors: { power: 130, attack: 40, defense: 110 },
    },
    "Make-It-Rain": {
        firstHit: { min: 17, max: 20 },
        secondHit: { min: 2, max: 2 },
        secondHitAfterSubstitute: { min: 2, max: 2 },
        secondHitFactors: { power: 120, attack: 40, defense: 110 },
    },
    Superpower: {
        firstHit: { min: 62, max: 74 },
        secondHit: { min: 10, max: 12 },
        secondHitAfterSubstitute: { min: 10, max: 12 },
        secondHitFactors: { power: 120, attack: 96, defense: 105 },
    },
    "Close-Combat": {
        firstHit: { min: 62, max: 74 },
        secondHit: { min: 15, max: 18 },
        secondHitAfterSubstitute: { min: 15, max: 18 },
        secondHitFactors: { power: 120, attack: 145, defense: 105 },
    },
    "Armor-Cannon": {
        firstHit: { min: 34, max: 40 },
        secondHit: { min: 8, max: 10 },
        secondHitAfterSubstitute: { min: 8, max: 10 },
        secondHitFactors: { power: 120, attack: 80, defense: 110 },
    },
    "Headlong-Rush": {
        firstHit: { min: 124, max: 148 },
        secondHit: { min: 30, max: 36 },
        secondHitAfterSubstitute: { min: 30, max: 36 },
        secondHitFactors: { power: 120, attack: 145, defense: 105 },
    },
    "Clanging-Scales": {
        firstHit: { min: 31, max: 37 },
        secondHit: { min: 7, max: 9 },
        secondHitAfterSubstitute: { min: 7, max: 9 },
        secondHitFactors: { power: 110, attack: 80, defense: 110 },
    },
    "Scale-Shot": {
        firstHit: { min: 14, max: 17 },
        secondHit: { min: 14, max: 17 },
        secondHitAfterSubstitute: { min: 14, max: 17 },
        secondHitFactors: { power: 25, attack: 145, defense: 105 },
    },
    "Clear-Smog": {
        firstHit: { min: 8, max: 10 },
        secondHit: { min: 3, max: 4 },
        secondHitAfterSubstitute: { min: 1, max: 2 },
        secondHitFactors: { power: 50, attack: 80, defense: 110 },
    },
    "Ice-Spinner": {
        firstHit: { min: 28, max: 34 },
        secondHit: { min: 10, max: 12 },
        secondHitAfterSubstitute: { min: 10, max: 12 },
        secondHitFactors: { power: 80, attack: 145, defense: 105 },
    },
    "Knock-Off": {
        firstHit: { min: 51, max: 60 },
        secondHit: { min: 12, max: 15 },
        secondHitAfterSubstitute: { min: 12, max: 15 },
        secondHitFactors: {
            power: 65,
            powerModifier: 1.5,
            attack: 145,
            defense: 105,
        },
    },
    Assurance: {
        firstHit: { min: 32, max: 38 },
        secondHit: { min: 15, max: 18 },
        secondHitAfterSubstitute: { min: 7, max: 9 },
        secondHitFactors: { power: 120, attack: 145, defense: 105 },
    },
}

interface RankLimitCase {
    readonly moveId: MoveId
    readonly side: CombatSide
    readonly key: CombatStatKey
    readonly rankBefore: number
    readonly rankAfter: number
    readonly firstHit: DamageRange
    readonly secondHit: DamageRange
}

const RANK_LIMIT_CASES: readonly RankLimitCase[] = [
    {
        moveId: "Grav-Apple",
        side: "defender",
        key: "b",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 188, max: 222 },
        secondHit: { min: 46, max: 55 },
    },
    {
        moveId: "Fire-Lash",
        side: "defender",
        key: "b",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 188, max: 222 },
        secondHit: { min: 46, max: 55 },
    },
    {
        moveId: "Acid-Spray",
        side: "defender",
        key: "d",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 45, max: 54 },
        secondHit: { min: 11, max: 13 },
    },
    {
        moveId: "Acid-Spray",
        side: "defender",
        key: "d",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 39, max: 47 },
        secondHit: { min: 11, max: 13 },
    },
    {
        moveId: "Lumina-Crash",
        side: "defender",
        key: "d",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 90, max: 106 },
        secondHit: { min: 22, max: 26 },
    },
    {
        moveId: "Lumina-Crash",
        side: "defender",
        key: "d",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 78, max: 92 },
        secondHit: { min: 22, max: 26 },
    },
    {
        moveId: "Apple-Acid",
        side: "defender",
        key: "d",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 101, max: 119 },
        secondHit: { min: 25, max: 30 },
    },
    {
        moveId: "Draco-Meteor",
        side: "attacker",
        key: "c",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 10, max: 12 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Draco-Meteor",
        side: "attacker",
        key: "c",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 11, max: 13 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Overheat",
        side: "attacker",
        key: "c",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 10, max: 12 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Overheat",
        side: "attacker",
        key: "c",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 11, max: 13 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Leaf-Storm",
        side: "attacker",
        key: "c",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 10, max: 12 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Leaf-Storm",
        side: "attacker",
        key: "c",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 11, max: 13 },
        secondHit: { min: 2, max: 3 },
    },
    {
        moveId: "Make-It-Rain",
        side: "attacker",
        key: "c",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 4, max: 5 },
        secondHit: { min: 1, max: 1 },
    },
    {
        moveId: "Make-It-Rain",
        side: "attacker",
        key: "c",
        rankBefore: -5,
        rankAfter: -6,
        firstHit: { min: 5, max: 6 },
        secondHit: { min: 1, max: 1 },
    },
    {
        moveId: "Superpower",
        side: "attacker",
        key: "a",
        rankBefore: -6,
        rankAfter: -6,
        firstHit: { min: 17, max: 20 },
        secondHit: { min: 4, max: 5 },
    },
    {
        moveId: "Torch-Song",
        side: "attacker",
        key: "c",
        rankBefore: 6,
        rankAfter: 6,
        firstHit: { min: 88, max: 104 },
        secondHit: { min: 22, max: 26 },
    },
    {
        moveId: "Clear-Smog",
        side: "defender",
        key: "d",
        rankBefore: 6,
        rankAfter: 0,
        firstHit: { min: 5, max: 6 },
        secondHit: { min: 3, max: 4 },
    },
    {
        moveId: "Clear-Smog",
        side: "defender",
        key: "d",
        rankBefore: -6,
        rankAfter: 0,
        firstHit: { min: 56, max: 67 },
        secondHit: { min: 3, max: 4 },
    },
]

const withRank = (
    build: BattlePokemon,
    key: CombatStatKey,
    rank: number,
): BattlePokemon => ({ ...build, ranks: { [key]: rank } })

describe("おやこあいと連続技の2回目の攻撃に反映する技の効果", () => {
    it("能力ランクを変える技、状態を無くす技、相手がダメージを受けたあとに威力が上がる技が、すべて表にあること", () => {
        const moveIds = Object.entries(movesJson as unknown as Moves)
            .filter(
                ([, { changedRanks, removesOnHit, conditionalPower }]) =>
                    changedRanks !== undefined ||
                    removesOnHit !== undefined ||
                    conditionalPower?.condition ===
                        "defender-damaged-this-turn",
            )
            .map(([moveId]) => moveId)
        expect(Object.keys(DAMAGE_BY_MOVE).toSorted()).toStrictEqual(
            moveIds.toSorted(),
        )
    })

    describe.each(
        (Object.entries(DAMAGE_BY_MOVE) as [MoveId, TwoHitDamage][]).map(
            ([moveId, expected]) => ({
                name: moveNameOf(moveId),
                input: attackOf(moveId, OVERRIDES_BY_MOVE[moveId]),
                expected,
            }),
        ),
    )("$name", ({ input, expected }) => {
        it("1回目の攻撃を本体が受けると、2回目の攻撃が表のダメージになること", () => {
            expect(hitRangesOf(input)).toStrictEqual([
                expected.firstHit,
                expected.secondHit,
            ])
        })

        it("1回目の攻撃をみがわりが受けると、2回目の攻撃が表のダメージになること", () => {
            const [, secondHit] = hitRangesAfterSubstituteOf(input)
            expect(secondHit).toStrictEqual(expected.secondHitAfterSubstitute)
        })

        it("2回目の攻撃の威力と、攻撃と防御の実数値が表のとおりであること", () => {
            const { powerModifier = NO_POWER_MODIFIER, ...factors } =
                expected.secondHitFactors
            const [, secondHit] =
                calculateDamageFactors(input)?.formula?.hits ?? []
            const afterFirstHit = contextAfterHit(
                resolveCombatContext(input),
                true,
            )
            expect({
                ...secondHit,
                ...resolveCombatStats(afterFirstHit, { isCriticalHit: false }),
            }).toStrictEqual({ ...factors, powerModifier })
        })
    })

    it.each(
        RANK_LIMIT_CASES.map((limitCase) => ({
            ...limitCase,
            name: moveNameOf(limitCase.moveId),
        })),
    )("$nameは、$sideの$keyのランクが$rankBeforeなら、2回目の攻撃を$rankAfterで計算すること", ({
        moveId,
        side,
        key,
        rankBefore,
        rankAfter,
        firstHit,
        secondHit,
    }) => {
        const input = attackOf(
            moveId,
            side === "attacker"
                ? { attacker: withRank(megaKangaskhan, key, rankBefore) }
                : { defender: withRank(ampharos, key, rankBefore) },
        )
        const afterFirstHit = contextAfterHit(resolveCombatContext(input), true)
        expect(afterFirstHit[side].ranks[key]).toBe(rankAfter)
        expect(hitRangesOf(input)).toStrictEqual([firstHit, secondHit])
    })

    it.each<{
        name: string
        itemId: ItemId | undefined
        firstHit: DamageRange
        secondHit: DamageRange
    }>([
        {
            name: "たべのこしを持つ相手には、2回とも1.5倍を掛ける",
            itemId: "Leftovers",
            firstHit: { min: 51, max: 60 },
            secondHit: { min: 12, max: 15 },
        },
        {
            name: "1回目の攻撃でふうせんが割れる相手には、2回目の攻撃に1.5倍を掛けない",
            itemId: "Air-Balloon",
            firstHit: { min: 51, max: 60 },
            secondHit: { min: 8, max: 10 },
        },
        {
            name: "持ち物の無い相手には、2回とも1.5倍を掛けない",
            itemId: undefined,
            firstHit: { min: 34, max: 41 },
            secondHit: { min: 8, max: 10 },
        },
    ])("はたきおとすは、$nameこと", ({ itemId, firstHit, secondHit }) => {
        const input = attackOf("Knock-Off", {
            defender: {
                ...ampharos,
                ...(itemId !== undefined && { itemId }),
            },
        })
        expect(hitRangesOf(input)).toStrictEqual([firstHit, secondHit])
    })
})

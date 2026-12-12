import { getCatalog } from "@/domain/catalog"
import { calculateDamage, calculateKnockOutDamage } from "@/domain/damage"
import { megaPokemon } from "@/domain/mega"
import { getMoves } from "@/domain/move"
import {
    type Build,
    type PokemonReal,
    pokemon,
    type StatsValues,
} from "@/domain/pokemon"
import { calculateKnockOut } from "@/domain/roll"
import type { Combination } from "./combination"
import { hasEndOfTurnEffect } from "./end-of-turn"
import {
    includesResidual,
    type KnockOutSummary,
    parseKoChance,
    summarizeKnockOut,
} from "./knock-out"
import type { McpClient } from "./mcp-client"
import type { SideResult } from "./outcome"

export interface PdcSide {
    readonly attacker: PokemonReal
    readonly defender: PokemonReal
    readonly result: SideResult
}

export const ROLL_COUNT = 16

const NO_DAMAGE = 0

/** ai-rotom が固定ダメージで返す乱数の数。 */
const FIXED_DAMAGE_ROLL_COUNT = 1

const japaneseNames = (kind: Parameters<typeof getCatalog>[0]) =>
    new Map(getCatalog(kind).map(({ id, name }) => [id, name.ja]))
const pokemonNames = japaneseNames("pokemon")
const moveNames = japaneseNames("move")
const abilityNames = japaneseNames("ability")
const itemNames = japaneseNames("item")
const natureNames = japaneseNames("nature")

const nameOf = (names: ReadonlyMap<string, string>, id: string): string => {
    const name = names.get(id)
    if (name === undefined) throw new Error(`Invalid id: ${id}`)
    return name
}

/**
 * ja: 実数値を H-A-B-C-D-S の形にします。
 * en: Formats real stats as H-A-B-C-D-S.
 */
export const formatStats = ({ h, a, b, c, d, s }: StatsValues): string =>
    [h, a, b, c, d, s].join("-")

const realOf = (build: Build): PokemonReal => {
    const real = megaPokemon(build) ?? pokemon(build)
    if (real === undefined) throw new Error(`Invalid build: ${build.pokemonId}`)
    return real
}

/**
 * ja: 組み合わせを pdc で計算します。
 * en: Calculates the combination with pdc.
 */
export const calculatePdcSide = (combination: Combination): PdcSide => {
    const attacker = realOf(combination.attacker)
    const defender = realOf(combination.defender)
    const input = { moveId: combination.moveId, attacker, defender }
    const rolls = calculateDamage(input)
    const knockOut: KnockOutSummary = rolls.every(
        (damage) => damage === NO_DAMAGE,
    )
        ? { kind: "none" }
        : summarizeKnockOut(
              calculateKnockOut(
                  calculateKnockOutDamage(input),
                  defender.realStats.h,
              ),
          )
    return {
        attacker,
        defender,
        result: {
            rolls,
            knockOut,
            attackerStats: formatStats(attacker.realStats),
            defenderStats: formatStats(defender.realStats),
        },
    }
}

/**
 * ja: ai-rotom に渡すポケモンの入力を、pdc の日本語名で作ります。ポケモン・特性はメガシンカ後のものを渡します。
 * en: Builds ai-rotom's Pokémon input with pdc's Japanese names, using the form and ability after Mega Evolution.
 */
export const toAiRotomPokemon = (build: Build, real: PokemonReal) => ({
    name: nameOf(pokemonNames, real.pokemonId),
    nature: nameOf(natureNames, build.natureId),
    evs: {
        hp: build.sp.h,
        atk: build.sp.a,
        def: build.sp.b,
        spa: build.sp.c,
        spd: build.sp.d,
        spe: build.sp.s,
    },
    ability: nameOf(abilityNames, real.abilityId),
    ...(build.itemId !== undefined && {
        item: nameOf(itemNames, build.itemId),
    }),
})

/**
 * ja: ai-rotom の乱数を 1 回の使用の 16 個にそろえます。固定ダメージは 1 個で返るので 16 個に広げ、連続技は発ごとの 16 個が並ぶので同じ位置どうしを足します。
 * en: Normalizes ai-rotom's damage to 16 rolls of one use.
 */
export const normalizeRolls = (damage: readonly number[]): number[] => {
    if (damage.length === FIXED_DAMAGE_ROLL_COUNT)
        return Array.from({ length: ROLL_COUNT }, () => damage[0] as number)
    if (damage.length === 0 || damage.length % ROLL_COUNT !== 0)
        throw new Error(`Invalid damage length: ${damage.length}`)
    return Array.from({ length: ROLL_COUNT }, (_, index) => {
        let total = 0
        for (let hit = index; hit < damage.length; hit += ROLL_COUNT)
            total += damage[hit] as number
        return total
    })
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null

const isNumberArray = (value: unknown): value is number[] =>
    Array.isArray(value) && value.every((item) => typeof item === "number")

const callJson = async (
    client: McpClient,
    tool: string,
    args: Readonly<Record<string, unknown>>,
): Promise<Record<string, unknown>> => {
    const { isError, text } = await client.callTool(tool, args)
    if (isError) throw new Error(`ai-rotom ${tool}: ${text}`)
    const json: unknown = JSON.parse(text)
    if (!isRecord(json)) throw new Error(`ai-rotom ${tool}: ${text}`)
    return json
}

const statsOf = async (
    client: McpClient,
    request: ReturnType<typeof toAiRotomPokemon>,
): Promise<string> => {
    const json = await callJson(client, "calculate_stats", {
        name: request.name,
        nature: request.nature,
        evs: request.evs,
    })
    const stats = json.actualStats
    const values = isRecord(stats)
        ? [stats.hp, stats.atk, stats.def, stats.spa, stats.spd, stats.spe]
        : undefined
    if (!isNumberArray(values))
        throw new Error(`ai-rotom calculate_stats: ${JSON.stringify(json)}`)
    return values.join("-")
}

/**
 * ja: 組み合わせを ai-rotom で計算します。ai-rotom が誤りを返したときや、知らない形で返したときは例外にします。
 * en: Calculates the combination with ai-rotom. Throws when ai-rotom returns an error or an unknown shape.
 */
export const calculateAiRotomSide = async (
    client: McpClient,
    combination: Combination,
    pdc: PdcSide,
): Promise<SideResult> => {
    const attacker = toAiRotomPokemon(combination.attacker, pdc.attacker)
    const defender = toAiRotomPokemon(combination.defender, pdc.defender)
    const damage = await callJson(client, "calculate_damage_single", {
        attacker,
        defender,
        moveName: nameOf(moveNames, combination.moveId),
    })
    if (!isNumberArray(damage.damage) || typeof damage.koChance !== "string")
        throw new Error(
            `ai-rotom calculate_damage_single: ${JSON.stringify(damage)}`,
        )
    const knockOut = parseKoChance(damage.koChance)
    if (knockOut === undefined)
        throw new Error(`Invalid koChance: ${damage.koChance}`)
    const move = getMoves(combination.moveId)
    if (move === undefined)
        throw new Error(`Invalid moveId: ${combination.moveId}`)
    const endOfTurn = hasEndOfTurnEffect({
        attackerAbilityId: pdc.attacker.abilityId,
        defenderAbilityId: pdc.defender.abilityId,
        defenderItemId: combination.defender.itemId,
        moveId: combination.moveId,
        move,
    })
    return {
        rolls: normalizeRolls(damage.damage),
        knockOut,
        knockOutIncludesResidual: includesResidual(
            damage.koChance,
            knockOut,
            endOfTurn,
        ),
        attackerStats: await statsOf(client, attacker),
        defenderStats: await statsOf(client, defender),
    }
}

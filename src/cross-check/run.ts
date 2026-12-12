import { getMoves } from "@/domain/move"
import { type Combination, generateCombinations } from "./combination"
import { type Coverage, resolveCoverage } from "./coverage"
import type { McpClient } from "./mcp-client"
import {
    type CombinationOutcome,
    classifyOutcome,
    compareResults,
    findDataCauses,
} from "./outcome"
import { createRandom } from "./random"
import { calculateAiRotomSide, calculatePdcSide } from "./sides"

/** どちらかの計算が例外になった組み合わせ。ai-rotom の例外には pdc の乱数を添える */
export type ErrorOutcome =
    | { readonly kind: "error"; readonly side: "pdc"; readonly message: string }
    | {
          readonly kind: "error"
          readonly side: "aiRotom"
          readonly message: string
          readonly pdcRolls: readonly number[]
      }

export interface CombinationRecord {
    readonly combination: Combination
    readonly outcome: CombinationOutcome | ErrorOutcome
}

export interface CrossCheckResult {
    readonly coverage: Coverage
    readonly records: readonly CombinationRecord[]
}

export interface CrossCheckOptions {
    readonly seed: number
    readonly count: number
}

const messageOf = (error: unknown): string =>
    error instanceof Error ? error.message : String(error)

const checkCombination = async (
    client: McpClient,
    combination: Combination,
    coverage: Coverage,
): Promise<CombinationOutcome | ErrorOutcome> => {
    const move = getMoves(combination.moveId)
    if (move === undefined)
        throw new Error(`Invalid moveId: ${combination.moveId}`)
    let pdc: ReturnType<typeof calculatePdcSide>
    try {
        pdc = calculatePdcSide(combination)
    } catch (error) {
        return { kind: "error", side: "pdc", message: messageOf(error) }
    }
    let aiRotom: Awaited<ReturnType<typeof calculateAiRotomSide>>
    try {
        aiRotom = await calculateAiRotomSide(client, combination, pdc, move)
    } catch (error) {
        return {
            kind: "error",
            side: "aiRotom",
            message: messageOf(error),
            pdcRolls: pdc.result.rolls,
        }
    }
    const causes = findDataCauses(
        {
            attackerFormId: pdc.attacker.pokemonId,
            defenderFormId: pdc.defender.pokemonId,
            attackerAbilityId: pdc.attacker.abilityId,
            defenderAbilityId: pdc.defender.abilityId,
            attackerItemId: combination.attacker.itemId,
            defenderItemId: combination.defender.itemId,
            moveId: combination.moveId,
            move,
        },
        coverage.entityDifferences,
    )
    return classifyOutcome(compareResults(pdc.result, aiRotom), causes)
}

/**
 * ja: ai-rotom と pdc を突き合わせます。共通の範囲を引き、seed で決まる組み合わせを count 件計算して比べます。
 * en: Cross-checks pdc against ai-rotom with count combinations chosen by the seed.
 */
export const runCrossCheck = async (
    client: McpClient,
    { seed, count }: CrossCheckOptions,
): Promise<CrossCheckResult> => {
    const coverage = await resolveCoverage(client)
    const combinations = generateCombinations(
        coverage.common,
        createRandom(seed),
        count,
    )
    const records: CombinationRecord[] = []
    for (const combination of combinations)
        records.push({
            combination,
            outcome: await checkCombination(client, combination, coverage),
        })
    return { coverage, records }
}

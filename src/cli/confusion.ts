import { Command } from "commander"
import {
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    statPointsDescription,
} from "@/cli/build"
import { parseBattlePokemon } from "@/cli/damage-input"
import { formatDamage, toKnockOutJson } from "@/cli/format"
import type { Language } from "@/cli/language"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    withUsageErrors,
} from "@/cli/result"
import {
    calculateConfusionSelfDamage,
    calculateDamageSummary,
    calculateKnockOut,
} from "@/index"

export interface ConfusionOptions {
    nature: string
    sp: string
    ability?: string
    item?: string
    ranks?: string
    currentHp?: string
    json?: boolean
}

/**
 * ja: confusion の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs confusion. Never throws; returns the output and the exit code.
 */
export const runConfusion = (
    pokemonId: string,
    options: ConfusionOptions,
    language: Language,
): CommandResult => {
    try {
        const target = parseBattlePokemon(
            {
                pokemonId,
                natureId: options.nature,
                sp: options.sp,
                abilityId: options.ability,
                itemId: options.item,
            },
            {
                status: undefined,
                ranks: options.ranks,
                currentHp: options.currentHp,
                gender: undefined,
                consumedItem: undefined,
                ingrained: undefined,
                magnetRisen: undefined,
                slowStartEnded: undefined,
            },
        )
        const rolls = calculateConfusionSelfDamage(target)
        const maxHp = target.realStats.h
        // 割合は最大 HP に対して、確定数は残っている HP に対して出す
        const remainingHp = target.currentHp ?? maxHp
        const summary = calculateDamageSummary(rolls, maxHp)
        const knockOut = calculateKnockOut(rolls, remainingHp)
        return {
            stdout:
                options.json === true
                    ? JSON.stringify({
                          rolls,
                          summary,
                          knockOut: toKnockOutJson(knockOut),
                      })
                    : formatDamage(rolls, summary, knockOut, language),
            stderr: "",
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true, language)
    }
}

export const createConfusionCommand = (language: Language): Command =>
    withUsageErrors(
        new Command("confusion")
            .description(
                "Calculate the damage a confused Pokemon deals to itself.",
            )
            .argument("<pokemonId>", "Pokemon ID.")
            .option("--nature <natureId>", "Nature ID.", DEFAULT_NATURE_ID)
            .option(
                "--sp <sp>",
                statPointsDescription("Stat points"),
                DEFAULT_STAT_POINTS,
            )
            .option(
                "--ability <abilityId>",
                "Ability ID. Leaving it out uses the Pokemon's first ability, and none calculates without an ability.",
            )
            .option(
                "--item <itemId>",
                "Item ID. Only a Mega Stone changes the damage.",
            )
            .option("--ranks <a,b,c,d,s>", "Stat ranks.")
            .option("--current-hp <n>", "Current HP.")
            .option("--json", "Print the result and the errors as JSON.")
            .action((pokemonId: string, options: ConfusionOptions) => {
                const result = runConfusion(pokemonId, options, language)
                if (result.stdout !== "") console.log(result.stdout)
                if (result.stderr !== "") console.error(result.stderr)
                process.exitCode = result.exitCode
            }),
        language,
    )

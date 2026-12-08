import { Command } from "commander"
import {
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    statPointsDescription,
} from "@/cli/build"
import { parseBattlePokemon } from "@/cli/damage-input"
import { formatDamage, toKnockOutJson } from "@/cli/format"
import { withHelp } from "@/cli/help"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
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

export const createConfusionCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    return withHelp(
        withUsageErrors(
            new Command("confusion")
                .description(help.commands.confusion)
                .argument("<pokemonId>", help.arguments.pokemonId)
                .option(
                    "--nature <natureId>",
                    help.pokemon.nature,
                    DEFAULT_NATURE_ID,
                )
                .option(
                    "--sp <sp>",
                    statPointsDescription("pokemon", language),
                    DEFAULT_STAT_POINTS,
                )
                .option("--ability <abilityId>", help.pokemon.ability)
                .option("--item <itemId>", help.pokemon.item)
                .option("--ranks <a,b,c,d,s>", help.pokemon.ranks)
                .option("--current-hp <n>", help.pokemon.currentHp)
                .option("--json", help.json)
                .action((pokemonId: string, options: ConfusionOptions) => {
                    const result = runConfusion(pokemonId, options, language)
                    if (result.stdout !== "") console.log(result.stdout)
                    if (result.stderr !== "") console.error(result.stderr)
                    process.exitCode = result.exitCode
                }),
            language,
        ),
        language,
    )
}

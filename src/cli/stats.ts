import { Command } from "commander"
import {
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    parseBuild,
    statPointsDescription,
} from "@/cli/build"
import { formatRealStats } from "@/cli/format"
import { withHelp } from "@/cli/help"
import { unknownIdError } from "@/cli/id"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    withUsageErrors,
} from "@/cli/result"
import { pokemon } from "@/index"

export interface StatsOptions {
    nature: string
    sp: string
    ability?: string
    json?: boolean
}

/**
 * ja: stats の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs stats. Never throws; returns the output and the exit code.
 */
export const runStats = (
    pokemonId: string,
    options: StatsOptions,
    language: Language,
): CommandResult => {
    try {
        const build = parseBuild({
            pokemonId,
            natureId: options.nature,
            sp: options.sp,
            abilityId: options.ability,
            itemId: undefined,
        })
        const real = pokemon(build)
        // ポケモンとせいかくの ID は parseBuild が先に確かめているため、ここには
        // 届かない。pokemon の戻り値の型に合わせて残す
        if (real === undefined) throw unknownIdError("pokemon", pokemonId)
        return {
            stdout:
                options.json === true
                    ? JSON.stringify(real.realStats)
                    : formatRealStats(real.realStats),
            stderr: "",
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true, language)
    }
}

export const createStatsCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    return withHelp(
        withUsageErrors(
            new Command("stats")
                .description(help.commands.stats)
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
                .option("--json", help.json)
                .action((pokemonId: string, options: StatsOptions) => {
                    const result = runStats(pokemonId, options, language)
                    if (result.stdout !== "") console.log(result.stdout)
                    if (result.stderr !== "") console.error(result.stderr)
                    // process.exit は書き込みの途中でも終了するため、コードだけ立てる
                    process.exitCode = result.exitCode
                }),
            language,
        ),
        language,
    )
}

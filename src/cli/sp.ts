import { Command } from "commander"
import {
    attackFormInfosOf,
    defaultAbilityInfosOf,
    parseBuild,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import {
    addDamageInputOptions,
    attackerBuildOptions,
    type CalcOptions,
    defaultHitsInfosOf,
    defenderBuildOptions,
    learnsetWarningsOf,
    parseTurns,
    powerDoublingInfosOf,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import {
    formatKnockOutStatPoints,
    formatSurvivalStatPoints,
} from "@/cli/format"
import { withHelp } from "@/cli/help"
import { InputError } from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    formatNotices,
    withUsageErrors,
} from "@/cli/result"
import {
    calculateKnockOutStatPoints,
    calculateSurvivalStatPoints,
    type DamagePremise,
    getDamagePremise,
} from "@/index"

/** sp が受けるオプション。calc だけのオプション（急所率で混ぜる指定・防御側の技）は登録しないので、型でも受けない */
export interface SpOptions
    extends Omit<CalcOptions, "criticalByChance" | "defenderMove"> {
    goal: string
    turns: string
}

const GOALS = ["survive", "knock-out"] as const
type Goal = (typeof GOALS)[number]

const parseGoal = (raw: string): Goal => {
    const goal = GOALS.find((id) => id === raw)
    if (goal === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "goal",
            raw,
            choices: GOALS,
        })
    return goal
}

const premiseLinesOf = (
    damagePremise: DamagePremise | undefined,
    language: Language,
): string[] =>
    damagePremise === undefined
        ? []
        : [messagesOf(language).output.damagePremises[damagePremise]]

/**
 * ja: sp の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs sp. Never throws; returns the output and the exit code.
 */
export const runSp = (
    moveId: string,
    options: SpOptions,
    language: Language,
): CommandResult => {
    try {
        const input = toCalculateDamageInput(moveId, options)
        const attackerBuild = parseBuild(attackerBuildOptions(options))
        const defenderBuild = parseBuild(defenderBuildOptions(options))
        const goal = parseGoal(options.goal)
        const stderr = formatNotices(
            [
                ...defaultAbilityInfosOf(
                    "attacker",
                    attackerBuildOptions(options),
                    input.attacker,
                ),
                ...attackFormInfosOf("attacker", input.attacker, [
                    input.moveId,
                ]),
                ...defaultHitsInfosOf(
                    "attacker",
                    input.attacker.pokemonId,
                    options,
                    [input.moveId],
                ),
                ...powerDoublingInfosOf(
                    "attacker",
                    input.attacker.pokemonId,
                    options,
                    [input.moveId],
                ),
                ...defaultAbilityInfosOf(
                    "defender",
                    defenderBuildOptions(options),
                    input.defender,
                ),
            ],
            [
                ...unownedAbilityWarningsOf(
                    "attacker",
                    attackerBuildOptions(options),
                    attackerBuild,
                    input.attacker,
                ),
                ...unownedAbilityWarningsOf(
                    "defender",
                    defenderBuildOptions(options),
                    defenderBuild,
                    input.defender,
                ),
                ...learnsetWarningsOf(
                    "attacker",
                    input.attacker.pokemonId,
                    input.moveId,
                ),
            ],
            options.json === true,
            language,
        )
        const turns = parseTurns(options.turns)
        if (goal === "survive") {
            const survival = calculateSurvivalStatPoints(
                input,
                defenderBuild,
                turns,
            )
            const damagePremise = getDamagePremise(input)
            return {
                stdout:
                    options.json === true
                        ? JSON.stringify({
                              goal,
                              turns,
                              ...survival,
                              ...(damagePremise !== undefined && {
                                  damagePremise,
                              }),
                          })
                        : [
                              formatSurvivalStatPoints(
                                  turns,
                                  survival,
                                  language,
                              ),
                              ...premiseLinesOf(damagePremise, language),
                          ].join("\n"),
                stderr,
                exitCode: EXIT_SUCCESS,
            }
        }
        const knockOut = calculateKnockOutStatPoints(
            input,
            attackerBuild,
            turns,
        )
        const damagePremise = getDamagePremise(input)
        // JSON に undefined は無く、キーを落とすと「無い」と「出していない」が区別できないので、無い配分は null にする
        const json = {
            goal,
            turns,
            ...knockOut,
            statPoints: knockOut.statPoints ?? null,
            ...(damagePremise !== undefined && { damagePremise }),
        }
        return {
            stdout:
                options.json === true
                    ? JSON.stringify(json)
                    : [
                          formatKnockOutStatPoints(turns, knockOut, language),
                          ...premiseLinesOf(damagePremise, language),
                      ].join("\n"),
            stderr,
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true, language)
    }
}

export const createSpCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    return withHelp(
        withUsageErrors(
            addDamageInputOptions(
                new Command("sp")
                    .description(help.commands.sp)
                    .argument("<moveId>", help.arguments.moveId)
                    .requiredOption("--goal <goal>", help.sp.goal)
                    .requiredOption("--turns <n>", help.sp.turns)
                    .option("--json", help.jsonWithWarnings),
                language,
            ).action((moveId: string, options: SpOptions) => {
                const result = runSp(moveId, options, language)
                if (result.stdout !== "") console.log(result.stdout)
                if (result.stderr !== "") console.error(result.stderr)
                process.exitCode = result.exitCode
            }),
            language,
        ),
        language,
    )
}

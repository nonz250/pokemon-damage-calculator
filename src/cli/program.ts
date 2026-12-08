import { Command } from "commander"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import {
    type InvalidLanguage,
    LANGUAGE_OPTION,
    type Language,
    type LanguageEnv,
    languageSettingOf,
    OPTIONS_END,
} from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_USAGE_ERROR,
    withUsageErrors,
} from "@/cli/result"
import { createSearchCommand } from "@/cli/search"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"
import { versionText } from "@/cli/version"

const JSON_OPTION = "--json"

const requestsJson = (argv: readonly string[]): boolean =>
    (argv.includes(OPTIONS_END)
        ? argv.slice(0, argv.indexOf(OPTIONS_END))
        : argv
    ).includes(JSON_OPTION)

/**
 * ja: pdc のプログラムを、言語に合わせた各コマンドを付けて作ります。argv に --json があれば、プログラムの階層の使い方の誤りも JSON 1 行にします。
 * en: Creates the pdc program with every command in the language. Prints the program's usage errors as one JSON line when argv has --json.
 */
export const createProgram = (
    language: Language,
    argv: readonly string[],
): Command =>
    // --lang はプログラムのオプションなので、値が無い誤りはサブコマンドの --json を読めないプログラムの階層で出る
    withUsageErrors(new Command(), language, () => requestsJson(argv))
        .name("pdc")
        .description(
            "Pokemon damage calculator. Pokemon, move, ability, item, nature, weather and terrain IDs also take their English or Japanese names, ignoring case, spaces, symbols and hiragana or katakana.",
        )
        .version(versionText(language))
        .option(
            `${LANGUAGE_OPTION} <lang>`,
            "Language of the output: ja or en. Defaults to the PDC_LANG environment variable, or ja without it.",
        )
        .addCommand(createBatchCommand(language))
        .addCommand(createCalcCommand(language))
        .addCommand(createConfusionCommand(language))
        .addCommand(createSearchCommand(language))
        .addCommand(createSpCommand(language))
        .addCommand(createStatsCommand(language))

/**
 * ja: 正しくない言語の値を、使い方の誤りの標準エラーと終了コードにします。--json があれば JSON 1 行にします。
 * en: Turns an invalid language into a usage error on stderr, as one JSON line with --json.
 */
export const invalidLanguageResult = (
    argv: readonly string[],
    { source, raw }: InvalidLanguage,
    language: Language,
): CommandResult => {
    const { errors } = messagesOf(language)
    const message =
        source === "option"
            ? errors.invalidLanguageOption(raw)
            : errors.invalidLanguageEnv(raw)
    return {
        stdout: "",
        stderr: requestsJson(argv)
            ? JSON.stringify({ error: { code: EXIT_USAGE_ERROR, message } })
            : message,
        exitCode: EXIT_USAGE_ERROR,
    }
}

/**
 * ja: 引数と環境変数から言語を決め、pdc を実行します。
 * en: Decides the language from the arguments and the environment, then runs pdc.
 */
export const runProgram = async (
    argv: readonly string[],
    env: LanguageEnv,
): Promise<void> => {
    const { language, invalid } = languageSettingOf(argv, env)
    if (invalid !== undefined) {
        // commander の choices で弾くとプログラムの階層の誤りになり、サブコマンドの --json を見られない
        const result = invalidLanguageResult(argv, invalid, language)
        console.error(result.stderr)
        process.exitCode = result.exitCode
        return
    }
    await createProgram(language, argv).parseAsync(argv, { from: "user" })
}

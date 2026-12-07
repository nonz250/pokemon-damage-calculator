import type { Command } from "commander"
import { displayNameOf } from "@/cli/id"
import {
    describeInputError,
    type ErrorPosition,
    InputError,
    type NameOf,
    positionsOf,
} from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { MoveId, PokemonId } from "@/index"

export const EXIT_SUCCESS = 0
// commander は引数の誤りをアクションの手前で自分で process.exit(1) する。
// 1 はその意味に明け渡し、こちらからは立てない
export const EXIT_USAGE_ERROR = 1
export const EXIT_INPUT_ERROR = 2
export const EXIT_CALCULATION_ERROR = 3

export type ExitCode =
    | typeof EXIT_SUCCESS
    | typeof EXIT_USAGE_ERROR
    | typeof EXIT_INPUT_ERROR
    | typeof EXIT_CALCULATION_ERROR

export interface CommandResult {
    stdout: string
    stderr: string
    exitCode: ExitCode
}

/**
 * ja: 例外を終了コードにします。
 * en: Maps an error to an exit code.
 */
export const exitCodeOf = (error: unknown): ExitCode =>
    // 意図した throw は InputError か素の Error。ほかの派生型は計算側の不具合か壊れたデータ
    error instanceof InputError ||
    (error instanceof Error && error.constructor === Error)
        ? EXIT_INPUT_ERROR
        : EXIT_CALCULATION_ERROR

const nameIn =
    (language: Language): NameOf =>
    (kind, id) =>
        displayNameOf(kind, id, language)

const positionText = (position: ErrorPosition, language: Language): string =>
    typeof position === "string"
        ? position
        : `${position.attacker} ${displayNameOf("move", position.moveId, language)} → ${position.defender}`

/** ライブラリが入力の誤りに投げる例外の文の形 */
const LIBRARY_INVALID_VALUE = /^Invalid ((?:(?!: ).)+): (.*)$/s
const LIBRARY_MISSING = /^missing (\S+)$/

const rewordLibraryError = (message: string, language: Language): string => {
    // ライブラリに言語を持ち込まないため、例外の文の形を読んで CLI で組み直す
    const matched = LIBRARY_INVALID_VALUE.exec(message)
    if (matched === null) return message
    const [, field = "", value = ""] = matched
    const { errors } = messagesOf(language)
    const missing = LIBRARY_MISSING.exec(value)
    return errors.invalid(
        field,
        missing === null
            ? (errors.libraryPhrases[value] ?? value)
            : errors.missingFromList(missing[1] ?? ""),
    )
}

const errorText = (error: unknown, language: Language): string => {
    if (error instanceof InputError)
        return describeInputError(
            error.detail,
            messagesOf(language),
            nameIn(language),
        )
    if (!(error instanceof Error)) return String(error)
    // 派生型は計算側の不具合なので、文をそのまま出して調べられるようにする
    return exitCodeOf(error) === EXIT_INPUT_ERROR
        ? rewordLibraryError(error.message, language)
        : error.message
}

const POSITION_SEPARATOR = ": "
const noSanitize = (text: string): string => text

/**
 * ja: 例外を表示の言語の標準エラーと終了コードにします。例外に対応付けた場所を前に付け、sanitize に通します。json のときは JSON 1 行にします。
 * en: Turns an error into stderr output in the language and an exit code, with its positions in front and through sanitize. JSON when asked.
 */
export const errorResult = (
    error: unknown,
    json: boolean,
    language: Language,
    sanitize: (text: string) => string = noSanitize,
): CommandResult => {
    const message = sanitize(
        [
            ...positionsOf(error).map((position) =>
                positionText(position, language),
            ),
            errorText(error, language),
        ].join(POSITION_SEPARATOR),
    )
    const exitCode = exitCodeOf(error)
    return {
        stdout: "",
        stderr: json
            ? JSON.stringify({ error: { code: exitCode, message } })
            : message,
        exitCode,
    }
}

/** 警告の主語。calc と sp は攻撃側か防御側、batch は並びの中の位置 */
export type Who = "attacker" | "defender" | { readonly position: string }

/** 計算は続けた警告。文にするのは表示の直前 */
export type CliWarning =
    | { readonly kind: "noAbility"; readonly who: Who }
    | {
          readonly kind: "notLearned"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly moveId: MoveId
      }

const warningMessage = (warning: CliWarning, language: Language): string => {
    const { warnings } = messagesOf(language)
    switch (warning.kind) {
        case "noAbility":
            return warnings.noAbility(warning.who)
        case "notLearned":
            return warnings.notLearned(
                warning.who,
                displayNameOf("pokemon", warning.pokemonId, language),
                displayNameOf("move", warning.moveId, language),
            )
    }
}

/**
 * ja: 計算は続けた警告を表示の言語で標準エラーの形にします。json のときは警告ごとに JSON 1 行にします。
 * en: Formats the warnings for stderr in the language, one line each. JSON lines when asked.
 */
export const formatWarnings = (
    warnings: readonly CliWarning[],
    json: boolean,
    language: Language,
): string => {
    const { prefix } = messagesOf(language).warnings
    return warnings
        .map((warning) => warningMessage(warning, language))
        .map((message) =>
            json
                ? JSON.stringify({ warning: { message } })
                : `${prefix}${message}`,
        )
        .join("\n")
}

const COMMANDER_ERROR_PREFIX = /^error: /

/**
 * ja: --json を渡したときは commander の使い方の誤りも標準エラーに JSON 1 行で出すようにします。--json を持たないコマンドは、渡されたかを requestsJson で判定します。
 * en: Makes commander print usage errors as one JSON line when --json is given. A command without --json decides it with requestsJson.
 */
export const withUsageErrors = (
    command: Command,
    requestsJson: () => boolean = () => command.opts().json === true,
): Command =>
    command.configureOutput({
        outputError: (text, write) => {
            // 使い方の誤りは commander がアクションの手前で出すため、errorResult を通らない
            if (!requestsJson()) {
                write(text)
                return
            }
            const message = text.replace(COMMANDER_ERROR_PREFIX, "").trimEnd()
            write(
                `${JSON.stringify({ error: { code: EXIT_USAGE_ERROR, message } })}\n`,
            )
        },
    })

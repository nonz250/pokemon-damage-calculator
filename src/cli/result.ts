import type { Command } from "commander"
import { type ErrorPosition, InputError, positionsOf } from "@/cli/input-error"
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

const positionText = (position: ErrorPosition): string =>
    typeof position === "string"
        ? position
        : `${position.attacker} ${position.moveId} → ${position.defender}`

const noSanitize = (text: string): string => text

/**
 * ja: 例外を標準エラーと終了コードにします。例外に対応付けた場所を前に付け、sanitize に通します。json のときは JSON 1 行にします。
 * en: Turns an error into stderr output and an exit code, with its positions in front and through sanitize. JSON when asked.
 */
export const errorResult = (
    error: unknown,
    json: boolean,
    sanitize: (text: string) => string = noSanitize,
): CommandResult => {
    const message = sanitize(
        [
            ...positionsOf(error).map(positionText),
            error instanceof Error ? error.message : String(error),
        ].join(": "),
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

const whoText = (who: Who): string =>
    typeof who === "string" ? who : who.position

const warningMessage = (warning: CliWarning): string => {
    switch (warning.kind) {
        case "noAbility":
            return `${whoText(warning.who)} has no ability given; calculated without an ability.`
        case "notLearned":
            return `${whoText(warning.who)} (${warning.pokemonId}) does not learn ${warning.moveId}.`
    }
}

/**
 * ja: 計算は続けた警告を標準エラーの形にします。json のときは警告ごとに JSON 1 行にします。
 * en: Formats the warnings for stderr, one line each. JSON lines when asked.
 */
export const formatWarnings = (
    warnings: readonly CliWarning[],
    json: boolean,
): string =>
    warnings
        .map(warningMessage)
        .map((message) =>
            json
                ? JSON.stringify({ warning: { message } })
                : `Warning: ${message}`,
        )
        .join("\n")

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

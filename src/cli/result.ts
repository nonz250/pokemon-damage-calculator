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
    // 意図した throw は全て素の Error。派生型は計算側の不具合か壊れたデータ
    error instanceof Error && error.constructor === Error
        ? EXIT_INPUT_ERROR
        : EXIT_CALCULATION_ERROR

/**
 * ja: 例外を標準エラーと終了コードにします。json のときは JSON 1 行にします。
 * en: Turns an error into stderr output and an exit code. JSON when asked.
 */
export const errorResult = (error: unknown, json: boolean): CommandResult => {
    const message = error instanceof Error ? error.message : String(error)
    const exitCode = exitCodeOf(error)
    return {
        stdout: "",
        stderr: json
            ? JSON.stringify({ error: { code: exitCode, message } })
            : message,
        exitCode,
    }
}

/**
 * ja: 計算は続けた警告を標準エラーの形にします。json のときは警告ごとに JSON 1 行にします。
 * en: Formats the warnings for stderr, one line each. JSON lines when asked.
 */
export const formatWarnings = (
    warnings: readonly string[],
    json: boolean,
): string =>
    warnings
        .map((message) =>
            json
                ? JSON.stringify({ warning: { message } })
                : `Warning: ${message}`,
        )
        .join("\n")

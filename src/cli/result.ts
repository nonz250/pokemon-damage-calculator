import type { Command } from "commander"
import { displayNameOf, inputNameOf } from "@/cli/id"
import {
    describeInputError,
    type ErrorPosition,
    InputError,
    type NameOf,
    positionsOf,
} from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { Messages } from "@/cli/messages/messages"
import type { AbilityId, MoveId, PokemonId } from "@/index"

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
        inputNameOf(kind, id, language)

const positionText = (position: ErrorPosition, language: Language): string => {
    if (typeof position === "string") return position
    if ("attackOrder" in position)
        return messagesOf(language).errors.attackPosition(position.attackOrder)
    return `${position.attacker} ${displayNameOf("move", position.moveId, language)} → ${position.defender}`
}

/** ライブラリが入力の誤りに投げる例外の文の形 */
const LIBRARY_INVALID_VALUE = /^Invalid ((?:(?!: ).)+): (.*)$/s
const LIBRARY_MISSING = /^missing (?<pokemon>\S+)$/
const LIBRARY_HOLDING = /^holding (?<item>\S+)$/

// 素のオブジェクトの表なので、constructor のような Object.prototype のキーを句として引かない
const phraseOf = (
    phrases: Messages["errors"]["libraryPhrases"],
    value: string,
): string => (Object.hasOwn(phrases, value) ? (phrases[value] ?? value) : value)

const rewordLibraryValue = (value: string, language: Language): string => {
    const { errors } = messagesOf(language)
    const missing = LIBRARY_MISSING.exec(value)
    if (missing !== null)
        return errors.missingFromList(
            inputNameOf("pokemon", missing.groups?.pokemon ?? "", language),
        )
    const holding = LIBRARY_HOLDING.exec(value)
    if (holding !== null)
        return errors.heldItem(
            inputNameOf("item", holding.groups?.item ?? "", language),
        )
    return phraseOf(errors.libraryPhrases, value)
}

const rewordLibraryError = (message: string, language: Language): string => {
    // ライブラリに言語を持ち込まないため、例外の文の形を読んで CLI で組み直す
    const matched = LIBRARY_INVALID_VALUE.exec(message)
    if (matched === null) return message
    const [, field = "", value = ""] = matched
    return messagesOf(language).errors.invalid(
        field,
        rewordLibraryValue(value, language),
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

/** 警告の主語。calc と sp は攻撃側か防御側、2 匹で攻撃する calc の攻撃側は 1 から数える攻撃の順番、batch は並びの中の位置 */
export type Who =
    | "attacker"
    | "defender"
    | { readonly attackOrder: number }
    | { readonly position: string }

/** 計算は続けた警告。文にするのは表示の直前 */
export type CliWarning =
    | {
          readonly kind: "notLearned"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly moveId: MoveId
      }
    | {
          readonly kind: "unownedAbility"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly abilityId: AbilityId
      }

const warningMessage = (warning: CliWarning, language: Language): string => {
    const { warnings } = messagesOf(language)
    switch (warning.kind) {
        case "notLearned":
            return warnings.notLearned(
                warning.who,
                displayNameOf("pokemon", warning.pokemonId, language),
                displayNameOf("move", warning.moveId, language),
            )
        case "unownedAbility":
            return warnings.unownedAbility(
                warning.who,
                displayNameOf("pokemon", warning.pokemonId, language),
                displayNameOf("ability", warning.abilityId, language),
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

/** 警告ではない、何で計算したかの情報。文にするのは表示の直前 */
export type CliInfo =
    | { readonly kind: "assumedDoubles" }
    | {
          readonly kind: "defaultAbility"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly abilityId: AbilityId
          readonly abilities: readonly AbilityId[]
      }
    | {
          readonly kind: "attackForm"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly abilityId: AbilityId
          readonly attackFormId: PokemonId
      }
    | {
          readonly kind: "defaultHits"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly moveId: MoveId
          readonly hits: number
      }
    | {
          readonly kind: "powerDoubled" | "powerDoubledOnce" | "powerNotDoubled"
          readonly who: Who
          readonly pokemonId: PokemonId
          readonly moveId: MoveId
      }

const infoMessage = (info: CliInfo, language: Language): string => {
    const { infos } = messagesOf(language)
    switch (info.kind) {
        case "assumedDoubles":
            return infos.assumedDoubles
        case "defaultAbility":
            return infos.defaultAbility(
                info.who,
                displayNameOf("pokemon", info.pokemonId, language),
                displayNameOf("ability", info.abilityId, language),
                info.abilities.map((abilityId) =>
                    displayNameOf("ability", abilityId, language),
                ),
            )
        case "attackForm":
            return infos.attackForm(
                info.who,
                displayNameOf("pokemon", info.pokemonId, language),
                displayNameOf("ability", info.abilityId, language),
                displayNameOf("pokemon", info.attackFormId, language),
            )
        case "defaultHits":
            return infos.defaultHits(
                info.who,
                displayNameOf("pokemon", info.pokemonId, language),
                displayNameOf("move", info.moveId, language),
                info.hits,
            )
        case "powerDoubled":
        case "powerDoubledOnce":
        case "powerNotDoubled":
            return infos[info.kind](
                info.who,
                displayNameOf("pokemon", info.pokemonId, language),
                displayNameOf("move", info.moveId, language),
            )
    }
}

/**
 * ja: 情報と警告を表示の言語で標準エラーの形にします。情報を先、警告を後に並べ、json のときはそれぞれ JSON 1 行にします。
 * en: Formats the infos then the warnings for stderr in the language, one line each. JSON lines when asked.
 */
export const formatNotices = (
    infos: readonly CliInfo[],
    warnings: readonly CliWarning[],
    json: boolean,
    language: Language,
): string => {
    const { prefix } = messagesOf(language).infos
    return [
        ...infos
            .map((info) => infoMessage(info, language))
            .map((message) =>
                json
                    ? JSON.stringify({ info: { message } })
                    : `${prefix}${message}`,
            ),
        ...(warnings.length === 0
            ? []
            : [formatWarnings(warnings, json, language)]),
    ].join("\n")
}

const COMMANDER_ERROR_PREFIX = /^error: /
const SUGGESTION_SEPARATOR = ", "
const ARGUMENT_SEPARATOR = ", "
/** commander 15 の使い方の誤りの文の形。suggestion は 2 行目の (Did you mean …?) */
const COMMANDER_USAGE_ERRORS = {
    missingArgument: /^missing required argument '(?<name>.*)'$/s,
    optionArgumentMissing: /^option '(?<flags>.*)' argument missing$/s,
    requiredOptionMissing: /^required option '(?<flags>.*)' not specified$/s,
    unknownOption:
        /^unknown option '(?<flag>.*?)'(?:\n\(Did you mean (?:one of )?(?<suggestions>.*)\?\))?$/s,
    tooManyArguments:
        /^too many arguments(?: for '(?<command>.*?)')?\. Expected (?<expected>\d+) arguments? but got (?<received>\d+): (?<args>.*)\.$/s,
    unknownCommand:
        /^unknown command '(?<name>.*?)'(?:\n\(Did you mean (?:one of )?(?<suggestions>.*)\?\))?$/s,
} as const

const suggestionsOf = (text: string | undefined): readonly string[] =>
    text === undefined ? [] : text.split(SUGGESTION_SEPARATOR)

// commander は引数を ", " でつなぐので、", " を含む引数があると数が合わず分けられない。そのときは 1 つの文のまま渡す
const argumentsOf = (text: string, received: number): readonly string[] => {
    const args = text.split(ARGUMENT_SEPARATOR)
    return args.length === received ? args : [text]
}

/**
 * ja: error: を除いた commander の使い方の誤りの文を表示の言語にします。形に合わない文はそのまま返します。
 * en: Rewords a usage error of commander, without error:, in the language. Returns a sentence out of the known forms as it is.
 */
export const usageErrorMessageOf = (
    message: string,
    language: Language,
): string => {
    // outputError は誤りの種類を渡さないので文の形で判別する。commander の版で文が変わると訳されずに英語で出る
    const { usage } = messagesOf(language).errors
    const patterns = COMMANDER_USAGE_ERRORS
    const missingArgument = patterns.missingArgument.exec(message)
    if (missingArgument !== null)
        return usage.missingArgument(missingArgument.groups?.name ?? "")
    const optionArgumentMissing = patterns.optionArgumentMissing.exec(message)
    if (optionArgumentMissing !== null)
        return usage.optionArgumentMissing(
            optionArgumentMissing.groups?.flags ?? "",
        )
    const requiredOptionMissing = patterns.requiredOptionMissing.exec(message)
    if (requiredOptionMissing !== null)
        return usage.requiredOptionMissing(
            requiredOptionMissing.groups?.flags ?? "",
        )
    const unknownOption = patterns.unknownOption.exec(message)
    if (unknownOption !== null)
        return usage.unknownOption(
            unknownOption.groups?.flag ?? "",
            suggestionsOf(unknownOption.groups?.suggestions),
        )
    const tooManyArguments = patterns.tooManyArguments.exec(message)
    if (tooManyArguments !== null) {
        const received = Number(tooManyArguments.groups?.received)
        return usage.tooManyArguments(
            tooManyArguments.groups?.command,
            Number(tooManyArguments.groups?.expected),
            received,
            argumentsOf(tooManyArguments.groups?.args ?? "", received),
        )
    }
    const unknownCommand = patterns.unknownCommand.exec(message)
    if (unknownCommand !== null)
        return usage.unknownCommand(
            unknownCommand.groups?.name ?? "",
            suggestionsOf(unknownCommand.groups?.suggestions),
        )
    return message
}

/**
 * ja: commander の使い方の誤りを表示の言語で出すようにします。--json を渡したときは標準エラーに JSON 1 行で出します。--json を持たないコマンドは、渡されたかを requestsJson で判定します。
 * en: Makes commander print usage errors in the language, as one JSON line when --json is given. A command without --json decides it with requestsJson.
 */
export const withUsageErrors = (
    command: Command,
    language: Language,
    requestsJson: () => boolean = () => command.opts().json === true,
): Command =>
    command.configureOutput({
        outputError: (text, write) => {
            // 使い方の誤りは commander がアクションの手前で出すため、errorResult を通らない
            const prefixed = COMMANDER_ERROR_PREFIX.test(text)
            const body = text.replace(COMMANDER_ERROR_PREFIX, "").trimEnd()
            const message = prefixed
                ? usageErrorMessageOf(body, language)
                : body
            if (requestsJson())
                write(
                    `${JSON.stringify({ error: { code: EXIT_USAGE_ERROR, message } })}\n`,
                )
            else
                write(
                    prefixed
                        ? `${messagesOf(language).errors.usage.prefix}${message}\n`
                        : text,
                )
        },
    })

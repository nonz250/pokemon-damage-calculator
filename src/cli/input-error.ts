import type { CatalogKind, MoveId, PokemonId } from "@/index"

/** 決まった選択肢から選ぶ値の項目。 */
export type ChoiceField =
    | "status"
    | "gender"
    | "battleFormat"
    | "goal"
    | "kind"
    | "spPreset"

/** 値が正しくない理由。 */
export type InvalidReason =
    | { readonly kind: "value"; readonly value: string }
    | { readonly kind: "notString" }
    | { readonly kind: "notNumber" }
    | { readonly kind: "notSixNumbers" }
    | { readonly kind: "notStringArrayOrObject" }
    | { readonly kind: "notObject" }
    | { readonly kind: "notArray" }
    | { readonly kind: "unknownKey" }
    | { readonly kind: "empty" }
    | { readonly kind: "missing" }
    | { readonly kind: "duplicateMove"; readonly moveId: MoveId }
    | { readonly kind: "duplicateStat"; readonly stat: string }
    | { readonly kind: "noLearnset"; readonly pokemonId: PokemonId }
    | { readonly kind: "noDamagingMoves"; readonly pokemonId: PokemonId }
    /** ファイルを読めないか JSON として読めない。message は Node か JSON パーサーの文 */
    | { readonly kind: "unreadable"; readonly message: string }
    | { readonly kind: "unreadableStdin"; readonly message: string }
    | { readonly kind: "presetNotAlone"; readonly preset: string }
    | {
          readonly kind: "noStatLetter"
          readonly word: string
          readonly letters: readonly string[]
      }

/** CLI が見つけた入力の誤りの中身。 */
export type InputErrorDetail =
    | {
          readonly kind: "unknownId"
          readonly catalogKind: CatalogKind
          readonly raw: string
          /** 近い順の登録済みの ID */
          readonly suggestions: readonly string[]
      }
    | {
          readonly kind: "unknownChoice"
          readonly field: ChoiceField
          readonly raw: string
          readonly choices: readonly string[]
      }
    | {
          readonly kind: "invalid"
          readonly field: string
          readonly reason: InvalidReason
      }

const CHOICE_FIELD_NAMES: Readonly<Record<ChoiceField, string>> = {
    status: "status",
    gender: "gender",
    battleFormat: "battle format",
    goal: "goal",
    kind: "kind",
    spPreset: "sp preset",
}

const statLetters = new Intl.ListFormat("en", { type: "disjunction" })

const reasonText = (reason: InvalidReason): string => {
    switch (reason.kind) {
        case "value":
            return reason.value
        case "notString":
            return "not a string"
        case "notNumber":
            return "not a number"
        case "notSixNumbers":
            return "not six numbers"
        case "notStringArrayOrObject":
            return "not a string, an array or an object"
        case "notObject":
            return "not an object"
        case "notArray":
            return "not an array"
        case "unknownKey":
            return "unknown key"
        case "empty":
            return "empty"
        case "missing":
            return "missing"
        case "duplicateMove":
            return `duplicate ${reason.moveId}`
        case "duplicateStat":
            return `duplicate ${reason.stat}`
        case "noLearnset":
            return `${reason.pokemonId} has no learnset`
        case "noDamagingMoves":
            return `${reason.pokemonId} learns no damaging moves`
        case "unreadable":
            return reason.message
        case "unreadableStdin":
            return `standard input: ${reason.message}`
        case "presetNotAlone":
            return `write the preset ${reason.preset} alone`
        case "noStatLetter":
            return `${reason.word} (write a stat letter ${statLetters.format(reason.letters)} with its value, such as a32)`
    }
}

/**
 * ja: 入力の誤りの中身を、ID のままの英語の文にします。
 * en: Describes the input error in English with the IDs as they are.
 */
export const inputErrorMessageOf = (detail: InputErrorDetail): string => {
    switch (detail.kind) {
        case "unknownId":
            return detail.suggestions.length === 0
                ? `Unknown ${detail.catalogKind}: ${detail.raw}`
                : `Unknown ${detail.catalogKind}: ${detail.raw} (did you mean ${detail.suggestions.join(", ")}?)`
        case "unknownChoice":
            return `Unknown ${CHOICE_FIELD_NAMES[detail.field]}: ${detail.raw}${detail.choices.length === 0 ? "" : ` (one of ${detail.choices.join(", ")})`}`
        case "invalid":
            return `Invalid ${detail.field}: ${reasonText(detail.reason)}`
    }
}

/**
 * ja: CLI が見つけた入力の誤りです。表示の言語の文は detail から作ります。message はデバッグ用の英語の文です。
 * en: An input error the CLI found. The message in the display language is built from detail; message is English for debugging.
 */
export class InputError extends Error {
    readonly detail: InputErrorDetail

    constructor(detail: InputErrorDetail) {
        super(inputErrorMessageOf(detail))
        this.name = "InputError"
        this.detail = detail
    }
}

/** 値の誤りを作る。 */
export const invalidValueError = (field: string, value: string): InputError =>
    new InputError({
        kind: "invalid",
        field,
        reason: { kind: "value", value },
    })

/** 例外が起きた batch の中の場所。技は表示の言語の名前にするので、文字列にせず持つ */
export type ErrorPosition =
    | string
    | {
          readonly attacker: string
          readonly moveId: MoveId
          readonly defender: string
      }

// 例外の型で終了コードを決めるので、包み直さずに場所だけを例外に対応付ける
const positions = new WeakMap<Error, readonly ErrorPosition[]>()

/**
 * ja: 処理を呼び、投げた例外に場所を対応付けて投げ直します。例外の型も message も変えません。
 * en: Runs the process and rethrows its error with the position attached, keeping the error type and message.
 */
export const withPosition = <T>(position: ErrorPosition, run: () => T): T => {
    try {
        return run()
    } catch (error) {
        if (error instanceof Error)
            positions.set(error, [position, ...(positions.get(error) ?? [])])
        throw error
    }
}

/**
 * ja: 例外に対応付けた場所を外側から順に返します。
 * en: Returns the positions attached to the error, outermost first.
 */
export const positionsOf = (error: unknown): readonly ErrorPosition[] =>
    (error instanceof Error ? positions.get(error) : undefined) ?? []

import { en } from "@/cli/messages/en"
import type { Messages } from "@/cli/messages/messages"
import type { CatalogKind, MoveId, PokemonId } from "@/index"

export type ChoiceField =
    | "status"
    | "gender"
    | "battleFormat"
    | "goal"
    | "kind"
    | "spPreset"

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
          readonly kind: "remainderForm"
          readonly preset: string
          readonly written: string
      }
    | {
          readonly kind: "maxedStat"
          readonly preset: string
          readonly stat: string
          readonly points: number
      }
    | {
          readonly kind: "remainderExceeded"
          readonly preset: string
          readonly stat: string
          /** 数にすると桁の多い値が丸まるので、書かれたままの数字を持つ */
          readonly points: string
          readonly remainder: number
      }
    | {
          readonly kind: "noStatLetter"
          readonly word: string
          readonly letters: readonly string[]
      }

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
    | {
          readonly kind: "tooManyAttackers"
          readonly attackers: number
          readonly maximum: number
      }
    | {
          readonly kind: "attackerCountMismatch"
          readonly attackers: number
          readonly moves: number
      }
    /** flag は --attacker-sp のようなオプションの名前 */
    | { readonly kind: "optionBeforeAttacker"; readonly flag: string }
    | { readonly kind: "singleAttackerOption"; readonly flag: string }
    | { readonly kind: "combinedAttackInSingles" }

/** 項目を名前で出すときの、種類と ID から名前を引く関数 */
export type NameOf = (kind: CatalogKind, id: string) => string

/** 値ではなくキーそのものの誤りで、日本語では値の誤りの文を通さない */
type KeyReason = Extract<InvalidReason, { kind: "unknownKey" | "missing" }>

const describeReason = (
    reason: Exclude<InvalidReason, KeyReason>,
    { reasons }: Messages["errors"],
    nameOf: NameOf,
): string => {
    switch (reason.kind) {
        case "value":
            return reason.value
        case "unreadable":
            return reason.message
        case "duplicateMove":
            return reasons.duplicate(nameOf("move", reason.moveId))
        case "duplicateStat":
            return reasons.duplicate(reason.stat)
        case "noLearnset":
            return reasons.noLearnset(nameOf("pokemon", reason.pokemonId))
        case "noDamagingMoves":
            return reasons.noDamagingMoves(nameOf("pokemon", reason.pokemonId))
        case "unreadableStdin":
            return reasons.unreadableStdin(reason.message)
        case "presetNotAlone":
            return reasons.presetNotAlone(reason.preset)
        case "noStatLetter":
            return reasons.noStatLetter(reason.word, reason.letters)
        case "remainderForm":
            return reasons.remainderForm(reason.preset, reason.written)
        case "maxedStat":
            return reasons.maxedStat(reason.preset, reason.stat, reason.points)
        case "remainderExceeded":
            return reasons.remainderExceeded(
                reason.preset,
                reason.stat,
                reason.points,
                reason.remainder,
            )
        default:
            return reasons[reason.kind]
    }
}

/**
 * ja: 入力の誤りの中身を、辞書の文にします。項目の名前は nameOf で引きます。
 * en: Describes the input error with the messages, naming the entries with nameOf.
 */
export const describeInputError = (
    detail: InputErrorDetail,
    { errors }: Messages,
    nameOf: NameOf,
): string => {
    switch (detail.kind) {
        case "unknownId":
            return errors.unknownId(
                errors.catalogKinds[detail.catalogKind],
                detail.raw,
                detail.suggestions.map((id) => nameOf(detail.catalogKind, id)),
            )
        case "unknownChoice":
            return errors.unknownChoice(
                errors.choiceFields[detail.field],
                detail.raw,
                detail.choices,
            )
        case "tooManyAttackers":
            return errors.tooManyAttackers(detail.attackers, detail.maximum)
        case "attackerCountMismatch":
            return errors.attackerCountMismatch(detail.attackers, detail.moves)
        case "optionBeforeAttacker":
            return errors.optionBeforeAttacker(detail.flag)
        case "singleAttackerOption":
            return errors.singleAttackerOption(detail.flag)
        case "combinedAttackInSingles":
            return errors.combinedAttackInSingles
        case "invalid":
            switch (detail.reason.kind) {
                case "unknownKey":
                    return errors.unknownKey(detail.field)
                case "missing":
                    return errors.missingKey(detail.field)
                default:
                    return errors.invalid(
                        detail.field,
                        describeReason(detail.reason, errors, nameOf),
                    )
            }
    }
}

const idAsName: NameOf = (_, id) => id

/**
 * ja: CLI が見つけた入力の誤りです。表示の言語の文は detail から作ります。message はデバッグ用の、ID のままの英語の文です。
 * en: An input error the CLI found. The message in the display language is built from detail; message is English with the IDs, for debugging.
 */
export class InputError extends Error {
    readonly detail: InputErrorDetail

    constructor(detail: InputErrorDetail) {
        super(describeInputError(detail, en, idAsName))
        this.name = "InputError"
        this.detail = detail
    }
}

export const invalidValueError = (field: string, value: string): InputError =>
    new InputError({
        kind: "invalid",
        field,
        reason: { kind: "value", value },
    })

/** 例外が起きた場所。2 匹で攻撃する calc では 1 から数える攻撃の順番、batch では要素の位置で、表示の言語で変わるものは文字列にせず持つ */
export type ErrorPosition =
    | string
    | { readonly attackOrder: number }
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

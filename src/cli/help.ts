import { stripVTControlCharacters } from "node:util"
import type { Command, Help as CommanderHelp, Option } from "commander"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { Messages } from "@/cli/messages/messages"

const HELP_FLAGS = "-h, --help"
/** 端末で 2 桁を占める全角の文字の範囲。かな・漢字・全角の記号 */
const WIDE_CHARACTER_RANGES =
    "\\u1100-\\u115f\\u2e80-\\ua4cf\\uac00-\\ud7a3\\uf900-\\ufaff\\ufe30-\\ufe4f\\uff00-\\uff60\\uffe0-\\uffe6"
/** 行頭に置かない文字。句読点・中黒・閉じ括弧・長音・波ダッシュ・小書きのかな・「1 つ目」の「目」 */
const NO_BREAK_BEFORE =
    "、。，．・：；？！ー〜目）」』】〕ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ):;,.!?"
const NO_BREAK_AFTER = "(（「『【〔"
const WIDE_CHARACTER = new RegExp(`[${WIDE_CHARACTER_RANGES}]`, "u")
const WIDE_CHARACTER_WIDTH = 2
const NARROW_CHARACTER_WIDTH = 1
/** 折り返せる単位。「1〜15」のような数の範囲、空白で区切った語か全角の 1 文字に、前の開き括弧と後ろの行頭に置かない文字を付ける */
const WRAP_CHUNK = new RegExp(
    `\\s*[${NO_BREAK_AFTER}]*(?:[0-9]+〜[0-9]+|[^\\s${WIDE_CHARACTER_RANGES}${NO_BREAK_AFTER}]+|\\S)[${NO_BREAK_BEFORE}]*`,
    "gu",
)
const LINE_BREAK = /\r\n|\n/

type Help = Messages["help"]

// 素のオブジェクトの表なので、constructor のような Object.prototype のキーを見出しとして引かない
const titleOf = (help: Help, title: string): string =>
    Object.hasOwn(help.titles, title)
        ? (help.titles[title as keyof Help["titles"]] ?? title)
        : title

const optionDescriptionOf = (help: Help, option: Option): string => {
    // 値を取るオプションにだけ既定値を出す。既定値を持つ真偽のオプションと choices・preset・env は使っていないので注記しない
    if (
        option.defaultValue === undefined ||
        !(option.required || option.optional)
    )
        return option.description
    return help.withDefaultValue(
        option.description,
        option.defaultValueDescription ?? JSON.stringify(option.defaultValue),
    )
}

const displayWidthOf = (text: string): number =>
    [...stripVTControlCharacters(text)].reduce(
        (width, character) =>
            width +
            (WIDE_CHARACTER.test(character)
                ? WIDE_CHARACTER_WIDTH
                : NARROW_CHARACTER_WIDTH),
        0,
    )

const wrapLine = (line: string, width: number): string => {
    const [first, ...rest] = line.match(WRAP_CHUNK) ?? []
    if (first === undefined) return ""
    const lines: string[] = []
    let current = first
    for (const chunk of rest) {
        if (displayWidthOf(current) + displayWidthOf(chunk) <= width) {
            current += chunk
            continue
        }
        lines.push(current)
        current = chunk.trimStart()
    }
    return [...lines, current].join("\n")
}

/**
 * ja: ヘルプの文を表示の幅で折り返します。commander の boxWrap と同じく空白で折り返し、全角の文字のあいだでも折り返します。
 * en: Wraps a help text by its display width. Breaks at spaces like the boxWrap of commander, and also between wide characters.
 */
function wrapByDisplayWidth(
    this: CommanderHelp,
    text: string,
    width: number,
): string {
    if (width < this.minWidthToWrap) return text
    return text
        .split(LINE_BREAK)
        .map((line) => wrapLine(line, width))
        .join("\n")
}

/**
 * ja: コマンドのヘルプを表示の言語にし、親のプログラムのオプション（--lang など）も出します。commander の固定の見出し・-h の説明・既定値の注記も読み替えます。
 * en: Prints the help of the command in the language, with the options of the parent program such as --lang. Also rewords the fixed headings of commander, the -h description and the default value notes.
 */
export const withHelp = (command: Command, language: Language): Command => {
    const { help } = messagesOf(language)
    // addCommand で足したコマンドは親の configureHelp を引き継がないので、コマンドごとに設定する
    return command.helpOption(HELP_FLAGS, help.helpOption).configureHelp({
        showGlobalOptions: true,
        // formatHelp を作り直さずに見出しを差し替えるため、見出しを受け取る styleTitle で読み替える
        styleTitle: (title) => titleOf(help, title),
        optionDescription: (option) => optionDescriptionOf(help, option),
        // commander は文字の数を幅として数え、空白でしか折り返さないので、日本語の行が端末の幅を超える
        displayWidth: displayWidthOf,
        boxWrap: wrapByDisplayWidth,
    })
}

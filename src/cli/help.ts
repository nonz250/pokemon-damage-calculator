import type { Command, Option } from "commander"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { Messages } from "@/cli/messages/messages"

const HELP_FLAGS = "-h, --help"

type Help = Messages["help"]

// 素のオブジェクトの表なので、constructor のような Object.prototype のキーを見出しとして引かない
const titleOf = (help: Help, title: string): string =>
    Object.hasOwn(help.titles, title)
        ? (help.titles[title as keyof Help["titles"]] ?? title)
        : title

const optionDescriptionOf = (help: Help, option: Option): string => {
    // commander と同じく、値を取るオプションにだけ既定値を出す。choices・preset・env は使っていないので注記しない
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
    })
}

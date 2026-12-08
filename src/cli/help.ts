import type { Command } from "commander"

/**
 * ja: コマンドのヘルプに、親のプログラムのオプション（--lang など）も出します。
 * en: Shows the options of the parent program, such as --lang, in the help of the command.
 */
export const withHelp = (command: Command): Command =>
    // addCommand で足したコマンドは親の configureHelp を引き継がないので、コマンドごとに設定する
    command.configureHelp({ showGlobalOptions: true })

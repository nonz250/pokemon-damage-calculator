/** CLI が人に向けて出す文の言語。 */
export const LANGUAGES = ["ja", "en"] as const
export type Language = (typeof LANGUAGES)[number]

/** 指定が無いときの言語。 */
export const DEFAULT_LANGUAGE: Language = "ja"

export const LANGUAGE_OPTION = "--lang"
export const LANGUAGE_ENV = "PDC_LANG"
/** これより後ろはオプションではなく引数として読む。 */
export const OPTIONS_END = "--"

const LANGUAGE_OPTION_WITH_VALUE = `${LANGUAGE_OPTION}=`
/** 値の無い環境変数は、設定していないものとして扱う。 */
const UNSET_ENV_VALUE = ""

/** 正しくない言語の値と、それをどこで受けたか。 */
export interface InvalidLanguage {
    readonly source: "option" | "env"
    readonly raw: string
}

/** 言語の設定を読んだ結果。invalid があるときの language は、誤りの文を出す言語 */
export type LanguageSetting =
    | { readonly language: Language; readonly invalid?: undefined }
    | { readonly language: Language; readonly invalid: InvalidLanguage }

export type LanguageEnv = Readonly<Record<string, string | undefined>>

const parseLanguage = (raw: string): Language | undefined =>
    LANGUAGES.find((language) => language === raw)

/** 同じオプションを繰り返したときは、commander と同じく最後の値を使う */
const lastOptionValueOf = (argv: readonly string[]): string | undefined => {
    let value: string | undefined
    const args = argv[Symbol.iterator]()
    for (const arg of args) {
        if (arg === OPTIONS_END) break
        if (arg === LANGUAGE_OPTION) {
            // 値の無い末尾の --lang は commander が使い方の誤りにする
            const next = args.next()
            if (next.done !== true) value = next.value
        } else if (arg.startsWith(LANGUAGE_OPTION_WITH_VALUE))
            value = arg.slice(LANGUAGE_OPTION_WITH_VALUE.length)
    }
    return value
}

/**
 * ja: --lang と環境変数 PDC_LANG から表示の言語を決めます。--lang が環境変数より優先し、どちらも無ければ日本語です。正しくない値は、誤りの文を出す言語と一緒に返します。
 * en: Decides the display language from --lang and the PDC_LANG environment variable. --lang wins over the variable, and Japanese is the default. Returns an invalid value with the language to report it in.
 */
export const languageSettingOf = (
    argv: readonly string[],
    env: LanguageEnv,
): LanguageSetting => {
    // commander の parseAsync を待たずに argv を読むのは、ヘルプの説明をコマンドを作る時点で決めるため
    const envRaw = env[LANGUAGE_ENV]
    const envValue = envRaw === UNSET_ENV_VALUE ? undefined : envRaw
    const envLanguage =
        envValue === undefined ? undefined : parseLanguage(envValue)
    const optionValue = lastOptionValueOf(argv)
    if (optionValue !== undefined) {
        const optionLanguage = parseLanguage(optionValue)
        if (optionLanguage !== undefined) return { language: optionLanguage }
        return {
            language: envLanguage ?? DEFAULT_LANGUAGE,
            invalid: { source: "option", raw: optionValue },
        }
    }
    if (envValue === undefined) return { language: DEFAULT_LANGUAGE }
    if (envLanguage !== undefined) return { language: envLanguage }
    return {
        language: DEFAULT_LANGUAGE,
        invalid: { source: "env", raw: envValue },
    }
}

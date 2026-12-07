/** CLI が人に向けて出す文の辞書。言語ごとに全項目を揃える */
export interface Messages {
    readonly errors: {
        readonly invalidLanguageOption: (raw: string) => string
        readonly invalidLanguageEnv: (raw: string) => string
    }
}

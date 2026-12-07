/** CLI が人に向けて出す文の言語。 */
export const LANGUAGES = ["ja", "en"] as const
export type Language = (typeof LANGUAGES)[number]

/** 指定が無いときの言語。 */
export const DEFAULT_LANGUAGE: Language = "ja"

import type { Language } from "@/cli/language"
import { en } from "@/cli/messages/en"
import { ja } from "@/cli/messages/ja"
import type { Messages } from "@/cli/messages/messages"

const MESSAGES: Readonly<Record<Language, Messages>> = { ja, en }

/**
 * ja: 言語の辞書を返します。
 * en: Returns the messages of the language.
 */
export const messagesOf = (language: Language): Messages => MESSAGES[language]

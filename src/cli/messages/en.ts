import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"

const languageChoices = LANGUAGES.join(" or ")

export const en: Messages = {
    errors: {
        invalidLanguageOption: (raw) =>
            `Invalid ${LANGUAGE_OPTION}: ${raw} (${languageChoices})`,
        invalidLanguageEnv: (raw) =>
            `Invalid ${LANGUAGE_ENV}: ${raw} (${languageChoices})`,
    },
}

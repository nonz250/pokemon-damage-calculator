import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"

const languageChoices = LANGUAGES.join(" か ")

export const ja: Messages = {
    errors: {
        invalidLanguageOption: (raw) =>
            `${LANGUAGE_OPTION} の値が正しくない: ${raw}（${languageChoices}）`,
        invalidLanguageEnv: (raw) =>
            `環境変数 ${LANGUAGE_ENV} の値が正しくない: ${raw}（${languageChoices}）`,
    },
}

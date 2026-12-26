import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import { DATA_VERSION } from "@/index"

const CLI_VERSION = "0.0.3"

/**
 * ja: --version に出す、CLI の版と計算に使うデータの版の 1 行です。
 * en: The --version line with the CLI version and the data version used in the calculation.
 */
export const versionText = (language: Language): string =>
    messagesOf(language).output.version(
        CLI_VERSION,
        DATA_VERSION.gameVersion,
        DATA_VERSION.regulation,
    )

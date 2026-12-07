import type { Language } from "@/cli/language"
import { DATA_VERSION } from "@/index"

const CLI_VERSION = "0.0.1"

/**
 * ja: --version に出す、CLI の版と計算に使うデータの版の 1 行です。
 * en: The --version line with the CLI version and the data version used in the calculation.
 */
export const versionText = (_language: Language): string =>
    `${CLI_VERSION} (data: game ${DATA_VERSION.gameVersion}, regulation ${DATA_VERSION.regulation})`

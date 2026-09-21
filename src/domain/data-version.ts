import dataVersionJson from "@/data/data-version.json"
import { deepFreeze } from "@/domain/deep-freeze"

/** src/data/*.json がまとめてどの版のデータかを表す。ファイルごとには持たない。 */
export interface DataVersion {
    /** ゲーム内表示の `Ver.` 接頭辞は含めない。 */
    readonly gameVersion: string
    readonly regulation: string
}

export const DATA_VERSION: DataVersion = deepFreeze(dataVersionJson)

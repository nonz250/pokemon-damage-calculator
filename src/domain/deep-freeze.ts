/**
 * JSON 由来のマスターデータを、ネストした値まで凍結する。
 * 読み込み時に 1 回だけ掛け、計算のたびに複製しなくても共有データの書き換えを実行時に止める。
 */
export const deepFreeze = <T>(value: T): T => {
    if (typeof value === "object" && value !== null) {
        for (const nested of Object.values(value)) {
            deepFreeze(nested)
        }
        Object.freeze(value)
    }
    return value
}

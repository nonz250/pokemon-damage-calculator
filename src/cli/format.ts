import type { DamageSummary, KnockOut, StatsValues } from "@/index"

/**
 * ja: 実数値を H から S まで 1 行ずつ並べます。末尾に改行は付けません。
 * en: Lays out real stats from H to S, one per line. No trailing newline.
 */
export const formatRealStats = (stats: StatsValues): string => {
    const rows: [string, number][] = [
        ["H", stats.h],
        ["A", stats.a],
        ["B", stats.b],
        ["C", stats.c],
        ["D", stats.d],
        ["S", stats.s],
    ]
    const width = Math.max(...rows.map(([, value]) => String(value).length))
    return rows
        .map(([label, value]) => `${label} ${String(value).padStart(width)}`)
        .join("\n")
}

const PERCENT_SCALE = 100
const PERCENT_FRACTION_DIGITS = 1
const NO_KNOCK_OUT_PROBABILITY = 0

/**
 * ja: 割合を小数第 1 位までの % 表記にします。四捨五入します。
 * en: Formats a ratio as a percentage with one decimal. Rounds half up.
 */
export const formatPercent = (ratio: number): string =>
    `${(ratio * PERCENT_SCALE).toFixed(PERCENT_FRACTION_DIGITS)}%`

/**
 * ja: 確定数と乱数 n 発を 1 行にします。倒しきれない入力は倒せない扱いです。
 * en: Formats the knock out line. Treats an unreachable input as no knock out.
 */
export const formatKnockOut = ({
    guaranteedHits,
    possibleHits,
    possibleHitsProbability,
}: KnockOut): string => {
    // 確率 0 は上限の発数を撃っても最大乱数が HP に届かないことを指す（5-2）
    if (possibleHitsProbability === NO_KNOCK_OUT_PROBABILITY) return "倒せない"
    if (guaranteedHits === possibleHits) return `確定 ${guaranteedHits} 発`
    const rate = formatPercent(possibleHitsProbability)
    return `確定 ${guaranteedHits} 発 / 乱数 ${possibleHits} 発 (${rate})`
}

/**
 * ja: 乱数・最小最大と割合・確定数を 3 行に並べます。末尾に改行は付けません。
 * en: Lays out the rolls, the range and the knock out. No trailing newline.
 */
export const formatDamage = (
    rolls: readonly number[],
    { minDamage, maxDamage, minDamageRatio, maxDamageRatio }: DamageSummary,
    knockOut: KnockOut,
): string => {
    const minRatio = formatPercent(minDamageRatio)
    const maxRatio = formatPercent(maxDamageRatio)
    return [
        rolls.join(" "),
        `${minDamage} - ${maxDamage} (${minRatio} - ${maxRatio})`,
        formatKnockOut(knockOut),
    ].join("\n")
}

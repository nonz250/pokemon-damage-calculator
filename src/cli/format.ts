import type { StatsValues } from "@/index"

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

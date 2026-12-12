import {
    MAXIMUM_STAT_POINT,
    MAXIMUM_TOTAL_STAT_POINTS,
    STAT_KEYS,
    type StatKey,
    type StatPoints,
} from "@/domain/pokemon"

/** 0 以上 1 未満の数を返す乱数。同じ seed からは同じ並びを返す */
export type Random = () => number

const UINT32_RANGE = 2 ** 32
const MINIMUM_PICK_COUNT = 1
const MULBERRY32_INCREMENT = 0x6d2b79f5
const MULBERRY32_SHIFT_1 = 15
const MULBERRY32_SHIFT_2 = 7
const MULBERRY32_SHIFT_3 = 14
const MULBERRY32_MULTIPLIER_1 = 1
const MULBERRY32_MULTIPLIER_2 = 61

/**
 * ja: seed から決まる乱数を作ります（mulberry32）。
 * en: Creates a seeded random number generator (mulberry32).
 */
export const createRandom = (seed: number): Random => {
    if (!Number.isInteger(seed)) throw new Error(`Invalid seed: ${seed}`)
    let state = seed >>> 0
    return () => {
        state = (state + MULBERRY32_INCREMENT) >>> 0
        let t = state
        t = Math.imul(
            t ^ (t >>> MULBERRY32_SHIFT_1),
            t | MULBERRY32_MULTIPLIER_1,
        )
        t ^=
            t +
            Math.imul(
                t ^ (t >>> MULBERRY32_SHIFT_2),
                t | MULBERRY32_MULTIPLIER_2,
            )
        return ((t ^ (t >>> MULBERRY32_SHIFT_3)) >>> 0) / UINT32_RANGE
    }
}

/**
 * ja: 0 以上 count 未満の整数を 1 つ選びます。
 * en: Picks an integer from 0 up to, but not including, count.
 */
export const pickIndex = (random: Random, count: number): number => {
    if (!Number.isInteger(count) || count < MINIMUM_PICK_COUNT)
        throw new Error(`Invalid count: ${count}`)
    return Math.floor(random() * count)
}

/**
 * ja: 並びから 1 つ選びます。
 * en: Picks one item.
 */
export const pickOne = <T>(random: Random, items: readonly T[]): T => {
    if (items.length === 0) throw new Error("Invalid items: empty")
    return items[pickIndex(random, items.length)] as T
}

/**
 * ja: 各能力 0〜32、合計 66 以下の能力ポイントを選びます。振る順も乱数で決めます。
 * en: Picks stat points within 0 to 32 each and 66 in total, in a random order of stats.
 */
export const pickStatPoints = (random: Random): StatPoints => {
    const order = [...STAT_KEYS]
    for (let index = order.length - 1; index > 0; index--) {
        const swapIndex = pickIndex(random, index + 1)
        ;[order[index], order[swapIndex]] = [
            order[swapIndex] as StatKey,
            order[index] as StatKey,
        ]
    }
    const sp: StatPoints = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
    let remaining = MAXIMUM_TOTAL_STAT_POINTS
    for (const key of order) {
        const value = pickIndex(
            random,
            Math.min(MAXIMUM_STAT_POINT, remaining) + 1,
        )
        sp[key] = value
        remaining -= value
    }
    return sp
}

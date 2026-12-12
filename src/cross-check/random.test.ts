import { describe, expect, it } from "vitest"
import {
    MAXIMUM_STAT_POINT,
    MAXIMUM_TOTAL_STAT_POINTS,
    STAT_KEYS,
} from "@/domain/pokemon"
import { createRandom, pickIndex, pickOne, pickStatPoints } from "./random"

const SEED = 20261213
const OTHER_SEED = 1
const SAMPLE_COUNT = 1000

describe("createRandom", () => {
    it("同じ seed からは同じ並びを返すこと", () => {
        const first = createRandom(SEED)
        const second = createRandom(SEED)
        const firstValues = Array.from({ length: SAMPLE_COUNT }, first)
        const secondValues = Array.from({ length: SAMPLE_COUNT }, second)
        expect(firstValues).toStrictEqual(secondValues)
    })

    it("seed が違えば違う並びを返すこと", () => {
        expect(createRandom(SEED)()).not.toBe(createRandom(OTHER_SEED)())
    })

    it("0 以上 1 未満の数を返すこと", () => {
        const random = createRandom(SEED)
        for (let count = 0; count < SAMPLE_COUNT; count++) {
            const value = random()
            expect(value).toBeGreaterThanOrEqual(0)
            expect(value).toBeLessThan(1)
        }
    })

    it("seed が 0 でも乱数を返すこと", () => {
        const random = createRandom(0)
        expect(random()).not.toBe(random())
    })

    it("整数でない seed は例外にすること", () => {
        expect(() => createRandom(0.5)).toThrow("Invalid seed: 0.5")
    })
})

describe("pickIndex", () => {
    it("0 以上 count 未満の整数を返すこと", () => {
        const random = createRandom(SEED)
        const count = 3
        const picked = new Set(
            Array.from({ length: SAMPLE_COUNT }, () =>
                pickIndex(random, count),
            ),
        )
        expect([...picked].sort()).toStrictEqual([0, 1, 2])
    })

    it("count が 1 なら 0 を返すこと", () => {
        expect(pickIndex(createRandom(SEED), 1)).toBe(0)
    })

    it.each([0, -1, 1.5])("count が %d なら例外にすること", (count) => {
        expect(() => pickIndex(createRandom(SEED), count)).toThrow(
            `Invalid count: ${count}`,
        )
    })
})

describe("pickOne", () => {
    it("並びの要素を返すこと", () => {
        expect(["a", "b"]).toContain(pickOne(createRandom(SEED), ["a", "b"]))
    })

    it("空の並びは例外にすること", () => {
        expect(() => pickOne(createRandom(SEED), [])).toThrow(
            "Invalid items: empty",
        )
    })
})

describe("pickStatPoints", () => {
    it("各能力 0〜32、合計 66 以下の整数を返すこと", () => {
        const random = createRandom(SEED)
        for (let count = 0; count < SAMPLE_COUNT; count++) {
            const sp = pickStatPoints(random)
            for (const key of STAT_KEYS) {
                expect(Number.isInteger(sp[key])).toBe(true)
                expect(sp[key]).toBeGreaterThanOrEqual(0)
                expect(sp[key]).toBeLessThanOrEqual(MAXIMUM_STAT_POINT)
            }
            const total = STAT_KEYS.reduce((sum, key) => sum + sp[key], 0)
            expect(total).toBeLessThanOrEqual(MAXIMUM_TOTAL_STAT_POINTS)
        }
    })

    it("上限の 32 と合計 66 ちょうどの配分も選ぶこと", () => {
        const random = createRandom(SEED)
        const samples = Array.from({ length: SAMPLE_COUNT }, () =>
            pickStatPoints(random),
        )
        expect(
            samples.some((sp) =>
                STAT_KEYS.some((key) => sp[key] === MAXIMUM_STAT_POINT),
            ),
        ).toBe(true)
        expect(
            samples.some(
                (sp) =>
                    STAT_KEYS.reduce((sum, key) => sum + sp[key], 0) ===
                    MAXIMUM_TOTAL_STAT_POINTS,
            ),
        ).toBe(true)
    })
})

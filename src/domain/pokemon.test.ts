import { describe, expect, it } from "vitest"
import { calculateRealABCDS, calculateRealHP } from "./pokemon"

describe("calculateRealHP", () => {
    it("Real hit point can be calculated (Espathra).", () => {
        expect(calculateRealHP(95, 32)).toBe(202)
    })
})

describe("calculateABCDS", () => {
    it("ABCDS 実数値が計算できること（クエスパトラ - 最速）", () => {
        expect(calculateRealABCDS(105, 32, 1.1)).toBe(172)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - 準速）", () => {
        expect(calculateRealABCDS(105, 32, 1.0)).toBe(157)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - おくびょう - S - 6）", () => {
        expect(calculateRealABCDS(105, 6, 1.1)).toBe(144)
    })
})

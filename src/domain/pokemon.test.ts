import { describe, expect, it } from "vitest"
import { calculateRealHP } from "./pokemon"

describe("calculateRealHP", () => {
    it("Real hit point can be calculated.", () => {
        // Espathra
        expect(calculateRealHP(95, 32)).toBe(202)
    })
})

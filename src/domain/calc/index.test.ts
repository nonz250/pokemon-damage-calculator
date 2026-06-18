import {describe, expect, it} from "vitest";
import {calculateDamage} from "./index.js";

describe("calculateDamage", () => {
    it("Damage can be calculated.", () => {
        const actual = calculateDamage()
        expect(actual).toBe(null)
    })
})
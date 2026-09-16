import { describe, expect, it } from "vitest"
import { errorResult, exitCodeOf } from "./result.js"

describe("exitCodeOf", () => {
    it("素のErrorは入力値の誤りになること", () => {
        expect(exitCodeOf(new Error("Unknown pokemon: Unknown"))).toBe(2)
    })

    it("TypeErrorは計算エラーになること", () => {
        expect(exitCodeOf(new TypeError("x is not a function"))).toBe(3)
    })

    it("RangeErrorも計算エラーになること", () => {
        expect(exitCodeOf(new RangeError("out of range"))).toBe(3)
    })

    it("Errorでない値は計算エラーになること", () => {
        expect(exitCodeOf("boom")).toBe(3)
    })

    it("Errorを継承した独自のクラスも計算エラーになること", () => {
        class CustomError extends Error {}

        expect(exitCodeOf(new CustomError("custom"))).toBe(3)
    })
})

describe("errorResult", () => {
    it("例外の文言を標準エラーにして終了コードを返すこと", () => {
        expect(
            errorResult(new Error("Unknown pokemon: Unknown"), false),
        ).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: Unknown",
            exitCode: 2,
        })
    })

    it("jsonのときは標準エラーもJSONにすること", () => {
        const result = errorResult(new Error("Invalid hits: 6"), true)

        expect(result.stdout).toBe("")
        expect(result.exitCode).toBe(2)
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message: "Invalid hits: 6" },
        })
    })

    it("計算エラーのJSONにも終了コードと同じ値が載ること", () => {
        const result = errorResult(new TypeError("boom"), true)

        expect(result.exitCode).toBe(3)
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 3, message: "boom" },
        })
    })
})

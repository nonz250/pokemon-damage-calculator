import type { Command } from "commander"
import { describe, expect, it } from "vitest"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import type { Language } from "@/cli/language"
import { createSearchCommand } from "@/cli/search"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"
import {
    type CliWarning,
    EXIT_USAGE_ERROR,
    errorResult,
    exitCodeOf,
    formatWarnings,
} from "./result.js"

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

describe("formatWarnings", () => {
    const warnings: readonly CliWarning[] = [
        { kind: "noAbility", who: "attacker" },
        {
            kind: "notLearned",
            who: { position: "attackers[0]" },
            pokemonId: "Hippowdon",
            moveId: "Thunderbolt",
        },
    ]

    it("警告を1行ずつWarningを付けて並べること", () => {
        expect(formatWarnings(warnings, false)).toBe(
            [
                "Warning: attacker has no ability given; calculated without an ability.",
                "Warning: attackers[0] (Hippowdon) does not learn Thunderbolt.",
            ].join("\n"),
        )
    })

    it("jsonのときは警告ごとに1行のJSONにすること", () => {
        expect(formatWarnings(warnings, true)).toBe(
            [
                JSON.stringify({
                    warning: {
                        message:
                            "attacker has no ability given; calculated without an ability.",
                    },
                }),
                JSON.stringify({
                    warning: {
                        message:
                            "attackers[0] (Hippowdon) does not learn Thunderbolt.",
                    },
                }),
            ].join("\n"),
        )
    })

    it("警告が無ければ空文字にすること", () => {
        expect(formatWarnings([], false)).toBe("")
    })
})

describe("withUsageErrors", () => {
    const commandsWithJson: readonly (readonly [
        string,
        (language: Language) => Command,
    ])[] = [
        ["batch", createBatchCommand],
        ["calc", createCalcCommand],
        ["confusion", createConfusionCommand],
        ["search", createSearchCommand],
        ["sp", createSpCommand],
        ["stats", createStatsCommand],
    ]

    const usageErrorOf = async (
        command: Command,
        argv: readonly string[],
    ): Promise<{ readonly written: string; readonly exitCode: unknown }> => {
        let written = ""
        try {
            await command
                .exitOverride()
                .configureOutput({
                    writeErr: (text) => {
                        written += text
                    },
                })
                .parseAsync(argv, { from: "user" })
        } catch (error) {
            return {
                written,
                exitCode: (error as { exitCode?: unknown }).exitCode,
            }
        }
        throw new Error("Expected a usage error")
    }

    it.each(
        commandsWithJson,
    )("%sはjsonを渡すと使い方の誤りも標準エラーにJSONで出すこと", async (_, create) => {
        const { written, exitCode } = await usageErrorOf(create("ja"), [
            "--json",
            "--unknown-flag",
        ])

        expect(JSON.parse(written)).toStrictEqual({
            error: {
                code: EXIT_USAGE_ERROR,
                message: expect.any(String),
            },
        })
        expect(written.endsWith("\n")).toBe(true)
        expect(exitCode).toBe(EXIT_USAGE_ERROR)
    })

    it("必須のオプションが無い誤りもJSONで出すこと", async () => {
        const { written } = await usageErrorOf(createCalcCommand("ja"), [
            "Lumina-Crash",
            "--attacker",
            "Espathra",
            "--json",
        ])

        expect(JSON.parse(written)).toStrictEqual({
            error: {
                code: EXIT_USAGE_ERROR,
                message:
                    "required option '--defender <pokemonId>' not specified",
            },
        })
    })

    it("jsonを渡さなければ使い方の誤りはcommanderの文言のままであること", async () => {
        const { written } = await usageErrorOf(createStatsCommand("ja"), [
            "--unknown-flag",
        ])

        expect(written).toBe("error: unknown option '--unknown-flag'\n")
    })
})

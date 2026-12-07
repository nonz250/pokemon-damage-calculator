import { afterEach, describe, expect, it, vi } from "vitest"
import { DEFAULT_NATURE_ID, DEFAULT_STAT_POINTS } from "@/cli/build"
import { createStatsCommand, runStats, type StatsOptions } from "@/cli/stats"

describe("runStats", () => {
    const espathraOptions: StatsOptions = {
        nature: "Timid",
        sp: "32,0,28,0,0,6",
        ability: "Speed-Boost",
    }
    const espathraStats = ["H 202", "A  72", "B 108", "C 121", "D  80", "S 144"]

    it("育成内容から実数値を標準出力に返すこと", () => {
        expect(runStats("Espathra", espathraOptions, "ja")).toStrictEqual({
            stdout: espathraStats.join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("既定のせいかくと能力ポイントでも実数値を返すこと", () => {
        expect(
            runStats(
                "Espathra",
                {
                    nature: DEFAULT_NATURE_ID,
                    sp: DEFAULT_STAT_POINTS,
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: ["H 170", "A  80", "B  80", "C 121", "D  80", "S 125"].join(
                "\n",
            ),
            stderr: "",
            exitCode: 0,
        })
    })

    it("未登録のポケモンは標準エラーと終了コード2になること", () => {
        expect(runStats("Unknown", espathraOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: Unknown",
            exitCode: 2,
        })
    })

    it("プロトタイプ由来のポケモンIDは標準エラーと終了コード2になること", () => {
        expect(runStats("constructor", espathraOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: constructor",
            exitCode: 2,
        })
    })

    it("未登録のせいかくは標準エラーと終了コード2になること", () => {
        expect(
            runStats(
                "Espathra",
                { ...espathraOptions, nature: "Unknown" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "Unknown nature: Unknown",
            exitCode: 2,
        })
    })

    it("能力ポイントの誤りは標準エラーと終了コード2になること", () => {
        expect(
            runStats("Espathra", { ...espathraOptions, sp: "0,0,0" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "Invalid sp: 0,0,0",
            exitCode: 2,
        })
    })

    it("jsonを指定すると実数値のオブジェクトを返すこと", () => {
        const result = runStats(
            "Espathra",
            {
                ...espathraOptions,
                json: true,
            },
            "ja",
        )

        expect(JSON.parse(result.stdout)).toStrictEqual({
            h: 202,
            a: 72,
            b: 108,
            c: 121,
            d: 80,
            s: 144,
        })
        expect(result.stderr).toBe("")
        expect(result.exitCode).toBe(0)
    })

    it("jsonのエラーは標準エラーにJSONを出すこと", () => {
        const result = runStats(
            "Unknown",
            { ...espathraOptions, json: true },
            "ja",
        )

        expect(result.stdout).toBe("")
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message: "Unknown pokemon: Unknown" },
        })
        expect(result.exitCode).toBe(2)
    })

    it("英語でも実数値をHからSの記号で出すこと", () => {
        expect(runStats("Espathra", espathraOptions, "en").stdout).toBe(
            espathraStats.join("\n"),
        )
    })

    it("jsonの標準出力は言語に関わらず同じであること", () => {
        const options = { ...espathraOptions, json: true }

        expect(runStats("Espathra", options, "en").stdout).toBe(
            runStats("Espathra", options, "ja").stdout,
        )
    })
})

describe("createStatsCommand", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("実数値を標準出力に書き終了コードが0になること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createStatsCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Espathra",
                    "--nature",
                    "Timid",
                    "--sp",
                    "32,0,28,0,0,6",
                    "--ability",
                    "Speed-Boost",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            ["H 202", "A  72", "B 108", "C 121", "D  80", "S 144"].join("\n"),
        )
        expect(process.exitCode).toBe(0)
    })

    it("入力の誤りを標準エラーに書き終了コードが2になること", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createStatsCommand("ja")
            .exitOverride()
            .parseAsync(["Unknown"], { from: "user" })

        expect(error).toHaveBeenCalledWith("Unknown pokemon: Unknown")
        expect(process.exitCode).toBe(2)
    })

    it("jsonを渡すと標準出力がJSONになること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createStatsCommand("ja")
            .exitOverride()
            .parseAsync(["Espathra", "--json"], { from: "user" })

        expect(JSON.parse(log.mock.calls[0]?.[0])).toStrictEqual({
            h: 170,
            a: 80,
            b: 80,
            c: 121,
            d: 80,
            s: 125,
        })
        expect(process.exitCode).toBe(0)
    })
})

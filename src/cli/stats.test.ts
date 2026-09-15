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
        expect(runStats("Espathra", espathraOptions)).toStrictEqual({
            stdout: espathraStats.join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("既定のせいかくと能力ポイントでも実数値を返すこと", () => {
        expect(
            runStats("Espathra", {
                nature: DEFAULT_NATURE_ID,
                sp: DEFAULT_STAT_POINTS,
            }),
        ).toStrictEqual({
            stdout: ["H 170", "A  80", "B  80", "C 121", "D  80", "S 125"].join(
                "\n",
            ),
            stderr: "",
            exitCode: 0,
        })
    })

    it("未登録のポケモンは標準エラーと終了コード1になること", () => {
        expect(runStats("Unknown", espathraOptions)).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: Unknown",
            exitCode: 1,
        })
    })

    it("プロトタイプ由来のポケモンIDは標準エラーと終了コード1になること", () => {
        expect(runStats("constructor", espathraOptions)).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: constructor",
            exitCode: 1,
        })
    })

    it("未登録のせいかくは標準エラーと終了コード1になること", () => {
        expect(
            runStats("Espathra", { ...espathraOptions, nature: "Unknown" }),
        ).toStrictEqual({
            stdout: "",
            stderr: "Unknown nature: Unknown",
            exitCode: 1,
        })
    })

    it("能力ポイントの誤りは標準エラーと終了コード1になること", () => {
        expect(
            runStats("Espathra", { ...espathraOptions, sp: "0,0,0" }),
        ).toStrictEqual({
            stdout: "",
            stderr: "Invalid sp: 0,0,0",
            exitCode: 1,
        })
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

        await createStatsCommand()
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

    it("入力の誤りを標準エラーに書き終了コードが1になること", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createStatsCommand()
            .exitOverride()
            .parseAsync(["Unknown"], { from: "user" })

        expect(error).toHaveBeenCalledWith("Unknown pokemon: Unknown")
        expect(process.exitCode).toBe(1)
    })
})

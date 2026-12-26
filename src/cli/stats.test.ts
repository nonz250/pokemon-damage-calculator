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

    it("とくせいを省いても none を渡しても実数値は変わらず標準エラーが空であること", () => {
        const { ability: _, ...withoutAbility } = espathraOptions
        const expected = {
            stdout: espathraStats.join("\n"),
            stderr: "",
            exitCode: 0,
        }

        expect(runStats("Espathra", withoutAbility, "ja")).toStrictEqual(
            expected,
        )
        expect(
            runStats("Espathra", { ...espathraOptions, ability: "none" }, "ja"),
        ).toStrictEqual(expected)
    })

    it.each([
        "Unknown",
        "ネイティオ",
    ])("未登録のポケモン%sは標準エラーと終了コード2になること", (name) => {
        expect(runStats(name, espathraOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: `ポケモンが見つからない: ${name}`,
            exitCode: 2,
        })
    })

    it("プロトタイプ由来のポケモンIDは標準エラーと終了コード2になること", () => {
        expect(runStats("constructor", espathraOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: "ポケモンが見つからない: constructor",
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
            stderr: "性格が見つからない: Unknown",
            exitCode: 2,
        })
    })

    it("能力ポイントの誤りは標準エラーと終了コード2になること", () => {
        expect(
            runStats("Espathra", { ...espathraOptions, sp: "0,0,0" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "sp の値が正しくない: 0,0,0",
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
            error: { code: 2, message: "ポケモンが見つからない: Unknown" },
        })
        expect(result.exitCode).toBe(2)
    })

    it("英語でも実数値をHからSの記号で出すこと", () => {
        expect(runStats("Espathra", espathraOptions, "en").stdout).toBe(
            espathraStats.join("\n"),
        )
    })

    it.each([
        [{ nature: "Unknown" }, "Unknown nature: Unknown"],
        [
            { sp: "ASX" },
            "Unknown sp preset: ASX (one of AS, CS, HA, HC, HB, HD)",
        ],
        [{ sp: "A32,a2" }, "Invalid sp: duplicate a"],
        [
            { sp: "x32" },
            "Invalid sp: x32 (write a stat letter h, a, b, c, d, or s with its value, such as a32)",
        ],
        [
            { sp: "AS,b2" },
            "Invalid sp: write the preset AS alone, or add where its rest goes as AS+<stat letter><value>",
        ],
        [
            { sp: "AS+H1D1" },
            "Invalid sp: AS+H1D1 (write one stat letter with its value after AS+)",
        ],
        [{ sp: "AS+A2" }, "Invalid sp: AS already puts 32 in a"],
        [{ sp: "AS+B3" }, "Invalid sp: b3 is more than the 2 that AS leaves"],
    ])("英語では入力の誤り%jを英語の文で出すこと", (options, message) => {
        expect(
            runStats("Espathra", { ...espathraOptions, ...options }, "en"),
        ).toStrictEqual({ stdout: "", stderr: message, exitCode: 2 })
    })

    it.each([
        [
            { sp: "x32" },
            "sp の値が正しくない: x32（能力の文字 h、a、b、c、d、s のどれかに値を付けて a32 のように書く）",
        ],
        [
            { sp: "AS,b2" },
            "sp の値が正しくない: プリセット AS は単独で書くか、残りの振り先を AS+<能力の文字><値> の形で添える",
        ],
        [
            { sp: "AS+H1D1" },
            "sp の値が正しくない: AS+H1D1（AS+ のあとには能力の文字 1 つと値を書く）",
        ],
        [{ sp: "AS+A2" }, "sp の値が正しくない: AS は a に 32 振っている"],
        [
            { sp: "AS+B3" },
            "sp の値が正しくない: b3 は AS の残りの 2 を超えている",
        ],
    ])("能力ポイントの書き方の誤り%jを日本語の文で出すこと", (options, message) => {
        expect(
            runStats("Espathra", { ...espathraOptions, ...options }, "ja")
                .stderr,
        ).toBe(message)
    })

    describe("イッカネズミの2つのすがた", () => {
        const mausholdOptions: StatsOptions = {
            nature: "Jolly",
            sp: "2,32,0,0,0,32",
            ability: "Technician",
        }
        // 種族値 74-75-70-65-75-111 にようきと能力ポイントを当てた値
        const mausholdStats = [
            "H 151",
            "A 127",
            "B  90",
            "C  76",
            "D  95",
            "S 179",
        ].join("\n")

        it.each([
            ["イッカネズミ", "ja"],
            ["Maushold", "en"],
            ["イッカネズミ(4ひきかぞく)", "ja"],
            ["Maushold (Family of Four)", "en"],
        ] as const)("%sを指定すると同じ実数値を出すこと", (name, language) => {
            expect(runStats(name, mausholdOptions, language)).toStrictEqual({
                stdout: mausholdStats,
                stderr: "",
                exitCode: 0,
            })
        })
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

        expect(error).toHaveBeenCalledWith("ポケモンが見つからない: Unknown")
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

describe("stats --help", () => {
    it.each([
        ["ja", "持てる特性の 1 つ目"],
        ["en", "first ability"],
    ] as const)("--abilityに特性を省いたときの既定と none を%sで出すこと", (language, firstAbility) => {
        const option = createStatsCommand(language).options.find(
            (candidate) => candidate.long === "--ability",
        )
        expect(option?.description).toContain(firstAbility)
        expect(option?.description).toContain("none")
    })

    it("--spに3通りの書き方とプリセットの内訳を出すこと", () => {
        const option = createStatsCommand("ja").options.find(
            (candidate) => candidate.long === "--sp",
        )
        expect(option?.flags).toBe("--sp <sp>")
        expect(option?.description).toContain("0,32,0,0,2,32")
        expect(option?.description).toContain("a32,s32")
        expect(option?.description).toContain("AS (a32,s32,h2)")
        expect(option?.description).toContain("HD (h32,d32,b2)")
    })

    it.each([
        "ja",
        "en",
    ] as const)("%sで--spに残りの振り先を添える書き方の例を出すこと", (language) => {
        const description = createStatsCommand(language).options.find(
            (candidate) => candidate.long === "--sp",
        )?.description
        expect(description).toContain("AS+B2")
        expect(description).toContain("HB+S2")
    })
})

describe("stats の能力ポイントの短い書き方", () => {
    const jollyGarchomp: StatsOptions = { nature: "Jolly", sp: "AS" }
    // H = 108 + 2 + 75、A = 130 + 32 + 20、C = floor((80 + 20) × 0.9)、S = floor((102 + 32 + 20) × 1.1)
    const jollyGarchompAsStats = [
        "H 185",
        "A 182",
        "B 115",
        "C  90",
        "D 105",
        "S 169",
    ].join("\n")

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("プリセットの実数値を出し、性格はプリセットで変わらないこと", () => {
        expect(runStats("Garchomp", jollyGarchomp, "ja").stdout).toBe(
            jollyGarchompAsStats,
        )
    })

    it.each([
        "a32,s32,h2",
        "A32 S32 H2",
        "2,32,0,0,0,32",
    ])("%s もプリセットと同じ実数値になること", (sp) => {
        expect(
            runStats("Garchomp", { ...jollyGarchomp, sp }, "ja").stdout,
        ).toBe(jollyGarchompAsStats)
    })

    it("未知のプリセットは一覧を添えて標準エラーと終了コード2になること", () => {
        expect(
            runStats("Garchomp", { ...jollyGarchomp, sp: "ASX" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "能力ポイントのプリセットが見つからない: ASX（使える値: AS、CS、HA、HC、HB、HD）",
            exitCode: 2,
        })
    })

    it.each([
        ["A32,a2", "sp の値が正しくない: a が重なっている"],
        ["a33", "sp.a の値が正しくない: 33"],
        ["a32,b32,c3", "sp total の値が正しくない: 67"],
        ["AS+A2", "sp の値が正しくない: AS は a に 32 振っている"],
        ["AS+B3", "sp の値が正しくない: b3 は AS の残りの 2 を超えている"],
    ])("%s はjsonならエラーのJSONを1行出し終了コード2になること", (sp, message) => {
        const result = runStats(
            "Garchomp",
            {
                ...jollyGarchomp,
                sp,
                json: true,
            },
            "ja",
        )

        expect(result.stdout).toBe("")
        expect(result.stderr).not.toContain("\n")
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message },
        })
        expect(result.exitCode).toBe(2)
    })

    it("残りの振り先を添えると、既定の振り先のHではなく添えたBに2を振ること", () => {
        // H = 108 + 0 + 75、B = 95 + 2 + 20。ほかは AS と同じ
        expect(
            runStats("Garchomp", { ...jollyGarchomp, sp: "AS+B2" }, "ja")
                .stdout,
        ).toBe(
            ["H 183", "A 182", "B 117", "C  90", "D 105", "S 169"].join("\n"),
        )
    })

    it("残りの振り先を添えたプリセットは6つ並べた形と同じ実数値になること", () => {
        expect(
            runStats("Garchomp", { ...jollyGarchomp, sp: "HB+S2" }, "ja"),
        ).toStrictEqual(
            runStats(
                "Garchomp",
                { ...jollyGarchomp, sp: "32,0,32,0,0,2" },
                "ja",
            ),
        )
    })

    it("コマンドラインの--spでも残りの振り先を添えたプリセットを読むこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createStatsCommand("ja")
            .exitOverride()
            .parseAsync(["Garchomp", "--nature", "Jolly", "--sp", "AS+B2"], {
                from: "user",
            })

        expect(log).toHaveBeenCalledWith(
            ["H 183", "A 182", "B 117", "C  90", "D 105", "S 169"].join("\n"),
        )
        expect(process.exitCode).toBe(0)
    })

    it("コマンドラインの--spでもプリセットを読むこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createStatsCommand("ja")
            .exitOverride()
            .parseAsync(["Garchomp", "--nature", "Jolly", "--sp", "AS"], {
                from: "user",
            })

        expect(log).toHaveBeenCalledWith(jollyGarchompAsStats)
        expect(process.exitCode).toBe(0)
    })
})

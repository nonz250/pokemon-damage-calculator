import { afterEach, describe, expect, it, vi } from "vitest"
import type { ConfusionOptions } from "@/cli/confusion"
import { createConfusionCommand, runConfusion } from "@/cli/confusion"

describe("runConfusion", () => {
    const baseOptions: ConfusionOptions = {
        nature: "Impish",
        sp: "32,0,2,0,32,0",
        ability: "Sand-Stream",
    }
    const confusionRolls = "14 14 14 14 15 15 15 15 15 15 16 16 16 16 16 17"

    it("こんらんの自傷を標準出力に3行で返すこと", () => {
        expect(runConfusion("Hippowdon", baseOptions, "ja")).toStrictEqual({
            stdout: [
                confusionRolls,
                "14 - 17 (6.5% - 7.9%)",
                "確定 16 発 / 乱数 13 発 (0.1% 未満)",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("とくせいに none を渡しても特性なしで計算すること", () => {
        expect(
            runConfusion(
                "Hippowdon",
                { ...baseOptions, ability: "none" },
                "ja",
            ).stdout.split("\n")[0],
        ).toBe(confusionRolls)
    })

    it("残りHPを指定するとそのHPに対する確定数になること", () => {
        expect(
            runConfusion(
                "Hippowdon",
                { ...baseOptions, currentHp: "20" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [confusionRolls, "14 - 17 (6.5% - 7.9%)", "確定 2 発"].join(
                "\n",
            ),
            stderr: "",
            exitCode: 0,
        })
    })

    it("能力ランクを受け取って自傷ダメージに反映すること", () => {
        expect(
            runConfusion(
                "Hippowdon",
                {
                    ...baseOptions,
                    ranks: "2,0,0,0,0",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                "27 27 27 28 28 28 29 29 29 30 30 30 31 31 31 32",
                "27 - 32 (12.6% - 14.9%)",
                "確定 8 発 / 乱数 7 発 (0.6%)",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("未登録のポケモンは標準エラーと終了コード2になること", () => {
        expect(runConfusion("Unknown", baseOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: "ポケモンが見つからない: Unknown",
            exitCode: 2,
        })
    })

    it("英語では未登録のポケモンを英語の文で出すこと", () => {
        expect(runConfusion("Unknown", baseOptions, "en").stderr).toBe(
            "Unknown pokemon: Unknown",
        )
    })

    it("範囲外の能力ランクは標準エラーと終了コード2になること", () => {
        expect(
            runConfusion(
                "Hippowdon",
                {
                    ...baseOptions,
                    ranks: "7,0,0,0,0",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "selfRanks.a の値が正しくない: 7",
            exitCode: 2,
        })
    })

    it("範囲外の残りHPは標準エラーと終了コード2になること", () => {
        expect(
            runConfusion("Hippowdon", { ...baseOptions, currentHp: "0" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "currentHp の値が正しくない: 0",
            exitCode: 2,
        })
    })

    it("jsonの出力が乱数と集計と確定数の3つを持つこと", () => {
        const result = runConfusion(
            "Hippowdon",
            {
                ...baseOptions,
                json: true,
            },
            "ja",
        )

        expect(Object.keys(JSON.parse(result.stdout))).toStrictEqual([
            "rolls",
            "summary",
            "knockOut",
        ])
        expect(result.stderr).toBe("")
        expect(result.exitCode).toBe(0)
    })

    it("英語では確定数を英語の文で出すこと", () => {
        expect(runConfusion("Hippowdon", baseOptions, "en").stdout).toBe(
            [
                confusionRolls,
                "14 - 17 (6.5% - 7.9%)",
                "guaranteed 16HKO / under 0.1% chance to 13HKO",
            ].join("\n"),
        )
    })

    it("jsonの標準出力は言語に関わらず同じであること", () => {
        const options = { ...baseOptions, json: true }

        expect(runConfusion("Hippowdon", options, "en").stdout).toBe(
            runConfusion("Hippowdon", options, "ja").stdout,
        )
    })
})

describe("createConfusionCommand", () => {
    const hippowdonArgv = [
        "Hippowdon",
        "--nature",
        "Impish",
        "--sp",
        "32,0,2,0,32,0",
        "--ability",
        "Sand-Stream",
    ]

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("コマンドラインから自傷ダメージを標準出力に出すこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createConfusionCommand("ja")
            .exitOverride()
            .parseAsync(hippowdonArgv, { from: "user" })

        expect(log).toHaveBeenCalledWith(
            expect.stringContaining(
                "14 14 14 14 15 15 15 15 15 15 16 16 16 16 16 17",
            ),
        )
        expect(process.exitCode).toBe(0)
    })

    it("jsonを渡すと標準出力がJSONになること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createConfusionCommand("ja")
            .exitOverride()
            .parseAsync([...hippowdonArgv, "--json"], { from: "user" })

        const parsed = JSON.parse(log.mock.calls[0]?.[0])

        expect(Object.keys(parsed)).toStrictEqual([
            "rolls",
            "summary",
            "knockOut",
        ])
        expect(parsed.rolls).toHaveLength(16)
        expect(process.exitCode).toBe(0)
    })
})

describe("confusion --help", () => {
    it.each([
        ["ja", "持てる特性の 1 つ目"],
        ["en", "first ability"],
    ] as const)("--abilityに特性を省いたときの既定と none を%sで出すこと", (language, firstAbility) => {
        const option = createConfusionCommand(language).options.find(
            (candidate) => candidate.long === "--ability",
        )
        expect(option?.description).toContain(firstAbility)
        expect(option?.description).toContain("none")
    })

    it("--spに3通りの書き方とプリセットの内訳を出すこと", () => {
        const option = createConfusionCommand("ja").options.find(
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
        const description = createConfusionCommand(language).options.find(
            (candidate) => candidate.long === "--sp",
        )?.description
        expect(description).toContain("AS+B2")
        expect(description).toContain("HB+S2")
    })
})

describe("confusion の能力ポイントの短い書き方", () => {
    const hippowdonOptions: ConfusionOptions = {
        nature: "Impish",
        sp: "32,0,2,0,32,0",
        ability: "Sand-Stream",
    }

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it.each([
        "HD",
        "h32,d32,b2",
    ])("%s は6つ並べた形と同じ自傷ダメージになること", (sp) => {
        expect(
            runConfusion("Hippowdon", { ...hippowdonOptions, sp }, "ja"),
        ).toStrictEqual(runConfusion("Hippowdon", hippowdonOptions, "ja"))
    })

    it("残りの振り先を添えたプリセットは6つ並べた形と同じ自傷ダメージになること", () => {
        expect(
            runConfusion(
                "Hippowdon",
                { ...hippowdonOptions, sp: "HD+S2" },
                "ja",
            ),
        ).toStrictEqual(
            runConfusion(
                "Hippowdon",
                { ...hippowdonOptions, sp: "32,0,0,0,32,2" },
                "ja",
            ),
        )
    })

    it("コマンドラインの--spでも部分指定を読むこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createConfusionCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Hippowdon",
                    "--nature",
                    "Impish",
                    "--sp",
                    "h32 d32 b2",
                    "--ability",
                    "Sand-Stream",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            runConfusion("Hippowdon", hippowdonOptions, "ja").stdout,
        )
        expect(process.exitCode).toBe(0)
    })
})

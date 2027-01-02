import { afterEach, describe, expect, it, vi } from "vitest"
import type { Language } from "@/cli/language"
import { createProgram, invalidLanguageResult, runProgram } from "@/cli/program"

describe("invalidLanguageResult", () => {
    it("--langの誤りを使える値を添えて終了コード1にすること", () => {
        expect(
            invalidLanguageResult(
                ["--lang", "fr"],
                { source: "option", raw: "fr" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "--lang の値が正しくない: fr（ja か en）",
            exitCode: 1,
        })
    })

    it("PDC_LANGの誤りを環境変数とわかる文にすること", () => {
        expect(
            invalidLanguageResult([], { source: "env", raw: "fr" }, "ja")
                .stderr,
        ).toBe("環境変数 PDC_LANG の値が正しくない: fr（ja か en）")
    })

    it("英語では英語の文にすること", () => {
        expect(
            invalidLanguageResult(
                ["--lang", "fr"],
                { source: "option", raw: "fr" },
                "en",
            ).stderr,
        ).toBe("Invalid --lang: fr (ja or en)")
        expect(
            invalidLanguageResult([], { source: "env", raw: "fr" }, "en")
                .stderr,
        ).toBe("Invalid PDC_LANG: fr (ja or en)")
    })

    it("jsonを渡したときは使い方の誤りと同じJSON1行にすること", () => {
        expect(
            invalidLanguageResult(
                ["calc", "Earthquake", "--json", "--lang", "fr"],
                { source: "option", raw: "fr" },
                "ja",
            ).stderr,
        ).toBe(
            '{"error":{"code":1,"message":"--lang の値が正しくない: fr（ja か en）"}}',
        )
    })

    it("--の後ろの--jsonは引数なのでJSONにしないこと", () => {
        expect(
            invalidLanguageResult(
                ["--lang", "fr", "search", "move", "--", "--json"],
                { source: "option", raw: "fr" },
                "ja",
            ).stderr,
        ).toBe("--lang の値が正しくない: fr（ja か en）")
    })
})

describe("runProgram", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        process.exitCode = undefined
    })

    const stdoutOf = async (
        argv: readonly string[],
        env: Readonly<Record<string, string>> = {},
    ): Promise<string> => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        vi.spyOn(console, "error").mockImplementation(() => {})
        await runProgram(argv, env)
        const output = log.mock.calls.map(([line]) => line).join("\n")
        log.mockClear()
        return output
    }
    const calcArgs = [
        "calc",
        "じしん",
        "--attacker",
        "ガブリアス",
        "--defender",
        "メタグロス",
    ]

    const englishCalc = [
        "116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138",
        "116 - 138 (74.8% - 89.0%)",
        "guaranteed 2HKO",
        "Critical hit chance: 1/24 (stage 0)",
    ].join("\n")

    it("--langも環境変数も無ければ日本語で出すこと", async () => {
        expect((await stdoutOf(calcArgs)).split("\n")[2]).toBe("確定 2 発")
        expect(process.exitCode).toBe(0)
    })

    it("--lang enはサブコマンドの前でも後ろでも英語にすること", async () => {
        expect(await stdoutOf(["--lang", "en", ...calcArgs])).toBe(englishCalc)
        expect(await stdoutOf([...calcArgs, "--lang", "en"])).toBe(englishCalc)
    })

    it("環境変数PDC_LANG=enで英語にし--lang jaがあれば日本語に戻すこと", async () => {
        expect(await stdoutOf(calcArgs, { PDC_LANG: "en" })).toBe(englishCalc)
        expect(
            (
                await stdoutOf([...calcArgs, "--lang", "ja"], {
                    PDC_LANG: "en",
                })
            ).split("\n")[2],
        ).toBe("確定 2 発")
    })

    it("言語の値が正しくなければコマンドを実行せず終了コード1にすること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await runProgram(calcArgs, { PDC_LANG: "fr" })

        expect(log).not.toHaveBeenCalled()
        expect(error).toHaveBeenCalledWith(
            "環境変数 PDC_LANG の値が正しくない: fr（ja か en）",
        )
        expect(process.exitCode).toBe(1)
    })
})

describe("createProgram", () => {
    const usageErrorOf = async (
        argv: readonly string[],
        language: Language = "ja",
    ): Promise<string> => {
        let written = ""
        try {
            await createProgram(language, argv)
                .exitOverride()
                .configureOutput({
                    writeErr: (text) => {
                        written += text
                    },
                })
                .parseAsync(argv, { from: "user" })
        } catch {
            return written
        }
        throw new Error("Expected a usage error")
    }

    it("jsonを渡すと値の無い--langの誤りもJSON1行にすること", async () => {
        expect(await usageErrorOf(["calc", "じしん", "--json", "--lang"])).toBe(
            `${JSON.stringify({ error: { code: 1, message: "オプション '--lang <lang>' の値が指定されていない" } })}\n`,
        )
    })

    it("知らないコマンドを候補を添えて表示の言語で出すこと", async () => {
        expect(await usageErrorOf(["calcc"])).toBe(
            "エラー: コマンド 'calcc' が見つからない（候補: calc）\n",
        )
        expect(await usageErrorOf(["calcc"], "en")).toBe(
            "error: unknown command 'calcc'\n(Did you mean calc?)\n",
        )
    })

    it("jsonを渡すと知らないコマンドの誤りも日本語のJSON1行にすること", async () => {
        expect(await usageErrorOf(["nosuch", "--json"])).toBe(
            `${JSON.stringify({ error: { code: 1, message: "コマンド 'nosuch' が見つからない" } })}\n`,
        )
    })

    it("jsonを渡さなければ値の無い--langの誤りを日本語で出すこと", async () => {
        expect(await usageErrorOf(["calc", "じしん", "--lang"])).toBe(
            "エラー: オプション '--lang <lang>' の値が指定されていない\n",
        )
    })
})

describe("createProgram のヘルプ", () => {
    const helpOf = (command: string, language: Language): string => {
        const subcommand = createProgram(language, []).commands.find(
            (candidate) => candidate.name() === command,
        )
        if (subcommand === undefined) throw new Error(`No ${command} command`)
        return subcommand.helpInformation()
    }

    it.each([
        "batch",
        "calc",
        "confusion",
        "search",
        "sp",
        "stats",
        "type",
    ])("%sのヘルプの末尾に全体のオプションとして--langを出すこと", (command) => {
        const lines = helpOf(command, "en").trimEnd().split("\n")
        const heading = lines.indexOf("Global Options:")

        expect(heading).toBeGreaterThan(0)
        expect(
            lines
                .slice(heading + 1)
                .some((line) => /^ {2}--lang <lang> /.test(line)),
        ).toBe(true)
    })

    describe.each(["calc", "sp", "batch"])("%sのヘルプ", (command) => {
        it.each<[Language, string, string]>([
            [
                "ja",
                "--unnerve-ally",
                "攻撃側の味方にきんちょうかんのポケモンがいる。",
            ],
            ["en", "--unnerve-ally", "The attacker has an Unnerve ally."],
            [
                "ja",
                "--fairy-aura-on-field",
                "場のほかのポケモンがフェアリーオーラを持っている。",
            ],
            [
                "en",
                "--fairy-aura-on-field",
                "Another Pokemon on the field has Fairy Aura.",
            ],
        ])("%sでは%sを説明つきで出すこと", (language, flag, description) => {
            // 説明は端末の幅で折り返すので、空白を除いて比べる
            const withoutSpaces = (text: string) => text.replace(/\s/g, "")

            expect(withoutSpaces(helpOf(command, language))).toContain(
                withoutSpaces(`${flag} ${description}`),
            )
        })
    })

    const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/
    const descriptionsOf = (language: Language): readonly string[] => {
        const program = createProgram(language, [])
        return [
            program.description(),
            ...program.commands.flatMap((command) => [
                command.description(),
                ...command.registeredArguments.map(
                    (argument) => argument.description,
                ),
                ...command.options.map((option) => option.description),
            ]),
        ]
    }

    it("日本語ではコマンド・引数・オプションの説明をすべて日本語で出すこと", () => {
        expect(
            descriptionsOf("ja").filter(
                (description) => !JAPANESE.test(description),
            ),
        ).toStrictEqual([])
    })

    it("英語ではコマンド・引数・オプションの説明に日本語を出さないこと", () => {
        expect(
            descriptionsOf("en").filter((description) =>
                JAPANESE.test(description),
            ),
        ).toStrictEqual([])
    })

    const programHelpOf = (language: Language): string =>
        createProgram(language, []).helpInformation()

    it("日本語ではプログラムのヘルプの見出しと-h・-V・helpコマンドの説明を日本語で出すこと", () => {
        const lines = programHelpOf("ja").split("\n")

        expect(lines[0]).toBe("使い方: pdc [options] [command]")
        expect(lines).toContain("オプション:")
        expect(lines).toContain("コマンド:")
        expect(lines).toContainEqual(
            expect.stringMatching(
                /^ {2}-V, --version +CLI とデータの版を出す。$/,
            ),
        )
        expect(lines).toContainEqual(
            expect.stringMatching(/^ {2}-h, --help +ヘルプを出す。$/),
        )
        expect(lines).toContainEqual(
            expect.stringMatching(
                /^ {2}help \[command\] +コマンドのヘルプを出す。$/,
            ),
        )
    })

    it("日本語ではサブコマンドのヘルプの見出しと既定値の注記を日本語で出すこと", () => {
        const lines = helpOf("calc", "ja").split("\n")

        expect(lines[0]).toBe("使い方: pdc calc [options] <moveId> [moveId2]")
        expect(lines).toContain("引数:")
        expect(lines).toContain("オプション:")
        expect(lines).toContain("全体のオプション:")
        expect(lines).toContainEqual(
            expect.stringMatching(
                /^ {2}--attacker-nature <natureId> +攻撃側の性格の ID。\(既定: "Hardy"\)$/,
            ),
        )
    })

    it.each([
        "batch",
        "calc",
        "confusion",
        "search",
        "sp",
        "stats",
        "type",
    ])("日本語の%sのヘルプにcommanderの英語の固定の文を残さないこと", (command) => {
        expect(helpOf(command, "ja")).not.toMatch(
            /Usage:|Arguments:|Options:|Commands:|display help|output the version|default:/,
        )
    })

    it("英語ではcommanderの見出しと既定値の注記を英語のまま出すこと", () => {
        const lines = helpOf("calc", "en").split("\n")

        expect(lines[0]).toBe("Usage: pdc calc [options] <moveId> [moveId2]")
        expect(lines).toContain("Arguments:")
        expect(lines).toContain("Options:")
        expect(lines).toContain("Global Options:")
        expect(lines).toContainEqual(
            expect.stringMatching(/^ {2}-h, --help +display help for command$/),
        )
        expect(lines).toContainEqual(
            expect.stringMatching(
                /^ {2}--attacker-nature <natureId> +Attacker nature ID\. \(default: "Hardy"\)$/,
            ),
        )
        expect(programHelpOf("en")).toMatch(
            /^ {2}-V, --version +output the version number$/m,
        )
    })

    /** 説明の列が commander の折り返す下限の 40 桁を超える端末の幅 */
    const HELP_WIDTHS = [80, 100, 120]
    const FULL_WIDTH = /[\u3000-\u30ff\u4e00-\u9fff\uff01-\uff60]/
    const FULL_WIDTH_COLUMNS = 2
    const HALF_WIDTH_COLUMNS = 1
    const widthOf = (line: string): number =>
        [...line].reduce(
            (width, character) =>
                width +
                (FULL_WIDTH.test(character)
                    ? FULL_WIDTH_COLUMNS
                    : HALF_WIDTH_COLUMNS),
            0,
        )
    const helpLinesOf = (
        language: Language,
        helpWidth: number,
    ): readonly string[] => {
        const program = createProgram(language, [])
        return [program, ...program.commands].flatMap((command) =>
            command
                .configureOutput({ getOutHelpWidth: () => helpWidth })
                .helpInformation()
                .split("\n"),
        )
    }

    it.each(
        HELP_WIDTHS,
    )("日本語のヘルプを全角を2桁と数えて%i桁の端末の幅で折り返すこと", (helpWidth) => {
        expect(
            helpLinesOf("ja", helpWidth).filter(
                (line) => widthOf(line) > helpWidth,
            ),
        ).toStrictEqual([])
    })

    it.each(
        HELP_WIDTHS,
    )("%i桁で折り返した日本語のヘルプの行を句読点・閉じ括弧・長音・波ダッシュ・小書きのかな・「1 つ目」の「目」で始めないこと", (helpWidth) => {
        expect(
            helpLinesOf("ja", helpWidth).filter((line) =>
                /^\s*[、。，．・：；？！ー〜目）」』】〕ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ):;,.!?]/.test(
                    line,
                ),
            ),
        ).toStrictEqual([])
    })

    it.each(
        HELP_WIDTHS,
    )("%i桁で折り返した日本語のヘルプの行を開き括弧で終えないこと", (helpWidth) => {
        expect(
            helpLinesOf("ja", helpWidth).filter((line) =>
                /[(（「『【〔]$/.test(line),
            ),
        ).toStrictEqual([])
    })

    it("半角の語のすぐ後ろの開き括弧を次の行に送ること", () => {
        /** commander の折り返す下限。開き括弧の直後の全角の文字がちょうど幅を超える */
        const wrapWidth = 40
        const beforeOpening = "a".repeat(wrapWidth - " ID(".length)
        const help = createProgram("ja", []).createHelp()

        expect(
            help.boxWrap(`${beforeOpening} ID(既定: "Hardy")`, wrapWidth),
        ).toBe(`${beforeOpening} ID\n(既定: "Hardy")`)
    })

    it.each([
        { boundary: "「〜」の手前", before: " 1".length },
        {
            boundary: "「〜」の後ろ",
            before: " 1".length + FULL_WIDTH_COLUMNS,
        },
    ])("数の範囲を幅の境目が$boundaryに来ても割らないこと", ({ before }) => {
        const wrapWidth = 40
        const beforeRange = "a".repeat(wrapWidth - before)
        const help = createProgram("ja", []).createHelp()

        expect(help.boxWrap(`${beforeRange} 1〜15 回`, wrapWidth)).toBe(
            `${beforeRange}\n1〜15 回`,
        )
    })

    it("「1 つ目」の「目」で行を始めないこと", () => {
        const wrapWidth = 40
        const beforeOrdinal = "a".repeat(
            wrapWidth - " 1 ".length - FULL_WIDTH_COLUMNS,
        )
        const help = createProgram("ja", []).createHelp()

        expect(help.boxWrap(`${beforeOrdinal} 1 つ目で計算`, wrapWidth)).toBe(
            `${beforeOrdinal} 1\nつ目で計算`,
        )
    })

    it("日本語のヘルプの折り返した行も説明の列の位置にそろえること", () => {
        const lines = helpOf("stats", "ja").split("\n")
        const first = lines.findIndex((line) => line.startsWith("  --sp <sp>"))
        const descriptionColumn = lines[first]?.indexOf("能力ポイント。")

        expect(lines[first + 1]?.search(/\S/)).toBe(descriptionColumn)
    })
})

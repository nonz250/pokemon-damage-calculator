import { Command } from "commander"
import { describe, expect, it } from "vitest"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import {
    InputError,
    type InputErrorDetail,
    type InvalidReason,
} from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { createSearchCommand } from "@/cli/search"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"
import {
    type CliInfo,
    type CliWarning,
    EXIT_USAGE_ERROR,
    errorResult,
    exitCodeOf,
    formatNotices,
    formatWarnings,
    usageErrorMessageOf,
    withUsageErrors,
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

describe("exitCodeOf of InputError", () => {
    it("InputErrorは入力値の誤りになること", () => {
        expect(
            exitCodeOf(
                new InputError({
                    kind: "invalid",
                    field: "turns",
                    reason: { kind: "value", value: "0" },
                }),
            ),
        ).toBe(2)
    })
})

const inputError = (detail: InputErrorDetail): InputError =>
    new InputError(detail)
const invalidAt = (field: string, reason: InvalidReason): InputError =>
    inputError({ kind: "invalid", field, reason })

describe("errorResult", () => {
    it("例外の文言を標準エラーにして終了コードを返すこと", () => {
        expect(errorResult(new Error("boom"), false, "ja")).toStrictEqual({
            stdout: "",
            stderr: "boom",
            exitCode: 2,
        })
    })

    it("jsonのときは標準エラーもJSONにすること", () => {
        const result = errorResult(
            invalidAt("sp total", { kind: "value", value: "96" }),
            true,
            "ja",
        )

        expect(result.stdout).toBe("")
        expect(result.exitCode).toBe(2)
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message: "sp total の値が正しくない: 96" },
        })
    })

    it("jsonのmessageも表示の言語にすること", () => {
        const result = errorResult(
            invalidAt("sp total", { kind: "value", value: "96" }),
            true,
            "en",
        )

        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message: "Invalid sp total: 96" },
        })
    })

    it("計算エラーのJSONにも終了コードと同じ値が載ること", () => {
        const result = errorResult(new TypeError("boom"), true, "ja")

        expect(result.exitCode).toBe(3)
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 3, message: "boom" },
        })
    })

    it.each<readonly [string, InputError, string, string]>([
        [
            "未登録のIDの候補を表示の言語の名前にすること",
            inputError({
                kind: "unknownId",
                catalogKind: "pokemon",
                raw: "メタグロスx",
                suggestions: ["Metagross"],
            }),
            "ポケモンが見つからない: メタグロスx（候補: メタグロス）",
            "Unknown pokemon: メタグロスx (did you mean Metagross?)",
        ],
        [
            "未登録のIDの候補が複数なら言語の区切りで並べること",
            inputError({
                kind: "unknownId",
                catalogKind: "move",
                raw: "Zzz",
                suggestions: ["Earthquake", "Thunderbolt"],
            }),
            "技が見つからない: Zzz（候補: じしん、10まんボルト）",
            "Unknown move: Zzz (did you mean Earthquake, Thunderbolt?)",
        ],
        [
            "候補が無ければ候補を付けないこと",
            inputError({
                kind: "unknownId",
                catalogKind: "item",
                raw: "Zzz",
                suggestions: [],
            }),
            "持ち物が見つからない: Zzz",
            "Unknown item: Zzz",
        ],
        [
            "選択肢の誤りに使える値を添えること",
            inputError({
                kind: "unknownChoice",
                field: "status",
                raw: "foo",
                choices: ["burn", "poison"],
            }),
            "状態異常が見つからない: foo（使える値: burn、poison）",
            "Unknown status: foo (one of burn, poison)",
        ],
        [
            "値の誤りの項目名は識別子のまま出すこと",
            invalidAt("sp.a", { kind: "value", value: "40" }),
            "sp.a の値が正しくない: 40",
            "Invalid sp.a: 40",
        ],
        [
            "batchの理由を表示の言語にすること",
            invalidAt("attackers[0].sp", { kind: "notSixNumbers" }),
            "attackers[0].sp の値が正しくない: 6 個の数ではない",
            "Invalid attackers[0].sp: not six numbers",
        ],
        [
            "重なった技を表示の言語の名前にすること",
            invalidAt("attackers[0].moves", {
                kind: "duplicateMove",
                moveId: "Earthquake",
            }),
            "attackers[0].moves の値が正しくない: じしん が重なっている",
            "Invalid attackers[0].moves: duplicate Earthquake",
        ],
        [
            "習得技のデータが無いポケモンを表示の言語の名前にすること",
            invalidAt("attackers[0]", {
                kind: "noLearnset",
                pokemonId: "Hippowdon",
            }),
            "attackers[0] の値が正しくない: カバルドン の習得技のデータが無い",
            "Invalid attackers[0]: Hippowdon has no learnset",
        ],
        [
            "標準入力の誤りはNodeの文をそのまま埋め込むこと",
            invalidAt("attackers", {
                kind: "unreadableStdin",
                message: "broken pipe",
            }),
            "attackers の値が正しくない: 標準入力: broken pipe",
            "Invalid attackers: standard input: broken pipe",
        ],
    ])("%s", (_, error, ja, en) => {
        expect(errorResult(error, false, "ja").stderr).toBe(ja)
        expect(errorResult(error, false, "en").stderr).toBe(en)
    })
})

describe("errorResult of the errors from the library", () => {
    it.each([
        ["Invalid sp total: 96", "sp total の値が正しくない: 96"],
        [
            "Invalid substituteHp: no substitute",
            "substituteHp の値が正しくない: みがわりが無い",
        ],
        [
            "Invalid isCriticalByChance: always critical",
            "isCriticalByChance の値が正しくない: 必ず急所に当たる",
        ],
        [
            "Invalid isPowerDoubled: no chance to double",
            "isPowerDoubled の値が正しくない: 確率で威力が 2 倍になる技ではない",
        ],
        [
            "Invalid toxicTurns: not badly poisoned",
            "toxicTurns の値が正しくない: もうどくではない",
        ],
        [
            "Invalid boundTurns: not bound",
            "boundTurns の値が正しくない: バインドされていない",
        ],
        [
            "Invalid defenderContacts: no attack",
            "defenderContacts の値が正しくない: 攻撃しない",
        ],
        [
            "Invalid party: missing Metagross",
            "party の値が正しくない: メタグロス が無い",
        ],
        [
            "Invalid attackStat: defender.b",
            "attackStat の値が正しくない: defender.b",
        ],
    ])("ライブラリの%sを日本語の文に組み直すこと", (message, expected) => {
        expect(errorResult(new Error(message), false, "ja").stderr).toBe(
            expected,
        )
    })

    it.each([
        "constructor",
        "toString",
        "__proto__",
    ])("ライブラリの値が%sでも句の表に無い値としてそのまま出すこと", (value) => {
        expect(
            errorResult(new Error(`Invalid party: ${value}`), false, "ja")
                .stderr,
        ).toBe(`party の値が正しくない: ${value}`)
    })

    it.each([
        "Invalid sp total: 96",
        "Invalid substituteHp: no substitute",
        "Invalid party: missing Metagross",
    ])("英語では%sをそのまま出すこと", (message) => {
        expect(errorResult(new Error(message), false, "en").stderr).toBe(
            message,
        )
    })

    it("持っている持ち物を表示の言語の名前にすること", () => {
        const error = new Error(
            "Invalid attackerConsumedItem: holding Kings-Rock",
        )

        expect(errorResult(error, false, "ja").stderr).toBe(
            "attackerConsumedItem の値が正しくない: おうじゃのしるし を持っている",
        )
        expect(errorResult(error, false, "en").stderr).toBe(
            "Invalid attackerConsumedItem: holding King’s Rock",
        )
    })

    it("名前が入力に戻らない足りないポケモンはIDで出すこと", () => {
        const error = new Error("Invalid party: missing Pyroar-Male")

        expect(errorResult(error, false, "en").stderr).toBe(
            "Invalid party: missing Pyroar-Male",
        )
        expect(errorResult(error, false, "ja").stderr).toBe(
            "party の値が正しくない: カエンジシ(オスのすがた) が無い",
        )
    })

    it("足りないポケモンを表示の言語の名前にすること", () => {
        const error = new Error("Invalid party: missing Mega-Charizard-Y")

        expect(errorResult(error, false, "ja").stderr).toBe(
            "party の値が正しくない: メガリザードンY が無い",
        )
        expect(errorResult(error, false, "en").stderr).toBe(
            "Invalid party: missing Mega Charizard Y",
        )
    })

    it.each([
        "Invalid type ID",
        "formula is undefined",
    ])("形に合わない%sはそのまま出すこと", (message) => {
        expect(errorResult(new Error(message), false, "ja").stderr).toBe(
            message,
        )
    })

    it("計算側の不具合の文は組み直さずにそのまま出すこと", () => {
        expect(
            errorResult(new TypeError("Invalid x: y"), false, "ja").stderr,
        ).toBe("Invalid x: y")
    })

    it("jsonのmessageも組み直した文にすること", () => {
        expect(
            JSON.parse(
                errorResult(new Error("Invalid hits: 6"), true, "ja").stderr,
            ),
        ).toStrictEqual({
            error: { code: 2, message: "hits の値が正しくない: 6" },
        })
    })
})

describe("formatWarnings", () => {
    const warnings: readonly CliWarning[] = [
        {
            kind: "notLearned",
            who: "attacker",
            pokemonId: "Espathra",
            moveId: "Night-Slash",
        },
        {
            kind: "notLearned",
            who: "defender",
            pokemonId: "Hippowdon",
            moveId: "Thunderbolt",
        },
    ]

    it("警告を1行ずつ警告の接頭を付けて日本語で並べること", () => {
        expect(formatWarnings(warnings, false, "ja")).toBe(
            [
                "警告: 攻撃側のクエスパトラは つじぎりを覚えない。",
                "警告: 防御側のカバルドンは 10まんボルトを覚えない。",
            ].join("\n"),
        )
    })

    it("英語では英語の名前とWarningの接頭で並べること", () => {
        expect(formatWarnings(warnings, false, "en")).toBe(
            [
                "Warning: attacker (Espathra) does not learn Night Slash.",
                "Warning: defender (Hippowdon) does not learn Thunderbolt.",
            ].join("\n"),
        )
    })

    it("batchの位置を主語にすること", () => {
        const positioned: readonly CliWarning[] = [
            {
                kind: "notLearned",
                who: { position: "attackers[0]" },
                pokemonId: "Hippowdon",
                moveId: "Thunderbolt",
            },
        ]

        expect(formatWarnings(positioned, false, "ja")).toBe(
            ["警告: attackers[0] のカバルドンは 10まんボルトを覚えない。"].join(
                "\n",
            ),
        )
        expect(formatWarnings(positioned, false, "en")).toBe(
            [
                "Warning: attackers[0] (Hippowdon) does not learn Thunderbolt.",
            ].join("\n"),
        )
    })

    it("jsonのときは警告ごとに接頭の無い1行のJSONにすること", () => {
        expect(formatWarnings(warnings, true, "ja")).toBe(
            [
                JSON.stringify({
                    warning: {
                        message: "攻撃側のクエスパトラは つじぎりを覚えない。",
                    },
                }),
                JSON.stringify({
                    warning: {
                        message:
                            "防御側のカバルドンは 10まんボルトを覚えない。",
                    },
                }),
            ].join("\n"),
        )
    })

    it("持てない特性の警告を表示の言語の名前で出すこと", () => {
        const unowned: readonly CliWarning[] = [
            {
                kind: "unownedAbility",
                who: { position: "attackers[0]" },
                pokemonId: "Garchomp",
                abilityId: "Intimidate",
            },
        ]

        expect(formatWarnings(unowned, false, "ja")).toBe(
            "警告: attackers[0] のガブリアスはいかくを特性に持てない。",
        )
        expect(formatWarnings(unowned, false, "en")).toBe(
            "Warning: attackers[0] (Garchomp) does not have Intimidate as an ability.",
        )
    })

    it("警告が無ければ空文字にすること", () => {
        expect(formatWarnings([], false, "ja")).toBe("")
    })
})

describe("formatNotices", () => {
    const infos: readonly CliInfo[] = [
        {
            kind: "defaultAbility",
            who: { position: "defenders[0]" },
            pokemonId: "Azumarill",
            abilityId: "Thick-Fat",
            abilities: ["Thick-Fat", "Huge-Power", "Sap-Sipper"],
        },
    ]
    const warnings: readonly CliWarning[] = [
        {
            kind: "notLearned",
            who: "attacker",
            pokemonId: "Espathra",
            moveId: "Night-Slash",
        },
    ]

    it("情報を情報の接頭で先に、警告をそのあとに並べること", () => {
        expect(formatNotices(infos, warnings, false, "ja")).toBe(
            [
                "情報: defenders[0] のマリルリは特性が指定されていないので、1 つ目の特性のあついしぼうで計算した（持てる特性: あついしぼう、ちからもち、そうしょく）。",
                "警告: 攻撃側のクエスパトラは つじぎりを覚えない。",
            ].join("\n"),
        )
    })

    it("英語では英語の名前とInfoの接頭で並べること", () => {
        expect(formatNotices(infos, [], false, "en")).toBe(
            "Info: defenders[0] (Azumarill) has no ability given; calculated with Thick Fat, the first of Thick Fat, Huge Power, Sap Sipper.",
        )
    })

    it("攻撃するときに姿が変わった情報を表示の言語の名前で出すこと", () => {
        const attackForm: readonly CliInfo[] = [
            {
                kind: "attackForm",
                who: { position: "attackers[0]" },
                pokemonId: "Aegislash-Shield-Forme",
                abilityId: "Stance-Change",
                attackFormId: "Blade-Aegislash",
            },
        ]

        expect(formatNotices(attackForm, [], false, "ja")).toBe(
            "情報: attackers[0] のギルガルド(シールドフォルム)は、バトルスイッチでギルガルド(ブレードフォルム)に変わって攻撃するものとして計算した。",
        )
        expect(formatNotices(attackForm, [], false, "en")).toBe(
            "Info: attackers[0] (Aegislash (Shield Forme)) was calculated as attacking in the form of Blade Aegislash because of Stance Change.",
        )
    })

    it("省略した当たる回数を補った情報を、補った回数と表示の言語の名前で出すこと", () => {
        const defaultHits: readonly CliInfo[] = [
            {
                kind: "defaultHits",
                who: "attacker",
                pokemonId: "Weavile",
                moveId: "Triple-Axel",
                hits: 3,
            },
        ]

        expect(formatNotices(defaultHits, [], false, "ja")).toBe(
            "情報: 攻撃側のマニューラのトリプルアクセルは当たる回数が指定されていないので、3 発とも当たる前提で計算した。",
        )
        expect(formatNotices(defaultHits, [], false, "en")).toBe(
            "Info: attacker (Weavile) has no hit count given for Triple Axel; calculated assuming all 3 hits land.",
        )
    })

    it.each([
        [
            "2倍にならない前提",
            "powerNotDoubled",
            "情報: 攻撃側のカミツオロチのきまぐレーザーは威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。",
            "Info: attacker (Hydrapple) may use Fickle Beam with doubled power; calculated assuming the power is not doubled.",
        ],
        [
            "使うたびに2倍になる前提",
            "powerDoubled",
            "情報: 攻撃側のカミツオロチのきまぐレーザーは、2 回目以降の使用も威力が 2 倍になる前提で計算した。",
            "Info: attacker (Hydrapple) was calculated assuming the power of Fickle Beam is doubled on every use.",
        ],
    ] as const)("%sで計算した情報を、表示の言語の名前で出すこと", (_, kind, ja, en) => {
        const powerDoubling: readonly CliInfo[] = [
            {
                kind,
                who: "attacker",
                pokemonId: "Hydrapple",
                moveId: "Fickle-Beam",
            },
        ]

        expect(formatNotices(powerDoubling, [], false, "ja")).toBe(ja)
        expect(formatNotices(powerDoubling, [], false, "en")).toBe(en)
    })

    it("jsonのときは情報をinfo、警告をwarningの1行のJSONにすること", () => {
        expect(
            formatNotices(infos, warnings, true, "ja")
                .split("\n")
                .map((line) => Object.keys(JSON.parse(line))),
        ).toStrictEqual([["info"], ["warning"]])
    })

    it("情報も警告も無ければ空文字にすること", () => {
        expect(formatNotices([], [], false, "ja")).toBe("")
    })

    it("警告だけなら警告の行だけにすること", () => {
        expect(formatNotices([], warnings, false, "ja")).toBe(
            "警告: 攻撃側のクエスパトラは つじぎりを覚えない。",
        )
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
                    "必須のオプション '--defender <pokemonId>' が指定されていない",
            },
        })
    })

    it("jsonを渡さなければ使い方の誤りをエラーの接頭を付けて日本語で出すこと", async () => {
        const { written } = await usageErrorOf(createStatsCommand("ja"), [
            "--unknown-flag",
        ])

        expect(written).toBe(
            "エラー: オプション '--unknown-flag' が見つからない\n",
        )
    })

    it("英語ではcommanderの文言のままであること", async () => {
        const { written } = await usageErrorOf(createStatsCommand("en"), [
            "--unknown-flag",
        ])

        expect(written).toBe("error: unknown option '--unknown-flag'\n")
    })

    it("英語のjsonのmessageもcommanderの文言のままであること", async () => {
        const { written } = await usageErrorOf(createCalcCommand("en"), [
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

    it.each<readonly [string, readonly string[], string, string]>([
        [
            "必須の引数が無い",
            ["--attacker", "Espathra", "--defender", "Hippowdon"],
            "エラー: 必須の引数 'moveId' が指定されていない\n",
            "error: missing required argument 'moveId'\n",
        ],
        [
            "オプションの値が無い",
            ["Lumina-Crash", "--defender", "Hippowdon", "--attacker"],
            "エラー: オプション '--attacker <pokemonId>' の値が指定されていない\n",
            "error: option '--attacker <pokemonId>' argument missing\n",
        ],
        [
            "必須のオプションが無い",
            ["Lumina-Crash", "--attacker", "Espathra"],
            "エラー: 必須のオプション '--defender <pokemonId>' が指定されていない\n",
            "error: required option '--defender <pokemonId>' not specified\n",
        ],
        [
            "知らないオプションに近いオプションがある",
            [
                "Lumina-Crash",
                "--attacker",
                "Espathra",
                "--defender",
                "Hippowdon",
                "--attacker-natur",
                "Timid",
            ],
            "エラー: オプション '--attacker-natur' が見つからない（候補: --attacker-nature）\n",
            "error: unknown option '--attacker-natur'\n(Did you mean --attacker-nature?)\n",
        ],
        [
            "引数が多すぎる",
            [
                "Lumina-Crash",
                "Earthquake",
                "Tackle",
                "--attacker",
                "Espathra",
                "--defender",
                "Hippowdon",
            ],
            "エラー: 'calc' の引数が多すぎる: 2 個のところ 3 個ある（Lumina-Crash、Earthquake、Tackle）\n",
            "error: too many arguments for 'calc'. Expected 2 arguments but got 3: Lumina-Crash, Earthquake, Tackle.\n",
        ],
    ])("calcの使い方の誤り（%s）を表示の言語で出すこと", async (_, argv, ja, en) => {
        // too many arguments は親のあるコマンドでだけ for 'calc' を付けるので、親の下で動かす
        const writtenIn = async (language: Language): Promise<string> => {
            let written = ""
            const calc = createCalcCommand(language)
                .exitOverride()
                .configureOutput({
                    writeErr: (text) => {
                        written += text
                    },
                })
            await expect(
                new Command()
                    .exitOverride()
                    .addCommand(calc)
                    .parseAsync(["calc", ...argv], { from: "user" }),
            ).rejects.toThrow()
            return written
        }

        expect(await writtenIn("ja")).toBe(ja)
        expect(await writtenIn("en")).toBe(en)
    })
})

describe("withUsageErrors of a text without the prefix", () => {
    const writtenBy = (json: boolean): string => {
        let written = ""
        withUsageErrors(new Command(), "ja", () => json)
            .configureOutput()
            .outputError?.("boom\n", (text) => {
                written += text
            })
        return written
    }

    it("jsonを渡したときは接頭の無い文もJSON1行にすること", () => {
        expect(writtenBy(true)).toBe(
            `${JSON.stringify({ error: { code: EXIT_USAGE_ERROR, message: "boom" } })}\n`,
        )
    })

    it("jsonを渡さなければ接頭の無い文はそのまま出すこと", () => {
        expect(writtenBy(false)).toBe("boom\n")
    })
})

describe("usageErrorMessageOf", () => {
    it.each([
        [
            "unknown command 'calcc'\n(Did you mean calc?)",
            "コマンド 'calcc' が見つからない（候補: calc）",
        ],
        ["unknown command 'nosuch'", "コマンド 'nosuch' が見つからない"],
        [
            "unknown option '--foo'\n(Did you mean one of --foo1, --foo2?)",
            "オプション '--foo' が見つからない（候補: --foo1、--foo2）",
        ],
        [
            "too many arguments. Expected 0 arguments but got 1: x.",
            "引数が多すぎる: 0 個のところ 1 個ある（x）",
        ],
        [
            "too many arguments for 'calc'. Expected 2 arguments but got 3: a, b, c.",
            "'calc' の引数が多すぎる: 2 個のところ 3 個ある（a、b、c）",
        ],
        [
            "too many arguments. Expected 1 argument but got 2: a, b, c.",
            "引数が多すぎる: 1 個のところ 2 個ある（a, b, c）",
        ],
    ])("%sを日本語にすること", (message, expected) => {
        expect(usageErrorMessageOf(message, "ja")).toBe(expected)
    })

    it.each([
        "unknown command 'calcc'\n(Did you mean calc?)",
        "unknown command 'nosuch'",
        "unknown option '--foo'\n(Did you mean one of --foo1, --foo2?)",
        "too many arguments. Expected 0 arguments but got 1: x.",
        "too many arguments for 'calc'. Expected 2 arguments but got 3: a, b, c.",
        "too many arguments. Expected 1 argument but got 2: a, b, c.",
    ])("英語では%sをcommanderの文言のまま返すこと", (message) => {
        expect(usageErrorMessageOf(message, "en")).toBe(message)
    })

    it("知らない形の文はそのまま返すこと", () => {
        expect(
            usageErrorMessageOf(
                "option '--a' cannot be used with option '--b'",
                "ja",
            ),
        ).toBe("option '--a' cannot be used with option '--b'")
    })
})

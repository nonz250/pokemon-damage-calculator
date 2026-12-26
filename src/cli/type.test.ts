import { Command } from "commander"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Language } from "@/cli/language"
import { createTypeCommand, runType, type TypeOptions } from "@/cli/type"

const success = (stdout: string) => ({ stdout, stderr: "", exitCode: 0 })

describe("runType", () => {
    it.each<[string, string, TypeOptions, string]>([
        ["ウォッシュロトム", "じめん", { ability: "ふゆう" }, "じめん: 0 倍"],
        ["ウォッシュロトム", "じめん", {}, "じめん: 2 倍"],
        ["カビゴン", "ほのお", { ability: "あついしぼう" }, "ほのお: 0.5 倍"],
        ["カビゴン", "ほのお", {}, "ほのお: 1 倍"],
    ])("%s が受ける %s の倍率を、オプション %j で 1 行に出すこと", (pokemonId, typeId, options, stdout) => {
        expect(runType(pokemonId, typeId, options, "ja")).toStrictEqual(
            success(stdout),
        )
    })

    it("攻撃のタイプを省くと 18 タイプすべての倍率をデータの並びで出すこと", () => {
        expect(runType("カビゴン", undefined, {}, "ja")).toStrictEqual(
            success(
                [
                    "ノーマル: 1 倍",
                    "ほのお: 1 倍",
                    "みず: 1 倍",
                    "でんき: 1 倍",
                    "くさ: 1 倍",
                    "こおり: 1 倍",
                    "かくとう: 2 倍",
                    "どく: 1 倍",
                    "じめん: 1 倍",
                    "ひこう: 1 倍",
                    "エスパー: 1 倍",
                    "むし: 1 倍",
                    "いわ: 1 倍",
                    "ゴースト: 0 倍",
                    "ドラゴン: 1 倍",
                    "あく: 1 倍",
                    "はがね: 1 倍",
                    "フェアリー: 1 倍",
                ].join("\n"),
            ),
        )
    })

    it.each([
        "none",
        " NONE ",
    ])("特性に「%s」を渡すと省略と同じ結果になること", (ability) => {
        expect(runType("カビゴン", undefined, { ability }, "ja")).toStrictEqual(
            runType("カビゴン", undefined, {}, "ja"),
        )
    })

    it("英語ではタイプの英語名と x で出すこと", () => {
        expect(
            runType("カビゴン", "ほのお", { ability: "あついしぼう" }, "en"),
        ).toStrictEqual(success("Fire: 0.5x"))
    })

    it("テキストの倍率は小数第 4 位に四捨五入し、JSON の倍率は丸めないこと", () => {
        const options = { ability: "フェアリーオーラ" }
        expect(
            runType("Mega-Floette", "フェアリー", options, "ja").stdout,
        ).toBe("フェアリー: 1.3301 倍")
        expect(
            JSON.parse(
                runType(
                    "Mega-Floette",
                    "フェアリー",
                    { ...options, json: true },
                    "ja",
                ).stdout,
            ).multipliers,
        ).toStrictEqual({ Fairy: 1.330078125 })
    })

    it("JSON は登録済みの ID と、指定したタイプの倍率だけを持つこと", () => {
        expect(
            runType(
                "カビゴン",
                "ほのお",
                { ability: "あついしぼう", json: true },
                "ja",
            ),
        ).toStrictEqual(
            success(
                '{"pokemonId":"Snorlax","abilityId":"Thick-Fat","multipliers":{"Fire":0.5}}',
            ),
        )
    })

    it.each([
        undefined,
        "none",
    ])("特性が %s の JSON は特性を null にし、省いたタイプは 18 件すべてを持つこと", (ability) => {
        const { stdout } = runType(
            "カビゴン",
            undefined,
            { ...(ability !== undefined && { ability }), json: true },
            "ja",
        )
        expect(JSON.parse(stdout)).toStrictEqual({
            pokemonId: "Snorlax",
            abilityId: null,
            multipliers: {
                Normal: 1,
                Fire: 1,
                Water: 1,
                Electric: 1,
                Grass: 1,
                Ice: 1,
                Fighting: 2,
                Poison: 1,
                Ground: 1,
                Flying: 1,
                Psychic: 1,
                Bug: 1,
                Rock: 1,
                Ghost: 0,
                Dragon: 1,
                Dark: 1,
                Steel: 1,
                Fairy: 1,
            },
        })
    })

    it("JSON の標準出力は言語に関わらず同じであること", () => {
        const options = { ability: "あついしぼう", json: true }
        expect(runType("カビゴン", undefined, options, "en")).toStrictEqual(
            runType("カビゴン", undefined, options, "ja"),
        )
    })

    it("持てない特性は倍率を出したうえで標準エラーに警告し、終了コードは 0 のままにすること", () => {
        const options = { ability: "ふゆう" }
        const warning = "防御側のカイリューは ふゆうを特性に持てない。"
        expect(runType("カイリュー", "じめん", options, "ja")).toStrictEqual({
            stdout: "じめん: 0 倍",
            stderr: `警告: ${warning}`,
            exitCode: 0,
        })
        expect(
            runType("カイリュー", "じめん", { ...options, json: true }, "ja")
                .stderr,
        ).toBe(JSON.stringify({ warning: { message: warning } }))
    })

    it("メガシンカ後の姿の特性は持てる特性として警告しないこと", () => {
        expect(
            runType(
                "Mega-Floette",
                "フェアリー",
                { ability: "フェアリーオーラ" },
                "ja",
            ).stderr,
        ).toBe("")
    })

    it.each<[string, string, string, Language, string]>([
        ["Unknown", "ほのお", "none", "ja", "ポケモンが見つからない: Unknown"],
        ["Unknown", "ほのお", "none", "en", "Unknown pokemon: Unknown"],
        [
            "ネイティオ",
            "ほのお",
            "none",
            "ja",
            "ポケモンが見つからない: ネイティオ",
        ],
        [
            "constructor",
            "ほのお",
            "none",
            "ja",
            "ポケモンが見つからない: constructor",
        ],
        [
            "カビゴン",
            "ほのう",
            "none",
            "ja",
            "タイプが見つからない: ほのう（候補: ほのお）",
        ],
        [
            "カビゴン",
            "ほのう",
            "none",
            "en",
            "Unknown type: ほのう (did you mean Fire?)",
        ],
        [
            "カビゴン",
            "Typeless",
            "none",
            "ja",
            "タイプが見つからない: Typeless",
        ],
        [
            "カビゴン",
            "ほのお",
            "ほげほげ",
            "ja",
            "特性が見つからない: ほげほげ",
        ],
        ["カビゴン", "ほのお", "ほげほげ", "en", "Unknown ability: ほげほげ"],
    ])("ポケモン %s、タイプ %s、特性 %s の誤りを %s の文と終了コード 2 で出すこと", (pokemonId, typeId, ability, language, message) => {
        expect(runType(pokemonId, typeId, { ability }, language)).toStrictEqual(
            { stdout: "", stderr: message, exitCode: 2 },
        )
        expect(
            runType(pokemonId, typeId, { ability, json: true }, language),
        ).toStrictEqual({
            stdout: "",
            stderr: JSON.stringify({ error: { code: 2, message } }),
            exitCode: 2,
        })
    })

    it("誤りが重なったときはポケモン・タイプ・特性の順に確かめること", () => {
        const options = { ability: "ほげほげ" }
        expect(runType("Unknown", "Unknown", options, "ja").stderr).toBe(
            "ポケモンが見つからない: Unknown",
        )
        expect(runType("カビゴン", "Unknown", options, "ja").stderr).toBe(
            "タイプが見つからない: Unknown",
        )
    })
})

describe("createTypeCommand", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        process.exitCode = undefined
    })

    it("コマンドラインからポケモン・タイプ・特性を受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createTypeCommand("ja")
            .exitOverride()
            .parseAsync(["ウォッシュロトム", "じめん", "--ability", "ふゆう"], {
                from: "user",
            })

        expect(log).toHaveBeenCalledWith("じめん: 0 倍")
        expect(process.exitCode).toBe(0)
    })

    it("入力の誤りを標準エラーに書き終了コードが 2 になること", async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createTypeCommand("ja")
            .exitOverride()
            .parseAsync(["Unknown"], { from: "user" })

        expect(error).toHaveBeenCalledWith("ポケモンが見つからない: Unknown")
        expect(process.exitCode).toBe(2)
    })

    const usageErrorOf = async (argv: readonly string[]): Promise<string> => {
        let written = ""
        try {
            // commander は親のコマンドがあるときだけ、引数が多い誤りの文にコマンドの名前を入れる
            await new Command("pdc")
                .addCommand(
                    createTypeCommand("ja")
                        .exitOverride()
                        .configureOutput({
                            writeErr: (text) => {
                                written += text
                            },
                        }),
                )
                .parseAsync(["type", ...argv], { from: "user" })
        } catch {
            return written
        }
        throw new Error("Expected a usage error")
    }

    it.each([
        [[], "必須の引数 'pokemonId' が指定されていない"],
        [
            ["カビゴン", "ほのお", "みず"],
            "'type' の引数が多すぎる: 2 個のところ 3 個ある（カビゴン、ほのお、みず）",
        ],
    ])("引数 %j の使い方の誤りを、ほかのコマンドと同じ形で出すこと", async (argv, message) => {
        expect(await usageErrorOf(argv)).toBe(`エラー: ${message}\n`)
        expect(await usageErrorOf([...argv, "--json"])).toBe(
            `${JSON.stringify({ error: { code: 1, message } })}\n`,
        )
    })
})

describe("type --help", () => {
    it.each([
        [
            "ja",
            ["マルチスケイル", "持ち物", "天候", "フィールド", "攻撃側の特性"],
        ],
        [
            "en",
            ["Multiscale", "items", "weather", "terrain", "attacker's ability"],
        ],
    ] as const)("%s のコマンドの説明に、含めない効果を出すこと", (language, leftOut) => {
        const description = createTypeCommand(language).description()
        for (const effect of leftOut) expect(description).toContain(effect)
    })

    it("--ability に、省略と none ではタイプの相性だけになることを出すこと", () => {
        const option = createTypeCommand("ja").options.find(
            (candidate) => candidate.long === "--ability",
        )
        expect(option?.description).toContain("タイプの相性だけ")
        expect(option?.description).toContain("none")
    })
})

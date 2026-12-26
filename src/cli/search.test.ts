import { afterEach, describe, expect, it, vi } from "vitest"
import { createSearchCommand, runSearch } from "@/cli/search"

describe("runSearch", () => {
    it("種類と語で絞り込んでIDと日本語名と英語名を1行ずつ出すこと", () => {
        expect(runSearch("nature", "いじ", {}, "ja")).toStrictEqual({
            stdout: "Adamant\tいじっぱり\tAdamant",
            stderr: "",
            exitCode: 0,
        })
    })

    it("語はIDと英語名と日本語名のどれに含まれても当たり表記揺れを無視すること", () => {
        const idsOf = (query: string) =>
            runSearch("pokemon", query, {}, "ja")
                .stdout.split("\n")
                .map((line) => line.split("\t")[0])

        expect(idsOf("charizard")).toStrictEqual([
            "Charizard",
            "Mega-Charizard-X",
            "Mega-Charizard-Y",
        ])
        expect(idsOf("リザードン")).toStrictEqual(idsOf("charizard"))
        expect(idsOf("mr mime")).toStrictEqual(["Mr-Mime"])
    })

    it("タイプも日本語名からIDを探せること", () => {
        expect(runSearch("type", "ほのお", {}, "ja").stdout).toBe(
            "Fire\tほのお\tFire",
        )
    })

    it("語を省くとその種類をすべて出すこと", () => {
        expect(
            runSearch("nature", undefined, {}, "ja").stdout.split("\n"),
        ).toHaveLength(25)
    })

    it("語を含むものが無ければ近いIDを出すこと", () => {
        expect(runSearch("pokemon", "Garchomb", {}, "ja").stdout).toBe(
            "Garchomp\tガブリアス\tGarchomp",
        )
    })

    it("記号だけの語はどの項目にも当たらずなしと出すこと", () => {
        expect(runSearch("pokemon", "!!", {}, "ja").stdout).toBe("なし")
    })

    it("近いIDも無ければなしと出すこと", () => {
        expect(runSearch("pokemon", "Zzzzzz", {}, "ja").stdout).toBe("なし")
    })

    it.each([
        "ネイティオ",
        "Xatu",
    ])("使えないポケモンの%sは一覧に出ず、なしと出すこと", (name) => {
        expect(runSearch("pokemon", name, {}, "ja")).toStrictEqual({
            stdout: "なし",
            stderr: "",
            exitCode: 0,
        })
    })

    it("jsonはIDと名前の配列を出すこと", () => {
        expect(
            JSON.parse(
                runSearch("nature", "いじ", { json: true }, "ja").stdout,
            ),
        ).toStrictEqual([
            { id: "Adamant", name: { ja: "いじっぱり", en: "Adamant" } },
        ])
    })

    it("jsonで当たるものが無ければ空の配列を出すこと", () => {
        expect(
            JSON.parse(
                runSearch("pokemon", "Zzzzzz", { json: true }, "ja").stdout,
            ),
        ).toStrictEqual([])
    })

    it("未知の種類は種類の一覧を添えて標準エラーと終了コード2になること", () => {
        expect(runSearch("pokemons", "Garchomp", {}, "ja")).toStrictEqual({
            stdout: "",
            stderr: "種類が見つからない: pokemons（使える値: pokemon、move、ability、item、nature、weather、terrain、type）",
            exitCode: 2,
        })
    })

    it("英語ではID・英語名・日本語名の順にタブで区切って出すこと", () => {
        expect(runSearch("nature", "いじ", {}, "en").stdout).toBe(
            "Adamant\tAdamant\tいじっぱり",
        )
        expect(runSearch("pokemon", "mr mime", {}, "en").stdout).toBe(
            "Mr-Mime\tMr. Mime\tバリヤード",
        )
    })

    it("英語では当たるものが無ければnoneと出すこと", () => {
        expect(runSearch("pokemon", "Zzzzzz", {}, "en").stdout).toBe("none")
    })

    it("英語では未知の種類を種類の一覧を添えて英語の文で出すこと", () => {
        expect(runSearch("pokemons", "Garchomp", {}, "en")).toStrictEqual({
            stdout: "",
            stderr: "Unknown kind: pokemons (one of pokemon, move, ability, item, nature, weather, terrain, type)",
            exitCode: 2,
        })
    })

    it("jsonの標準出力は言語に関わらず同じであること", () => {
        expect(
            runSearch("pokemon", "charizard", { json: true }, "en"),
        ).toStrictEqual(runSearch("pokemon", "charizard", { json: true }, "ja"))
    })
})

describe("createSearchCommand", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        process.exitCode = undefined
    })

    it("コマンドラインから種類と語を受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createSearchCommand("ja")
            .exitOverride()
            .parseAsync(["nature", "いじ"], { from: "user" })

        expect(log).toHaveBeenCalledWith("Adamant\tいじっぱり\tAdamant")
        expect(process.exitCode).toBe(0)
    })
})

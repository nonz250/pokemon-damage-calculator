import { describe, expect, it } from "vitest"
import { languageSettingOf } from "@/cli/language"

describe("languageSettingOf", () => {
    it("--langも環境変数も無ければ日本語にすること", () => {
        expect(languageSettingOf(["calc", "Earthquake"], {})).toStrictEqual({
            language: "ja",
        })
    })

    it("--lang enは環境変数PDC_LANG=jaより優先すること", () => {
        expect(
            languageSettingOf(["--lang", "en", "calc"], { PDC_LANG: "ja" }),
        ).toStrictEqual({ language: "en" })
    })

    it("--langはサブコマンドの後ろに書いても読むこと", () => {
        expect(
            languageSettingOf(["calc", "Earthquake", "--lang", "en"], {}),
        ).toStrictEqual({ language: "en" })
    })

    it("--lang=enの形も読むこと", () => {
        expect(languageSettingOf(["--lang=en"], {})).toStrictEqual({
            language: "en",
        })
    })

    it("--langが無ければ環境変数PDC_LANGの言語にすること", () => {
        expect(languageSettingOf(["calc"], { PDC_LANG: "en" })).toStrictEqual({
            language: "en",
        })
    })

    it("--langを繰り返したときは最後の値を使うこと", () => {
        expect(
            languageSettingOf(
                ["--lang", "ja", "--lang=fr", "--lang", "en"],
                {},
            ),
        ).toStrictEqual({ language: "en" })
    })

    it("--の後ろの--langは引数なので読まないこと", () => {
        expect(
            languageSettingOf(["search", "move", "--", "--lang", "en"], {}),
        ).toStrictEqual({ language: "ja" })
    })

    it("空のPDC_LANGは設定していないものとして日本語にすること", () => {
        expect(languageSettingOf([], { PDC_LANG: "" })).toStrictEqual({
            language: "ja",
        })
    })

    it("--langの値がjaとen以外なら誤りとし誤りの文は日本語にすること", () => {
        expect(languageSettingOf(["--lang", "fr"], {})).toStrictEqual({
            language: "ja",
            invalid: { source: "option", raw: "fr" },
        })
    })

    it("--langの値が誤りでもPDC_LANGが正しければ誤りの文をその言語にすること", () => {
        expect(
            languageSettingOf(["--lang", "fr"], { PDC_LANG: "en" }),
        ).toStrictEqual({
            language: "en",
            invalid: { source: "option", raw: "fr" },
        })
    })

    it("空の--lang=は誤りにすること", () => {
        expect(languageSettingOf(["--lang="], {})).toStrictEqual({
            language: "ja",
            invalid: { source: "option", raw: "" },
        })
    })

    it("正しい--langがあればPDC_LANGの誤りは読まないこと", () => {
        expect(
            languageSettingOf(["--lang", "en"], { PDC_LANG: "fr" }),
        ).toStrictEqual({ language: "en" })
    })

    it("PDC_LANGの値がjaとen以外なら誤りとし誤りの文は日本語にすること", () => {
        expect(languageSettingOf([], { PDC_LANG: "fr" })).toStrictEqual({
            language: "ja",
            invalid: { source: "env", raw: "fr" },
        })
    })

    it("大文字のPDC_LANG=ENは受け付けないこと", () => {
        expect(languageSettingOf([], { PDC_LANG: "EN" })).toStrictEqual({
            language: "ja",
            invalid: { source: "env", raw: "EN" },
        })
    })

    it("値の無い末尾の--langは言語を決めず環境変数か既定にすること", () => {
        expect(languageSettingOf(["calc", "--lang"], {})).toStrictEqual({
            language: "ja",
        })
        expect(
            languageSettingOf(["calc", "--lang"], { PDC_LANG: "en" }),
        ).toStrictEqual({ language: "en" })
    })
})

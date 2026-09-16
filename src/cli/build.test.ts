import { describe, expect, it } from "vitest"
import {
    type BuildOptions,
    NO_ABILITY_ID,
    parseBuild,
    parseStatPoints,
} from "@/cli/build"

describe("parseStatPoints", () => {
    it("6個の整数を能力ポイントにすること", () => {
        expect(parseStatPoints("32,0,28,0,0,6")).toStrictEqual({
            h: 32,
            a: 0,
            b: 28,
            c: 0,
            d: 0,
            s: 6,
        })
    })

    it("既定値の文字列は全て0になること", () => {
        expect(parseStatPoints("0,0,0,0,0,0")).toStrictEqual({
            h: 0,
            a: 0,
            b: 0,
            c: 0,
            d: 0,
            s: 0,
        })
    })

    it("値の前後の空白を無視すること", () => {
        expect(parseStatPoints(" 32 ,0, 28,0,0,6 ")).toStrictEqual({
            h: 32,
            a: 0,
            b: 28,
            c: 0,
            d: 0,
            s: 6,
        })
    })

    it("値の範囲は見ないこと", () => {
        expect(parseStatPoints("-1,33,0,0,0,0")).toStrictEqual({
            h: -1,
            a: 33,
            b: 0,
            c: 0,
            d: 0,
            s: 0,
        })
    })

    it("5個しかなければ例外になること", () => {
        expect(() => parseStatPoints("0,0,0,0,0")).toThrow(
            "Invalid sp: 0,0,0,0,0",
        )
    })

    it("7個あれば例外になること", () => {
        expect(() => parseStatPoints("0,0,0,0,0,0,0")).toThrow(
            "Invalid sp: 0,0,0,0,0,0,0",
        )
    })

    it("空文字は例外になること", () => {
        expect(() => parseStatPoints("")).toThrow("Invalid sp: ")
    })

    it("空の要素は例外になること", () => {
        expect(() => parseStatPoints("0,,0,0,0,0")).toThrow("Invalid sp.a: ")
    })

    it("小数は例外になること", () => {
        expect(() => parseStatPoints("0,1.5,0,0,0,0")).toThrow(
            "Invalid sp.a: 1.5",
        )
    })

    it("数値でない値は例外になること", () => {
        expect(() => parseStatPoints("0,0,x,0,0,0")).toThrow("Invalid sp.b: x")
    })

    it("指数表記は例外になること", () => {
        expect(() => parseStatPoints("1e1,0,0,0,0,0")).toThrow(
            "Invalid sp.h: 1e1",
        )
    })

    it("全角数字は例外になること", () => {
        expect(() => parseStatPoints("０,0,0,0,0,0")).toThrow(
            "Invalid sp.h: ０",
        )
    })

    it("先頭の+は例外になること", () => {
        expect(() => parseStatPoints("+3,0,0,0,0,0")).toThrow(
            "Invalid sp.h: +3",
        )
    })
})

describe("parseBuild", () => {
    const espathra: BuildOptions = {
        pokemonId: "Espathra",
        natureId: "Timid",
        sp: "32,0,28,0,0,6",
        abilityId: "Speed-Boost",
        itemId: undefined,
    }

    it("文字列の育成内容からBuildを作ること", () => {
        expect(parseBuild(espathra)).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
        })
    })

    it("とくせい未指定は補正の無いIDになること", () => {
        expect(parseBuild({ ...espathra, abilityId: undefined })).toStrictEqual(
            {
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: NO_ABILITY_ID,
            },
        )
    })

    it("もちものを指定するとBuildに載ること", () => {
        expect(parseBuild({ ...espathra, itemId: "Life-Orb" })).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
            itemId: "Life-Orb",
        })
    })

    it("未登録のポケモンは例外になること", () => {
        expect(() => parseBuild({ ...espathra, pokemonId: "Unknown" })).toThrow(
            "Unknown pokemon: Unknown",
        )
    })

    it("プロトタイプ由来のポケモンは例外になること", () => {
        expect(() =>
            parseBuild({ ...espathra, pokemonId: "constructor" }),
        ).toThrow("Unknown pokemon: constructor")
    })

    it("未登録のせいかくは例外になること", () => {
        expect(() => parseBuild({ ...espathra, natureId: "Unknown" })).toThrow(
            "Unknown nature: Unknown",
        )
    })

    it("プロトタイプ由来のせいかくは例外になること", () => {
        expect(() =>
            parseBuild({ ...espathra, natureId: "constructor" }),
        ).toThrow("Unknown nature: constructor")
    })

    it("未登録のとくせいは例外になること", () => {
        expect(() => parseBuild({ ...espathra, abilityId: "Unknown" })).toThrow(
            "Unknown ability: Unknown",
        )
    })

    it("プロトタイプ由来のとくせいは例外になること", () => {
        expect(() =>
            parseBuild({ ...espathra, abilityId: "constructor" }),
        ).toThrow("Unknown ability: constructor")
    })

    it("とくせいに空文字を明示すると例外になること", () => {
        expect(() => parseBuild({ ...espathra, abilityId: "" })).toThrow(
            "Unknown ability: ",
        )
    })

    it("未登録のもちものは例外になること", () => {
        expect(() => parseBuild({ ...espathra, itemId: "Unknown" })).toThrow(
            "Unknown item: Unknown",
        )
    })

    it("32を超える能力ポイントは例外になること", () => {
        expect(() => parseBuild({ ...espathra, sp: "33,0,0,0,0,0" })).toThrow(
            "Invalid sp.h: 33",
        )
    })

    it("合計が66を超える能力ポイントは例外になること", () => {
        expect(() => parseBuild({ ...espathra, sp: "32,32,3,0,0,0" })).toThrow(
            "Invalid sp total: 67",
        )
    })
})

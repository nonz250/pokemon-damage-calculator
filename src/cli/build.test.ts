import { describe, expect, it } from "vitest"
import {
    type BuildOptions,
    defaultAbilityInfosOf,
    NO_ABILITY_ID,
    parseBuild,
    parseStatPoints,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import { parsePokemonReal } from "@/cli/damage-input"
import { validateStatPoints } from "@/index"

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

    describe("能力の文字と値で書いた部分指定", () => {
        const asWithH2 = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }

        it("書いた能力だけに値が入り、書かなかった能力は0になること", () => {
            expect(parseStatPoints("a32,s32")).toStrictEqual({
                h: 0,
                a: 32,
                b: 0,
                c: 0,
                d: 0,
                s: 32,
            })
        })

        it("大文字の能力の文字も読むこと", () => {
            expect(parseStatPoints("A32,S32,H2")).toStrictEqual(asWithH2)
        })

        it("空白で区切っても読むこと", () => {
            expect(parseStatPoints("a32 s32 h2")).toStrictEqual(asWithH2)
        })

        it("カンマと空白が混ざっても前後に空白があっても読むこと", () => {
            expect(parseStatPoints("a32, s32,h2")).toStrictEqual(asWithH2)
            expect(parseStatPoints(" a32 ,s32  h2 ")).toStrictEqual(asWithH2)
            expect(parseStatPoints("a32,,s32,h2,")).toStrictEqual(asWithH2)
        })

        it("書く順番は結果に関わらないこと", () => {
            expect(parseStatPoints("s32,h2,a32")).toStrictEqual(asWithH2)
        })

        it("1つの能力に0を書くと全部0になること", () => {
            expect(parseStatPoints("h0")).toStrictEqual({
                h: 0,
                a: 0,
                b: 0,
                c: 0,
                d: 0,
                s: 0,
            })
        })

        it("6つの能力をすべて書いても読むこと", () => {
            expect(parseStatPoints("h1,a2,b3,c4,d5,s6")).toStrictEqual({
                h: 1,
                a: 2,
                b: 3,
                c: 4,
                d: 5,
                s: 6,
            })
        })

        it("値の範囲と合計は見ないこと", () => {
            expect(parseStatPoints("a33")).toStrictEqual({
                h: 0,
                a: 33,
                b: 0,
                c: 0,
                d: 0,
                s: 0,
            })
            expect(parseStatPoints("a32,b32,c32")).toStrictEqual({
                h: 0,
                a: 32,
                b: 32,
                c: 32,
                d: 0,
                s: 0,
            })
            expect(parseStatPoints("a-1")).toStrictEqual({
                h: 0,
                a: -1,
                b: 0,
                c: 0,
                d: 0,
                s: 0,
            })
        })

        it("値の無い能力は例外になること", () => {
            expect(() => parseStatPoints("a,s32")).toThrow("Invalid sp.a: ")
        })

        it("小数の値は例外になること", () => {
            expect(() => parseStatPoints("a1.5")).toThrow("Invalid sp.a: 1.5")
        })

        it("先頭に+の付いた値は例外になること", () => {
            expect(() => parseStatPoints("a+32")).toThrow("Invalid sp.a: +32")
        })

        it("区切りの無い能力の並びは例外になること", () => {
            expect(() => parseStatPoints("a32s32")).toThrow(
                "Invalid sp.a: 32s32",
            )
        })

        it("能力の文字ではない語は例外になること", () => {
            expect(() => parseStatPoints("x32")).toThrow(
                "Invalid sp: x32 (write a stat letter h, a, b, c, d, or s with its value, such as a32)",
            )
        })

        it("6つ並べる形の値を混ぜると例外になること", () => {
            expect(() => parseStatPoints("a32,0")).toThrow(
                "Invalid sp: 0 (write a stat letter h, a, b, c, d, or s with its value, such as a32)",
            )
        })

        it("先頭の値が能力の文字の6つ並べる形は、値の無い部分指定として例外になること", () => {
            expect(() => parseStatPoints("h,0,0,0,0,0")).toThrow(
                "Invalid sp.h: ",
            )
        })

        it("先頭の値が能力の文字ではない英字の6つ並べる形は、能力の文字ではない語として例外になること", () => {
            expect(() => parseStatPoints("x,0,0,0,0,0")).toThrow(
                "Invalid sp: x (write a stat letter h, a, b, c, d, or s with its value, such as a32)",
            )
        })

        it("大小違いで同じ能力を2回書くと例外になること", () => {
            expect(() => parseStatPoints("A32,a2")).toThrow(
                "Invalid sp: duplicate a",
            )
        })

        it("同じ値でも同じ能力を2回書くと例外になること", () => {
            expect(() => parseStatPoints("s1,s1")).toThrow(
                "Invalid sp: duplicate s",
            )
        })

        it("全角の能力の文字は6つ並べる形として例外になること", () => {
            expect(() => parseStatPoints("Ａ32")).toThrow("Invalid sp: Ａ32")
        })
    })

    describe("プリセット", () => {
        const presetNames = "AS, CS, HA, HC, HB, HD"

        it.each([
            ["AS", { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }],
            ["CS", { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 }],
            ["HA", { h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }],
            ["HC", { h: 32, a: 0, b: 2, c: 32, d: 0, s: 0 }],
            ["HB", { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 }],
            ["HD", { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 }],
        ])("%s は2つの能力に32、残りの2を決まった能力に振ること", (name, sp) => {
            expect(parseStatPoints(name)).toStrictEqual(sp)
        })

        it.each([
            "AS",
            "CS",
            "HA",
            "HC",
            "HB",
            "HD",
        ])("%s は能力ポイントの上限の内側に収まること", (name) => {
            expect(() =>
                validateStatPoints(parseStatPoints(name)),
            ).not.toThrow()
        })

        it("小文字や大小の混ざった名前も読むこと", () => {
            const as = parseStatPoints("AS")
            expect(parseStatPoints("as")).toStrictEqual(as)
            expect(parseStatPoints("As")).toStrictEqual(as)
        })

        it("前後の空白は無視すること", () => {
            expect(parseStatPoints(" AS ")).toStrictEqual(parseStatPoints("AS"))
        })

        it("前後の区切りは無視すること", () => {
            expect(parseStatPoints("AS,")).toStrictEqual(parseStatPoints("AS"))
            expect(parseStatPoints(", AS ,")).toStrictEqual(
                parseStatPoints("AS"),
            )
        })

        it("一覧に無い名前は一覧を添えて例外になること", () => {
            expect(() => parseStatPoints("ASX")).toThrow(
                `Unknown sp preset: ASX (one of ${presetNames})`,
            )
        })

        it("1文字の能力の文字だけでもプリセットの名前として読むこと", () => {
            expect(() => parseStatPoints("h")).toThrow(
                `Unknown sp preset: h (one of ${presetNames})`,
            )
        })

        describe("残りの振り先を添える書き方", () => {
            it.each([
                ["AS+B2", { h: 0, a: 32, b: 2, c: 0, d: 0, s: 32 }],
                ["AS+D2", { h: 0, a: 32, b: 0, c: 0, d: 2, s: 32 }],
                ["HA+D2", { h: 32, a: 32, b: 0, c: 0, d: 2, s: 0 }],
            ])("%s は残りを既定の振り先ではなく添えた能力に振ること", (raw, sp) => {
                expect(parseStatPoints(raw)).toStrictEqual(sp)
            })

            it("既定の振り先を添えるとプリセットだけと同じになること", () => {
                expect(parseStatPoints("CS+H2")).toStrictEqual({
                    h: 2,
                    a: 0,
                    b: 0,
                    c: 32,
                    d: 0,
                    s: 32,
                })
            })

            it.each([
                ["HB+S2", { h: 32, a: 0, b: 32, c: 0, d: 0, s: 2 }],
                ["AS+C2", { h: 0, a: 32, b: 0, c: 2, d: 0, s: 32 }],
            ])("%s はH・B・D以外の能力にも振れること", (raw, sp) => {
                expect(parseStatPoints(raw)).toStrictEqual(sp)
            })

            it.each([
                ["AS+B0", { h: 0, a: 32, b: 0, c: 0, d: 0, s: 32 }],
                ["AS+B1", { h: 0, a: 32, b: 1, c: 0, d: 0, s: 32 }],
            ])("%s は残りより少ない値を受け、使わなかった分はどこにも振らないこと", (raw, sp) => {
                expect(parseStatPoints(raw)).toStrictEqual(sp)
            })

            it.each([
                ["AS", ["h", "b", "c", "d"]],
                ["CS", ["h", "a", "b", "d"]],
                ["HA", ["b", "c", "d", "s"]],
                ["HC", ["a", "b", "d", "s"]],
                ["HB", ["a", "c", "d", "s"]],
                ["HD", ["a", "b", "c", "s"]],
            ])("%s に32振っていない能力の残りを添えても上限の内側に収まること", (name, letters) => {
                for (const letter of letters)
                    expect(() =>
                        validateStatPoints(
                            parseStatPoints(`${name}+${letter}2`),
                        ),
                    ).not.toThrow()
            })

            it("プリセットの名前と能力の文字は大小を問わないこと", () => {
                const expected = { h: 0, a: 32, b: 2, c: 0, d: 0, s: 32 }
                expect(parseStatPoints("as+b2")).toStrictEqual(expected)
                expect(parseStatPoints("As+B2")).toStrictEqual(expected)
            })

            it("前後の空白と区切りは無視すること", () => {
                const expected = { h: 0, a: 32, b: 2, c: 0, d: 0, s: 32 }
                expect(parseStatPoints("AS+B2,")).toStrictEqual(expected)
                expect(parseStatPoints(" AS+B2 ")).toStrictEqual(expected)
            })

            it.each([
                ["AS+A2", "Invalid sp: AS already puts 32 in a"],
                ["AS+S1", "Invalid sp: AS already puts 32 in s"],
                ["hb+h2", "Invalid sp: hb already puts 32 in h"],
                ["AS+A3", "Invalid sp: AS already puts 32 in a"],
            ])("%s は32振った能力に重ねるので例外になること", (raw, message) => {
                expect(() => parseStatPoints(raw)).toThrow(message)
            })

            it.each([
                ["AS+B3", "Invalid sp: b3 is more than the 2 that AS leaves"],
                ["AS+B32", "Invalid sp: b32 is more than the 2 that AS leaves"],
                [
                    "AS+B99999999999999999999",
                    "Invalid sp: b99999999999999999999 is more than the 2 that AS leaves",
                ],
            ])("%s は残りの2を超えるので例外になること", (raw, message) => {
                expect(() => parseStatPoints(raw)).toThrow(message)
            })

            it.each([
                ["AS+", ""],
                ["AS+B", "B"],
                ["AS+2", "2"],
                ["AS+X2", "X2"],
                ["AS+B-1", "B-1"],
                ["AS+B1.5", "B1.5"],
                ["AS+H1D1", "H1D1"],
                ["AS+B2+D0", "B2+D0"],
                ["AS+B2,c0", "B2,c0"],
            ])("%s は+のあとが能力の文字1つと値の形ではないので例外になること", (raw, written) => {
                expect(() => parseStatPoints(raw)).toThrow(
                    `Invalid sp: AS+${written} (write one stat letter with its value after AS+)`,
                )
            })

            it("一覧に無いプリセットに添えると一覧を添えて例外になること", () => {
                expect(() => parseStatPoints("ASX+B2")).toThrow(
                    `Unknown sp preset: ASX (one of ${presetNames})`,
                )
            })
        })

        it.each([
            ["AS,h2", "AS"],
            ["d2 hb", "hb"],
            ["h2,AS+B2", "AS"],
            ["AS + B2", "AS"],
        ])("%s はプリセットと部分指定を混ぜたので、単独で書くか残りの振り先を添えるよう案内すること", (raw, preset) => {
            expect(() => parseStatPoints(raw)).toThrow(
                `Invalid sp: write the preset ${preset} alone, or add where its rest goes as ${preset}+<stat letter><value>`,
            )
        })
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

    it("とくせい未指定はポケモンの 1 つ目の特性になること", () => {
        expect(parseBuild({ ...espathra, abilityId: undefined })).toStrictEqual(
            {
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Opportunist",
            },
        )
    })

    it.each([
        "none",
        "None",
        "NONE",
        " none ",
    ])("とくせいに %j を渡すと特性なしのIDになること", (abilityId) => {
        expect(parseBuild({ ...espathra, abilityId }).abilityId).toBe(
            NO_ABILITY_ID,
        )
    })

    it("none を含むだけのとくせいは未登録のとくせいとして例外になること", () => {
        expect(() => parseBuild({ ...espathra, abilityId: "nonee" })).toThrow(
            "Unknown ability: nonee",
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

    it("部分指定で32を超える能力ポイントは例外になること", () => {
        expect(() => parseBuild({ ...espathra, sp: "a33" })).toThrow(
            "Invalid sp.a: 33",
        )
    })

    it("部分指定で合計66ちょうどの能力ポイントはBuildに載ること", () => {
        expect(parseBuild({ ...espathra, sp: "a32,b32,c2" }).sp).toStrictEqual({
            h: 0,
            a: 32,
            b: 32,
            c: 2,
            d: 0,
            s: 0,
        })
    })

    it("プリセットの能力ポイントがBuildに載ること", () => {
        expect(parseBuild({ ...espathra, sp: "AS" }).sp).toStrictEqual({
            h: 2,
            a: 32,
            b: 0,
            c: 0,
            d: 0,
            s: 32,
        })
    })

    it("部分指定で合計が66を超える能力ポイントは例外になること", () => {
        expect(() => parseBuild({ ...espathra, sp: "a32,b32,c3" })).toThrow(
            "Invalid sp total: 67",
        )
    })
})

describe("defaultAbilityInfosOf", () => {
    const garchomp: BuildOptions = {
        pokemonId: "Garchomp",
        natureId: "Jolly",
        sp: "0,0,0,0,0,0",
        abilityId: undefined,
        itemId: undefined,
    }
    const infosOf = (options: BuildOptions) =>
        defaultAbilityInfosOf("attacker", options, parsePokemonReal(options))

    it("持てる特性が 2 つのポケモンで省くと 1 つ目の特性と持てる特性を返すこと", () => {
        expect(infosOf(garchomp)).toStrictEqual([
            {
                kind: "defaultAbility",
                who: "attacker",
                pokemonId: "Garchomp",
                abilityId: "Sand-Veil",
                abilities: ["Sand-Veil", "Rough-Skin"],
            },
        ])
    })

    it("持てる特性が 1 つのポケモンでは返さないこと", () => {
        expect(infosOf({ ...garchomp, pokemonId: "Wash-Rotom" })).toStrictEqual(
            [],
        )
    })

    it("特性を明示したときは返さないこと", () => {
        expect(infosOf({ ...garchomp, abilityId: "Rough-Skin" })).toStrictEqual(
            [],
        )
    })

    it("none を渡したときは返さないこと", () => {
        expect(infosOf({ ...garchomp, abilityId: "none" })).toStrictEqual([])
    })

    it("メガストーンでメガシンカしたときは返さないこと", () => {
        expect(infosOf({ ...garchomp, itemId: "Garchompite" })).toStrictEqual(
            [],
        )
    })
})

describe("unownedAbilityWarningsOf", () => {
    const garchomp: BuildOptions = {
        pokemonId: "Garchomp",
        natureId: "Jolly",
        sp: "0,0,0,0,0,0",
        abilityId: "Intimidate",
        itemId: undefined,
    }
    const warningsOf = (options: BuildOptions) =>
        unownedAbilityWarningsOf(
            "attacker",
            options,
            parseBuild(options),
            parsePokemonReal(options),
        )

    it("持てない特性を明示すると警告を返すこと", () => {
        expect(warningsOf(garchomp)).toStrictEqual([
            {
                kind: "unownedAbility",
                who: "attacker",
                pokemonId: "Garchomp",
                abilityId: "Intimidate",
            },
        ])
    })

    it("表記揺れで書いた持てない特性も ID にして警告すること", () => {
        expect(
            warningsOf({
                ...garchomp,
                pokemonId: "ガブリアス",
                abilityId: "いかく",
            }),
        ).toStrictEqual([
            {
                kind: "unownedAbility",
                who: "attacker",
                pokemonId: "Garchomp",
                abilityId: "Intimidate",
            },
        ])
    })

    it("持てる特性を明示したときは返さないこと", () => {
        expect(
            warningsOf({
                ...garchomp,
                abilityId: "Rough-Skin",
            }),
        ).toStrictEqual([])
    })

    it("特性を省いたときと none のときは返さないこと", () => {
        expect(
            warningsOf({
                ...garchomp,
                abilityId: undefined,
            }),
        ).toStrictEqual([])
        expect(
            warningsOf({
                ...garchomp,
                abilityId: "none",
            }),
        ).toStrictEqual([])
    })

    it("メガストーンを持たせてもメガシンカ前のポケモンが持てない特性なら警告すること", () => {
        expect(
            warningsOf({
                ...garchomp,
                itemId: "Garchompite",
            }),
        ).toStrictEqual([
            {
                kind: "unownedAbility",
                who: "attacker",
                pokemonId: "Garchomp",
                abilityId: "Intimidate",
            },
        ])
    })

    it("メガストーンでメガシンカするときはメガシンカ後の姿の特性を明示しても返さないこと", () => {
        expect(
            warningsOf({
                ...garchomp,
                pokemonId: "Charizard",
                abilityId: "Drought",
                itemId: "Charizardite-Y",
            }),
        ).toStrictEqual([])
    })

    it("メガストーンを持たせても種が合わずメガシンカしないときはメガシンカ後の姿の特性を持てない特性として警告すること", () => {
        expect(
            warningsOf({
                ...garchomp,
                pokemonId: "Charizard",
                abilityId: "Drought",
                itemId: "Garchompite",
            }),
        ).toStrictEqual([
            {
                kind: "unownedAbility",
                who: "attacker",
                pokemonId: "Charizard",
                abilityId: "Drought",
            },
        ])
    })

    it("種に合うメガストーンでももう一方のメガシンカ後の姿の特性なら警告すること", () => {
        expect(
            warningsOf({
                ...garchomp,
                pokemonId: "Charizard",
                abilityId: "Drought",
                itemId: "Charizardite-X",
            }),
        ).toStrictEqual([
            {
                kind: "unownedAbility",
                who: "attacker",
                pokemonId: "Charizard",
                abilityId: "Drought",
            },
        ])
    })

    it("メガストーンを持たせてメガシンカ前のポケモンが持てる特性なら返さないこと", () => {
        expect(
            warningsOf({
                ...garchomp,
                abilityId: "Sand-Veil",
                itemId: "Garchompite",
            }),
        ).toStrictEqual([])
    })
})

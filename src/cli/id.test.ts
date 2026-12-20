import { describe, expect, it } from "vitest"
import {
    displayNameOf,
    editDistance,
    inputNameOf,
    resolveId,
    suggestIds,
    unknownIdError,
} from "@/cli/id"
import { LANGUAGES } from "@/cli/language"
import { errorResult, exitCodeOf } from "@/cli/result"
import { CATALOG_KINDS, getCatalog } from "@/index"

describe("resolveId", () => {
    it("登録済みの ID はそのまま返すこと", () => {
        expect(resolveId("move", "Dragon-Claw")).toBe("Dragon-Claw")
    })

    it("大文字小文字と空白とハイフンの違いを吸収すること", () => {
        expect(resolveId("move", "dragon claw")).toBe("Dragon-Claw")
        expect(resolveId("move", "DRAGON-CLAW")).toBe("Dragon-Claw")
        expect(resolveId("move", "dragonclaw")).toBe("Dragon-Claw")
        expect(resolveId("nature", "adamant")).toBe("Adamant")
    })

    it("英語名の記号を無視して引けること", () => {
        expect(resolveId("pokemon", "Mr. Mime")).toBe("Mr-Mime")
        expect(resolveId("pokemon", "Farfetch’d")).toBe("Farfetchd")
        expect(resolveId("item", "King's Rock")).toBe("Kings-Rock")
        expect(resolveId("pokemon", "Paldean Tauros (Combat Breed)")).toBe(
            "Paldean-Tauros-Combat-Breed",
        )
    })

    it("アクセント記号を無視すること", () => {
        expect(resolveId("item", "Kíngs Róck")).toBe("Kings-Rock")
    })

    it("日本語名で引けること", () => {
        expect(resolveId("pokemon", "ガブリアス")).toBe("Garchomp")
        expect(resolveId("pokemon", "メガガブリアス")).toBe("Mega-Garchomp")
        expect(resolveId("move", "じしん")).toBe("Earthquake")
        expect(resolveId("ability", "さめはだ")).toBe("Rough-Skin")
        expect(resolveId("nature", "いじっぱり")).toBe("Adamant")
    })

    it("日本語名のひらがなとカタカナを区別しないこと", () => {
        expect(resolveId("nature", "イジッパリ")).toBe("Adamant")
        expect(resolveId("pokemon", "がぶりあす")).toBe("Garchomp")
    })

    it("日本語名の濁点と半濁点は落とさないこと", () => {
        expect(resolveId("pokemon", "カフリアス")).toBe("カフリアス")
    })

    it("日本語名の全角の英数字と記号の違いを吸収すること", () => {
        expect(resolveId("move", "ＤＤラリアット")).toBe("Darkest-Lariat")
        expect(resolveId("pokemon", "パルデアケンタロス（かくとう）")).toBe(
            "Paldean-Tauros-Combat-Breed",
        )
    })

    it("同じ表記に複数の ID が当たるときは解決しないこと", () => {
        expect(resolveId("pokemon", "Pyroar")).toBe("Pyroar")
    })

    it("イッカネズミの名前とIDはいままでどおり3びきかぞくに当たること", () => {
        expect(resolveId("pokemon", "イッカネズミ")).toBe("Maushold")
        expect(resolveId("pokemon", "Maushold")).toBe("Maushold")
    })

    it("イッカネズミの4ひきかぞくを日本語名と英語名で引けること", () => {
        expect(resolveId("pokemon", "イッカネズミ(4ひきかぞく)")).toBe(
            "Maushold-Family-of-Four",
        )
        expect(resolveId("pokemon", "いっかねずみ（４ひきかぞく）")).toBe(
            "Maushold-Family-of-Four",
        )
        expect(resolveId("pokemon", "Maushold (Family of Four)")).toBe(
            "Maushold-Family-of-Four",
        )
    })

    it("わるあがきを日本語名と英語名で引けること", () => {
        expect(resolveId("move", "わるあがき")).toBe("Struggle")
        expect(resolveId("move", "ワルアガキ")).toBe("Struggle")
        expect(resolveId("move", "Struggle")).toBe("Struggle")
        expect(resolveId("move", "struggle")).toBe("Struggle")
    })

    it("むしのていこうは英語名が同じ語で始まるわるあがきと取り違えないこと", () => {
        expect(resolveId("move", "むしのていこう")).toBe("Struggle-Bug")
        expect(resolveId("move", "Struggle Bug")).toBe("Struggle-Bug")
        expect(resolveId("move", "Struggle-Bug")).toBe("Struggle-Bug")
    })

    it("どれにも当たらなければ入力をそのまま返すこと", () => {
        expect(resolveId("pokemon", "Garchomb")).toBe("Garchomb")
    })

    it("種類の違う ID には当たらないこと", () => {
        expect(resolveId("move", "garchomp")).toBe("garchomp")
    })
})

describe("suggestIds", () => {
    it("1文字違いの ID を候補にすること", () => {
        expect(suggestIds("pokemon", "Garchomb")).toStrictEqual(["Garchomp"])
    })

    it("日本語名の1文字違いも候補にすること", () => {
        expect(suggestIds("pokemon", "ガブリアズ")).toStrictEqual(["Garchomp"])
    })

    it("フォルム名を略したイッカネズミの4ひきかぞくを解決せず候補に出すこと", () => {
        expect(resolveId("pokemon", "Maushold Four")).toBe("Maushold Four")
        expect(suggestIds("pokemon", "Maushold Four")).toStrictEqual([
            "Maushold-Family-of-Four",
        ])
    })

    it("フォルムの語順が違っても語をすべて含む ID を候補にすること", () => {
        expect(suggestIds("pokemon", "Charizard-Mega-X")).toStrictEqual([
            "Mega-Charizard-X",
        ])
        expect(suggestIds("pokemon", "Raichu-Alola")).toStrictEqual([
            "Alolan-Raichu",
        ])
    })

    it("解決できない表記は当てはまる ID をすべて候補にすること", () => {
        expect(suggestIds("pokemon", "Pyroar")).toStrictEqual([
            "Pyroar-Male",
            "Pyroar-Female",
            "Mega-Pyroar",
        ])
    })

    it("候補は5件までにすること", () => {
        expect(suggestIds("pokemon", "Mega").length).toBe(5)
    })

    it("2文字以下の短い表記は打ち間違いとも語とも見ないこと", () => {
        expect(suggestIds("pokemon", "ab")).toStrictEqual([])
        expect(suggestIds("move", "a b")).toStrictEqual([])
    })

    it("近い ID が無ければ候補を出さないこと", () => {
        expect(suggestIds("pokemon", "Zzzzzz")).toStrictEqual([])
        expect(suggestIds("pokemon", "")).toStrictEqual([])
    })
})

describe("unknownIdError", () => {
    it("候補があれば未登録のエラーに候補を足すこと", () => {
        expect(unknownIdError("pokemon", "Garchomb").message).toBe(
            "Unknown pokemon: Garchomb (did you mean Garchomp?)",
        )
    })

    it("候補が複数なら並べること", () => {
        expect(unknownIdError("pokemon", "Pyroar").message).toBe(
            "Unknown pokemon: Pyroar (did you mean Pyroar-Male, Pyroar-Female, Mega-Pyroar?)",
        )
    })

    it("候補が無ければ未登録のエラーだけにすること", () => {
        expect(unknownIdError("move", "Zzzzzz").message).toBe(
            "Unknown move: Zzzzzz",
        )
    })

    it("入力の誤りとして終了コード2になること", () => {
        expect(exitCodeOf(unknownIdError("move", "Zzzzzz"))).toBe(2)
    })

    it("候補を表示の言語の名前で出すこと", () => {
        const error = unknownIdError("move", "Lumina-Crashx")

        expect(errorResult(error, false, "ja").stderr).toBe(
            "技が見つからない: Lumina-Crashx（候補: ルミナコリジョン）",
        )
        expect(errorResult(error, false, "en").stderr).toBe(
            "Unknown move: Lumina-Crashx (did you mean Lumina Crash?)",
        )
    })

    it("入力に戻らない名前の候補はIDで出すこと", () => {
        const error = unknownIdError("pokemon", "Pyroarr")

        expect(errorResult(error, false, "en").stderr).toBe(
            "Unknown pokemon: Pyroarr (did you mean Pyroar-Male, Pyroar-Female?)",
        )
    })
})

describe("editDistance", () => {
    it("1文字の置き換えと抜けを1つずつ数えること", () => {
        expect(editDistance("garchomb", "garchomp")).toBe(1)
        expect(editDistance("garchmp", "garchomp")).toBe(1)
    })

    it("サロゲートペアの文字を1文字として数えること", () => {
        expect(editDistance("\u{20BB7}野家", "吉野家")).toBe(1)
        expect(editDistance("a", "\u{20BB7}")).toBe(1)
    })
})

describe("inputNameOf", () => {
    it("名前が元のIDに戻るときは表示の言語の名前を返すこと", () => {
        expect(inputNameOf("pokemon", "Mega-Charizard-Y", "en")).toBe(
            "Mega Charizard Y",
        )
        expect(inputNameOf("pokemon", "Pyroar-Male", "ja")).toBe(
            "カエンジシ(オスのすがた)",
        )
    })

    it("記号だけが違う名前は元のIDに戻らないのでIDを返すこと", () => {
        expect(inputNameOf("pokemon", "Pyroar-Male", "en")).toBe("Pyroar-Male")
        expect(inputNameOf("pokemon", "Pyroar-Female", "en")).toBe(
            "Pyroar-Female",
        )
    })

    it("すべての項目で返す表記が元のIDに戻ること", () => {
        for (const kind of CATALOG_KINDS)
            for (const { id } of getCatalog(kind))
                for (const language of LANGUAGES)
                    expect(
                        resolveId(kind, inputNameOf(kind, id, language)),
                        `${kind} ${id} ${language}`,
                    ).toBe(id)
    })
})

describe("displayNameOf", () => {
    it("イッカネズミの2つのすがたを表示の名前で見分けられること", () => {
        expect(
            ["Maushold", "Maushold-Family-of-Four"].map((id) =>
                displayNameOf("pokemon", id, "ja"),
            ),
        ).toStrictEqual(["イッカネズミ", "イッカネズミ(4ひきかぞく)"])
        expect(
            ["Maushold", "Maushold-Family-of-Four"].map((id) =>
                displayNameOf("pokemon", id, "en"),
            ),
        ).toStrictEqual(["Maushold", "Maushold (Family of Four)"])
    })

    it("登録済みのIDを表示の言語の名前にすること", () => {
        expect(displayNameOf("pokemon", "Mega-Charizard-Y", "ja")).toBe(
            "メガリザードンY",
        )
        expect(displayNameOf("pokemon", "Mega-Charizard-Y", "en")).toBe(
            "Mega Charizard Y",
        )
        expect(displayNameOf("move", "Earthquake", "ja")).toBe("じしん")
        expect(displayNameOf("item", "Leftovers", "ja")).toBe("たべのこし")
    })

    it("同じIDでも種類ごとに引くこと", () => {
        expect(displayNameOf("ability", "Poison-Heal", "ja")).toBe(
            "ポイズンヒール",
        )
        expect(displayNameOf("move", "Poison-Heal", "ja")).toBe("Poison-Heal")
    })

    it("未登録のIDはそのまま返すこと", () => {
        expect(displayNameOf("pokemon", "Unknown", "en")).toBe("Unknown")
    })
})

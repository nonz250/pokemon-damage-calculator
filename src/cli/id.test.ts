import { describe, expect, it } from "vitest"
import { resolveId } from "@/cli/id"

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

    it("どれにも当たらなければ入力をそのまま返すこと", () => {
        expect(resolveId("pokemon", "Garchomb")).toBe("Garchomb")
    })

    it("種類の違う ID には当たらないこと", () => {
        expect(resolveId("move", "garchomp")).toBe("garchomp")
    })
})

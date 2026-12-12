import { describe, expect, it } from "vitest"
import { getMoves, type Move } from "@/domain/move"
import {
    type AiRotomMoveInfo,
    type AiRotomPokemonInfo,
    compareEnglishName,
    compareMove,
    comparePokemon,
    normalizeEnglishName,
    normalizeJapaneseName,
} from "./data-difference"

const toxicroak: AiRotomPokemonInfo = {
    name: "Toxicroak",
    types: ["Poison", "Fighting"],
    baseStats: { hp: 83, atk: 106, def: 65, spa: 86, spd: 65, spe: 85 },
    abilitiesJa: ["きけんよち", "かんそうはだ", "どくしゅ"],
    weightkg: 52.2,
}

const moveOf = (id: Parameters<typeof getMoves>[0]): Move => {
    const move = getMoves(id)
    if (move === undefined) throw new Error(`missing move: ${id}`)
    return move
}

const grassKnot: AiRotomMoveInfo = {
    name: "Grass Knot",
    type: "Grass",
    category: "Special",
    basePower: 0,
    accuracy: 100,
    priority: 0,
}

describe("normalizeJapaneseName", () => {
    it("全角の英数字を半角にそろえること", () => {
        expect(normalizeJapaneseName("ＤＤラリアット")).toBe("DDラリアット")
    })
})

describe("normalizeEnglishName", () => {
    it("大文字・小文字と記号・空白の違いを無視すること", () => {
        expect(normalizeEnglishName("Dry Skin")).toBe(
            normalizeEnglishName("Dry-Skin"),
        )
        expect(normalizeEnglishName("Farfetch’d")).toBe(
            normalizeEnglishName("farfetchd"),
        )
    })
})

describe("comparePokemon", () => {
    it("すべて同じなら食い違いを返さないこと", () => {
        expect(comparePokemon("Toxicroak", toxicroak)).toStrictEqual([])
    })

    it("体重が違えば体重の食い違いを返すこと", () => {
        expect(
            comparePokemon("Toxicroak", { ...toxicroak, weightkg: 44.4 }),
        ).toStrictEqual([{ field: "weight", pdc: "52.2kg", aiRotom: "44.4kg" }])
    })

    it("種族値とタイプが違えばそれぞれの食い違いを返すこと", () => {
        expect(
            comparePokemon("Toxicroak", {
                ...toxicroak,
                types: ["Poison"],
                baseStats: { ...toxicroak.baseStats, spe: 86 },
            }),
        ).toStrictEqual([
            {
                field: "baseStats",
                pdc: "83-106-65-86-65-85",
                aiRotom: "83-106-65-86-65-86",
            },
            { field: "types", pdc: "Poison/Fighting", aiRotom: "Poison" },
        ])
    })

    it("持てる特性は並びを見ずに比べること", () => {
        expect(
            comparePokemon("Toxicroak", {
                ...toxicroak,
                abilitiesJa: ["どくしゅ", "きけんよち", "かんそうはだ"],
            }),
        ).toStrictEqual([])
    })

    it("持てる特性が足りなければ特性の食い違いを返すこと", () => {
        expect(
            comparePokemon("Toxicroak", {
                ...toxicroak,
                abilitiesJa: ["きけんよち", "かんそうはだ"],
            }),
        ).toStrictEqual([
            {
                field: "abilities",
                pdc: "かんそうはだ・きけんよち・どくしゅ",
                aiRotom: "かんそうはだ・きけんよち",
            },
        ])
    })

    it("メガシンカ後の姿はメガシンカ後の特性で比べること", () => {
        expect(
            comparePokemon("Mega-Meganium", {
                name: "Meganium-Mega",
                types: ["Grass", "Fairy"],
                baseStats: {
                    hp: 80,
                    atk: 92,
                    def: 115,
                    spa: 143,
                    spd: 115,
                    spe: 80,
                },
                abilitiesJa: ["メガソーラー"],
                weightkg: 201,
            }),
        ).toStrictEqual([])
    })
})

describe("compareMove", () => {
    it("すべて同じなら食い違いを返さないこと", () => {
        expect(compareMove(moveOf("Grass-Knot"), grassKnot)).toStrictEqual([])
    })

    it("分類は大文字・小文字の違いを無視すること", () => {
        expect(
            compareMove(moveOf("Grass-Knot"), {
                ...grassKnot,
                category: "special",
            }),
        ).toStrictEqual([])
    })

    it("タイプ・分類・威力・命中・優先度の食い違いを返すこと", () => {
        expect(
            compareMove(moveOf("Grass-Knot"), {
                ...grassKnot,
                type: "Normal",
                category: "Physical",
                basePower: 60,
                accuracy: 90,
                priority: 1,
            }),
        ).toStrictEqual([
            { field: "type", pdc: "Grass", aiRotom: "Normal" },
            { field: "category", pdc: "special", aiRotom: "physical" },
            { field: "power", pdc: "0", aiRotom: "60" },
            { field: "accuracy", pdc: "100", aiRotom: "90" },
            { field: "priority", pdc: "0", aiRotom: "1" },
        ])
    })

    it("命中判定をしない技は pdc の省略と ai-rotom の true を同じとみなすこと", () => {
        expect(
            compareMove(moveOf("Aerial-Ace"), {
                name: "Aerial Ace",
                type: "Flying",
                category: "Physical",
                basePower: 60,
                accuracy: true,
                priority: 0,
            }),
        ).toStrictEqual([])
    })

    it("変化技の威力は pdc の 0 と ai-rotom の null を同じとみなすこと", () => {
        expect(
            compareMove(moveOf("Aqua-Ring"), {
                name: "Aqua Ring",
                type: "Water",
                category: "Status",
                basePower: null,
                accuracy: true,
                priority: 0,
            }),
        ).toStrictEqual([])
    })

    it("片方だけが命中判定をしない技なら命中の食い違いを返すこと", () => {
        expect(
            compareMove(moveOf("Grass-Knot"), { ...grassKnot, accuracy: true }),
        ).toStrictEqual([{ field: "accuracy", pdc: "100", aiRotom: "必中" }])
    })
})

describe("compareEnglishName", () => {
    it("記号と空白の違いだけなら食い違いを返さないこと", () => {
        expect(compareEnglishName("Dry Skin", "Dry-Skin")).toStrictEqual([])
    })

    it("英語名が違えば食い違いを返すこと", () => {
        expect(compareEnglishName("Mega Sol", "Mega Solar")).toStrictEqual([
            { field: "englishName", pdc: "Mega Sol", aiRotom: "Mega Solar" },
        ])
    })
})

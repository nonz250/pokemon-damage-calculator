import { describe, expect, it } from "vitest"
import type { Build } from "@/domain/pokemon"
import type { Combination } from "./combination"
import {
    countOutcomes,
    formatBuild,
    formatCombination,
    renderReport,
} from "./report"
import type { CombinationRecord, CrossCheckResult } from "./run"

const NO_SP = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }

const garchomp: Build = {
    pokemonId: "Garchomp",
    natureId: "Adamant",
    sp: { ...NO_SP, a: 32, s: 32 },
    abilityId: "Rough-Skin",
    itemId: "Life-Orb",
}
const charizardY: Build = {
    pokemonId: "Charizard",
    natureId: "Modest",
    sp: { ...NO_SP, c: 32, s: 32 },
    abilityId: "Blaze",
    itemId: "Charizardite-Y",
}
const dragonite: Build = {
    pokemonId: "Dragonite",
    natureId: "Adamant",
    sp: { ...NO_SP, h: 32, b: 32 },
    abilityId: "Multiscale",
}
const outrage: Combination = {
    attacker: garchomp,
    defender: dragonite,
    moveId: "Outrage",
}

const conditions = {
    seed: 1,
    aiRotomVersion: "2.1.1",
    dataVersion: "1.2.0 M-C",
}

const emptyResult: CrossCheckResult = {
    coverage: {
        common: {
            pokemonIds: [],
            moveIds: new Set(),
            abilityIds: new Set(),
            itemIds: [],
            natureIds: [],
        },
        missing: { pokemon: [], move: [], ability: [], item: [], nature: [] },
        entityDifferences: new Map(),
    },
    records: [],
}

const records: CombinationRecord[] = [
    { combination: outrage, outcome: { kind: "match" } },
    {
        combination: outrage,
        outcome: {
            kind: "data",
            causes: [
                {
                    nameJa: "ドクロッグ",
                    field: "weight",
                    pdc: "52.2kg",
                    aiRotom: "44.4kg",
                },
            ],
            differences: [{ aspect: "rolls", pdc: "1", aiRotom: "2" }],
        },
    },
    {
        combination: outrage,
        outcome: {
            kind: "calculation",
            differences: [
                { aspect: "knockOut", pdc: "確定 2 発", aiRotom: "確定 3 発" },
            ],
        },
    },
    {
        combination: outrage,
        outcome: {
            kind: "residual",
            differences: [
                {
                    aspect: "residualKnockOut",
                    pdc: "9 発で倒せない",
                    aiRotom: "確定 5 発",
                },
            ],
        },
    },
    {
        combination: outrage,
        outcome: {
            kind: "error",
            side: "aiRotom",
            message: "ai-rotom calculate_damage_single: x",
            pdcRolls: [0, 0],
        },
    },
    {
        combination: outrage,
        outcome: {
            kind: "error",
            side: "aiRotom",
            message: "ai-rotom calculate_damage_single: y",
            pdcRolls: [10, 12],
        },
    },
    {
        combination: outrage,
        outcome: { kind: "error", side: "pdc", message: "Invalid build" },
    },
]

describe("formatBuild", () => {
    it("名前・性格・能力ポイント・特性・持ち物を並べること", () => {
        expect(formatBuild(garchomp)).toBe(
            "ガブリアス（いじっぱり 0-32-0-0-0-32 さめはだ・いのちのたま）",
        )
    })

    it("持ち物なしなら特性だけを出すこと", () => {
        expect(formatBuild(dragonite)).toBe(
            "カイリュー（いじっぱり 32-0-32-0-0-0 マルチスケイル）",
        )
    })

    it("メガストーンを持たせた育成はメガシンカ後の姿と特性で出すこと", () => {
        expect(formatBuild(charizardY)).toBe(
            "メガリザードンY（ひかえめ 0-0-0-32-0-32 ひでり・リザードナイトY）",
        )
    })
})

describe("formatCombination", () => {
    it("攻撃側の技と防御側を矢印でつなぐこと", () => {
        expect(formatCombination(outrage)).toBe(
            "ガブリアス（いじっぱり 0-32-0-0-0-32 さめはだ・いのちのたま） のげきりん → カイリュー（いじっぱり 32-0-32-0-0-0 マルチスケイル）",
        )
    })
})

describe("countOutcomes", () => {
    it("分類ごとに数え、計算できなかったものはどちらの側かで分けること", () => {
        expect(countOutcomes(records)).toStrictEqual({
            match: 1,
            data: 1,
            calculation: 1,
            residual: 1,
            aiRotomError: 2,
            pdcError: 1,
        })
    })

    it("組み合わせが無ければすべて 0 にすること", () => {
        expect(countOutcomes([])).toStrictEqual({
            match: 0,
            data: 0,
            calculation: 0,
            residual: 0,
            aiRotomError: 0,
            pdcError: 0,
        })
    })
})

describe("renderReport", () => {
    it("差が無ければ各節に「なし」を出すこと", () => {
        const report = renderReport(emptyResult, conditions)
        expect(report).toContain("- seed: 1")
        expect(report).toContain("- 組み合わせ: 0 件")
        expect(report).toContain(
            "## マスターのデータの差\n\n共通の範囲のマスターを項目ごとに比べた。\n\nなし",
        )
        expect(report).toContain(
            "## 計算の差\n\n結果が違い、結果を変えうるデータの差が見つからなかった組み合わせ。\n\nなし",
        )
        expect(report).toContain(
            "## データの差による組み合わせ\n\n結果が違い、結果を変えうるデータの差が見つかった組み合わせ。\n\nなし",
        )
    })

    it("結果の件数と、差・計算できなかった組み合わせの行を出すこと", () => {
        const report = renderReport(
            {
                coverage: {
                    ...emptyResult.coverage,
                    missing: {
                        ...emptyResult.coverage.missing,
                        move: ["スターアサルト"],
                    },
                    entityDifferences: new Map([
                        [
                            "move:Growth",
                            {
                                kind: "move",
                                id: "Growth",
                                nameJa: "せいちょう",
                                differences: [
                                    {
                                        field: "type",
                                        pdc: "Normal",
                                        aiRotom: "Grass",
                                    },
                                ],
                            },
                        ],
                    ]),
                },
                records,
            },
            conditions,
        )
        expect(report).toContain("| 一致 | 1 |")
        expect(report).toContain("| ai-rotom が計算できなかった | 2 |")
        expect(report).toContain("| pdc が計算できなかった | 1 |")
        expect(report).toMatch(/\| 技 \| \d+ \| 0 \| スターアサルト \|/)
        expect(report).toContain(
            "| 技 | せいちょう | 技のタイプ | Normal | Grass |",
        )
        expect(report).toContain(
            "| ドクロッグの体重（pdc 52.2kg、ai-rotom 44.4kg） | 1 |",
        )
        expect(report).toContain(
            `| ${formatCombination(outrage)} | ドクロッグの体重（pdc 52.2kg、ai-rotom 44.4kg） | 乱数 | 1 | 2 |`,
        )
        expect(report).toContain("| 確定数 | 確定 2 発 | 確定 3 発 |")
        expect(report).toContain(
            "| ai-rotom | 0 ダメージ | ai-rotom calculate_damage_single: x |",
        )
        expect(report).toContain(
            "| ai-rotom | 10〜12 | ai-rotom calculate_damage_single: y |",
        )
        expect(report).toContain("| pdc | 例外 | Invalid build |")
        expect(report).toContain("| 確定数を比べられなかった | 1 |")
        expect(report).toContain(
            "| 確定数（ai-rotom はターン終わりの効果込み） | 9 発で倒せない | 確定 5 発 |",
        )
    })

    it("表のセルの縦棒と改行を逃がすこと", () => {
        const report = renderReport(
            {
                ...emptyResult,
                records: [
                    {
                        combination: outrage,
                        outcome: {
                            kind: "error",
                            side: "pdc",
                            message: "a|b\nc",
                        },
                    },
                ],
            },
            conditions,
        )
        expect(report).toContain("| pdc | 例外 | a\\|b c |")
    })
})

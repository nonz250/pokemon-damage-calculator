import { describe, expect, it } from "vitest"
import { getMoves, type Move, type MoveId } from "@/domain/move"
import {
    type CombinationEntities,
    classifyOutcome,
    compareResults,
    type EntityDifference,
    entityKey,
    findDataCauses,
    type SideResult,
} from "./outcome"

const moveOf = (id: MoveId): Move => {
    const move = getMoves(id)
    if (move === undefined) throw new Error(`missing move: ${id}`)
    return move
}

const result: SideResult = {
    rolls: [26, 27, 28, 31],
    knockOut: { kind: "guaranteed", hits: 5 },
    attackerStats: "143-85-85-157-135-95",
    defenderStats: "158-126-85-106-85-105",
}

describe("compareResults", () => {
    it("すべて同じなら違いを返さないこと", () => {
        expect(compareResults(result, { ...result })).toStrictEqual([])
    })

    it("乱数・確定数・実数値の違いを項目ごとに返すこと", () => {
        expect(
            compareResults(result, {
                rolls: [34, 35, 41],
                knockOut: { kind: "chance", hits: 4, percent: 12.5 },
                attackerStats: "143-85-85-157-135-96",
                defenderStats: "158-126-85-106-85-104",
            }),
        ).toStrictEqual([
            { aspect: "rolls", pdc: "26,27,28,31", aiRotom: "34,35,41" },
            {
                aspect: "knockOut",
                pdc: "確定 5 発",
                aiRotom: "乱数 4 発（12.5%）",
            },
            {
                aspect: "attackerStats",
                pdc: "143-85-85-157-135-95",
                aiRotom: "143-85-85-157-135-96",
            },
            {
                aspect: "defenderStats",
                pdc: "158-126-85-106-85-105",
                aiRotom: "158-126-85-106-85-104",
            },
        ])
    })
})

const toxicroakWeight: EntityDifference = {
    kind: "pokemon",
    id: "Toxicroak",
    nameJa: "ドクロッグ",
    differences: [{ field: "weight", pdc: "52.2kg", aiRotom: "44.4kg" }],
}

const entities = (
    overrides: Partial<CombinationEntities> = {},
): CombinationEntities => ({
    attackerFormId: "Gardevoir",
    defenderFormId: "Toxicroak",
    attackerAbilityId: "Trace",
    defenderAbilityId: "Dry-Skin",
    moveId: "Grass-Knot",
    move: moveOf("Grass-Knot"),
    ...overrides,
})

const differencesOf = (...entries: EntityDifference[]) =>
    new Map(entries.map((entry) => [entityKey(entry.kind, entry.id), entry]))

describe("findDataCauses", () => {
    it("相手の体重で威力が変わる技なら防御側の体重の食い違いを返すこと", () => {
        expect(
            findDataCauses(entities(), differencesOf(toxicroakWeight)),
        ).toStrictEqual([
            {
                nameJa: "ドクロッグ",
                field: "weight",
                pdc: "52.2kg",
                aiRotom: "44.4kg",
            },
        ])
    })

    it("体重で威力が変わらない技なら体重の食い違いを返さないこと", () => {
        expect(
            findDataCauses(
                entities({ moveId: "Psychic", move: moveOf("Psychic") }),
                differencesOf(toxicroakWeight),
            ),
        ).toStrictEqual([])
    })

    it("体重の比で威力が変わる技なら攻撃側の体重の食い違いも返すこと", () => {
        expect(
            findDataCauses(
                entities({
                    attackerFormId: "Toxicroak",
                    defenderFormId: "Gardevoir",
                    moveId: "Heavy-Slam",
                    move: moveOf("Heavy-Slam"),
                }),
                differencesOf(toxicroakWeight),
            ),
        ).toHaveLength(1)
    })

    it("攻撃側と防御側が同じ姿でも同じ食い違いを 1 回だけ返すこと", () => {
        expect(
            findDataCauses(
                entities({
                    attackerFormId: "Toxicroak",
                    moveId: "Heavy-Slam",
                    move: moveOf("Heavy-Slam"),
                }),
                differencesOf(toxicroakWeight),
            ),
        ).toHaveLength(1)
    })

    it("技の威力の食い違いを返し、命中・優先度の食い違いは返さないこと", () => {
        expect(
            findDataCauses(
                entities({ moveId: "Rock-Slide", move: moveOf("Rock-Slide") }),
                differencesOf({
                    kind: "move",
                    id: "Rock-Slide",
                    nameJa: "いわなだれ",
                    differences: [
                        { field: "power", pdc: "75", aiRotom: "70" },
                        { field: "accuracy", pdc: "90", aiRotom: "85" },
                        { field: "priority", pdc: "0", aiRotom: "1" },
                    ],
                }),
            ),
        ).toStrictEqual([
            { nameJa: "いわなだれ", field: "power", pdc: "75", aiRotom: "70" },
        ])
    })

    it("使った特性と持ち物の英語名の食い違いを返すこと", () => {
        expect(
            findDataCauses(
                entities({
                    attackerFormId: "Mega-Meganium",
                    attackerAbilityId: "Mega-Sol",
                    attackerItemId: "Meganiumite",
                }),
                differencesOf(
                    {
                        kind: "ability",
                        id: "Mega-Sol",
                        nameJa: "メガソーラー",
                        differences: [
                            {
                                field: "englishName",
                                pdc: "Mega Sol",
                                aiRotom: "Mega Solar",
                            },
                        ],
                    },
                    {
                        kind: "item",
                        id: "Meganiumite",
                        nameJa: "メガニウムナイト",
                        differences: [
                            {
                                field: "englishName",
                                pdc: "Meganiumite",
                                aiRotom: "Meganium Stone",
                            },
                        ],
                    },
                ),
            ).map(({ nameJa }) => nameJa),
        ).toStrictEqual(["メガソーラー", "メガニウムナイト"])
    })

    it("使っていない特性・持ち物の食い違いは返さないこと", () => {
        expect(
            findDataCauses(
                entities(),
                differencesOf({
                    kind: "ability",
                    id: "Mega-Sol",
                    nameJa: "メガソーラー",
                    differences: [
                        {
                            field: "englishName",
                            pdc: "Mega Sol",
                            aiRotom: "Mega Solar",
                        },
                    ],
                }),
            ),
        ).toStrictEqual([])
    })

    it("持てる特性の一覧の食い違いは返さないこと", () => {
        expect(
            findDataCauses(
                entities(),
                differencesOf({
                    kind: "pokemon",
                    id: "Toxicroak",
                    nameJa: "ドクロッグ",
                    differences: [
                        { field: "abilities", pdc: "a・b", aiRotom: "a" },
                    ],
                }),
            ),
        ).toStrictEqual([])
    })

    it("種族値とタイプの食い違いは技に関わらず返すこと", () => {
        expect(
            findDataCauses(
                entities({ moveId: "Psychic", move: moveOf("Psychic") }),
                differencesOf({
                    kind: "pokemon",
                    id: "Gardevoir",
                    nameJa: "サーナイト",
                    differences: [
                        { field: "baseStats", pdc: "1", aiRotom: "2" },
                        { field: "types", pdc: "Psychic", aiRotom: "Fairy" },
                    ],
                }),
            ).map(({ field }) => field),
        ).toStrictEqual(["baseStats", "types"])
    })
})

describe("compareResults で ai-rotom の確定数がターン終わりの効果を含むとき", () => {
    it("確定数の違いを比べられない確定数として返すこと", () => {
        expect(
            compareResults(result, {
                ...result,
                knockOut: { kind: "guaranteed", hits: 4 },
                knockOutIncludesResidual: true,
            }),
        ).toStrictEqual([
            {
                aspect: "residualKnockOut",
                pdc: "確定 5 発",
                aiRotom: "確定 4 発",
            },
        ])
    })

    it("確定数が同じなら違いを返さないこと", () => {
        expect(
            compareResults(result, {
                ...result,
                knockOutIncludesResidual: true,
            }),
        ).toStrictEqual([])
    })
})

describe("classifyOutcome", () => {
    const difference = { aspect: "rolls", pdc: "1", aiRotom: "2" } as const
    const cause = {
        nameJa: "ドクロッグ",
        field: "weight",
        pdc: "52.2kg",
        aiRotom: "44.4kg",
    } as const

    it("違いが無ければ一致にすること", () => {
        expect(classifyOutcome([], [cause])).toStrictEqual({ kind: "match" })
    })

    it("違いがあり、結果を変えうるデータの食い違いがあればデータの差にすること", () => {
        expect(classifyOutcome([difference], [cause])).toStrictEqual({
            kind: "data",
            causes: [cause],
            differences: [difference],
        })
    })

    const residual = {
        aspect: "residualKnockOut",
        pdc: "確定 5 発",
        aiRotom: "確定 4 発",
    } as const

    it("違いが比べられない確定数だけなら、データの食い違いがあっても比べられないにすること", () => {
        expect(classifyOutcome([residual], [cause])).toStrictEqual({
            kind: "residual",
            differences: [residual],
        })
    })

    it("比べられない確定数のほかにも違いがあれば計算の差にすること", () => {
        expect(classifyOutcome([difference, residual], [])).toStrictEqual({
            kind: "calculation",
            differences: [difference, residual],
        })
    })

    it("違いがあり、データの食い違いが無ければ計算の差にすること", () => {
        expect(classifyOutcome([difference], [])).toStrictEqual({
            kind: "calculation",
            differences: [difference],
        })
    })
})

import { describe, expect, it } from "vitest"
import { getCatalog } from "@/domain/catalog"
import { resolveCoverage } from "./coverage"
import type { McpClient, ToolResult } from "./mcp-client"
import { entityKey } from "./outcome"

const NOT_FOUND: ToolResult = {
    isError: true,
    text: '{"error":"ポケモン「x」が見つかりません。"}',
}

const ok = (info: Record<string, unknown>): ToolResult => ({
    isError: false,
    text: JSON.stringify(info),
})

/** 名前ごとの応答だけを返し、それ以外は見つからないと返す ai-rotom */
const fakeClient = (
    responses: Readonly<Record<string, Readonly<Record<string, ToolResult>>>>,
): McpClient => ({
    callTool: async (tool, args) =>
        responses[tool]?.[String(args.name)] ?? NOT_FOUND,
    close: () => {},
})

const toxicroak = {
    name: "Toxicroak",
    types: ["Poison", "Fighting"],
    baseStats: { hp: 83, atk: 106, def: 65, spa: 86, spd: 65, spe: 85 },
    abilitiesJa: ["きけんよち", "かんそうはだ", "どくしゅ"],
    weightkg: 44.4,
}

describe("resolveCoverage", () => {
    it("ai-rotom で引けなかった名前はすべて無いものにすること", async () => {
        const coverage = await resolveCoverage(fakeClient({}))
        expect(coverage.common.pokemonIds).toStrictEqual([])
        expect(coverage.common.moveIds.size).toBe(0)
        expect(coverage.missing.pokemon).toHaveLength(
            getCatalog("pokemon").length,
        )
        expect(coverage.missing.nature).toHaveLength(
            getCatalog("nature").length,
        )
        expect(coverage.entityDifferences.size).toBe(0)
    })

    it("引けた名前を ID で共通の範囲に入れ、引けない名前を日本語名で無いものに入れること", async () => {
        const coverage = await resolveCoverage(
            fakeClient({
                get_pokemon_info: { ドクロッグ: ok(toxicroak) },
                get_nature_info: { いじっぱり: ok({ name: "Adamant" }) },
            }),
        )
        expect(coverage.common.pokemonIds).toStrictEqual(["Toxicroak"])
        expect(coverage.common.natureIds).toStrictEqual(["Adamant"])
        expect(coverage.missing.pokemon).not.toContain("ドクロッグ")
        expect(coverage.missing.pokemon).toContain("ガブリアス")
    })

    it("データが同じなら食い違いに入れないこと", async () => {
        const coverage = await resolveCoverage(
            fakeClient({ get_pokemon_info: { ドクロッグ: ok(toxicroak) } }),
        )
        expect(coverage.entityDifferences.size).toBe(0)
    })

    it("ポケモン・技・特性・持ち物の食い違いを種類と ID で引けるように集めること", async () => {
        const coverage = await resolveCoverage(
            fakeClient({
                get_pokemon_info: {
                    ドクロッグ: ok({ ...toxicroak, weightkg: 52.2 }),
                },
                get_move_info: {
                    いわなだれ: ok({
                        name: "Rock Slide",
                        type: "Rock",
                        category: "Physical",
                        basePower: 75,
                        accuracy: 80,
                        priority: 0,
                    }),
                },
                get_ability_info: { メガソーラー: ok({ name: "Mega Solar" }) },
                get_item_info: { いのちのたま: ok({ name: "Life Orb" }) },
            }),
        )
        expect(
            coverage.entityDifferences.get(entityKey("pokemon", "Toxicroak")),
        ).toStrictEqual({
            kind: "pokemon",
            id: "Toxicroak",
            nameJa: "ドクロッグ",
            differences: [
                { field: "weight", pdc: "44.4kg", aiRotom: "52.2kg" },
            ],
        })
        expect(
            coverage.entityDifferences
                .get(entityKey("move", "Rock-Slide"))
                ?.differences.map(({ field }) => field),
        ).toContain("accuracy")
        expect(
            coverage.entityDifferences.get(entityKey("ability", "Mega-Sol"))
                ?.differences,
        ).toStrictEqual([
            { field: "englishName", pdc: "Mega Sol", aiRotom: "Mega Solar" },
        ])
        expect(
            coverage.entityDifferences.has(entityKey("item", "Life-Orb")),
        ).toBe(false)
    })

    it("チャンピオンズで使えないと返した名前も無いものにすること", async () => {
        const coverage = await resolveCoverage(
            fakeClient({
                get_ability_info: {
                    メガソーラー: {
                        isError: true,
                        text: '{"error":"特性「メガソーラー」はチャンピオンズでは使用できません。"}',
                    },
                },
            }),
        )
        expect(coverage.missing.ability).toContain("メガソーラー")
    })

    it("見つからない以外の誤りは無いものにせず例外にすること", async () => {
        await expect(
            resolveCoverage(
                fakeClient({
                    get_pokemon_info: {
                        フシギバナ: {
                            isError: true,
                            text: '{"error":"ツールの実行中に予期しないエラーが発生しました。"}',
                        },
                    },
                }),
            ),
        ).rejects.toThrow("ai-rotom get_pokemon_info")
    })

    it("JSON のオブジェクトでない応答は例外にすること", async () => {
        await expect(
            resolveCoverage(
                fakeClient({
                    get_pokemon_info: {
                        フシギバナ: { isError: false, text: "[]" },
                    },
                }),
            ),
        ).rejects.toThrow("ai-rotom get_pokemon_info")
    })

    it.each([
        ["get_pokemon_info", "フシギバナ"],
        ["get_move_info", "いわなだれ"],
    ])("%s の項目が足りない応答は例外にすること", async (tool, name) => {
        await expect(
            resolveCoverage(fakeClient({ [tool]: { [name]: ok({}) } })),
        ).rejects.toThrow(`ai-rotom ${tool}`)
    })

    it("名前の無い特性の応答は例外にすること", async () => {
        await expect(
            resolveCoverage(
                fakeClient({
                    get_ability_info: { メガソーラー: ok({}) },
                }),
            ),
        ).rejects.toThrow("ai-rotom get_ability_info")
    })
})

import { describe, expect, it } from "vitest"
import type { McpClient, ToolResult } from "./mcp-client"
import { runCrossCheck } from "./run"

const SEED = 20261213
const COUNT = 5

const NOT_FOUND: ToolResult = {
    isError: true,
    text: '{"error":"ポケモン「x」が見つかりません。"}',
}

const ok = (value: unknown): ToolResult => ({
    isError: false,
    text: JSON.stringify(value),
})

const garchomp = {
    name: "Garchomp",
    types: ["Dragon", "Ground"],
    baseStats: { hp: 108, atk: 130, def: 95, spa: 80, spd: 85, spe: 102 },
    abilitiesJa: ["すながくれ", "さめはだ"],
    weightkg: 95,
}

const INFO: Readonly<Record<string, Readonly<Record<string, ToolResult>>>> = {
    get_pokemon_info: { ガブリアス: ok(garchomp) },
    get_move_info: {
        じしん: ok({
            name: "Earthquake",
            type: "Ground",
            category: "Physical",
            basePower: 100,
            accuracy: 100,
            priority: 0,
        }),
    },
    get_ability_info: { さめはだ: ok({ name: "Rough Skin" }) },
    get_item_info: {},
    get_nature_info: { いじっぱり: ok({ name: "Adamant" }) },
}

/**
 * ガブリアスとじしんだけを知っている ai-rotom。
 * 実数値はすべて 1 を返し、ダメージは damage の応答を返す
 */
const fakeClient = (damage: () => ToolResult): McpClient => ({
    callTool: async (tool, args) => {
        if (tool === "calculate_damage_single") return damage()
        if (tool === "calculate_stats")
            return ok({
                actualStats: { hp: 1, atk: 1, def: 1, spa: 1, spd: 1, spe: 1 },
            })
        return INFO[tool]?.[String(args.name)] ?? NOT_FOUND
    },
    close: () => {},
})

describe("runCrossCheck", () => {
    it("共通の範囲を引き、seed で決まる件数の組み合わせを比べること", async () => {
        const result = await runCrossCheck(
            fakeClient(() => ok({ damage: [1], koChance: "guaranteed OHKO" })),
            { seed: SEED, count: COUNT },
        )
        expect(result.coverage.common.pokemonIds).toStrictEqual(["Garchomp"])
        expect(result.records).toHaveLength(COUNT)
        for (const { combination } of result.records) {
            expect(combination.attacker.pokemonId).toBe("Garchomp")
            expect(combination.moveId).toBe("Earthquake")
        }
    })

    it("同じ seed なら同じ組み合わせを比べること", async () => {
        const run = () =>
            runCrossCheck(
                fakeClient(() =>
                    ok({ damage: [1], koChance: "guaranteed OHKO" }),
                ),
                { seed: SEED, count: COUNT },
            )
        const first = await run()
        const second = await run()
        expect(
            first.records.map(({ combination }) => combination),
        ).toStrictEqual(second.records.map(({ combination }) => combination))
    })

    it("結果が違い、データの差が無ければ計算の差にすること", async () => {
        const result = await runCrossCheck(
            fakeClient(() => ok({ damage: [1], koChance: "possible 9HKO" })),
            { seed: SEED, count: COUNT },
        )
        for (const { outcome } of result.records) {
            expect(outcome.kind).toBe("calculation")
            if (outcome.kind === "calculation")
                expect(
                    outcome.differences.map(({ aspect }) => aspect),
                ).toContain("rolls")
        }
    })

    it("ai-rotom が計算できなければ、pdc の乱数を添えて計算できなかったとすること", async () => {
        const result = await runCrossCheck(
            fakeClient(() => ({ isError: true, text: '{"error":"x"}' })),
            { seed: SEED, count: COUNT },
        )
        for (const { outcome } of result.records)
            expect(outcome).toMatchObject({
                kind: "error",
                side: "aiRotom",
                message: 'ai-rotom calculate_damage_single: {"error":"x"}',
                pdcRolls: expect.any(Array),
            })
    })
})

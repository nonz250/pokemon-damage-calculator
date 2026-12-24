import { describe, expect, it } from "vitest"
import { getMoves, type Move } from "@/domain/move"
import type { Build } from "@/domain/pokemon"
import type { Combination } from "./combination"
import type { McpClient, ToolResult } from "./mcp-client"
import {
    calculateAiRotomSide,
    calculatePdcSide,
    formatStats,
    normalizeRolls,
    ROLL_COUNT,
    toAiRotomPokemon,
} from "./sides"

const NO_SP = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }

const garchomp: Build = {
    pokemonId: "Garchomp",
    natureId: "Adamant",
    sp: { ...NO_SP, a: 32, s: 32 },
    abilityId: "Rough-Skin",
}
const dragonite: Build = {
    pokemonId: "Dragonite",
    natureId: "Adamant",
    sp: { ...NO_SP, h: 32, b: 32 },
    abilityId: "Multiscale",
}
const charizardY: Build = {
    pokemonId: "Charizard",
    natureId: "Modest",
    sp: { ...NO_SP, c: 32, s: 32 },
    abilityId: "Blaze",
    itemId: "Charizardite-Y",
}

const outrage: Combination = {
    attacker: garchomp,
    defender: dragonite,
    moveId: "Outrage",
}

const outrageRolls = [
    93, 93, 94, 96, 96, 97, 99, 100, 100, 102, 103, 105, 105, 106, 108, 109,
]

describe("formatStats", () => {
    it("実数値を H-A-B-C-D-S の順に並べること", () => {
        expect(formatStats({ h: 1, a: 2, b: 3, c: 4, d: 5, s: 6 })).toBe(
            "1-2-3-4-5-6",
        )
    })
})

describe("calculatePdcSide", () => {
    it("乱数 16 個・確定数・両者の実数値を返すこと", () => {
        expect(calculatePdcSide(outrage).result).toStrictEqual({
            rolls: outrageRolls,
            // 2 回目はマルチスケイルの半減が無く、2 回の最小の合計は 93 + 186 = 279 で HP 198 を超える
            knockOut: { kind: "guaranteed", hits: 2 },
            // ガブリアス いじっぱり A32 S32、カイリュー いじっぱり H32 B32
            attackerStats: "183-200-115-90-105-154",
            defenderStats: "198-169-147-108-120-100",
        })
    })

    it("メガストーンを持たせた育成はメガシンカ後の姿で計算すること", () => {
        const side = calculatePdcSide({
            attacker: charizardY,
            defender: dragonite,
            moveId: "Flamethrower",
        })
        expect(side.attacker.pokemonId).toBe("Mega-Charizard-Y")
        expect(side.attacker.abilityId).toBe("Drought")
    })

    it("ダメージが 0 なら倒せないにすること", () => {
        expect(
            calculatePdcSide({ ...outrage, moveId: "Earthquake" }).result,
        ).toMatchObject({
            rolls: Array.from({ length: ROLL_COUNT }, () => 0),
            knockOut: { kind: "none" },
        })
    })
})

describe("toAiRotomPokemon", () => {
    it("日本語名と ai-rotom の能力ポイントの形で入力を作ること", () => {
        const { attacker } = calculatePdcSide(outrage)
        expect(toAiRotomPokemon(garchomp, attacker)).toStrictEqual({
            name: "ガブリアス",
            nature: "いじっぱり",
            evs: { hp: 0, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 },
            ability: "さめはだ",
        })
    })

    it("メガシンカ後の名前と特性、持ち物を渡すこと", () => {
        const { attacker } = calculatePdcSide({
            attacker: charizardY,
            defender: dragonite,
            moveId: "Flamethrower",
        })
        expect(toAiRotomPokemon(charizardY, attacker)).toMatchObject({
            name: "メガリザードンY",
            ability: "ひでり",
            item: "リザードナイトY",
        })
    })
})

describe("normalizeRolls", () => {
    it("16 個はそのまま返すこと", () => {
        expect(normalizeRolls(outrageRolls)).toStrictEqual(outrageRolls)
    })

    it("1 個の固定ダメージは 16 個に広げること", () => {
        expect(normalizeRolls([50])).toStrictEqual(
            Array.from({ length: ROLL_COUNT }, () => 50),
        )
    })

    it("連続技の発ごとの 16 個は同じ位置どうしを足すこと", () => {
        const first = Array.from({ length: ROLL_COUNT }, (_, index) => index)
        const second = Array.from({ length: ROLL_COUNT }, () => 100)
        expect(normalizeRolls([...first, ...second])).toStrictEqual(
            first.map((damage) => damage + 100),
        )
    })

    it.each([0, ROLL_COUNT + 1])("%d 個は例外にすること", (length) => {
        expect(() => normalizeRolls(Array.from({ length }, () => 1))).toThrow(
            `Invalid damage length: ${length}`,
        )
    })
})

const fakeClient = (
    respond: (
        name: string,
        args: Readonly<Record<string, unknown>>,
    ) => ToolResult,
): McpClient & { calls: string[] } => {
    const calls: string[] = []
    return {
        calls,
        callTool: async (name, args) => {
            calls.push(name)
            return respond(name, args)
        },
        close: () => {},
    }
}

const stats = (actualStats: Record<string, number>): ToolResult => ({
    isError: false,
    text: JSON.stringify({ actualStats }),
})

const garchompStats = {
    hp: 183,
    atk: 200,
    def: 115,
    spa: 90,
    spd: 105,
    spe: 154,
}

describe("calculateAiRotomSide", () => {
    const pdc = calculatePdcSide(outrage)
    const outrageMove = getMoves("Outrage") as Move

    it("ダメージ計算と実数値の応答を pdc と同じ形にそろえること", async () => {
        const client = fakeClient((name, args) => {
            if (name === "calculate_damage_single")
                return {
                    isError: false,
                    text: JSON.stringify({
                        damage: outrageRolls,
                        koChance: "67.2% chance to 2HKO",
                    }),
                }
            return args.name === "ガブリアス"
                ? stats(garchompStats)
                : stats({ hp: 1, atk: 2, def: 3, spa: 4, spd: 5, spe: 6 })
        })
        expect(
            await calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).toStrictEqual({
            rolls: outrageRolls,
            knockOut: { kind: "chance", hits: 2, percent: 67.2 },
            knockOutIncludesResidual: false,
            attackerStats: "183-200-115-90-105-154",
            defenderStats: "1-2-3-4-5-6",
        })
    })

    it("確定数にターン終わりの効果の注記があれば、そのことを返すこと", async () => {
        const client = fakeClient((name) =>
            name === "calculate_damage_single"
                ? {
                      isError: false,
                      text: JSON.stringify({
                          damage: outrageRolls,
                          koChance:
                              "42.2% chance to 2HKO after Leftovers recovery",
                      }),
                  }
                : stats(garchompStats),
        )
        expect(
            await calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).toMatchObject({
            knockOut: { kind: "chance", hits: 2, percent: 42.2 },
            knockOutIncludesResidual: true,
        })
    })

    it("防御側がたべのこしを持てば、注記の無い確定数もターン終わりの効果を含むとして返すこと", async () => {
        const withLeftovers: Combination = {
            ...outrage,
            defender: { ...dragonite, itemId: "Leftovers" },
        }
        const client = fakeClient((name) =>
            name === "calculate_damage_single"
                ? {
                      isError: false,
                      text: JSON.stringify({
                          damage: outrageRolls,
                          koChance: "possible 5HKO",
                      }),
                  }
                : stats(garchompStats),
        )
        expect(
            await calculateAiRotomSide(
                client,
                withLeftovers,
                calculatePdcSide(withLeftovers),
                outrageMove,
            ),
        ).toMatchObject({
            knockOut: { kind: "possible", hits: 5 },
            knockOutIncludesResidual: true,
        })
    })

    it("ai-rotom が誤りを返したら例外にすること", async () => {
        const client = fakeClient(() => ({
            isError: true,
            text: '{"error":"予期しないエラー"}',
        }))
        await expect(
            calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).rejects.toThrow("ai-rotom calculate_damage_single")
    })

    it("知らない確定数の文面は例外にすること", async () => {
        const client = fakeClient(() => ({
            isError: false,
            text: JSON.stringify({ damage: outrageRolls, koChance: "unknown" }),
        }))
        await expect(
            calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).rejects.toThrow("Invalid koChance: unknown")
    })

    it("乱数の無い応答は例外にすること", async () => {
        const client = fakeClient(() => ({
            isError: false,
            text: JSON.stringify({ koChance: "guaranteed OHKO" }),
        }))
        await expect(
            calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).rejects.toThrow("ai-rotom calculate_damage_single")
    })

    const { spe: _, ...garchompStatsWithoutSpeed } = garchompStats

    it.each([
        ["文字列", { ...garchompStats, spe: String(garchompStats.spe) }],
        ["欠け", garchompStatsWithoutSpeed],
        ["null", { ...garchompStats, hp: null }],
    ])("実数値に数でない値（%s）がある応答は例外にすること", async (_, actualStats) => {
        const client = fakeClient((name) =>
            name === "calculate_stats"
                ? { isError: false, text: JSON.stringify({ actualStats }) }
                : {
                      isError: false,
                      text: JSON.stringify({
                          damage: outrageRolls,
                          koChance: "guaranteed OHKO",
                      }),
                  },
        )
        await expect(
            calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).rejects.toThrow("ai-rotom calculate_stats")
    })

    it("実数値の無い応答は例外にすること", async () => {
        const client = fakeClient((name) =>
            name === "calculate_stats"
                ? { isError: false, text: "{}" }
                : {
                      isError: false,
                      text: JSON.stringify({
                          damage: outrageRolls,
                          koChance: "guaranteed OHKO",
                      }),
                  },
        )
        await expect(
            calculateAiRotomSide(client, outrage, pdc, outrageMove),
        ).rejects.toThrow("ai-rotom calculate_stats")
    })
})

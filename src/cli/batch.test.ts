import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import type { Command } from "commander"
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
    onTestFinished,
    vi,
} from "vitest"
import {
    type BatchOptions,
    createBatchCommand,
    readStdinFrom,
    runBatch,
} from "@/cli/batch"
import { createCalcCommand, runCalc } from "@/cli/calc"
import type { CalcOptions } from "@/cli/damage-input"
import type { BatchResult } from "@/cli/format"
import {
    type CommandResult,
    EXIT_INPUT_ERROR,
    EXIT_USAGE_ERROR,
} from "@/cli/result"
import { getLearnset } from "@/index"

vi.mock("@/index", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/index")>()
    return { ...actual, getLearnset: vi.fn(actual.getLearnset) }
})

let dir = ""
let fileCount = 0

beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "pdc-batch-"))
})

afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
})

const rawFile = (text: string): string => {
    fileCount += 1
    const path = join(dir, `list-${fileCount}.json`)
    writeFileSync(path, text)
    return path
}
const listFile = (value: unknown): string => rawFile(JSON.stringify(value))
const batchOf = (
    attackers: unknown,
    defenders: unknown,
    options: Omit<BatchOptions, "attackers" | "defenders"> = {},
): CommandResult =>
    runBatch(
        {
            attackers: listFile(attackers),
            defenders: listFile(defenders),
            ...options,
        },
        "ja",
    )
const rowsOf = (result: CommandResult): BatchResult[] =>
    JSON.parse(result.stdout)
const keysOf = (rows: readonly BatchResult[]) =>
    rows.map((row) => [row.attacker.index, row.moveId, row.defender.index])
const calcOf = (moveId: string, options: CalcOptions) =>
    JSON.parse(runCalc(moveId, { ...options, json: true }, "ja").stdout)
const summaryAndKnockOut = (
    value: Pick<BatchResult, "summary" | "knockOut"> | undefined,
) => ({ summary: value?.summary, knockOut: value?.knockOut })
const longFlagsOf = (command: Command): string[] =>
    command.options.flatMap((option) =>
        option.long === undefined ? [] : [option.long],
    )

const espathra = {
    pokemonId: "Espathra",
    natureId: "Timid",
    sp: "32,0,28,0,0,6",
    abilityId: "Speed-Boost",
}
const hippowdon = {
    pokemonId: "Hippowdon",
    natureId: "Impish",
    sp: "32,0,2,0,32,0",
    abilityId: "Sand-Stream",
}
const metagross = {
    pokemonId: "Metagross",
    natureId: "Adamant",
    sp: "2,32,0,0,0,32",
    abilityId: "Clear-Body",
}
const pidgeot = {
    pokemonId: "Pidgeot",
    natureId: "Hardy",
    sp: "0,32,0,32,2,0",
    abilityId: "Keen-Eye",
}
const gengar = { pokemonId: "Gengar", abilityId: "Cursed-Body" }
const pikachu = { pokemonId: "Pikachu" }
const megaKangaskhan = {
    pokemonId: "Kangaskhan",
    natureId: "Jolly",
    sp: "2,32,0,0,0,32",
    abilityId: "Scrappy",
    itemId: "Kangaskhanite",
}
const lumina = { ...espathra, moves: ["Lumina-Crash"] }
const espathraOnHippowdon: CalcOptions = {
    attacker: "Espathra",
    attackerNature: "Timid",
    attackerSp: "32,0,28,0,0,6",
    attackerAbility: "Speed-Boost",
    defender: "Hippowdon",
    defenderNature: "Impish",
    defenderSp: "32,0,2,0,32,0",
    defenderAbility: "Sand-Stream",
}
const metagrossOnHippowdon: CalcOptions = {
    ...espathraOnHippowdon,
    attacker: "Metagross",
    attackerNature: "Adamant",
    attackerSp: "2,32,0,0,0,32",
    attackerAbility: "Clear-Body",
}

describe("runBatch", () => {
    it("マルチスケイルの相手には、最初の1発だけを半減したcalcと同じ範囲と確定数を出すこと", () => {
        const garchomp = {
            pokemonId: "Garchomp",
            natureId: "Adamant",
            sp: "2,32,0,0,0,32",
            abilityId: "Rough-Skin",
            moves: ["Rock-Slide"],
        }
        const dragonite = {
            pokemonId: "Dragonite",
            natureId: "Hardy",
            sp: "32,0,32,0,2,0",
            abilityId: "Multiscale",
        }
        const [row] = rowsOf(batchOf([garchomp], [dragonite], { json: true }))
        // 1 回目は 39〜46、2 回目からは 78〜92。HP 198 に 3 回の最大 230 は届き、最小 195 は届かず、4 回の最小 273 で必ず届く
        expect(row?.summary).toMatchObject({ minDamage: 39, maxDamage: 46 })
        expect(row?.knockOut).toMatchObject({
            guaranteedHits: 4,
            possibleHits: 3,
        })
        expect(summaryAndKnockOut(row)).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Rock-Slide", {
                    attacker: garchomp.pokemonId,
                    attackerNature: garchomp.natureId,
                    attackerSp: garchomp.sp,
                    attackerAbility: garchomp.abilityId,
                    defender: dragonite.pokemonId,
                    defenderNature: dragonite.natureId,
                    defenderSp: dragonite.sp,
                    defenderAbility: dragonite.abilityId,
                }),
            ),
        )
    })

    it.each<[string, Pick<CalcOptions, "consecutiveUses">, string]>([
        ["回数を省くと1回目から", {}, "確定 4 発 / 乱数 3 発 (99.1%)"],
        [
            "--consecutive-uses 2では2回目から",
            { consecutiveUses: "2" },
            "確定 3 発",
        ],
    ])("メトロノームを持つ攻撃側では、%s倍率を上げて数え、calcと同じ確定数を出すこと", (_name, options, expected) => {
        const garchomp = {
            pokemonId: "Garchomp",
            natureId: "Hardy",
            sp: "0,0,0,0,0,0",
            abilityId: "Rough-Skin",
            itemId: "Metronome",
            moves: ["Earthquake"],
        }
        const snorlax = {
            pokemonId: "Snorlax",
            natureId: "Hardy",
            sp: "h32,b32",
            abilityId: "Immunity",
        }
        const text = batchOf([garchomp], [snorlax], options).stdout
        expect(text).toMatch(new RegExp(`${RegExp.escape(expected)}$`))
        const [row] = rowsOf(
            batchOf([garchomp], [snorlax], { ...options, json: true }),
        )
        expect(summaryAndKnockOut(row)).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Earthquake", {
                    attacker: garchomp.pokemonId,
                    attackerNature: garchomp.natureId,
                    attackerSp: garchomp.sp,
                    attackerAbility: garchomp.abilityId,
                    attackerItem: garchomp.itemId,
                    defender: snorlax.pokemonId,
                    defenderNature: snorlax.natureId,
                    defenderAbility: snorlax.abilityId,
                    defenderSp: snorlax.sp,
                    ...options,
                }),
            ),
        )
    })

    it("技を省いた攻撃側は変化技を除いた習得技をダメージの最大値の大きい順に計算すること", () => {
        expect(
            rowsOf(batchOf([pidgeot], [gengar], { json: true })).map((row) => [
                row.moveId,
                row.summary.maxDamage,
            ]),
        ).toStrictEqual([
            ["Sky-Attack", 154],
            ["Brave-Bird", 133],
            ["Fly", 100],
            ["Hurricane", 96],
            ["Dual-Wingbeat", 92],
            ["Thief", 90],
            ["Aerial-Ace", 67],
            ["Air-Slash", 66],
            ["Heat-Wave", 55],
            ["Steel-Wing", 52],
            ["U-turn", 13],
            ["Facade", 0],
            ["Giga-Impact", 0],
            ["Hyper-Beam", 0],
            ["Quick-Attack", 0],
            ["Round", 0],
            ["Snore", 0],
            ["Uproar", 0],
        ])
    })

    it("全技の並びは防御側ごとに決めること", () => {
        const rows = rowsOf(
            batchOf([pidgeot], [gengar, hippowdon], { json: true }),
        )
        expect(rows.filter((row) => row.defender.index === 0)).toStrictEqual(
            rowsOf(batchOf([pidgeot], [gengar], { json: true })),
        )
        expect(
            rows
                .filter((row) => row.defender.index === 1)
                .map((row) => row.moveId),
        ).toStrictEqual([
            "Hyper-Beam",
            "Giga-Impact",
            "Sky-Attack",
            "Hurricane",
            "Brave-Bird",
            "Uproar",
            "Fly",
            "Air-Slash",
            "Dual-Wingbeat",
            "Heat-Wave",
            "Facade",
            "Round",
            "Aerial-Ace",
            "Steel-Wing",
            "U-turn",
            "Quick-Attack",
            "Thief",
            "Snore",
        ])
    })

    it("技を書いた攻撃側は書いた順のまま計算すること", () => {
        expect(
            rowsOf(
                batchOf(
                    [{ ...espathra, moves: ["Shadow-Ball", "Lumina-Crash"] }],
                    [hippowdon],
                    { json: true },
                ),
            ).map((row) => row.moveId),
        ).toStrictEqual(["Shadow-Ball", "Lumina-Crash"])
    })

    it("書いた変化技と習得技に無い技も計算すること", () => {
        const rows = rowsOf(
            batchOf(
                [{ ...pidgeot, moves: ["Roost", "Lumina-Crash"] }],
                [hippowdon],
                { json: true },
            ),
        )
        expect(rows.map((row) => row.moveId)).toStrictEqual([
            "Roost",
            "Lumina-Crash",
        ])
        expect(rows[0]?.knockOut).toStrictEqual({
            guaranteedHits: null,
            possibleHits: null,
            possibleHitsProbability: 0,
        })
    })

    it("相性で無効な技は効果なしと出すこと", () => {
        expect(
            batchOf([{ ...pidgeot, moves: ["Facade"] }], [gengar]).stdout,
        ).toBe(
            [
                "attackers[0] ピジョット → defenders[0] ゲンガー",
                "からげんき: 0 - 0 (0.0% - 0.0%) 効果なし",
            ].join("\n"),
        )
    })

    it("テイルアーマーの相手への先制技だけを効果なしと出すこと", () => {
        const basculegion = {
            pokemonId: "Basculegion",
            natureId: "Adamant",
            sp: "AS",
            abilityId: "Adaptability",
        }
        const farigiraf = {
            pokemonId: "Farigiraf",
            sp: "HB",
            abilityId: "Armor-Tail",
        }
        const [heading, aquaJet, waveCrash] = batchOf(
            [{ ...basculegion, moves: ["Aqua-Jet", "Wave-Crash"] }],
            [farigiraf],
        ).stdout.split("\n")

        expect(heading).toBe(
            "attackers[0] イダイトウ(オス) → defenders[0] リキキリン",
        )
        expect(aquaJet).toBe("アクアジェット: 0 - 0 (0.0% - 0.0%) 効果なし")
        expect(waveCrash).toContain("ウェーブタックル: 134 - 158 ")
    })

    it("jsonは組み合わせごとに技の最終的なタイプ相性を持つこと", () => {
        expect(
            rowsOf(
                batchOf(
                    [{ ...pidgeot, moves: ["Facade", "Brave-Bird", "Roost"] }],
                    [gengar],
                    { json: true },
                ),
            ).map((row) => [row.moveId, row.typeEffectiveness]),
        ).toStrictEqual([
            ["Facade", 0],
            ["Brave-Bird", 1],
            ["Roost", null],
        ])
    })

    it("とくせいを省いた要素は 1 つ目の特性で計算し、位置を付けた情報をJSONで出すこと", () => {
        const { abilityId: _, ...azumarill } = {
            pokemonId: "Azumarill",
            natureId: "Bold",
            sp: "32,0,32,0,2,0",
            abilityId: "Thick-Fat",
        }
        const charizard = {
            pokemonId: "Charizard",
            natureId: "Modest",
            sp: "0,0,0,32,2,32",
            abilityId: "Blaze",
            moves: ["Flamethrower"],
        }
        const result = batchOf([charizard], [azumarill], { json: true })

        expect(summaryAndKnockOut(rowsOf(result)[0])).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Flamethrower", {
                    attacker: "Charizard",
                    attackerNature: "Modest",
                    attackerSp: "0,0,0,32,2,32",
                    attackerAbility: "Blaze",
                    defender: "Azumarill",
                    defenderNature: "Bold",
                    defenderSp: "32,0,32,0,2,0",
                    defenderAbility: "Thick-Fat",
                }),
            ),
        )
        expect(JSON.parse(result.stderr)).toStrictEqual({
            info: {
                message:
                    "defenders[0] のマリルリは特性が指定されていないので、1 つ目の特性のあついしぼうで計算した（持てる特性: あついしぼう、ちからもち、そうしょく）。",
            },
        })
    })

    it("とくせいを省いた要素ごとに位置を付けた情報を1回だけ出すこと", () => {
        expect(
            batchOf(
                [lumina, { pokemonId: "Pikachu", moves: ["Thunderbolt"] }],
                [hippowdon, pikachu],
            ).stderr,
        ).toBe(
            [
                "情報: attackers[1] のピカチュウは特性が指定されていないので、1 つ目の特性のせいでんきで計算した（持てる特性: せいでんき、ひらいしん）。",
                "情報: defenders[1] のピカチュウは特性が指定されていないので、1 つ目の特性のせいでんきで計算した（持てる特性: せいでんき、ひらいしん）。",
            ].join("\n"),
        )
    })

    describe("バトルスイッチのギルガルド", () => {
        const modestAegislash = (pokemonId: string) => ({
            pokemonId,
            natureId: "Modest",
            sp: "HC",
        })
        const shield = modestAegislash("Aegislash-Shield-Forme")
        const blade = modestAegislash("Blade-Aegislash")
        const attackFormInfo =
            "情報: attackers[0] のギルガルド(シールドフォルム)は、バトルスイッチでギルガルド(ブレードフォルム)に変わって攻撃するものとして計算した。"

        it("技を省いたシールドフォルムは、ブレードフォルムと技の並びもダメージも確定数も同じになること", () => {
            const rows = rowsOf(
                batchOf([shield, blade], [hippowdon], { json: true }),
            )
            const outcomesOf = (index: number) =>
                rows
                    .filter(({ attacker }) => attacker.index === index)
                    .map(({ attacker: _, ...outcome }) => outcome)
            expect(outcomesOf(0)).not.toHaveLength(0)
            expect(outcomesOf(0)).toStrictEqual(outcomesOf(1))
        })

        it("技と防御側がいくつあっても、姿が変わった情報を攻撃側の要素ごとに1行だけ出すこと", () => {
            expect(
                batchOf([shield, blade], [hippowdon, metagross]).stderr,
            ).toBe(attackFormInfo)
        })

        it("変化技と攻撃技を並べた要素には、姿が変わった情報を出すこと", () => {
            expect(
                batchOf(
                    [{ ...shield, moves: ["Kings-Shield", "Shadow-Ball"] }],
                    [hippowdon],
                ).stderr,
            ).toBe(attackFormInfo)
        })

        it("変化技だけの要素と防御側のシールドフォルムには、姿が変わった情報を出さないこと", () => {
            expect(
                batchOf([{ ...shield, moves: ["Kings-Shield"] }], [shield])
                    .stderr,
            ).toBe("")
        })
    })

    it("要素に持てない特性を書くと位置を付けた警告を出し、すべての組み合わせを計算すること", () => {
        const result = batchOf(
            [lumina],
            [{ ...hippowdon, abilityId: "Intimidate" }, gengar],
            { json: true },
        )

        expect(keysOf(rowsOf(result))).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [0, "Lumina-Crash", 1],
        ])
        expect(JSON.parse(result.stderr)).toStrictEqual({
            warning: {
                message: "defenders[0] のカバルドンはいかくを特性に持てない。",
            },
        })
        expect(result.exitCode).toBe(0)
    })

    it("要素のとくせいに none を書くと特性なしで計算して警告を出さないこと", () => {
        const result = batchOf(
            [lumina],
            [
                { ...hippowdon, abilityId: "none" },
                { ...pikachu, abilityId: "None" },
            ],
            { json: true },
        )

        expect(
            rowsOf(result).map((row) => row.summary.maxDamage),
        ).toStrictEqual([
            calcOf("Lumina-Crash", {
                ...espathraOnHippowdon,
                defenderAbility: "none",
            }).summary.maxDamage,
            calcOf("Lumina-Crash", {
                ...espathraOnHippowdon,
                defender: "Pikachu",
                defenderNature: "Hardy",
                defenderSp: "0,0,0,0,0,0",
                defenderAbility: "none",
            }).summary.maxDamage,
        ])
        expect(result.stderr).toBe("")
    })

    it("書いた技のうち攻撃側が覚えない技ごとに位置を付けた警告を出すこと", () => {
        expect(
            batchOf(
                [{ ...pidgeot, moves: ["Roost", "Lumina-Crash"] }],
                [hippowdon, gengar],
            ).stderr,
        ).toBe("警告: attackers[0] のピジョットは ルミナコリジョンを覚えない。")
    })

    it("どのポケモンも使えるわるあがきは書いても覚えない技の警告を出さないこと", () => {
        expect(
            batchOf(
                [{ ...pidgeot, moves: ["Struggle", "Lumina-Crash"] }],
                [hippowdon],
            ).stderr,
        ).toBe("警告: attackers[0] のピジョットは ルミナコリジョンを覚えない。")
    })

    it("技を省いた攻撃側の全技にわるあがきを含めないこと", () => {
        expect(
            rowsOf(batchOf([pidgeot], [gengar], { json: true })).map(
                (row) => row.moveId,
            ),
        ).not.toContain("Struggle")
    })

    it("防御側の要素に書いた技は使わないので覚えなくても警告しないこと", () => {
        expect(
            batchOf([lumina], [{ ...hippowdon, moves: ["Lumina-Crash"] }])
                .stderr,
        ).toBe("")
    })

    it("表記揺れで同じ技を2つ書くと重複になること", () => {
        expect(
            batchOf(
                [{ ...espathra, moves: ["Lumina-Crash", "lumina crash"] }],
                [hippowdon],
            ).stderr,
        ).toBe(
            "attackers[0].moves の値が正しくない: ルミナコリジョン が重なっている",
        )
    })

    it("能力ポイントは6個の数の配列でも文字列と同じに受け取ること", () => {
        expect(
            batchOf([{ ...lumina, sp: [32, 0, 28, 0, 0, 6] }], [hippowdon]),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it("能力ポイントは能力ごとのオブジェクトでも受け取り省いた能力を0にすること", () => {
        expect(
            batchOf([{ ...lumina, sp: { h: 32, b: 28, s: 6 } }], [hippowdon]),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it.each([
        "h32,b28,s6",
        "H32 B28 S6",
    ])("能力ポイントの文字列は部分指定の%sでも受け取ること", (sp) => {
        expect(batchOf([{ ...lumina, sp }], [hippowdon])).toStrictEqual(
            batchOf([lumina], [hippowdon]),
        )
    })

    it("能力ポイントの文字列はプリセットでも受け取ること", () => {
        expect(batchOf([lumina], [{ ...hippowdon, sp: "HD" }])).toStrictEqual(
            batchOf([lumina], [hippowdon]),
        )
    })

    it("能力ポイントの文字列は残りの振り先を添えたプリセットでも受け取ること", () => {
        expect(
            batchOf([lumina], [{ ...hippowdon, sp: "HB+S2" }]),
        ).toStrictEqual(
            batchOf([lumina], [{ ...hippowdon, sp: [32, 0, 32, 0, 0, 2] }]),
        )
    })

    it("ファイルに-を渡すと標準入力から読むこと", () => {
        expect(
            runBatch(
                { attackers: "-", defenders: listFile([hippowdon]) },
                "ja",
                () => JSON.stringify([lumina]),
            ),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it("防御側だけに-を渡すと防御側を標準入力から読むこと", () => {
        expect(
            runBatch(
                { attackers: listFile([lumina]), defenders: "-" },
                "ja",
                () => JSON.stringify([hippowdon]),
            ),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it("両方に-を渡すと標準入力を1回だけ読んで両方に使うこと", () => {
        const readStdin = vi.fn(() => JSON.stringify([lumina]))

        expect(
            runBatch({ attackers: "-", defenders: "-" }, "ja", readStdin),
        ).toStrictEqual(batchOf([lumina], [lumina]))
        expect(readStdin).toHaveBeenCalledTimes(1)
    })

    it("標準入力の壊れたJSONは位置つきの入力の誤りになること", () => {
        expect(
            runBatch(
                { attackers: "-", defenders: listFile([hippowdon]) },
                "ja",
                () => "[",
            ).stderr,
        ).toMatch(/^attackers の値が正しくない: 標準入力: /)
    })

    it("遅れて届く標準入力を最後まで読んでから計算すること", async () => {
        const stdin = new PassThrough()
        const reading = readStdinFrom(stdin)
        stdin.write("[")
        await new Promise(setImmediate)
        stdin.end(`${JSON.stringify(lumina)}]`)

        expect(
            runBatch(
                { attackers: "-", defenders: listFile([hippowdon]) },
                "ja",
                await reading,
            ),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it("読めなかった標準入力は位置つきの入力の誤りになること", async () => {
        const stdin = new PassThrough()
        const reading = readStdinFrom(stdin)
        stdin.destroy(new Error("broken pipe"))

        expect(
            runBatch(
                { attackers: "-", defenders: listFile([hippowdon]) },
                "ja",
                await reading,
            ).stderr,
        ).toBe("attackers の値が正しくない: 標準入力: broken pipe")
    })

    it("技を省いた攻撃側と書いた攻撃側を混ぜられること", () => {
        expect(
            keysOf(
                rowsOf(batchOf([lumina, pidgeot], [gengar], { json: true })),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [1, "Sky-Attack", 0],
            [1, "Brave-Bird", 0],
            [1, "Fly", 0],
            [1, "Hurricane", 0],
            [1, "Dual-Wingbeat", 0],
            [1, "Thief", 0],
            [1, "Aerial-Ace", 0],
            [1, "Air-Slash", 0],
            [1, "Heat-Wave", 0],
            [1, "Steel-Wing", 0],
            [1, "U-turn", 0],
            [1, "Facade", 0],
            [1, "Giga-Impact", 0],
            [1, "Hyper-Beam", 0],
            [1, "Quick-Attack", 0],
            [1, "Round", 0],
            [1, "Snore", 0],
            [1, "Uproar", 0],
        ])
    })

    it("1対Nは防御側の並びの順に計算すること", () => {
        expect(
            keysOf(
                rowsOf(
                    batchOf([lumina], [hippowdon, gengar, pikachu], {
                        json: true,
                    }),
                ),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [0, "Lumina-Crash", 1],
            [0, "Lumina-Crash", 2],
        ])
    })

    it("N対1は攻撃側の並びの順に計算すること", () => {
        expect(
            keysOf(
                rowsOf(
                    batchOf(
                        [
                            lumina,
                            {
                                ...metagross,
                                moves: ["Zen-Headbutt", "Bullet-Punch"],
                            },
                        ],
                        [hippowdon],
                        { json: true },
                    ),
                ),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [1, "Zen-Headbutt", 0],
            [1, "Bullet-Punch", 0],
        ])
    })

    it("総当たりは攻撃側と防御側の組ごとに技を並べること", () => {
        expect(
            keysOf(
                rowsOf(
                    batchOf(
                        [
                            {
                                ...espathra,
                                moves: ["Lumina-Crash", "Shadow-Ball"],
                            },
                            { ...metagross, moves: ["Zen-Headbutt"] },
                        ],
                        [hippowdon, gengar],
                        { json: true },
                    ),
                ),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [0, "Shadow-Ball", 0],
            [0, "Lumina-Crash", 1],
            [0, "Shadow-Ball", 1],
            [1, "Zen-Headbutt", 0],
            [1, "Zen-Headbutt", 1],
        ])
    })

    it("同じ要素が並びに2つあればどちらも計算すること", () => {
        expect(
            keysOf(
                rowsOf(batchOf([lumina, lumina], [hippowdon], { json: true })),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [1, "Lumina-Crash", 0],
        ])
    })

    it("同じファイルを攻撃側と防御側に渡せること", () => {
        const partyFile = listFile([
            lumina,
            { ...metagross, moves: ["Zen-Headbutt"] },
        ])
        expect(
            keysOf(
                rowsOf(
                    runBatch(
                        {
                            attackers: partyFile,
                            defenders: partyFile,
                            json: true,
                        },
                        "ja",
                    ),
                ),
            ),
        ).toStrictEqual([
            [0, "Lumina-Crash", 0],
            [0, "Lumina-Crash", 1],
            [1, "Zen-Headbutt", 0],
            [1, "Zen-Headbutt", 1],
        ])
    })

    it("組み合わせの値はcalcの同じ入力の値と一致すること", () => {
        expect(
            summaryAndKnockOut(
                rowsOf(
                    batchOf(
                        [{ ...metagross, moves: ["Zen-Headbutt"] }],
                        [hippowdon],
                        { json: true },
                    ),
                )[0],
            ),
        ).toStrictEqual(
            summaryAndKnockOut(calcOf("Zen-Headbutt", metagrossOnHippowdon)),
        )
    })

    it("共有のオプションをすべての組み合わせに使うこと", () => {
        const shared = {
            attackerRanks: "0,0,1,0,0",
            defenderCurrentHp: "100",
            lightScreen: true,
            weather: "Sandstorm",
            residualDamage: true,
        }
        expect(
            rowsOf(
                batchOf([lumina], [hippowdon, gengar], {
                    json: true,
                    ...shared,
                }),
            ).map(summaryAndKnockOut),
        ).toStrictEqual(
            [
                calcOf("Lumina-Crash", { ...espathraOnHippowdon, ...shared }),
                calcOf("Lumina-Crash", {
                    ...espathraOnHippowdon,
                    defender: "Gengar",
                    defenderNature: "Hardy",
                    defenderSp: "0,0,0,0,0,0",
                    defenderAbility: "Cursed-Body",
                    ...shared,
                }),
            ].map(summaryAndKnockOut),
        )
    })

    it("攻撃側の味方のきんちょうかんを指定すると、半減きのみが発動しないcalcと同じ範囲と確定数を出すこと", () => {
        const weavile = {
            pokemonId: "Weavile",
            natureId: "Adamant",
            sp: "0,32,0,0,0,0",
            abilityId: "Pressure",
            moves: ["Knock-Off", "Night-Slash"],
        }
        const colburMetagross = {
            pokemonId: "Metagross",
            natureId: "Hardy",
            sp: "0,0,0,0,0,0",
            abilityId: "Clear-Body",
            itemId: "Colbur-Berry",
        }
        const shared = { battleFormat: "doubles", unnerveAlly: true }
        const rangesWithUnnerveAlly = [
            ["Knock-Off", 138, 164],
            ["Night-Slash", 102, 120],
        ]
        const rows = rowsOf(
            batchOf([weavile], [colburMetagross], { json: true, ...shared }),
        )

        expect(
            rows.map(({ moveId, summary }) => [
                moveId,
                summary.minDamage,
                summary.maxDamage,
            ]),
        ).toStrictEqual(rangesWithUnnerveAlly)
        expect(rows.map(summaryAndKnockOut)).toStrictEqual(
            weavile.moves.map((moveId) =>
                summaryAndKnockOut(
                    calcOf(moveId, {
                        attacker: weavile.pokemonId,
                        attackerNature: weavile.natureId,
                        attackerSp: weavile.sp,
                        attackerAbility: weavile.abilityId,
                        defender: colburMetagross.pokemonId,
                        defenderNature: colburMetagross.natureId,
                        defenderSp: colburMetagross.sp,
                        defenderAbility: colburMetagross.abilityId,
                        defenderItem: colburMetagross.itemId,
                        ...shared,
                    }),
                ),
            ),
        )
    })

    it("場のほかのポケモンのフェアリーオーラを指定すると、フェアリー技だけを強めたcalcと同じ範囲と確定数を出すこと", () => {
        const gardevoir = {
            pokemonId: "Gardevoir",
            natureId: "Modest",
            sp: "0,0,0,32,0,0",
            abilityId: "Synchronize",
            moves: ["Moonblast", "Dazzling-Gleam", "Psychic"],
        }
        const megaGardevoir = {
            ...gardevoir,
            pokemonId: "Mega-Gardevoir",
            abilityId: "Pixilate",
            moves: ["Hyper-Voice"],
        }
        const garchomp = {
            pokemonId: "Garchomp",
            natureId: "Hardy",
            sp: "0,0,0,0,0,0",
            abilityId: "Rough-Skin",
        }
        const shared = { battleFormat: "doubles", fairyAuraOnField: true }
        const rangesWithFairyAura = [
            ["Moonblast", 264, 312],
            ["Dazzling-Gleam", 168, 198],
            ["Psychic", 94, 112],
            ["Hyper-Voice", 276, 326],
        ]
        const rows = rowsOf(
            batchOf([gardevoir, megaGardevoir], [garchomp], {
                json: true,
                ...shared,
            }),
        )

        expect(
            rows.map(({ moveId, summary }) => [
                moveId,
                summary.minDamage,
                summary.maxDamage,
            ]),
        ).toStrictEqual(rangesWithFairyAura)
        expect(rows.map(summaryAndKnockOut)).toStrictEqual(
            [gardevoir, megaGardevoir].flatMap((attacker) =>
                attacker.moves.map((moveId) =>
                    summaryAndKnockOut(
                        calcOf(moveId, {
                            attacker: attacker.pokemonId,
                            attackerNature: attacker.natureId,
                            attackerSp: attacker.sp,
                            attackerAbility: attacker.abilityId,
                            defender: garchomp.pokemonId,
                            defenderNature: garchomp.natureId,
                            defenderSp: garchomp.sp,
                            defenderAbility: garchomp.abilityId,
                            ...shared,
                        }),
                    ),
                ),
            ),
        )
    })

    it("あめのうるおいボディの確定数はcalcと同じくもうどくのダメージを含めないこと", () => {
        const shared = {
            defenderStatus: "badly-poisoned",
            weather: "Rain",
            residualDamage: true,
        }
        const row = summaryAndKnockOut(
            rowsOf(
                batchOf(
                    [
                        {
                            pokemonId: "Garchomp",
                            abilityId: "Rough-Skin",
                            moves: ["Earthquake"],
                        },
                    ],
                    [
                        {
                            pokemonId: "Vaporeon",
                            sp: "32,0,32,0,0,0",
                            abilityId: "Hydration",
                        },
                    ],
                    { json: true, ...shared },
                ),
            )[0],
        )
        expect(row.knockOut).toMatchObject({
            guaranteedHits: 4,
            possibleHits: 3,
        })
        expect(row).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Earthquake", {
                    attacker: "Garchomp",
                    attackerNature: "Hardy",
                    attackerSp: "0,0,0,0,0,0",
                    attackerAbility: "Rough-Skin",
                    defender: "Vaporeon",
                    defenderNature: "Hardy",
                    defenderSp: "32,0,32,0,0,0",
                    defenderAbility: "Hydration",
                    ...shared,
                }),
            ),
        )
    })

    it("防御側の要素の技は計算に使わないこと", () => {
        expect(
            batchOf([lumina], [{ ...hippowdon, moves: ["Earthquake"] }]),
        ).toStrictEqual(batchOf([lumina], [hippowdon]))
    })

    it.each([
        [["Unknown"], "defenders[0]: 技が見つからない: Unknown"],
        [
            ["Earthquake", "Earthquake"],
            "defenders[0].moves の値が正しくない: じしん が重なっている",
        ],
        [[], "defenders[0].moves の値が正しくない: 空"],
    ] as const)("防御側の要素のmovesも攻撃側と同じ規則で検証すること", (moves, message) => {
        expect(batchOf([lumina], [{ ...hippowdon, moves }]).stderr).toBe(
            message,
        )
    })

    it("メガストーンを持つ要素はメガシンカ後で計算すること", () => {
        const row = rowsOf(
            batchOf(
                [{ ...megaKangaskhan, moves: ["Body-Slam"] }],
                [hippowdon],
                { json: true },
            ),
        )[0]
        expect(row?.attacker).toStrictEqual({
            index: 0,
            pokemonId: "Mega-Kangaskhan",
        })
        expect(summaryAndKnockOut(row)).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Body-Slam", {
                    ...metagrossOnHippowdon,
                    attacker: "Kangaskhan",
                    attackerNature: "Jolly",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "Scrappy",
                    attackerItem: "Kangaskhanite",
                }),
            ),
        )
    })

    it("発数を受け付ける技の組み合わせには--hitsが反映されること", () => {
        expect(
            summaryAndKnockOut(
                rowsOf(
                    batchOf(
                        [{ ...metagross, moves: ["Bullet-Seed"] }],
                        [hippowdon],
                        { json: true, hits: "5" },
                    ),
                )[0],
            ),
        ).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Bullet-Seed", { ...metagrossOnHippowdon, hits: "5" }),
            ),
        )
    })

    // 1 発は 96〜114 で、ガブリアスの HP は 183
    const ONE_HIT_SUMMARY = { minDamage: 96, maxDamage: 114, guaranteedHits: 2 }
    const TWO_HIT_SUMMARY = {
        minDamage: 192,
        maxDamage: 228,
        guaranteedHits: 1,
    }

    it.each([
        ["--hitsを省くと1発", {}, ONE_HIT_SUMMARY],
        ["--hits 2なら2発", { hits: "2" }, TWO_HIT_SUMMARY],
    ])("ダブルのドラゴンアローは%sで、calcと同じ範囲と確定数を出すこと", (_, hits, {
        guaranteedHits,
        ...range
    }) => {
        const dragapult = {
            pokemonId: "Dragapult",
            natureId: "Adamant",
            sp: "2,32,0,0,0,32",
            abilityId: "Clear-Body",
            moves: ["Dragon-Darts"],
        }
        const garchomp = { pokemonId: "Garchomp", abilityId: "Rough-Skin" }
        const options = { battleFormat: "doubles", ...hits }
        const [row] = rowsOf(
            batchOf([dragapult], [garchomp], { json: true, ...options }),
        )
        expect(row?.summary).toMatchObject(range)
        expect(row?.knockOut).toMatchObject({ guaranteedHits })
        expect(summaryAndKnockOut(row)).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Dragon-Darts", {
                    attacker: dragapult.pokemonId,
                    attackerNature: dragapult.natureId,
                    attackerSp: dragapult.sp,
                    attackerAbility: dragapult.abilityId,
                    defender: garchomp.pokemonId,
                    defenderNature: "Hardy",
                    defenderSp: "0,0,0,0,0,0",
                    defenderAbility: garchomp.abilityId,
                    ...options,
                }),
            ),
        )
    })

    describe("トリプルアクセルの当たる回数", () => {
        const weavile = {
            pokemonId: "Weavile",
            natureId: "Adamant",
            sp: "a32",
            abilityId: "Pressure",
        }
        const tripleAxelWeavile = { ...weavile, moves: ["Triple-Axel"] }
        const sylveon = { pokemonId: "Sylveon", abilityId: "Cute-Charm" }
        const defaultHitsInfoOf = (position: string) =>
            `情報: ${position} のマニューラのトリプルアクセルは当たる回数が指定されていないので、3 発とも当たる前提で計算した。`

        it("回数を省くと、防御側がいくつあっても、使う攻撃側の要素ごとに情報を1行だけ出すこと", () => {
            expect(
                batchOf(
                    [tripleAxelWeavile, lumina, tripleAxelWeavile],
                    [sylveon, hippowdon],
                ).stderr,
            ).toBe(
                ["attackers[0]", "attackers[2]"]
                    .map(defaultHitsInfoOf)
                    .join("\n"),
            )
        })

        it("技を省いた要素でも、習得技にトリプルアクセルがあれば情報を出すこと", () => {
            expect(batchOf([weavile], [sylveon]).stderr).toBe(
                defaultHitsInfoOf("attackers[0]"),
            )
        })

        it("--hits 2ではcalcと同じ値になり、情報を出さないこと", () => {
            const result = batchOf([tripleAxelWeavile], [sylveon], {
                json: true,
                hits: "2",
            })
            const [row] = rowsOf(result)
            expect(row?.summary).toMatchObject({ minDamage: 76, maxDamage: 92 })
            expect(summaryAndKnockOut(row)).toStrictEqual(
                summaryAndKnockOut(
                    calcOf("Triple-Axel", {
                        attacker: weavile.pokemonId,
                        attackerNature: weavile.natureId,
                        attackerSp: weavile.sp,
                        attackerAbility: weavile.abilityId,
                        defender: sylveon.pokemonId,
                        defenderNature: "Hardy",
                        defenderSp: "0,0,0,0,0,0",
                        defenderAbility: sylveon.abilityId,
                        hits: "2",
                    }),
                ),
            )
            expect(result.stderr).toBe("")
        })
    })

    describe("確率で威力が2倍になるきまぐレーザー", () => {
        const hydrapple = {
            pokemonId: "Hydrapple",
            natureId: "Modest",
            sp: "HC",
            abilityId: "Regenerator",
        }
        const fickleBeamHydrapple = { ...hydrapple, moves: ["Fickle-Beam"] }
        const garchomp = {
            pokemonId: "Garchomp",
            sp: "AS",
            abilityId: "Rough-Skin",
        }
        const notDoubledInfoOf = (position: string) =>
            `情報: ${position} のカミツオロチのきまぐレーザーは威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。`

        it("--power-doubledを渡すとcalcと同じ値になり、2回目以降も2倍になる前提の情報を出すこと", () => {
            const result = batchOf([fickleBeamHydrapple], [garchomp], {
                json: true,
                powerDoubled: true,
            })
            const [row] = rowsOf(result)
            expect(row?.summary).toMatchObject({
                minDamage: 324,
                maxDamage: 384,
            })
            expect(summaryAndKnockOut(row)).toStrictEqual(
                summaryAndKnockOut(
                    calcOf("Fickle-Beam", {
                        attacker: hydrapple.pokemonId,
                        attackerNature: hydrapple.natureId,
                        attackerSp: hydrapple.sp,
                        attackerAbility: hydrapple.abilityId,
                        defender: garchomp.pokemonId,
                        defenderNature: "Hardy",
                        defenderSp: garchomp.sp,
                        defenderAbility: garchomp.abilityId,
                        powerDoubled: true,
                    }),
                ),
            )
            expect(JSON.parse(result.stderr)).toStrictEqual({
                info: {
                    message:
                        "attackers[0] のカミツオロチのきまぐレーザーは、2 回目以降の使用も威力が 2 倍になる前提で計算した。",
                },
            })
        })

        it("指定を省くと、防御側がいくつあっても、使う攻撃側の要素ごとに情報を1行だけ出すこと", () => {
            expect(
                batchOf(
                    [fickleBeamHydrapple, lumina, fickleBeamHydrapple],
                    [garchomp, hippowdon],
                ).stderr,
            ).toBe(
                ["attackers[0]", "attackers[2]"]
                    .map(notDoubledInfoOf)
                    .join("\n"),
            )
        })

        it("技を省いた要素でも、習得技にきまぐレーザーがあれば情報を出すこと", () => {
            expect(batchOf([hydrapple], [garchomp]).stderr).toBe(
                notDoubledInfoOf("attackers[0]"),
            )
        })

        it("2倍にならない技が混ざる要素に--power-doubledを渡すと、場所を付けた入力の誤りと終了コード2になること", () => {
            expect(
                batchOf(
                    [{ ...hydrapple, moves: ["Fickle-Beam", "Dragon-Pulse"] }],
                    [garchomp],
                    { powerDoubled: true },
                ),
            ).toStrictEqual({
                stdout: "",
                stderr: "attackers[0] りゅうのはどう → defenders[0]: isPowerDoubled の値が正しくない: 確率で威力が 2 倍になる技ではない",
                exitCode: EXIT_INPUT_ERROR,
            })
        })
    })

    it("攻撃側を含む参加者は組み合わせに反映されること", () => {
        expect(
            summaryAndKnockOut(
                rowsOf(
                    batchOf([lumina], [hippowdon], {
                        json: true,
                        party: "Espathra,Metagross",
                    }),
                )[0],
            ),
        ).toStrictEqual(
            summaryAndKnockOut(
                calcOf("Lumina-Crash", {
                    ...espathraOnHippowdon,
                    party: "Espathra,Metagross",
                }),
            ),
        )
    })

    it("要素のとくせいともちものを組み合わせの計算に使うこと", () => {
        expect(
            rowsOf(
                batchOf(
                    [
                        {
                            ...metagross,
                            abilityId: "Adaptability",
                            moves: ["Zen-Headbutt", "Earthquake"],
                        },
                    ],
                    [
                        { ...hippowdon, abilityId: "Levitate" },
                        { ...hippowdon, itemId: "Air-Balloon" },
                    ],
                    { json: true },
                ),
            ).map(summaryAndKnockOut),
        ).toStrictEqual(
            [
                calcOf("Zen-Headbutt", {
                    ...metagrossOnHippowdon,
                    attackerAbility: "Adaptability",
                    defenderAbility: "Levitate",
                }),
                calcOf("Earthquake", {
                    ...metagrossOnHippowdon,
                    attackerAbility: "Adaptability",
                    defenderAbility: "Levitate",
                }),
                calcOf("Zen-Headbutt", {
                    ...metagrossOnHippowdon,
                    attackerAbility: "Adaptability",
                    defenderItem: "Air-Balloon",
                }),
                calcOf("Earthquake", {
                    ...metagrossOnHippowdon,
                    attackerAbility: "Adaptability",
                    defenderItem: "Air-Balloon",
                }),
            ].map(summaryAndKnockOut),
        )
    })

    it("テキストは攻撃側と防御側の組ごとに見出しを付け技ごとに1行を出すこと", () => {
        expect(
            batchOf(
                [{ ...espathra, moves: ["Lumina-Crash", "Shadow-Ball"] }],
                [hippowdon, gengar],
            ),
        ).toStrictEqual({
            stdout: [
                "attackers[0] クエスパトラ → defenders[0] カバルドン",
                "ルミナコリジョン: 45 - 54 (20.9% - 25.1%) 確定 5 発 / 乱数 4 発 (0.1% 未満)",
                "シャドーボール: 30 - 36 (14.0% - 16.7%) 確定 8 発 / 乱数 6 発 (0.1% 未満)",
                "",
                "attackers[0] クエスパトラ → defenders[1] ゲンガー",
                "ルミナコリジョン: 116 - 138 (85.9% - 102.2%) 確定 2 発 / 乱数 1 発 (6.3%)",
                "シャドーボール: 78 - 92 (57.8% - 68.1%) 確定 2 発",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("英語では見出しのポケモンと技の行を英語名で出すこと", () => {
        expect(
            runBatch(
                {
                    attackers: listFile([
                        { ...espathra, moves: ["Lumina-Crash", "Shadow-Ball"] },
                    ]),
                    defenders: listFile([gengar]),
                },
                "en",
            ).stdout,
        ).toBe(
            [
                "attackers[0] Espathra → defenders[0] Gengar",
                "Lumina Crash: 116 - 138 (85.9% - 102.2%) guaranteed 2HKO / 6.3% chance to OHKO",
                "Shadow Ball: 78 - 92 (57.8% - 68.1%) guaranteed 2HKO",
            ].join("\n"),
        )
    })

    it("日本語名で書いたファイルでも見出しを表示の言語の名前にすること", () => {
        const attackers = listFile([
            {
                pokemonId: "リザードン",
                itemId: "リザードナイトY",
                moves: ["じしん"],
            },
        ])
        const defenders = listFile([{ pokemonId: "カバルドン" }])

        expect(
            runBatch({ attackers, defenders }, "ja").stdout.split("\n")[0],
        ).toBe("attackers[0] メガリザードンY → defenders[0] カバルドン")
        expect(
            runBatch({ attackers, defenders }, "en").stdout.split("\n")[0],
        ).toBe("attackers[0] Mega Charizard Y → defenders[0] Hippowdon")
    })

    it("英語では情報と警告を位置と英語名で出すこと", () => {
        expect(
            runBatch(
                {
                    attackers: listFile([
                        { ...pidgeot, moves: ["Roost", "Lumina-Crash"] },
                    ]),
                    defenders: listFile([hippowdon, pikachu]),
                },
                "en",
            ).stderr,
        ).toBe(
            [
                "Info: defenders[1] (Pikachu) has no ability given; calculated with Static, the first of Static, Lightning Rod.",
                "Warning: attackers[0] (Pidgeot) does not learn Lumina Crash.",
            ].join("\n"),
        )
    })

    it.each([
        [
            [{ ...espathra, moves: ["Lumina-Crash", "lumina crash"] }],
            {},
            "Invalid attackers[0].moves: duplicate Lumina Crash",
        ],
        [
            [lumina],
            { weather: "Unknown" },
            "attackers[0] Lumina Crash → defenders[0]: Unknown weather: Unknown",
        ],
        [
            [{ pokemonId: "\u001b[2J" }],
            {},
            "attackers[0]: Unknown pokemon: \\u001b[2J",
        ],
        [
            [{ ...espathra, "\u001b[2J": "Adamant" }],
            {},
            "Invalid attackers[0].\\u001b[2J: unknown key",
        ],
        [
            [{ natureId: "Timid" }],
            {},
            "Invalid attackers[0].pokemonId: missing",
        ],
    ] as const)("英語では誤り%jを位置と英語の名前で出し制御文字をエスケープすること", (attackers, options, message) => {
        expect(
            runBatch(
                {
                    ...options,
                    attackers: listFile(attackers),
                    defenders: listFile([hippowdon]),
                },
                "en",
            ),
        ).toStrictEqual({ stdout: "", stderr: message, exitCode: 2 })
    })

    it("jsonの標準出力は言語に関わらず同じであること", () => {
        const options = {
            attackers: listFile([
                { ...espathra, moves: ["Lumina-Crash", "Shadow-Ball"] },
                megaKangaskhan,
            ]),
            defenders: listFile([hippowdon, gengar]),
            json: true,
        }

        expect(runBatch(options, "en").stdout).toBe(
            runBatch(options, "ja").stdout,
        )
    })

    it("jsonは組み合わせごとに攻撃側と防御側の位置とポケモンを持つこと", () => {
        const row = rowsOf(batchOf([lumina], [hippowdon], { json: true }))[0]
        expect(Object.keys(row ?? {})).toStrictEqual([
            "attacker",
            "defender",
            "moveId",
            "typeEffectiveness",
            "summary",
            "knockOut",
        ])
        expect(row?.attacker).toStrictEqual({ index: 0, pokemonId: "Espathra" })
        expect(row?.defender).toStrictEqual({
            index: 0,
            pokemonId: "Hippowdon",
        })
        expect(row?.moveId).toBe("Lumina-Crash")
    })

    it("jsonのエラーは標準エラーにJSONを出すこと", () => {
        expect(batchOf([], [hippowdon], { json: true })).toStrictEqual({
            stdout: "",
            stderr: '{"error":{"code":2,"message":"attackers の値が正しくない: 空"}}',
            exitCode: 2,
        })
    })

    it.each([
        "attackers",
        "defenders",
    ] as const)("%sのファイルが無ければ標準エラーと終了コード2になること", (side) => {
        const missing = join(dir, "missing.json")
        const result = runBatch(
            {
                attackers: side === "attackers" ? missing : listFile([lumina]),
                defenders:
                    side === "defenders" ? missing : listFile([hippowdon]),
            },
            "ja",
        )
        expect(result.stdout).toBe("")
        expect(result.exitCode).toBe(2)
        expect(
            result.stderr.startsWith(`${side} の値が正しくない: ENOENT`),
        ).toBe(true)
    })

    it.each([
        "attackers",
        "defenders",
    ] as const)("%sのファイルがJSONとして読めなければ終了コード2になること", (side) => {
        const broken = rawFile("[")
        const result = runBatch(
            {
                attackers: side === "attackers" ? broken : listFile([lumina]),
                defenders:
                    side === "defenders" ? broken : listFile([hippowdon]),
            },
            "ja",
        )
        expect(result.stdout).toBe("")
        expect(result.exitCode).toBe(2)
        expect(result.stderr.startsWith(`${side} の値が正しくない: `)).toBe(
            true,
        )
    })

    it.each([
        ["attackers", [], "attackers の値が正しくない: 空"],
        ["defenders", [], "defenders の値が正しくない: 空"],
        [
            "attackers",
            { pokemonId: "Espathra" },
            "attackers の値が正しくない: 配列ではない",
        ],
        [
            "defenders",
            { pokemonId: "Hippowdon" },
            "defenders の値が正しくない: 配列ではない",
        ],
    ] as const)("%sが%jなら並びの形の誤りを出すこと", (side, value, message) => {
        const result = runBatch(
            {
                attackers:
                    side === "attackers" ? listFile(value) : listFile([lumina]),
                defenders:
                    side === "defenders"
                        ? listFile(value)
                        : listFile([hippowdon]),
            },
            "ja",
        )
        expect(result).toStrictEqual({
            stdout: "",
            stderr: message,
            exitCode: 2,
        })
    })

    it("JSONとして読めないファイルの制御文字もエスケープすること", () => {
        const result = runBatch(
            {
                attackers: rawFile("[\u001b]"),
                defenders: listFile([hippowdon]),
            },
            "ja",
        )
        expect(result.exitCode).toBe(2)
        expect(result.stderr.startsWith("attackers の値が正しくない: ")).toBe(
            true,
        )
        expect(result.stderr.includes("\\u001b")).toBe(true)
        expect(/\p{Cc}/u.test(result.stderr)).toBe(false)
    })

    it.each([
        [["Espathra"], "attackers[0] の値が正しくない: オブジェクトではない"],
        [[null], "attackers[0] の値が正しくない: オブジェクトではない"],
        [[[]], "attackers[0] の値が正しくない: オブジェクトではない"],
        [
            [lumina, { ...espathra, natrue: "Adamant" }],
            "attackers[1].natrue は知らないキー",
        ],
        [
            [{ ...espathra, constructor: "Adamant" }],
            "attackers[0].constructor は知らないキー",
        ],
        [
            [{ ...espathra, "\u001b[2J": "Adamant" }],
            "attackers[0].\\u001b[2J は知らないキー",
        ],
        [[{ natureId: "Timid" }], "attackers[0].pokemonId が無い"],
        [
            [{ pokemonId: 1 }],
            "attackers[0].pokemonId の値が正しくない: 文字列ではない",
        ],
        [
            [{ ...espathra, sp: 32 }],
            "attackers[0].sp の値が正しくない: 文字列・配列・オブジェクトのどれでもない",
        ],
        [
            [{ ...espathra, sp: [32, 0, 28, 0, 0, "6"] }],
            "attackers[0].sp[5] の値が正しくない: 数ではない",
        ],
        [
            [{ ...espathra, sp: [32, 0, 28, 0, 0] }],
            "attackers[0].sp の値が正しくない: 6 個の数ではない",
        ],
        [
            [{ ...espathra, sp: [] }],
            "attackers[0].sp の値が正しくない: 6 個の数ではない",
        ],
        [
            [{ ...espathra, sp: { h: 32, x: 6 } }],
            "attackers[0].sp.x は知らないキー",
        ],
        [
            [{ ...espathra, sp: { h: "32" } }],
            "attackers[0].sp.h の値が正しくない: 数ではない",
        ],
        [
            [{ ...espathra, itemId: null }],
            "attackers[0].itemId の値が正しくない: 文字列ではない",
        ],
        [
            [{ ...espathra, moves: "Lumina-Crash" }],
            "attackers[0].moves の値が正しくない: 配列ではない",
        ],
        [
            [{ ...espathra, moves: [] }],
            "attackers[0].moves の値が正しくない: 空",
        ],
        [
            [{ ...espathra, moves: ["Lumina-Crash", 1] }],
            "attackers[0].moves[1] の値が正しくない: 文字列ではない",
        ],
        [
            [{ ...espathra, moves: ["Lumina-Crash", "Lumina-Crash"] }],
            "attackers[0].moves の値が正しくない: ルミナコリジョン が重なっている",
        ],
    ] as const)("要素の形の誤り%jを位置つきで出すこと", (attackers, message) => {
        expect(batchOf(attackers, [hippowdon])).toStrictEqual({
            stdout: "",
            stderr: message,
            exitCode: 2,
        })
    })

    it("JSONの__proto__のキーも知らないキーにすること", () => {
        expect(
            runBatch(
                {
                    attackers: rawFile(
                        '[{"pokemonId":"Espathra","__proto__":{"natureId":"Timid"}}]',
                    ),
                    defenders: listFile([hippowdon]),
                },
                "ja",
            ).stderr,
        ).toBe("attackers[0].__proto__ は知らないキー")
    })

    it.each([
        [
            [{ pokemonId: "Unknown" }],
            "attackers[0]: ポケモンが見つからない: Unknown",
        ],
        [
            [{ pokemonId: "ネイティオ" }],
            "attackers[0]: ポケモンが見つからない: ネイティオ",
        ],
        [
            [{ ...espathra, natureId: "Unknown" }],
            "attackers[0]: 性格が見つからない: Unknown",
        ],
        [
            [{ ...espathra, sp: "32,32,32,0,0,0" }],
            "attackers[0]: sp total の値が正しくない: 96",
        ],
        [
            [{ ...espathra, sp: "ASX" }],
            "attackers[0]: 能力ポイントのプリセットが見つからない: ASX（使える値: AS、CS、HA、HC、HB、HD）",
        ],
        [
            [{ ...espathra, sp: "AS+A2" }],
            "attackers[0]: sp の値が正しくない: AS は a に 32 振っている",
        ],

        [
            [{ ...espathra, sp: [32, 0, 28, 0, 0, 6.5] }],
            "attackers[0]: sp.s の値が正しくない: 6.5",
        ],
        [
            [{ ...espathra, sp: { h: 32, a: 32, b: 32 } }],
            "attackers[0]: sp total の値が正しくない: 96",
        ],
        [
            [{ ...espathra, moves: ["Lumina-Crash", "Unknown"] }],
            "attackers[0]: 技が見つからない: Unknown",
        ],
        [
            [{ pokemonId: "\u001b[2J" }],
            "attackers[0]: ポケモンが見つからない: \\u001b[2J",
        ],
        [
            [{ ...espathra, moves: ["Lumina-Crash", "\u001b[2J"] }],
            "attackers[0]: 技が見つからない: \\u001b[2J",
        ],
    ] as const)("要素の値の誤り%jを位置つきで出すこと", (attackers, message) => {
        expect(batchOf(attackers, [hippowdon])).toStrictEqual({
            stdout: "",
            stderr: message,
            exitCode: 2,
        })
    })

    it("NUL・DEL・C1制御文字も\\u形式にエスケープすること", () => {
        const result = batchOf(
            [{ pokemonId: "\u0000\u007f\u009b" }],
            [hippowdon],
        )
        expect(result.stderr).toBe(
            "attackers[0]: ポケモンが見つからない: \\u0000\\u007f\\u009b",
        )
        expect(/\p{Cc}/u.test(result.stderr)).toBe(false)
    })

    it("jsonでも制御文字をエスケープしたまま有効なJSONで返すこと", () => {
        const result = batchOf(
            [{ ...espathra, "\u001b[2J": "x" }],
            [hippowdon],
            { json: true },
        )
        expect(result.exitCode).toBe(2)
        expect(() => JSON.parse(result.stderr)).not.toThrow()
        expect(JSON.parse(result.stderr).error.message).toBe(
            "attackers[0].\\u001b[2J は知らないキー",
        )
    })

    it.each([
        [
            [{ pokemonId: "Ditto" }],
            "attackers[0] の値が正しくない: メタモン はダメージを与える技を覚えない",
        ],
    ] as const)("技を省いた攻撃側%jは計算する技が無いので誤りにすること", (attackers, message) => {
        expect(batchOf(attackers, [hippowdon])).toStrictEqual({
            stdout: "",
            stderr: message,
            exitCode: 2,
        })
    })

    it("技を省いた攻撃側に習得技のデータが無ければ位置つきの誤りにすること", () => {
        const learnset = vi.mocked(getLearnset)
        onTestFinished(() => {
            learnset.mockReset()
        })
        learnset.mockImplementation((pokemonId) =>
            pokemonId === "Hippowdon" ? undefined : ["Lumina-Crash"],
        )
        expect(
            batchOf([espathra, { pokemonId: "Hippowdon" }], [hippowdon]),
        ).toStrictEqual({
            stdout: "",
            stderr: "attackers[1] の値が正しくない: カバルドン の習得技のデータが無い",
            exitCode: EXIT_INPUT_ERROR,
        })
    })

    it("防御側も同じ規則で検証すること", () => {
        expect(
            batchOf([lumina], [hippowdon, { ...hippowdon, natrue: "Impish" }])
                .stderr,
        ).toBe("defenders[1].natrue は知らないキー")
    })

    it("防御側は技を省いても習得技を見ないこと", () => {
        expect(batchOf([lumina], [{ pokemonId: "Ditto" }]).exitCode).toBe(0)
    })

    it("雨のポワルンはあまみずのすがたと同じダメージと確定数になること", () => {
        const [castform, rainyCastform] = rowsOf(
            batchOf(
                [{ pokemonId: "Samurott", moves: ["Hydro-Cannon"] }],
                [{ pokemonId: "Castform" }, { pokemonId: "Rainy-Castform" }],
                { weather: "Rain", json: true },
            ),
        )
        expect(castform?.summary).toMatchObject({
            minDamage: 90,
            maxDamage: 106,
        })
        expect(summaryAndKnockOut(castform)).toStrictEqual(
            summaryAndKnockOut(rainyCastform),
        )
    })

    it("攻撃側の誤りを防御側の誤りより先に出すこと", () => {
        expect(
            batchOf([{ pokemonId: "Unknown" }], [{ pokemonId: "Unknown" }])
                .stderr,
        ).toBe("attackers[0]: ポケモンが見つからない: Unknown")
    })

    it("1つの要素では形の誤りを値の誤りより先に出すこと", () => {
        expect(
            batchOf([{ pokemonId: "Unknown", natrue: "Adamant" }], [hippowdon])
                .stderr,
        ).toBe("attackers[0].natrue は知らないキー")
    })

    it("要素の誤りを組み合わせの誤りより先に出すこと", () => {
        expect(
            batchOf([lumina, { pokemonId: "Unknown" }], [pikachu], {
                defenderCurrentHp: "150",
            }).stderr,
        ).toBe("attackers[1]: ポケモンが見つからない: Unknown")
    })

    it("防御側の要素の誤りは防御側の組み合わせの誤りより先に出すこと", () => {
        expect(
            batchOf([lumina], [pikachu, { ...hippowdon, natrue: "Impish" }], {
                defenderCurrentHp: "1000",
            }).stderr,
        ).toBe("defenders[1].natrue は知らないキー")
    })

    it("組み合わせの誤りは位置を付けて出し標準出力に何も出さないこと", () => {
        expect(
            batchOf([lumina], [hippowdon, pikachu], {
                defenderCurrentHp: "150",
            }),
        ).toStrictEqual({
            stdout: "",
            stderr: "attackers[0] ルミナコリジョン → defenders[1]: currentHp の値が正しくない: 150",
            exitCode: 2,
        })
    })

    it("発数を受け付けない技の組み合わせは誤りになること", () => {
        expect(
            batchOf(
                [{ ...metagross, moves: ["Bullet-Seed", "Zen-Headbutt"] }],
                [hippowdon],
                { hits: "5" },
            ).stderr,
        ).toBe(
            "attackers[0] しねんのずつき → defenders[0]: hits の値が正しくない: 5",
        )
    })

    it("攻撃側を含まない参加者は含まれない攻撃側の組み合わせで誤りになること", () => {
        expect(
            batchOf(
                [lumina, { ...metagross, moves: ["Zen-Headbutt"] }],
                [hippowdon],
                { party: "Espathra" },
            ).stderr,
        ).toBe(
            "attackers[1] しねんのずつき → defenders[0]: party の値が正しくない: メタグロス が無い",
        )
    })

    it("ぼうぎょが2段階上がった相手には、DDラリアットだけがランク0と同じダメージになること", () => {
        const incineroar = {
            pokemonId: "Incineroar",
            natureId: "Adamant",
            sp: "HA",
            abilityId: "Intimidate",
            moves: ["Darkest-Lariat", "Flare-Blitz"],
        }
        const gholdengo = {
            pokemonId: "Gholdengo",
            sp: "HB",
            abilityId: "Good-as-Gold",
        }

        expect(
            batchOf([incineroar], [gholdengo], { defenderRanks: "0,2,0,0,0" }),
        ).toStrictEqual({
            stdout: [
                "attackers[0] ガオガエン → defenders[0] サーフゴー",
                "DDラリアット: 120 - 144 (61.9% - 74.2%) 確定 2 発",
                "フレアドライブ: 84 - 102 (43.3% - 52.6%) 確定 3 発 / 乱数 2 発 (12.9%)",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("まもっている相手には、シャドーボールは倒せず、ゴーストダイブだけが当たること", () => {
        const dragapult = {
            pokemonId: "Dragapult",
            abilityId: "Clear-Body",
            moves: ["Phantom-Force", "Shadow-Ball"],
        }
        const dragonite = { pokemonId: "Dragonite", abilityId: "Inner-Focus" }

        expect(
            batchOf([dragapult], [dragonite], { defenderProtected: true }),
        ).toStrictEqual({
            stdout: [
                "attackers[0] ドラパルト → defenders[0] カイリュー",
                "ゴーストダイブ: 63 - 75 (38.0% - 45.2%) 確定 3 発",
                "シャドーボール: 0 - 0 (0.0% - 0.0%) 倒せない",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it.each<[string, Omit<BatchOptions, "attackers" | "defenders">, string]>([
        [
            "ねむり状態でない攻撃側のいびきは倒せないと出す",
            {},
            "0 - 0 (0.0% - 0.0%) 倒せない",
        ],
        [
            "ねむり状態の攻撃側のいびきは通常どおりの範囲と確定数を出す",
            { attackerStatus: "sleep" },
            "24 - 28 (14.1% - 16.5%) 確定 8 発 / 乱数 7 発 (99.8%)",
        ],
    ])("%sこと", (_name, options, expected) => {
        const snorlax = {
            pokemonId: "Snorlax",
            abilityId: "Immunity",
            moves: ["Snore"],
        }
        const clefable = { pokemonId: "Clefable", abilityId: "Cute-Charm" }

        expect(batchOf([snorlax], [clefable], options)).toStrictEqual({
            stdout: [
                "attackers[0] カビゴン → defenders[0] ピクシー",
                `いびき: ${expected}`,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("共有のオプションの読み取りの誤りは最初の組み合わせの位置で出すこと", () => {
        expect(
            batchOf([lumina], [hippowdon], { weather: "Unknown" }).stderr,
        ).toBe(
            "attackers[0] ルミナコリジョン → defenders[0]: 天候が見つからない: Unknown",
        )
    })
})

describe("createBatchCommand", () => {
    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("コマンドラインから一括計算を標準出力に出すこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createBatchCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "--attackers",
                    listFile([lumina]),
                    "--defenders",
                    listFile([hippowdon]),
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(batchOf([lumina], [hippowdon]).stdout)
        expect(process.exitCode).toBe(0)
    })

    it("攻撃側の並びを省くと使用方法の誤りになること", async () => {
        const parse = createBatchCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(["--defenders", listFile([hippowdon])], {
                from: "user",
            })

        await expect(parse).rejects.toThrow(
            "required option '--attackers <file>' not specified",
        )
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })

    it.each([
        "--turns",
        "--critical-by-chance",
        "--defender-move",
        "--attacker",
    ])("calcだけのオプションと育成のオプション%sは受けないこと", async (option) => {
        const parse = createBatchCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(
                [
                    "--attackers",
                    listFile([lumina]),
                    "--defenders",
                    listFile([hippowdon]),
                    option,
                ],
                { from: "user" },
            )

        await expect(parse).rejects.toThrow(`unknown option '${option}'`)
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })

    it("calcの計算の入力のオプションを育成を除いて受けること", () => {
        const buildFlags = [
            "--attacker",
            "--attacker-nature",
            "--attacker-sp",
            "--attacker-ability",
            "--attacker-item",
            "--defender",
            "--defender-nature",
            "--defender-sp",
            "--defender-ability",
            "--defender-item",
        ]
        expect(
            longFlagsOf(createBatchCommand("ja"))
                .filter(
                    (flag) => flag !== "--attackers" && flag !== "--defenders",
                )
                .sort(),
        ).toStrictEqual(
            longFlagsOf(createCalcCommand("ja"))
                .filter(
                    (flag) =>
                        !buildFlags.includes(flag) &&
                        flag !== "--turns" &&
                        flag !== "--critical-by-chance" &&
                        flag !== "--defender-move",
                )
                .sort(),
        )
    })
})

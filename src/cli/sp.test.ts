import { afterEach, describe, expect, it, vi } from "vitest"
import { createCalcCommand, runCalc } from "@/cli/calc"
import type { Language } from "@/cli/language"
import { EXIT_INPUT_ERROR, EXIT_USAGE_ERROR } from "@/cli/result"
import { createSpCommand, runSp, type SpOptions } from "@/cli/sp"

const premiseLine =
    "前提: この技は使うたびにダメージが変わることがあるが、1 回目のダメージが 2 回目以降も続くものとして数える"

describe("runSp", () => {
    const PREMISE_ID = "first-use-repeats"
    const englishPremiseLine =
        "Assumption: this move's damage can change with each use, but later uses are counted with the damage of the first use"
    const baseOptions: SpOptions = {
        attacker: "Espathra",
        attackerNature: "Timid",
        attackerSp: "32,0,28,0,0,6",
        attackerAbility: "Speed-Boost",
        defender: "Hippowdon",
        defenderNature: "Careful",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
        goal: "survive",
        turns: "3",
    }
    const metagrossOnHippowdon: SpOptions = {
        ...baseOptions,
        attacker: "Metagross",
        attackerNature: "Adamant",
        attackerSp: "2,32,0,0,0,32",
        attackerAbility: "Clear-Body",
        defenderNature: "Impish",
        goal: "knock-out",
        turns: "4",
    }

    it("耐久調整の組をHPの小さい順に出し合計が最小の組に印を付けること", () => {
        expect(runSp("Lumina-Crash", baseOptions, "ja")).toStrictEqual({
            stdout: [
                "3 回の使用まで確定で耐える H と D の能力ポイント",
                "H 0 + D 8 = 8",
                "H 1 + D 6 = 7 (最小)",
                "H 7 + D 3 = 10",
                "H 10 + D 1 = 11",
                "H 16 + D 0 = 16",
                premiseLine,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("防御側のとくせいを省くと 1 つ目の特性で耐久を逆算し、使った特性の情報を出すこと", () => {
        // マリルリの 1 つ目の特性はあついしぼうで、ほのお技の攻撃が半分になる
        const azumarill: SpOptions = {
            ...baseOptions,
            attacker: "Charizard",
            attackerNature: "Modest",
            attackerSp: "0,0,0,32,2,32",
            attackerAbility: "Blaze",
            defender: "Azumarill",
            defenderNature: "Calm",
            defenderSp: "32,0,2,0,32,0",
            turns: "4",
        }
        const { defenderAbility: _, ...withoutDefenderAbility } = azumarill
        const result = runSp("Flamethrower", withoutDefenderAbility, "ja")

        expect(result.stdout).toBe(
            runSp(
                "Flamethrower",
                { ...azumarill, defenderAbility: "Thick-Fat" },
                "ja",
            ).stdout,
        )
        expect(result.stdout).not.toBe(
            runSp(
                "Flamethrower",
                { ...azumarill, defenderAbility: "none" },
                "ja",
            ).stdout,
        )
        expect(result.stderr).toBe(
            "情報: 防御側のマリルリは特性が指定されていないので、1 つ目の特性のあついしぼうで計算した（持てる特性: あついしぼう、ちからもち、そうしょく）。",
        )
        expect(result.exitCode).toBe(0)
    })

    it("防御側に持てない特性を明示すると逆算したうえで警告を出すこと", () => {
        const result = runSp(
            "Lumina-Crash",
            { ...baseOptions, defenderAbility: "Multiscale" },
            "ja",
        )

        expect(result.stdout).not.toBe("")
        expect(result.stderr).toBe(
            "警告: 防御側のカバルドンはマルチスケイルを特性に持てない。",
        )
        expect(result.exitCode).toBe(0)
    })

    it("攻撃側が覚えない技は標準エラーに警告を出すこと", () => {
        expect(runSp("Night-Slash", baseOptions, "ja").stderr).toBe(
            "警告: 攻撃側のクエスパトラは つじぎりを覚えない。",
        )
    })

    it("どのポケモンも使えるわるあがきには覚えない技の警告を出さないこと", () => {
        expect(runSp("わるあがき", baseOptions, "ja").stderr).toBe("")
    })

    it("耐久調整のjsonは目的と使用の回数と探した能力と配分を出すこと", () => {
        const parsed = JSON.parse(
            runSp("Lumina-Crash", { ...baseOptions, json: true }, "ja").stdout,
        )
        expect(Object.keys(parsed)).toStrictEqual([
            "goal",
            "turns",
            "defenseStatKey",
            "statPoints",
            "damagePremise",
        ])
        expect(parsed).toStrictEqual({
            goal: "survive",
            turns: 3,
            defenseStatKey: "d",
            statPoints: [
                { h: 0, a: 0, b: 2, c: 0, d: 8, s: 0 },
                { h: 1, a: 0, b: 2, c: 0, d: 6, s: 0 },
                { h: 7, a: 0, b: 2, c: 0, d: 3, s: 0 },
                { h: 10, a: 0, b: 2, c: 0, d: 1, s: 0 },
                { h: 16, a: 0, b: 2, c: 0, d: 0, s: 0 },
            ],
            damagePremise: PREMISE_ID,
        })
    })

    it("耐久調整で満たす組が無ければなしと出すこと", () => {
        expect(
            runSp(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderNature: "Impish",
                    turns: "4",
                },
                "ja",
            ).stdout,
        ).toBe(
            `4 回の使用まで確定で耐える H と D の能力ポイント\nなし\n${premiseLine}`,
        )
    })

    it("耐久調整で満たす組が無ければjsonの配分を空配列にすること", () => {
        expect(
            JSON.parse(
                runSp(
                    "Lumina-Crash",
                    {
                        ...baseOptions,
                        defenderNature: "Impish",
                        turns: "4",
                        json: true,
                    },
                    "ja",
                ).stdout,
            ),
        ).toStrictEqual({
            goal: "survive",
            turns: 4,
            defenseStatKey: "d",
            statPoints: [],
            damagePremise: PREMISE_ID,
        })
    })

    it("火力調整の最小の能力ポイントを出すこと", () => {
        expect(runSp("Zen-Headbutt", metagrossOnHippowdon, "ja").stdout).toBe(
            "4 回の使用までに確定で倒す A の能力ポイント: 9",
        )
    })

    it("火力調整のjsonは目的と使用の回数と探した能力と値を出すこと", () => {
        const parsed = JSON.parse(
            runSp("Zen-Headbutt", { ...metagrossOnHippowdon, json: true }, "ja")
                .stdout,
        )
        expect(Object.keys(parsed)).toStrictEqual([
            "goal",
            "turns",
            "attackStatKey",
            "statPoints",
        ])
        expect(parsed).toMatchObject({
            goal: "knock-out",
            turns: 4,
            attackStatKey: "a",
            statPoints: { a: 9 },
        })
    })

    it("火力調整で満たす値が無ければなしと出すこと", () => {
        expect(
            runSp("Zen-Headbutt", { ...metagrossOnHippowdon, turns: "3" }, "ja")
                .stdout,
        ).toBe("3 回の使用までに確定で倒す A の能力ポイント: なし")
    })

    it("メトロノームを持つ攻撃側では、使用ごとに上がる倍率で逆算すること", () => {
        const metronome: SpOptions = {
            attacker: "ガブリアス",
            attackerNature: "がんばりや",
            attackerSp: "0,0,0,0,0,0",
            attackerAbility: "さめはだ",
            attackerItem: "メトロノーム",
            defender: "カビゴン",
            defenderNature: "がんばりや",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "めんえき",
            goal: "survive",
            turns: "2",
        }
        expect(runSp("じしん", metronome, "ja").stdout).toBe(
            [
                "2 回の使用まで確定で耐える H と B の能力ポイント",
                "H 0 + B 10 = 10 (最小)",
                "H 4 + B 8 = 12",
                "H 6 + B 7 = 13",
                "H 10 + B 6 = 16",
                "H 12 + B 5 = 17",
                "H 17 + B 4 = 21",
                "H 19 + B 2 = 21",
                "H 23 + B 1 = 24",
                "H 26 + B 0 = 26",
            ].join("\n"),
        )
        expect(
            runSp("じしん", { ...metronome, goal: "knock-out" }, "ja").stdout,
        ).toBe("2 回の使用までに確定で倒す A の能力ポイント: 11")
    })

    it("技の途中でぶきようが無くなるメトロノームの攻撃側では、使用ごとに上がる倍率で逆算し、前提の行を出すこと", () => {
        const lines = runSp(
            "トリプルアクセル",
            {
                attacker: "ミミロップ",
                attackerNature: "がんばりや",
                attackerSp: "a32",
                attackerAbility: "ぶきよう",
                attackerItem: "メトロノーム",
                defender: "デスカーン",
                defenderNature: "がんばりや",
                defenderSp: "h32,b32",
                defenderAbility: "ミイラ",
                goal: "knock-out",
                turns: "5",
            },
            "ja",
        ).stdout.split("\n")
        // 1 回目が続くものとして数えると、どの能力ポイントでも 5 回では倒せない
        expect(lines).toContain(
            "5 回の使用までに確定で倒す A の能力ポイント: 2",
        )
        expect(lines).toContain(
            "前提: この攻撃は当てたあとに補正が変わり、2 回目からダメージが変わるが、1 回目のダメージが 2 回目以降も続くものとして数える",
        )
    })

    it("テイルアーマーの相手に先制技で倒す能力ポイントはなしと出すこと", () => {
        const aquaJetOnFarigiraf: SpOptions = {
            attacker: "Basculegion",
            attackerNature: "Adamant",
            attackerSp: "AS",
            attackerAbility: "Adaptability",
            defender: "Farigiraf",
            defenderNature: "Hardy",
            defenderSp: "HB",
            goal: "knock-out",
            turns: "10",
        }
        const heading = "10 回の使用までに確定で倒す A の能力ポイント: "
        const stdoutAgainst = (defenderAbility: string) =>
            runSp("Aqua-Jet", { ...aquaJetOnFarigiraf, defenderAbility }, "ja")
                .stdout

        expect(stdoutAgainst("Armor-Tail")).toBe(`${heading}なし`)
        expect(stdoutAgainst("Cud-Chew")).toBe(`${heading}0`)
    })

    it("火力調整で満たす値が無ければjsonの配分をnullにすること", () => {
        const parsed = JSON.parse(
            runSp(
                "Zen-Headbutt",
                {
                    ...metagrossOnHippowdon,
                    turns: "3",
                    json: true,
                },
                "ja",
            ).stdout,
        )
        expect(Object.keys(parsed)).toStrictEqual([
            "goal",
            "turns",
            "attackStatKey",
            "statPoints",
        ])
        expect(parsed).toStrictEqual({
            goal: "knock-out",
            turns: 3,
            attackStatKey: "a",
            statPoints: null,
        })
    })

    it("未知の目的は標準エラーと終了コード2になること", () => {
        expect(
            runSp("Lumina-Crash", { ...baseOptions, goal: "unknown" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "目的が見つからない: unknown（使える値: survive、knock-out）",
            exitCode: 2,
        })
    })

    it.each([
        "0",
        "101",
        "1.5",
    ])("範囲外の使用の回数%sは標準エラーと終了コード2になること", (turns) => {
        expect(
            runSp("Lumina-Crash", { ...baseOptions, turns }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: `turns の値が正しくない: ${turns}`,
            exitCode: 2,
        })
    })

    it.each([
        ["最大HP以下の", "100"],
        ["最大HPを超える", "999"],
    ])("耐久調整で防御側の%s現在のHPを渡すと、防御側の値だと分かる標準エラーと終了コード2になること", (_name, defenderCurrentHp) => {
        expect(
            runSp("Lumina-Crash", { ...baseOptions, defenderCurrentHp }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: `defenderCurrentHp の値が正しくない: ${defenderCurrentHp}`,
            exitCode: 2,
        })
    })

    it("火力調整は防御側の現在のHPから倒すこと", () => {
        expect(
            runSp(
                "Zen-Headbutt",
                {
                    ...metagrossOnHippowdon,
                    defenderCurrentHp: "180",
                    turns: "3",
                },
                "ja",
            ).stdout,
        ).toBe("3 回の使用までに確定で倒す A の能力ポイント: 29")
    })

    it("メガストーンを持つ防御側も探せること", () => {
        expect(
            runSp(
                "Zen-Headbutt",
                {
                    ...metagrossOnHippowdon,
                    defender: "Kangaskhan",
                    defenderNature: "Jolly",
                    defenderSp: "2,32,0,0,0,32",
                    defenderAbility: "Scrappy",
                    defenderItem: "Kangaskhanite",
                    goal: "survive",
                    turns: "2",
                },
                "ja",
            ).exitCode,
        ).toBe(0)
    })

    it("メガストーンを持つ防御側の耐久調整はメガシンカ後の種族値で探すこと", () => {
        expect(
            runSp(
                "Zen-Headbutt",
                {
                    ...metagrossOnHippowdon,
                    defender: "Kangaskhan",
                    defenderNature: "Jolly",
                    defenderSp: "0,32,0,0,0,0",
                    defenderAbility: "Scrappy",
                    defenderItem: "Kangaskhanite",
                    goal: "survive",
                    turns: "2",
                },
                "ja",
            ).stdout,
        ).toBe(
            [
                "2 回の使用まで確定で耐える H と B の能力ポイント",
                "H 0 + B 5 = 5",
                "H 1 + B 3 = 4 (最小)",
                "H 3 + B 1 = 4 (最小)",
                "H 7 + B 0 = 7",
            ].join("\n"),
        )
    })

    it("英語では耐久調整の見出しと最小の印を英語で出すこと", () => {
        expect(runSp("Lumina-Crash", baseOptions, "en").stdout).toBe(
            [
                "Stat points of H and D to survive 3 uses for sure",
                "H 0 + D 8 = 8",
                "H 1 + D 6 = 7 (smallest)",
                "H 7 + D 3 = 10",
                "H 10 + D 1 = 11",
                "H 16 + D 0 = 16",
                englishPremiseLine,
            ].join("\n"),
        )
    })

    it("英語では火力調整の結果を英語で出すこと", () => {
        expect(runSp("Zen-Headbutt", metagrossOnHippowdon, "en").stdout).toBe(
            "Stat points of A to knock out within 4 uses for sure: 9",
        )
        expect(
            runSp("Zen-Headbutt", { ...metagrossOnHippowdon, turns: "3" }, "en")
                .stdout,
        ).toBe("Stat points of A to knock out within 3 uses for sure: none")
    })

    describe("相手のぼうぎょランクを無視する技", () => {
        // ガオガエンのこうげきは 183、サーフゴーは HP 162 + H、ぼうぎょ 115 + B になる
        const lariatOnRaisedGholdengo: SpOptions = {
            attacker: "Incineroar",
            attackerNature: "Adamant",
            attackerSp: "HA",
            attackerAbility: "Intimidate",
            defender: "Gholdengo",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,2,0",
            defenderAbility: "Good-as-Gold",
            defenderRanks: "0,2,0,0,0",
            goal: "survive",
            turns: "1",
        }

        it("耐久調整は、ぼうぎょが2段階上がった相手でもランク0の組を出すこと", () => {
            expect(
                runSp("Darkest-Lariat", lariatOnRaisedGholdengo, "ja"),
            ).toStrictEqual({
                stdout: [
                    "1 回の使用まで確定で耐える H と B の能力ポイント",
                    "H 0 + B 17 = 17",
                    "H 1 + B 15 = 16",
                    "H 3 + B 12 = 15 (最小)",
                    "H 7 + B 10 = 17",
                    "H 9 + B 8 = 17",
                    "H 13 + B 6 = 19",
                    "H 15 + B 4 = 19",
                    "H 19 + B 2 = 21",
                    "H 21 + B 0 = 21",
                ].join("\n"),
                stderr: "",
                exitCode: 0,
            })
        })

        it("火力調整は、ぼうぎょが2段階上がった相手でもランク0の能力ポイントを出すこと", () => {
            // SP 0 のこうげき 148 でも、2 回の最小 98 + 98 = 196 で HP 194 を倒せる
            expect(
                runSp(
                    "Darkest-Lariat",
                    {
                        ...lariatOnRaisedGholdengo,
                        defenderSp: "HB",
                        goal: "knock-out",
                        turns: "2",
                    },
                    "ja",
                ),
            ).toStrictEqual({
                stdout: "2 回の使用までに確定で倒す A の能力ポイント: 0",
                stderr: "",
                exitCode: 0,
            })
        })
    })

    // 1 発を 2 回当てて HP 183 を倒すには、こうげき 183 が要る。A 27 で 183、A 26 で 182 になる
    const ATTACK_POINTS_FOR_ONE_HIT = 27
    const ATTACK_POINTS_FOR_TWO_HITS = 0

    it.each([
        ["--hitsを省くと1発で数えて27", {}, ATTACK_POINTS_FOR_ONE_HIT],
        ["--hits 2なら2発で数えて0", { hits: "2" }, ATTACK_POINTS_FOR_TWO_HITS],
    ])("ダブルのドラゴンアローの火力調整は、%sになること", (_, hits, statPoints) => {
        expect(
            runSp(
                "Dragon-Darts",
                {
                    attacker: "Dragapult",
                    attackerNature: "Adamant",
                    attackerSp: "AS",
                    attackerAbility: "Clear-Body",
                    defender: "Garchomp",
                    defenderNature: "Hardy",
                    defenderSp: "0,0,0,0,0,0",
                    defenderAbility: "Rough-Skin",
                    battleFormat: "doubles",
                    goal: "knock-out",
                    turns: "2",
                    ...hits,
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: `2 回の使用までに確定で倒す A の能力ポイント: ${statPoints}`,
            stderr: "",
            exitCode: 0,
        })
    })

    describe("攻撃側の味方のきんちょうかん", () => {
        const weavileOnMetagross = {
            attacker: "Weavile",
            attackerAbility: "Pressure",
            defender: "Metagross",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "Clear-Body",
            battleFormat: "doubles",
        } as const satisfies Partial<SpOptions>

        // 指定ありでは、H 10 の HP 165 が最大ダメージの 164 を耐え、H 9 では倒れる
        it.each<[string, Pick<SpOptions, "unnerveAlly">, readonly string[]]>([
            ["省くとH 0 + B 0", {}, ["H 0 + B 0 = 0 (最小)"]],
            [
                "指定するとH 4 + B 6とH 10 + B 0",
                { unnerveAlly: true },
                ["H 4 + B 6 = 10 (最小)", "H 10 + B 0 = 10 (最小)"],
            ],
        ])("ナモのみを持つ相手の耐久調整の最小の組は、%sになること", (_name, options, expected) => {
            const { stdout } = runSp(
                "Knock-Off",
                {
                    ...weavileOnMetagross,
                    attackerNature: "Adamant",
                    attackerSp: "a32",
                    defenderItem: "Colbur-Berry",
                    goal: "survive",
                    turns: "1",
                    ...options,
                },
                "ja",
            )
            expect(
                stdout.split("\n").filter((line) => line.endsWith("(最小)")),
            ).toStrictEqual(expected)
        })

        // HP 155 に対し、指定ありの最小ダメージの 2 回分は A 2 で 156、A 1 で 148 になる
        it.each<[string, Pick<SpOptions, "unnerveAlly">, string]>([
            ["省くとなし", {}, "なし"],
            ["指定すると2", { unnerveAlly: true }, "2"],
        ])("オボンのみを持つ相手の火力調整のAは、%sになること", (_name, options, expected) => {
            expect(
                runSp(
                    "Night-Slash",
                    {
                        ...weavileOnMetagross,
                        attackerNature: "Hardy",
                        attackerSp: "0,0,0,0,0,0",
                        defenderItem: "Sitrus-Berry",
                        goal: "knock-out",
                        turns: "2",
                        ...options,
                    },
                    "ja",
                ).stdout,
            ).toBe(`2 回の使用までに確定で倒す A の能力ポイント: ${expected}`)
        })
    })

    describe("場のほかのポケモンのフェアリーオーラ", () => {
        const gardevoirOnGarchomp = {
            attacker: "Gardevoir",
            attackerNature: "Modest",
            attackerSp: "c32",
            attackerAbility: "Synchronize",
            defender: "Garchomp",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "Rough-Skin",
            battleFormat: "doubles",
            turns: "1",
        } as const satisfies Partial<SpOptions>

        // HP 183 に対し、指定ありの最大ダメージは D 7 で 182、D 6 で 186 になる
        it.each<[string, Pick<SpOptions, "fairyAuraOnField">, string]>([
            ["省くとH 0 + D 0", {}, "H 0 + D 0 = 0 (最小)"],
            [
                "指定するとH 0 + D 7",
                { fairyAuraOnField: true },
                "H 0 + D 7 = 7 (最小)",
            ],
        ])("耐久調整の最小の組は、%sになること", (_name, options, expected) => {
            const { stdout } = runSp(
                "Dazzling-Gleam",
                { ...gardevoirOnGarchomp, goal: "survive", ...options },
                "ja",
            )
            expect(stdout.split("\n")).toContain(expected)
        })

        // HP 183 に対し、指定なしの最小ダメージは C 18 で 186、C 17 で 182 になる。指定ありは C 0 で 216 になる
        const SPECIAL_ATTACK_POINTS_WITHOUT_AURA = 18
        const SPECIAL_ATTACK_POINTS_WITH_AURA = 0

        it.each<[string, Pick<SpOptions, "fairyAuraOnField">, number]>([
            ["省くと18", {}, SPECIAL_ATTACK_POINTS_WITHOUT_AURA],
            [
                "指定すると0",
                { fairyAuraOnField: true },
                SPECIAL_ATTACK_POINTS_WITH_AURA,
            ],
        ])("火力調整のCは、%sになること", (_name, options, statPoints) => {
            expect(
                runSp(
                    "Moonblast",
                    { ...gardevoirOnGarchomp, goal: "knock-out", ...options },
                    "ja",
                ).stdout,
            ).toBe(`1 回の使用までに確定で倒す C の能力ポイント: ${statPoints}`)
        })
    })

    describe("トリプルアクセルの当たる回数", () => {
        const weavileOnSylveon: SpOptions = {
            attacker: "マニューラ",
            attackerNature: "いじっぱり",
            attackerSp: "a32",
            attackerAbility: "プレッシャー",
            defender: "ニンフィア",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "メロメロボディ",
            goal: "survive",
            turns: "1",
        }

        it.each([
            ["耐久調整", "survive"],
            ["火力調整", "knock-out"],
        ])("%sは、回数を省くと--hits 3と同じ答えになり、3発とも当たる前提の情報を出すこと", (_, goal) => {
            const options = { ...weavileOnSylveon, goal }
            const allHits = runSp(
                "トリプルアクセル",
                { ...options, hits: "3" },
                "ja",
            )
            expect(allHits).toMatchObject({ stderr: "", exitCode: 0 })
            expect(runSp("トリプルアクセル", options, "ja")).toStrictEqual({
                ...allHits,
                stderr: "情報: 攻撃側のマニューラのトリプルアクセルは当たる回数が指定されていないので、3 発とも当たる前提で計算した。",
            })
        })
    })

    describe("確率で威力が2倍になるきまぐレーザー", () => {
        // 能力ポイント 0・がんばりやのカビゴンは HP 235・とくぼう 130。
        // 2 倍のとき、1 回の最小は C 13 で 117、C 14 で 118 なので、2 回で必ず倒せるのは C 14 から。
        // 2 倍にしないと、C 32 でも 1 回の最大が 79 で、2 回では倒せない
        const hydrappleOnSnorlax: SpOptions = {
            attacker: "カミツオロチ",
            attackerNature: "ひかえめ",
            attackerSp: "0,0,0,0,0,0",
            attackerAbility: "さいせいりょく",
            defender: "カビゴン",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "めんえき",
            goal: "knock-out",
            turns: "2",
        }
        const doubled: SpOptions = { ...hydrappleOnSnorlax, powerDoubled: true }

        it.each([
            ["省くと、倒せる配分が無く", hydrappleOnSnorlax, "なし"],
            ["渡すと、2倍の威力で倒せる配分になり", doubled, "14"],
        ])("火力調整で--power-doubledを%s、calcと同じ情報を出すこと", (_, options, statPoints) => {
            const { goal: _goal, turns: _turns, ...calcOptions } = options
            expect(runSp("きまぐレーザー", options, "ja")).toStrictEqual({
                stdout: `2 回の使用までに確定で倒す C の能力ポイント: ${statPoints}`,
                stderr: runCalc("きまぐレーザー", calcOptions, "ja").stderr,
                exitCode: 0,
            })
        })

        it.each([
            ["1つ少ない13", "c13", "確定 3 発"],
            ["求めた14", "c14", "確定 2 発"],
        ])("火力調整の答えより%sのcalcは、%sで%sになること", (_, attackerSp, knockOut) => {
            const { goal: _goal, turns: _turns, ...calcOptions } = doubled
            expect(
                runCalc("きまぐレーザー", { ...calcOptions, attackerSp }, "ja")
                    .stdout,
            ).toContain(knockOut)
        })

        it("耐久調整は、--power-doubledを渡すと2倍の威力を耐える配分を求めること", () => {
            // とくぼう 130 のままでは、C 0 の 1 回の最大は 2 倍で 127、2 倍にしないと 64。
            // 2 回の使用は、2 倍にしなければ能力ポイント 0 で耐え、2 倍では H 235 に 254 が届く
            const survive = { goal: "survive", json: true }
            const unassigned = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }
            const pairsOf = (options: SpOptions) =>
                JSON.parse(
                    runSp("きまぐレーザー", { ...options, ...survive }, "ja")
                        .stdout,
                ).statPoints
            expect(pairsOf(hydrappleOnSnorlax)).toStrictEqual([unassigned])
            expect(pairsOf(doubled)).not.toContainEqual(unassigned)
            expect(pairsOf(doubled)).not.toStrictEqual([])
        })

        it("りゅうのはどうに--power-doubledを渡すと、入力の誤りと終了コード2になること", () => {
            expect(runSp("りゅうのはどう", doubled, "ja")).toStrictEqual({
                stdout: "",
                stderr: "isPowerDoubled の値が正しくない: 確率で威力が 2 倍になる技ではない",
                exitCode: EXIT_INPUT_ERROR,
            })
        })
    })

    describe("まもるの効果を受けない技", () => {
        // ドラパルトのこうげきは 140、カイリューは HP 166 + H、ぼうぎょ 115 + B になる
        const phantomForceOnProtectedDragonite: SpOptions = {
            attacker: "Dragapult",
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            attackerAbility: "Clear-Body",
            defender: "Dragonite",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "Inner-Focus",
            defenderProtected: true,
            goal: "survive",
            turns: "3",
        }

        it("耐久調整は、まもっている相手でもゴーストダイブを耐える組を出すこと", () => {
            expect(
                runSp("Phantom-Force", phantomForceOnProtectedDragonite, "ja"),
            ).toStrictEqual({
                stdout: [
                    "3 回の使用まで確定で耐える H と B の能力ポイント",
                    "H 9 + B 31 = 40 (最小)",
                    "H 15 + B 28 = 43",
                    "H 18 + B 24 = 42",
                    "H 24 + B 21 = 45",
                    "H 27 + B 18 = 45",
                ].join("\n"),
                stderr: "",
                exitCode: 0,
            })
        })

        it("火力調整は、まもっている相手でもゴーストダイブで倒す能力ポイントを出すこと", () => {
            // SP 0 のこうげき 140 でも、3 回の最小 63 × 3 = 189 で HP 166 を倒せる
            expect(
                runSp(
                    "Phantom-Force",
                    { ...phantomForceOnProtectedDragonite, goal: "knock-out" },
                    "ja",
                ),
            ).toStrictEqual({
                stdout: "3 回の使用までに確定で倒す A の能力ポイント: 0",
                stderr: "",
                exitCode: 0,
            })
        })
    })

    describe("バトルスイッチのギルガルド", () => {
        const shieldOnGardevoir: SpOptions = {
            attacker: "ギルガルド(シールドフォルム)",
            attackerNature: "ひかえめ",
            attackerSp: "h32",
            defender: "サーナイト",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "シンクロ",
            goal: "knock-out",
            turns: "1",
        }
        const attackFormInfo =
            "情報: 攻撃側のギルガルド(シールドフォルム)は、バトルスイッチでギルガルド(ブレードフォルム)に変わって攻撃するものとして計算した。"

        it("シールドフォルムの火力調整はブレードフォルムと同じ答えになり、姿が変わった情報を出すこと", () => {
            const shield = runSp("シャドーボール", shieldOnGardevoir, "ja")
            expect(shield).toStrictEqual({
                stdout: "1 回の使用までに確定で倒す C の能力ポイント: 32",
                stderr: attackFormInfo,
                exitCode: 0,
            })
            expect(
                runSp(
                    "シャドーボール",
                    {
                        ...shieldOnGardevoir,
                        attacker: "ギルガルド(ブレードフォルム)",
                    },
                    "ja",
                ),
            ).toStrictEqual({ ...shield, stderr: "" })
        })

        it("シールドフォルムの技を受ける耐久調整でも、姿が変わった情報を出すこと", () => {
            expect(
                runSp(
                    "シャドーボール",
                    { ...shieldOnGardevoir, goal: "survive" },
                    "ja",
                ).stderr,
            ).toBe(attackFormInfo)
        })

        it("特性なしのシールドフォルムの火力調整は、1回で倒せる能力ポイントが無く、情報も出さないこと", () => {
            const result = runSp(
                "シャドーボール",
                { ...shieldOnGardevoir, attackerAbility: "none", json: true },
                "ja",
            )
            expect(JSON.parse(result.stdout)).toMatchObject({
                statPoints: null,
            })
            expect(result.stderr).toBe("")
        })
    })

    describe("確定数の前提", () => {
        const dracoMeteorOnHippowdon: SpOptions = {
            attacker: "カイリュー",
            attackerNature: "ひかえめ",
            attackerSp: "CS",
            attackerAbility: "せいしんりょく",
            defender: "カバルドン",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "すなおこし",
            goal: "survive",
            turns: "2",
        }
        const knockOutOptions: SpOptions = {
            ...dracoMeteorOnHippowdon,
            attackerSp: "0,0,0,0,0,0",
            goal: "knock-out",
        }
        const noStatPoints = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }

        it("いかりのまえばを耐える配分のあとに前提の行を出すこと", () => {
            expect(
                runSp(
                    "いかりのまえば",
                    {
                        ...dracoMeteorOnHippowdon,
                        attacker: "ホルード",
                        attackerNature: "Hardy",
                        attackerSp: "0,0,0,0,0,0",
                        attackerAbility: "ものひろい",
                        defender: "カイリュー",
                        defenderAbility: "せいしんりょく",
                    },
                    "ja",
                ).stdout,
            ).toBe(
                [
                    "2 回の使用まで確定で耐える H と B の能力ポイント",
                    "H 1 + B 0 = 1 (最小)",
                    premiseLine,
                ].join("\n"),
            )
        })

        it("使用の回数が下限の1でも前提の行を最後に出すこと", () => {
            expect(
                runSp(
                    "りゅうせいぐん",
                    { ...dracoMeteorOnHippowdon, turns: "1" },
                    "ja",
                ).stdout,
            ).toBe(
                [
                    "1 回の使用まで確定で耐える H と D の能力ポイント",
                    "H 0 + D 0 = 0 (最小)",
                    premiseLine,
                ].join("\n"),
            )
        })

        it.each<[string, string, typeof noStatPoints | null, string]>([
            ["ある", "3", noStatPoints, "0"],
            ["無い", "1", null, "なし"],
        ])("火力調整は、満たす値が%sときも前提を出すこと", (_name, turns, statPoints, value) => {
            expect(
                runSp("りゅうせいぐん", { ...knockOutOptions, turns }, "ja")
                    .stdout,
            ).toBe(
                `${turns} 回の使用までに確定で倒す C の能力ポイント: ${value}\n${premiseLine}`,
            )
            expect(
                JSON.parse(
                    runSp(
                        "りゅうせいぐん",
                        { ...knockOutOptions, turns, json: true },
                        "ja",
                    ).stdout,
                ),
            ).toStrictEqual({
                goal: "knock-out",
                turns: Number(turns),
                attackStatKey: "c",
                statPoints,
                damagePremise: PREMISE_ID,
            })
        })

        it("英語でもjsonの前提の値は日本語と同じであること", () => {
            expect(
                JSON.parse(
                    runSp(
                        "りゅうせいぐん",
                        { ...dracoMeteorOnHippowdon, json: true },
                        "en",
                    ).stdout,
                ).damagePremise,
            ).toBe(PREMISE_ID)
        })

        const LATER_USES_SUCCEED: [string, string, string] = [
            "later-uses-succeed",
            "前提: この技は続けて使うと 2 回目が失敗するが、2 回目以降も成功し、1 回目のダメージが続くものとして数える",
            "Assumption: this move fails if used again in a row, but later uses are counted as succeeding with the damage of the first use",
        ]
        const FIRST_USE_STATE_REPEATS: [string, string, string] = [
            "first-use-state-repeats",
            "前提: この攻撃は当てたあとに補正が変わり、2 回目からダメージが変わるが、1 回目のダメージが 2 回目以降も続くものとして数える",
            "Assumption: this attack's modifiers change after it hits, so later uses deal different damage, but they are counted with the damage of the first use",
        ]
        const laterUsesDifferCalculations: [
            string,
            Partial<SpOptions>,
            [string, string, string],
        ][] = [
            [
                "もえつきる",
                { attacker: "ウインディ", attackerAbility: "いかく" },
                LATER_USES_SUCCEED,
            ],
            [
                "でんこうそうげき",
                {
                    attacker: "パーモット",
                    attackerAbility: "ちくでん",
                    defender: "カイリュー",
                    defenderAbility: "せいしんりょく",
                },
                LATER_USES_SUCCEED,
            ],
            [
                "はたきおとす",
                {
                    attacker: "マニューラ",
                    attackerAbility: "プレッシャー",
                    defender: "カイリュー",
                    defenderAbility: "せいしんりょく",
                    defenderItem: "たべのこし",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ドラゴンクロー",
                {
                    attacker: "ガブリアス",
                    attackerAbility: "さめはだ",
                    defender: "メガスコヴィラン",
                    defenderAbility: "とびだすハバネロ",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "オーラぐるま",
                {
                    attacker: "モルペコ",
                    attackerAbility: "はらぺこスイッチ",
                    defender: "ミロカロス",
                    defenderAbility: "ふしぎなうろこ",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ほっぺすりすり",
                {
                    attacker: "ピカチュウ",
                    attackerAbility: "せいでんき",
                    attackerItem: "でんきだま",
                    defender: "ミロカロス",
                    defenderAbility: "ふしぎなうろこ",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "キラースピン",
                {
                    attacker: "キラフロル",
                    attackerAbility: "どくげしょう",
                    defender: "ミロカロス",
                    defenderAbility: "ふしぎなうろこ",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "フレアドライブ",
                {
                    attacker: "ウインディ",
                    attackerAbility: "いかく",
                    defender: "ミロカロス",
                    defenderAbility: "ふしぎなうろこ",
                    defenderStatus: "freeze",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ドラゴンクロー",
                {
                    attacker: "ガブリアス",
                    attackerAbility: "さめはだ",
                    defender: "カクレオン",
                    defenderAbility: "へんしょく",
                },
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "かみくだく",
                {
                    attacker: "メガクチート",
                    attackerAbility: "ちからもち",
                    defender: "デスカーン",
                    defenderAbility: "ミイラ",
                },
                FIRST_USE_STATE_REPEATS,
            ],
        ]

        it.each(
            laterUsesDifferCalculations.flatMap(([moveId, options, premise]) =>
                ["survive", "knock-out"].map(
                    (goal) => [moveId, goal, options, premise] as const,
                ),
            ),
        )("2回目からが1回目と違う%sは、目的が%sのとき前提の行を最後に1つ出すこと", (moveId, goal, options, [
            id,
            japanese,
            english,
        ]) => {
            const input: SpOptions = {
                ...dracoMeteorOnHippowdon,
                ...options,
                goal,
            }
            const premisesOf = (language: Language, prefix: string) => {
                const lines = runSp(moveId, input, language).stdout.split("\n")
                return [
                    lines.at(-1),
                    lines.filter((line) => line.startsWith(prefix)).length,
                ]
            }
            expect(premisesOf("ja", "前提: ")).toStrictEqual([japanese, 1])
            expect(premisesOf("en", "Assumption: ")).toStrictEqual([english, 1])
            for (const language of ["ja", "en"] as const)
                expect(
                    JSON.parse(
                        runSp(moveId, { ...input, json: true }, language)
                            .stdout,
                    ).damagePremise,
                ).toBe(id)
        })

        it.each([
            "survive",
            "knock-out",
        ])("じしんでは、目的が%sでもテキストとjsonに前提を出さないこと", (goal) => {
            const options: SpOptions = {
                ...dracoMeteorOnHippowdon,
                attacker: "ガブリアス",
                attackerAbility: "さめはだ",
                goal,
            }
            expect(runSp("じしん", options, "ja").stdout).not.toContain("前提")
            expect(
                JSON.parse(
                    runSp("じしん", { ...options, json: true }, "ja").stdout,
                ),
            ).not.toHaveProperty("damagePremise")
        })
    })

    it("英語では覚えない技の警告を英語の文で出すこと", () => {
        expect(runSp("Night-Slash", baseOptions, "en").stderr).toBe(
            "Warning: attacker (Espathra) does not learn Night Slash.",
        )
    })

    it("英語では未知の目的に使える値を添えること", () => {
        expect(
            runSp("Lumina-Crash", { ...baseOptions, goal: "unknown" }, "en"),
        ).toStrictEqual({
            stdout: "",
            stderr: "Unknown goal: unknown (one of survive, knock-out)",
            exitCode: 2,
        })
    })

    it.each([
        ["survive", baseOptions],
        ["knock-out", metagrossOnHippowdon],
    ] as const)("%sのjsonの標準出力は言語に関わらず同じであること", (_, options) => {
        const jsonOptions = { ...options, json: true }

        expect(runSp("Zen-Headbutt", jsonOptions, "en").stdout).toBe(
            runSp("Zen-Headbutt", jsonOptions, "ja").stdout,
        )
    })
})

describe("createSpCommand", () => {
    const attackerArgv = [
        "--attacker",
        "Espathra",
        "--attacker-nature",
        "Timid",
        "--attacker-sp",
        "32,0,28,0,0,6",
        "--attacker-ability",
        "Speed-Boost",
    ]
    const carefulHippowdonArgv = [
        "--defender",
        "Hippowdon",
        "--defender-nature",
        "Careful",
        "--defender-sp",
        "32,0,2,0,32,0",
        "--defender-ability",
        "Sand-Stream",
    ]

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("コマンドラインから探した組を標準出力に出すこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createSpCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...carefulHippowdonArgv,
                    "--goal",
                    "survive",
                    "--turns",
                    "3",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            [
                "3 回の使用まで確定で耐える H と D の能力ポイント",
                "H 0 + D 8 = 8",
                "H 1 + D 6 = 7 (最小)",
                "H 7 + D 3 = 10",
                "H 10 + D 1 = 11",
                "H 16 + D 0 = 16",
                premiseLine,
            ].join("\n"),
        )
        expect(process.exitCode).toBe(0)
    })

    it("目的を省くと使用方法の誤りになること", async () => {
        const parse = createSpCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...carefulHippowdonArgv,
                    "--turns",
                    "3",
                ],
                { from: "user" },
            )

        await expect(parse).rejects.toThrow(
            "required option '--goal <goal>' not specified",
        )
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })

    it("使用の回数を省くと使用方法の誤りになること", async () => {
        const parse = createSpCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...carefulHippowdonArgv,
                    "--goal",
                    "survive",
                ],
                { from: "user" },
            )

        await expect(parse).rejects.toThrow(
            "required option '--turns <n>' not specified",
        )
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })

    it("calcと同じ計算の入力のオプションを受けること", () => {
        const spFlags = createSpCommand("ja")
            .options.map((option) => option.long)
            .filter((flag) => flag !== "--goal")
            .sort()
        const calcFlags = createCalcCommand("ja")
            .options.map((option) => option.long)
            .filter(
                (flag) =>
                    flag !== "--critical-by-chance" &&
                    flag !== "--defender-move",
            )
            .sort()
        expect(spFlags).toStrictEqual(calcFlags)
    })

    it("急所率で混ぜる指定は使用方法の誤りになること", async () => {
        const parse = createSpCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...carefulHippowdonArgv,
                    "--goal",
                    "survive",
                    "--turns",
                    "3",
                    "--critical-by-chance",
                ],
                { from: "user" },
            )

        await expect(parse).rejects.toThrow(
            "unknown option '--critical-by-chance'",
        )
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })
})

describe("sp の能力ポイントの短い書き方", () => {
    const metagrossOnHippowdon: SpOptions = {
        attacker: "Metagross",
        attackerNature: "Adamant",
        attackerSp: "2,32,0,0,0,32",
        attackerAbility: "Clear-Body",
        defender: "Hippowdon",
        defenderNature: "Impish",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
        goal: "knock-out",
        turns: "4",
    }

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("攻撃側と防御側の短い書き方が6つ並べた形と同じ結果になること", () => {
        expect(
            runSp(
                "Meteor-Mash",
                {
                    ...metagrossOnHippowdon,
                    attackerSp: "a32,s32,h2",
                    defenderSp: "HD",
                },
                "ja",
            ),
        ).toStrictEqual(runSp("Meteor-Mash", metagrossOnHippowdon, "ja"))
    })

    it("攻撃側と防御側の残りの振り先を添えたプリセットが6つ並べた形と同じ結果になること", () => {
        expect(
            runSp(
                "Meteor-Mash",
                {
                    ...metagrossOnHippowdon,
                    attackerSp: "AS+B2",
                    defenderSp: "HD+S2",
                },
                "ja",
            ),
        ).toStrictEqual(
            runSp(
                "Meteor-Mash",
                {
                    ...metagrossOnHippowdon,
                    attackerSp: "0,32,2,0,0,32",
                    defenderSp: "32,0,0,0,32,2",
                },
                "ja",
            ),
        )
    })

    it("コマンドラインの--attacker-spでもプリセットを読むこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createSpCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Meteor-Mash",
                    "--attacker",
                    "Metagross",
                    "--attacker-nature",
                    "Adamant",
                    "--attacker-sp",
                    "AS",
                    "--attacker-ability",
                    "Clear-Body",
                    "--defender",
                    "Hippowdon",
                    "--defender-nature",
                    "Impish",
                    "--defender-sp",
                    "32,0,2,0,32,0",
                    "--defender-ability",
                    "Sand-Stream",
                    "--goal",
                    "knock-out",
                    "--turns",
                    "4",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            runSp("Meteor-Mash", metagrossOnHippowdon, "ja").stdout,
        )
        expect(process.exitCode).toBe(0)
    })
})

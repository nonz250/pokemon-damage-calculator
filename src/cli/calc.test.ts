import type { Command } from "commander"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand, runCalc } from "@/cli/calc"
import type { CalcOptions } from "@/cli/damage-input"
import type { Language } from "@/cli/language"
import { EXIT_INPUT_ERROR, EXIT_USAGE_ERROR } from "@/cli/result"
import { createSpCommand } from "@/cli/sp"

describe("runCalc", () => {
    const baseOptions: CalcOptions = {
        attacker: "Espathra",
        attackerNature: "Timid",
        attackerSp: "32,0,28,0,0,6",
        attackerAbility: "Speed-Boost",
        defender: "Hippowdon",
        defenderNature: "Impish",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
    }
    const espathraDefender = {
        defender: "Espathra",
        defenderNature: "Timid",
        defenderSp: "32,0,28,0,0,6",
        defenderAbility: "Speed-Boost",
    }
    const luminaCrashRolls = "45 45 46 46 48 48 48 49 49 49 51 51 51 52 52 54"
    const luminaCrashRange = "45 - 54 (20.9% - 25.1%)"
    const TURN_ORDER_LINES_FROM_END = -3
    const premiseLine =
        "前提: この技は使うたびにダメージが変わることがあるが、1 回目のダメージが 2 回目以降も続くものとして数える"
    const englishPremiseLine =
        "Assumption: this move's damage can change with each use, but later uses are counted with the damage of the first use"
    // ルミナコリジョンは急所ランクを上げず、両者のとくせいも急所に関わらない
    const luminaCrashCriticalHit = "急所率: 1/24（ランク 0）"

    it("育成内容と技からダメージを標準出力に返すこと", () => {
        expect(runCalc("Lumina-Crash", baseOptions, "ja")).toStrictEqual({
            stdout: [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (0.1% 未満)",
                premiseLine,
                luminaCrashCriticalHit,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("急所を指定すると確定数だけになること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    critical: true,
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                "51 52 53 54 54 54 55 56 57 57 57 58 59 60 60 61",
                "51 - 61 (25.2% - 30.2%)",
                "確定 4 発",
                premiseLine,
                // --critical で急所に当てても、構成から導いた急所率は変わらない
                luminaCrashCriticalHit,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("残りHPを指定するとそのHPに対する確定数になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderCurrentHp: "100",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 3 発 / 乱数 2 発 (36.7%)",
                premiseLine,
                luminaCrashCriticalHit,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("相性で無効な技は効果なしと出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defender: "Tyranitar",
                    defenderNature: "Adamant",
                    defenderSp: "32,27,0,0,0,7",
                    defenderAbility: "Sand-Stream",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0",
                "0 - 0 (0.0% - 0.0%)",
                "効果なし",
                premiseLine,
                luminaCrashCriticalHit,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    describe("防がれる先制技", () => {
        const NO_EFFECT = 0
        const noDamageLines = "0 - 0 (0.0% - 0.0%)\n効果なし"
        const aquaJetOnArmorTail: CalcOptions = {
            attacker: "イダイトウ(オス)",
            attackerAbility: "てきおうりょく",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "リキキリン",
            defenderNature: "がんばりや",
            defenderAbility: "テイルアーマー",
            defenderSp: "HB",
        }
        const suckerPunchOnPsychicTerrain: CalcOptions = {
            attacker: "ドドゲザン",
            attackerAbility: "そうだいしょう",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "イエッサン(メス)",
            defenderAbility: "サイコメイカー",
            defenderNature: "がんばりや",
            defenderSp: "HB",
            terrain: "サイコフィールド",
        }
        const typeEffectivenessOf = (moveId: string, options: CalcOptions) =>
            JSON.parse(runCalc(moveId, { ...options, json: true }, "ja").stdout)
                .typeEffectiveness

        it("テイルアーマーの相手への先制技は効果なしと出すこと", () => {
            expect(
                runCalc("アクアジェット", aquaJetOnArmorTail, "ja").stdout,
            ).toContain(noDamageLines)
        })

        it("サイコフィールドで接地した相手への先制技は効果なしと出すこと", () => {
            expect(
                runCalc("ふいうち", suckerPunchOnPsychicTerrain, "ja").stdout,
            ).toContain(noDamageLines)
        })

        it("サイコフィールドで接地した相手への先制技はjsonのタイプ相性が0になること", () => {
            expect(
                typeEffectivenessOf("ふいうち", suckerPunchOnPsychicTerrain),
            ).toBe(NO_EFFECT)
        })

        it("テイルアーマーの相手への先制技はjsonのタイプ相性が0になること", () => {
            expect(
                typeEffectivenessOf("アクアジェット", aquaJetOnArmorTail),
            ).toBe(NO_EFFECT)
        })
    })

    it("相性で無効でも定数ダメージで倒せるなら確定数を出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defender: "Tyranitar",
                    defenderNature: "Adamant",
                    defenderSp: "32,27,0,0,0,7",
                    defenderAbility: "Sand-Stream",
                    defenderStatus: "burn",
                    residualDamage: true,
                },
                "ja",
            ).stdout.split("\n")[2],
        ).toMatch(/^確定 \d+ 発/)
    })

    it("連続技の乱数n発の確率が発ごとの独立した乱数から出ること", () => {
        expect(
            runCalc(
                "Dual-Wingbeat",
                {
                    ...baseOptions,
                    attacker: "Scizor",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "Light-Metal",
                    defenderCurrentHp: "44",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                "40 40 40 42 42 42 42 44 44 44 44 46 46 46 46 48",
                "40 - 48 (18.6% - 22.3%)",
                "確定 2 発 / 乱数 1 発 (49.6%)",
                "急所率: 1/24（ランク 0）",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it.each<[string, string, Partial<CalcOptions>, string, string]>([
        [
            "つららばり3発",
            "Icicle-Spear",
            {
                attacker: "Mamoswine",
                attackerAbility: "Oblivious",
                hits: "3",
            },
            "190 - 240 (96.0% - 121.2%)",
            "確定 2 発 / 乱数 1 発 (96.7%)",
        ],
        [
            "いわなだれ",
            "Rock-Slide",
            { attacker: "Garchomp", attackerAbility: "Rough-Skin" },
            "39 - 46 (19.7% - 23.2%)",
            "確定 4 発 / 乱数 3 発 (98.7%)",
        ],
    ])("マルチスケイルの相手への%sは、最初の1発だけを半減した範囲と確定数を出すこと", (_name, moveId, options, expectedRange, expectedKnockOut) => {
        const { stdout } = runCalc(
            moveId,
            {
                ...baseOptions,
                attackerNature: "Adamant",
                attackerSp: "2,32,0,0,0,32",
                defender: "Dragonite",
                defenderNature: "Hardy",
                defenderSp: "32,0,32,0,2,0",
                defenderAbility: "Multiscale",
                ...options,
            },
            "ja",
        )
        const [, range, knockOut] = stdout.split("\n")
        expect(range).toBe(expectedRange)
        expect(knockOut).toBe(expectedKnockOut)
    })

    it("じきゅうりょくの相手への連続技は、1発ごとに上がるぼうぎょで計算した範囲と確定数を出すこと", () => {
        // ぼうぎょ 182 のランク 0 から +4 まで、1 発ごとに 16〜21、12〜15、9〜12、7〜9、7〜9 で、合計 51〜66
        const { stdout } = runCalc(
            "Icicle-Spear",
            {
                attacker: "Mamoswine",
                attackerNature: "Adamant",
                attackerSp: "2,32,0,0,0,32",
                attackerAbility: "Oblivious",
                defender: "Archaludon",
                defenderNature: "Hardy",
                defenderSp: "32,0,32,0,2,0",
                defenderAbility: "Stamina",
                hits: "5",
            },
            "ja",
        )
        const [, range, knockOut] = stdout.split("\n")
        expect(range).toBe("51 - 66 (25.9% - 33.5%)")
        expect(knockOut).toBe("確定 4 発 / 乱数 3 発 (0.1% 未満)")
    })

    it("みがわりのあるじきゅうりょくの相手への連続技は、みがわりが受けた発でぼうぎょを上げない確定数を出すこと", () => {
        // みがわりの HP は 197 の 1/4 の 49。みがわりは 1 発 16〜21 を受け、本体は受けた発の数だけ上がったぼうぎょで受ける
        const { stdout } = runCalc(
            "Icicle-Spear",
            {
                attacker: "Mamoswine",
                attackerNature: "Adamant",
                attackerSp: "2,32,0,0,0,32",
                attackerAbility: "Oblivious",
                defender: "Archaludon",
                defenderNature: "Hardy",
                defenderSp: "32,0,32,0,2,0",
                defenderAbility: "Stamina",
                defenderSubstitute: true,
                hits: "5",
            },
            "ja",
        )
        const [, range, knockOut] = stdout.split("\n")
        expect(range).toBe("51 - 66 (25.9% - 33.5%)")
        expect(knockOut).toBe("確定 5 発 / 乱数 4 発 (66.3%)")
    })

    describe("連続技の途中で攻撃側の状態や特性が変わる相手", () => {
        const natures = {
            attackerNature: "いじっぱり",
            defenderNature: "がんばりや",
        }
        const scovillain = {
            ...natures,
            defender: "メガスコヴィラン",
            defenderSp: "h32",
        }
        const technicianScizor = {
            ...natures,
            defenderSp: "0,0,0,0,0,0",
            attacker: "ハッサム",
            attackerAbility: "テクニシャン",
            attackerSp: "HA",
        }

        it.each<[string, string, CalcOptions, string, string]>([
            [
                "とびだすハバネロの相手へのダブルウイング",
                "ダブルウイング",
                {
                    ...scovillain,
                    attacker: "プテラ",
                    attackerAbility: "プレッシャー",
                    attackerSp: "AS",
                },
                "111 - 135",
                "確定 2 発",
            ],
            [
                "とびだすハバネロの相手へのスケイルショット3発",
                "スケイルショット",
                {
                    ...scovillain,
                    attacker: "ガブリアス",
                    attackerSp: "AS",
                    hits: "3",
                },
                "53 - 65",
                "確定 4 発 / 乱数 3 発 (90.5%)",
            ],
            [
                "ミイラの相手へのダブルウイング",
                "ダブルウイング",
                { ...technicianScizor, defender: "デスカーン" },
                "47 - 57",
                "確定 3 発",
            ],
            [
                "さまようたましいの相手へのダブルウイング",
                "ダブルウイング",
                { ...technicianScizor, defender: "デスバーン" },
                "47 - 57",
                "確定 3 発",
            ],
        ])("%sは、2発目からの変化を反映した範囲と確定数を出すこと", (_name, moveId, options, expectedRange, expectedKnockOut) => {
            const { stdout, exitCode } = runCalc(moveId, options, "ja")
            const [, range, knockOut] = stdout.split("\n")
            expect(range?.startsWith(`${expectedRange} (`)).toBe(true)
            expect(knockOut).toBe(expectedKnockOut)
            expect(exitCode).toBe(0)
        })
    })

    describe("連続技の途中で天候・フィールド・能力・持ち物・残りHPが変わる計算", () => {
        const unboosted = {
            defenderNature: "がんばりや",
            defenderSp: "0,0,0,0,0,0",
        }
        const adamant = {
            ...unboosted,
            attackerNature: "いじっぱり",
            attackerSp: "AS",
        }

        it.each<[string, string, CalcOptions, string]>([
            [
                "すなはきの相手へのみずしゅりけん",
                "みずしゅりけん",
                {
                    ...unboosted,
                    attacker: "ゲッコウガ",
                    attackerAbility: "げきりゅう",
                    attackerNature: "ひかえめ",
                    attackerSp: "CS",
                    defender: "サダイジャ",
                    defenderAbility: "すなはき",
                    weather: "あめ",
                    hits: "3",
                },
                "114 - 146",
            ],
            [
                "すなはきの相手へのロックブラスト",
                "ロックブラスト",
                {
                    ...adamant,
                    attacker: "ドリュウズ",
                    attackerAbility: "すなのちから",
                    defender: "サダイジャ",
                    defenderAbility: "すなはき",
                    hits: "3",
                },
                "25 - 30",
            ],
            [
                "こぼれダネの相手へのタネマシンガン",
                "タネマシンガン",
                {
                    ...adamant,
                    attacker: "ロズレイド",
                    defender: "オリーヴァ",
                    defenderAbility: "こぼれダネ",
                    hits: "3",
                },
                "33 - 39",
            ],
            [
                "こぼれダネの相手へのおやこあいのじしん",
                "じしん",
                {
                    ...adamant,
                    attacker: "メガガルーラ",
                    defender: "オリーヴァ",
                    defenderAbility: "こぼれダネ",
                },
                "37 - 44",
            ],
            [
                "ぬめぬめの相手へのまけんきのダブルウイング",
                "ダブルウイング",
                {
                    ...adamant,
                    attacker: "カモネギ",
                    attackerAbility: "まけんき",
                    defender: "ヌメルゴン",
                    defenderAbility: "ぬめぬめ",
                },
                "119 - 142",
            ],
            [
                "さまようたましいの相手へのいかくのダブルウイング",
                "ダブルウイング",
                {
                    ...adamant,
                    attacker: "ボーマンダ",
                    attackerAbility: "いかく",
                    defender: "デスバーン",
                },
                "47 - 58",
            ],
            [
                "ふうせんの相手へのミストフィールドでのスケイルショット",
                "スケイルショット",
                {
                    ...adamant,
                    attacker: "ガブリアス",
                    defender: "ヒードラン",
                    defenderItem: "ふうせん",
                    terrain: "ミストフィールド",
                    hits: "3",
                },
                "24 - 28",
            ],
            [
                "ゴツゴツメットの相手へのおやこあいのきしかいせい",
                "きしかいせい",
                {
                    ...adamant,
                    attacker: "メガガルーラ",
                    attackerCurrentHp: "90",
                    defender: "アーマーガア",
                    defenderItem: "ゴツゴツメット",
                },
                "35 - 43",
            ],
        ])("%sは、途中の変化を反映した範囲を出すこと", (_name, moveId, options, expectedRange) => {
            const { stdout, exitCode } = runCalc(moveId, options, "ja")
            const [, range] = stdout.split("\n")
            expect(range?.startsWith(`${expectedRange} (`)).toBe(true)
            expect(exitCode).toBe(0)
        })

        it("JSONの乱数と確定数にも、途中の変化を反映すること", () => {
            const { summary, knockOut } = JSON.parse(
                runCalc(
                    "みずしゅりけん",
                    {
                        ...unboosted,
                        attacker: "ゲッコウガ",
                        attackerAbility: "げきりゅう",
                        attackerNature: "ひかえめ",
                        attackerSp: "CS",
                        defender: "サダイジャ",
                        defenderAbility: "すなはき",
                        weather: "あめ",
                        hits: "3",
                        json: true,
                    },
                    "ja",
                ).stdout,
            )
            expect(summary).toMatchObject({ minDamage: 114, maxDamage: 146 })
            // サダイジャの HP は 147 なので、途中の変化を反映しないと 1 発で倒れる
            expect(knockOut).toMatchObject({
                guaranteedHits: 2,
                possibleHits: 2,
            })
        })
    })

    it.each<[string, Partial<CalcOptions>, string, string]>([
        [
            "回数を省くと1回目から",
            {},
            "73 - 87 (27.3% - 32.6%)",
            "確定 4 発 / 乱数 3 発 (99.1%)",
        ],
        [
            "--consecutive-uses 2では2回目から",
            { consecutiveUses: "2" },
            "88 - 104 (33.0% - 39.0%)",
            "確定 3 発",
        ],
    ])("メトロノームの確定数は、%s倍率を上げて数え、前提の行を出さないこと", (_name, options, expectedRange, expectedKnockOut) => {
        const [, range, knockOut, ...rest] = runCalc(
            "じしん",
            {
                attacker: "ガブリアス",
                attackerNature: "がんばりや",
                attackerSp: "0,0,0,0,0,0",
                attackerAbility: "さめはだ",
                attackerItem: "メトロノーム",
                defender: "カビゴン",
                defenderNature: "がんばりや",
                defenderAbility: "めんえき",
                defenderSp: "h32,b32",
                ...options,
            },
            "ja",
        ).stdout.split("\n")
        expect(range).toBe(expectedRange)
        expect(knockOut).toBe(expectedKnockOut)
        expect(rest).toStrictEqual(["急所率: 1/24（ランク 0）"])
    })

    describe("技の途中でぶきようが無くなる攻撃側のメトロノーム", () => {
        const statePremiseLine =
            "前提: この攻撃は当てたあとに補正が変わり、2 回目からダメージが変わるが、1 回目のダメージが 2 回目以降も続くものとして数える"
        const klutzLopunny: CalcOptions = {
            attacker: "ミミロップ",
            attackerNature: "がんばりや",
            attackerSp: "a32",
            attackerAbility: "ぶきよう",
            attackerItem: "メトロノーム",
            defender: "デスカーン",
            defenderNature: "がんばりや",
            defenderSp: "h32,b32",
            defenderAbility: "ミイラ",
        }

        // 相手の HP はどれも 165 で、使用ごとの範囲の和と比べて確定数を求める
        it.each<[string, Partial<CalcOptions>, string, string, boolean]>([
            // 使用ごとに 32〜39、37〜46、42〜52、49〜58、54〜64。4 回の和は 160〜195、3 回の最大は 137、5 回の最小は 214
            [
                "ミイラの相手",
                {},
                "32 - 39",
                "確定 5 発 / 乱数 4 発 (99.9%)",
                true,
            ],
            // 3 回の最大は 156、4 回の最小は 182
            [
                "2回目から数えるミイラの相手",
                { consecutiveUses: "2" },
                "37 - 46",
                "確定 4 発",
                true,
            ],
            // 使用ごとに 64〜78、74〜91、86〜103。2 回の和は 138〜169、3 回の最小は 224
            [
                "さまようたましいの相手",
                { defender: "デスバーン", defenderAbility: "さまようたましい" },
                "64 - 78",
                "確定 3 発 / 乱数 2 発 (0.1% 未満)",
                true,
            ],
            // ぶきようが無くなったあとの攻撃が無く、どの使用も 5〜7 になる
            [
                "1発だけ当てるミイラの相手",
                { hits: "1" },
                "5 - 7",
                "確定 33 発 / 乱数 24 発 (0.1% 未満)",
                true,
            ],
            // ぶきようのままなので、どの使用も 32〜39 になる
            [
                "特性の無い相手",
                { defenderAbility: "none" },
                "32 - 39",
                "確定 6 発 / 乱数 5 発 (99.9% 超)",
                false,
            ],
        ])("%sへのトリプルアクセルで、確定数と前提の行が合うこと", (_name, options, expectedRange, expectedKnockOut, showsPremise) => {
            const [, range, knockOut, ...rest] = runCalc(
                "トリプルアクセル",
                { ...klutzLopunny, ...options },
                "ja",
            ).stdout.split("\n")
            expect(range?.startsWith(`${expectedRange} (`)).toBe(true)
            expect(knockOut).toBe(expectedKnockOut)
            expect(rest.includes(statePremiseLine)).toBe(showsPremise)
        })

        it("--turnsの倒せる確率も、使用ごとに上がる倍率で数えること", () => {
            expect(
                runCalc(
                    "トリプルアクセル",
                    { ...klutzLopunny, turns: "4" },
                    "ja",
                ).stdout.split("\n"),
            ).toContain("4 回の使用までに倒せる確率: 99.9%")
        })

        it("jsonのdamagePremiseにfirst-use-state-repeatsを出すこと", () => {
            expect(
                JSON.parse(
                    runCalc(
                        "トリプルアクセル",
                        { ...klutzLopunny, json: true },
                        "ja",
                    ).stdout,
                ).damagePremise,
            ).toBe("first-use-state-repeats")
        })
    })

    it("がんじょうの防御側は確定数が1発増えること", () => {
        const parsed = JSON.parse(
            runCalc(
                "Zen-Headbutt",
                {
                    attacker: "Metagross",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "Clear-Body",
                    defender: "Pikachu",
                    defenderNature: "Timid",
                    defenderSp: "2,0,0,32,0,32",
                    defenderAbility: "Sturdy",
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.knockOut).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("みがわりの防御側は1回目の使用で倒れないこと", () => {
        const parsed = JSON.parse(
            runCalc(
                "Zen-Headbutt",
                {
                    attacker: "Metagross",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "Clear-Body",
                    defender: "Pikachu",
                    defenderNature: "Timid",
                    defenderSp: "2,0,0,32,0,32",
                    defenderAbility: "Speed-Boost",
                    defenderCurrentHp: "84",
                    defenderSubstitute: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.knockOut).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("こらえるの防御側は1回目の使用をHP1で耐えること", () => {
        const parsed = JSON.parse(
            runCalc(
                "Zen-Headbutt",
                {
                    attacker: "Metagross",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "Clear-Body",
                    defender: "Pikachu",
                    defenderNature: "Timid",
                    defenderSp: "2,0,0,32,0,32",
                    defenderAbility: "Speed-Boost",
                    defenderEndured: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.knockOut).toStrictEqual({
            guaranteedHits: 2,
            possibleHits: 2,
            possibleHitsProbability: 1,
        })
    })

    it("ステルスロックを指定すると定数ダメージの行を足すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, stealthRock: true },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (15.2%)",
                premiseLine,
                luminaCrashCriticalHit,
                "1 回目の使用の前の定数ダメージ: ステルスロック -13",
                "1 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("同じ定数ダメージが続く回を1行にまとめること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defenderBound: true },
                "ja",
            ).stdout,
        ).toBe(
            [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 4 発",
                premiseLine,
                luminaCrashCriticalHit,
                "1 回目の使用の前の定数ダメージ: なし",
                "1〜4 回目の使用のあとの定数ダメージ: バインド -26",
                "5 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
        )
    })

    it.each([
        ["どく", "poison"],
        ["もうどく", "badly-poisoned"],
        ["やけど", "burn"],
    ])("あめのうるおいボディでは%sのダメージを確定数にも定数ダメージの行にも出さないこと", (_, defenderStatus) => {
        const { stdout, exitCode } = runCalc(
            "じしん",
            {
                attacker: "ガブリアス",
                attackerNature: "Hardy",
                attackerSp: "0,0,0,0,0,0",
                attackerAbility: "さめはだ",
                defender: "シャワーズ",
                defenderNature: "Hardy",
                defenderAbility: "うるおいボディ",
                defenderSp: "h32,b32",
                defenderStatus,
                weather: "Rain",
                residualDamage: true,
            },
            "ja",
        )
        const lines = stdout.split("\n")
        expect(exitCode).toBe(0)
        expect(lines).toEqual(
            expect.arrayContaining([
                "76 - 90 (32.1% - 38.0%)",
                "確定 4 発 / 乱数 3 発 (92.6%)",
                "1 回目の使用の前の定数ダメージ: なし",
                "1 回目以降の使用のあとの定数ダメージ: なし",
            ]),
        )
    })

    it("定数ダメージを指定するとjsonにresidualDamageを足すこと", () => {
        expect(
            Object.keys(
                JSON.parse(
                    runCalc(
                        "Lumina-Crash",
                        {
                            ...baseOptions,
                            residualDamage: true,
                            json: true,
                        },
                        "ja",
                    ).stdout,
                ),
            ),
        ).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "damagePremise",
            "critical",
            "residualDamage",
        ])
    })

    it("jsonのresidualDamageは出どころつきの列であること", () => {
        expect(
            JSON.parse(
                runCalc(
                    "Lumina-Crash",
                    {
                        ...baseOptions,
                        stealthRock: true,
                        json: true,
                    },
                    "ja",
                ).stdout,
            ).residualDamage,
        ).toStrictEqual({
            beforeFirstUse: [{ effectId: "stealth-rock", hpChange: -13 }],
            betweenUses: [
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
                [],
            ],
        })
    })

    it("メガストーンを持たせた攻撃側がメガシンカ後で計算されること", () => {
        const absolWithAbsoliteZ: CalcOptions = {
            attacker: "Absol",
            attackerNature: "Adamant",
            attackerSp: "2,32,0,0,0,32",
            attackerItem: "Absolite-Z",
            defender: "Hippowdon",
            defenderNature: "Impish",
            defenderSp: "32,0,2,0,32,0",
            defenderAbility: "Sand-Stream",
            json: true,
        }

        const parsed = JSON.parse(
            runCalc("Night-Slash", absolWithAbsoliteZ, "ja").stdout,
        )

        expect(parsed.rolls).toStrictEqual([
            87, 88, 90, 90, 91, 93, 93, 94, 96, 96, 97, 99, 99, 100, 102, 103,
        ])
    })

    describe("ゲッコウガ(きずなへんげ)のメガシンカ", () => {
        const battleBondGreninja = "ゲッコウガ(きずなへんげ)"
        const megaGreninjaSpeed = 213
        // HP 166 に 2 発で届くのは、16 個の乱数の組のうち 82 と 84、84 と 82、84 と 84 の 3 通り
        const twoHitKnockOutProbability = 3 / 16 ** 2
        const damageRangeBeforeMega = { minDamage: 58, maxDamage: 70 }
        const battleBondGreninjaAttacksDragonite: CalcOptions = {
            attacker: battleBondGreninja,
            attackerNature: "おくびょう",
            attackerSp: "CS",
            attackerItem: "ゲッコウガナイト",
            defender: "カイリュー",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "せいしんりょく",
            json: true,
        }
        const jolteonAttacksBattleBondGreninja: CalcOptions = {
            attacker: "サンダース",
            attackerNature: "Hardy",
            attackerSp: "CS",
            attackerAbility: "ちくでん",
            defender: battleBondGreninja,
            defenderNature: "おくびょう",
            defenderSp: "CS",
            defenderItem: "ゲッコウガナイト",
            defenderMove: "あくのはどう",
            json: true,
        }

        it("ゲッコウガナイトを持たせた攻撃側がメガゲッコウガの能力で計算されること", () => {
            const parsed = JSON.parse(
                runCalc(
                    "あくのはどう",
                    battleBondGreninjaAttacksDragonite,
                    "ja",
                ).stdout,
            )

            expect(parsed.rolls).toStrictEqual([
                70, 72, 72, 73, 73, 75, 75, 76, 78, 78, 79, 79, 81, 81, 82, 84,
            ])
            expect(parsed.knockOut).toStrictEqual({
                guaranteedHits: 3,
                possibleHits: 2,
                possibleHitsProbability: twoHitKnockOutProbability,
            })
        })

        it("攻撃側の計算結果と行動順が通常のゲッコウガと一致すること", () => {
            const options: CalcOptions = {
                ...battleBondGreninjaAttacksDragonite,
                defenderMove: "りゅうのまい",
            }

            const actual = runCalc("あくのはどう", options, "ja")

            expect(actual.stdout).toBe(
                runCalc(
                    "あくのはどう",
                    { ...options, attacker: "ゲッコウガ" },
                    "ja",
                ).stdout,
            )
            expect(JSON.parse(actual.stdout).turnOrder.attackerSpeed).toBe(
                megaGreninjaSpeed,
            )
        })

        it("防御側の計算結果と行動順が通常のゲッコウガと一致すること", () => {
            const actual = runCalc(
                "10まんボルト",
                jolteonAttacksBattleBondGreninja,
                "ja",
            )

            expect(actual.stdout).toBe(
                runCalc(
                    "10まんボルト",
                    {
                        ...jolteonAttacksBattleBondGreninja,
                        defender: "ゲッコウガ",
                    },
                    "ja",
                ).stdout,
            )
            const parsed = JSON.parse(actual.stdout)
            expect(parsed.defender.pokemonId).toBe("Mega-Greninja")
            expect(parsed.turnOrder.defenderSpeed).toBe(megaGreninjaSpeed)
        })

        it("ゲッコウガナイトを持たせなければメガシンカ前の能力で計算されること", () => {
            const { attackerItem: _, ...withoutItem } =
                battleBondGreninjaAttacksDragonite

            const parsed = JSON.parse(
                runCalc("あくのはどう", withoutItem, "ja").stdout,
            )

            expect(parsed.attacker.pokemonId).toBe("Greninja-Battle-Bond")
            expect(parsed.summary).toMatchObject(damageRangeBeforeMega)
            expect(parsed.knockOut).toStrictEqual({
                guaranteedHits: 3,
                possibleHits: 3,
                possibleHitsProbability: 1,
            })
        })
    })

    it("ほのお威力アップ状態を指定するとメガシンカ後でもほのお技の特攻が1.5倍になること", () => {
        const houndoomWithHoundoominite: CalcOptions = {
            attacker: "Houndoom",
            attackerNature: "Timid",
            attackerSp: "2,0,0,32,0,32",
            attackerItem: "Houndoominite",
            attackerFireBoosted: true,
            defender: "Hippowdon",
            defenderNature: "Impish",
            defenderSp: "32,0,2,0,32,0",
            defenderAbility: "Sand-Stream",
            json: true,
        }

        const parsed = JSON.parse(
            runCalc("Flamethrower", houndoomWithHoundoominite, "ja").stdout,
        )

        expect(parsed.rolls).toStrictEqual([
            118, 118, 120, 121, 123, 124, 126, 127, 129, 130, 132, 133, 135,
            136, 138, 139,
        ])
    })

    describe("スロースタートの解除", () => {
        const regigigas = {
            nature: "Hardy",
            sp: "0,0,0,0,0,0",
            ability: "Slow-Start",
        }
        const tyranitar = {
            nature: "Hardy",
            sp: "0,0,0,0,0,0",
            ability: "Sand-Stream",
        }
        const regigigasAttacksTyranitar: CalcOptions = {
            attacker: "Regigigas",
            attackerNature: regigigas.nature,
            attackerSp: regigigas.sp,
            attackerAbility: regigigas.ability,
            defender: "Tyranitar",
            defenderNature: tyranitar.nature,
            defenderSp: tyranitar.sp,
            defenderAbility: tyranitar.ability,
            json: true,
        }
        const tyranitarAttacksRegigigas: CalcOptions = {
            attacker: "Tyranitar",
            attackerNature: tyranitar.nature,
            attackerSp: tyranitar.sp,
            attackerAbility: tyranitar.ability,
            defender: "Regigigas",
            defenderNature: regigigas.nature,
            defenderSp: regigigas.sp,
            defenderAbility: regigigas.ability,
            defenderMove: "Crush-Grip",
            json: true,
        }

        it("攻撃側の解除を指定しなければ物理技のこうげきが半分のままであること", () => {
            const parsed = JSON.parse(
                runCalc("Crush-Grip", regigigasAttacksTyranitar, "ja").stdout,
            )

            // こうげき 180 を半分の 90 にし、ぼうぎょ 130 のバンギラスに威力 120 で当てた値
            expect(parsed.rolls).toStrictEqual([
                24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27, 27, 27, 27, 27, 28,
            ])
        })

        it("攻撃側の解除を指定すると物理技のこうげきが半分にならないこと", () => {
            const parsed = JSON.parse(
                runCalc(
                    "Crush-Grip",
                    {
                        ...regigigasAttacksTyranitar,
                        attackerSlowStartEnded: true,
                    },
                    "ja",
                ).stdout,
            )

            // こうげき 180 のまま、ぼうぎょ 130 のバンギラスに威力 120 で当てた値
            expect(parsed.rolls).toStrictEqual([
                47, 48, 48, 49, 49, 50, 51, 51, 51, 52, 53, 54, 54, 54, 55, 56,
            ])
        })

        it("防御側の解除を指定しなければ防御側の素早さが半分のまま後に動くこと", () => {
            const parsed = JSON.parse(
                runCalc("Crunch", tyranitarAttacksRegigigas, "ja").stdout,
            )

            // バンギラスの素早さ 81 に対し、レジギガスは 120 を半分にした 60
            expect(parsed.turnOrder).toStrictEqual({
                attackerPriority: 0,
                defenderPriority: 0,
                attackerSpeed: 81,
                defenderSpeed: 60,
                attackerMovingBeforeDefenderProbability: 1,
            })
        })

        it("防御側の解除を指定すると防御側の素早さが戻って先に動くこと", () => {
            const parsed = JSON.parse(
                runCalc(
                    "Crunch",
                    {
                        ...tyranitarAttacksRegigigas,
                        defenderSlowStartEnded: true,
                    },
                    "ja",
                ).stdout,
            )

            expect(parsed.turnOrder).toStrictEqual({
                attackerPriority: 0,
                defenderPriority: 0,
                attackerSpeed: 81,
                defenderSpeed: 120,
                attackerMovingBeforeDefenderProbability: 0,
            })
        })
    })

    describe("とくせいを省いた側", () => {
        const garchompOnMetagross: CalcOptions = {
            attacker: "ガブリアス",
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            defender: "メタグロス",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
        }
        const azumarillDefender: CalcOptions = {
            ...baseOptions,
            attacker: "Charizard",
            attackerNature: "Modest",
            attackerSp: "0,0,0,32,2,32",
            attackerAbility: "Blaze",
            defender: "Azumarill",
            defenderNature: "Bold",
            defenderSp: "32,0,32,0,2,0",
        }
        const { defenderAbility: _, ...withoutDefenderAbility } =
            azumarillDefender
        const rollsOf = (options: CalcOptions) =>
            JSON.parse(
                runCalc("Flamethrower", { ...options, json: true }, "ja")
                    .stdout,
            ).rolls

        it("ポケモンの 1 つ目の特性で計算して、警告ではなく使った特性の情報を出すこと", () => {
            // すながくれ・クリアボディはどちらもじしんのダメージに効かない
            expect(runCalc("じしん", garchompOnMetagross, "ja")).toStrictEqual({
                stdout: [
                    "116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138",
                    "116 - 138 (74.8% - 89.0%)",
                    "確定 2 発",
                    "急所率: 1/24（ランク 0）",
                ].join("\n"),
                stderr: [
                    "情報: 攻撃側のガブリアスは特性が指定されていないので、1 つ目の特性のすながくれで計算した（持てる特性: すながくれ、さめはだ）。",
                    "情報: 防御側のメタグロスは特性が指定されていないので、1 つ目の特性のクリアボディで計算した（持てる特性: クリアボディ、ライトメタル）。",
                ].join("\n"),
                exitCode: 0,
            })
        })

        it("jsonでは使った特性の情報を標準エラーにJSONで1行ずつ出すこと", () => {
            const result = runCalc(
                "じしん",
                { ...garchompOnMetagross, json: true },
                "ja",
            )

            expect(
                result.stderr.split("\n").map((line) => JSON.parse(line)),
            ).toStrictEqual([
                {
                    info: {
                        message:
                            "攻撃側のガブリアスは特性が指定されていないので、1 つ目の特性のすながくれで計算した（持てる特性: すながくれ、さめはだ）。",
                    },
                },
                {
                    info: {
                        message:
                            "防御側のメタグロスは特性が指定されていないので、1 つ目の特性のクリアボディで計算した（持てる特性: クリアボディ、ライトメタル）。",
                    },
                },
            ])
            expect(result.exitCode).toBe(0)
        })

        it("英語では使った特性の情報を英語名とInfoの接頭で出すこと", () => {
            expect(runCalc("じしん", garchompOnMetagross, "en").stderr).toBe(
                [
                    "Info: attacker (Garchomp) has no ability given; calculated with Sand Veil, the first of Sand Veil, Rough Skin.",
                    "Info: defender (Metagross) has no ability given; calculated with Clear Body, the first of Clear Body, Light Metal.",
                ].join("\n"),
            )
        })

        it("特性を明示した側と持てる特性が 1 つの側には情報を出さないこと", () => {
            expect(
                runCalc(
                    "10まんボルト",
                    {
                        ...garchompOnMetagross,
                        attacker: "ウォッシュロトム",
                        defenderAbility: "ライトメタル",
                    },
                    "ja",
                ).stderr,
            ).toBe("")
        })

        it("持てない特性を明示すると計算したうえで警告を出し、終了コードは0のままにすること", () => {
            const result = runCalc(
                "じしん",
                { ...garchompOnMetagross, attackerAbility: "いかく" },
                "ja",
            )

            expect(result.stdout.split("\n")[1]).toBe(
                "116 - 138 (74.8% - 89.0%)",
            )
            expect(result.stderr).toBe(
                [
                    "情報: 防御側のメタグロスは特性が指定されていないので、1 つ目の特性のクリアボディで計算した（持てる特性: クリアボディ、ライトメタル）。",
                    "警告: 攻撃側のガブリアスはいかくを特性に持てない。",
                ].join("\n"),
            )
            expect(result.exitCode).toBe(0)
        })

        it("メガストーンでメガシンカするときはメガシンカ後の姿の特性を明示しても警告を出さないこと", () => {
            expect(
                runCalc(
                    "かえんほうしゃ",
                    {
                        ...garchompOnMetagross,
                        attacker: "リザードン",
                        attackerAbility: "ひでり",
                        attackerItem: "リザードナイトY",
                        defenderAbility: "クリアボディ",
                    },
                    "ja",
                ).stderr,
            ).toBe("")
        })

        it("メガストーンを持たせてもメガシンカ前のポケモンもメガシンカ後の姿も持てない特性なら警告を出すこと", () => {
            expect(
                runCalc(
                    "じしん",
                    {
                        ...garchompOnMetagross,
                        attackerAbility: "いかく",
                        attackerItem: "ガブリアスナイト",
                        defenderAbility: "クリアボディ",
                    },
                    "ja",
                ).stderr,
            ).toBe("警告: 攻撃側のガブリアスはいかくを特性に持てない。")
        })

        it("英語では持てない特性の警告を英語名で出すこと", () => {
            expect(
                runCalc(
                    "じしん",
                    {
                        ...garchompOnMetagross,
                        attackerAbility: "いかく",
                        defenderAbility: "none",
                    },
                    "en",
                ).stderr,
            ).toBe(
                "Warning: attacker (Garchomp) does not have Intimidate as an ability.",
            )
        })

        it("情報を警告より先に出すこと", () => {
            expect(
                runCalc(
                    "ルミナコリジョン",
                    { ...garchompOnMetagross, attackerAbility: "さめはだ" },
                    "ja",
                ).stderr,
            ).toBe(
                [
                    "情報: 防御側のメタグロスは特性が指定されていないので、1 つ目の特性のクリアボディで計算した（持てる特性: クリアボディ、ライトメタル）。",
                    "警告: 攻撃側のガブリアスは ルミナコリジョンを覚えない。",
                ].join("\n"),
            )
        })

        it("jsonでは計算に使った 1 つ目の特性のIDを出すこと", () => {
            const parsed = JSON.parse(
                runCalc("じしん", { ...garchompOnMetagross, json: true }, "ja")
                    .stdout,
            )

            expect(parsed.attacker.abilityId).toBe("Sand-Veil")
            expect(parsed.defender.abilityId).toBe("Clear-Body")
        })

        it("1 つ目の特性がダメージに効くときはその特性で計算すること", () => {
            // マリルリの 1 つ目の特性はあついしぼうで、ほのお技の攻撃が半分になる
            expect(rollsOf(withoutDefenderAbility)).toStrictEqual(
                rollsOf({ ...azumarillDefender, defenderAbility: "Thick-Fat" }),
            )
            expect(rollsOf(withoutDefenderAbility).at(-1)).toBeLessThan(
                rollsOf({ ...azumarillDefender, defenderAbility: "none" }).at(
                    -1,
                ),
            )
        })
    })

    it("メガシンカでとくせいが決まる側には警告を出さないこと", () => {
        const { attackerAbility: _, ...withoutAttackerAbility } = baseOptions
        expect(
            runCalc(
                "Night-Slash",
                {
                    ...withoutAttackerAbility,
                    attacker: "Absol",
                    attackerItem: "Absolite-Z",
                },
                "ja",
            ).stderr,
        ).toBe("")
    })

    it("攻撃側が覚えない技は計算したうえで標準エラーに警告を出すこと", () => {
        const result = runCalc("Night-Slash", baseOptions, "ja")

        expect(result.stdout).not.toBe("")
        expect(result.stderr).toBe(
            "警告: 攻撃側のクエスパトラは つじぎりを覚えない。",
        )
        expect(result.exitCode).toBe(0)
    })

    it("jsonの覚えない技の警告は標準エラーにJSONで出すこと", () => {
        expect(
            JSON.parse(
                runCalc("Night-Slash", { ...baseOptions, json: true }, "ja")
                    .stderr,
            ),
        ).toStrictEqual({
            warning: {
                message: "攻撃側のクエスパトラは つじぎりを覚えない。",
            },
        })
    })

    it("防御側が覚えない防御側の技にも警告を出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Thunderbolt",
                },
                "ja",
            ).stderr,
        ).toBe("警告: 防御側のカバルドンは 10まんボルトを覚えない。")
    })

    it.each([
        "わるあがき",
        "Struggle",
    ])("どのポケモンも使える%sは計算したうえで覚えない技の警告を出さないこと", (move) => {
        const result = runCalc(move, baseOptions, "ja")

        expect(result.stdout).not.toBe("")
        expect(result.stderr).toBe("")
        expect(result.exitCode).toBe(0)
    })

    it("防御側の技のわるあがきにも覚えない技の警告を出さないこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defenderMove: "わるあがき" },
                "ja",
            ).stderr,
        ).toBe("")
    })

    it.each([
        ["attacker", "ネイティオ"],
        ["attacker", "Xatu"],
        ["defender", "ネイティオ"],
        ["defender", "Xatu"],
    ] as const)("%sに使えないポケモンの%sを指定すると存在しないポケモンと同じエラーになること", (side, name) => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, [side]: name }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: `ポケモンが見つからない: ${name}`,
            exitCode: EXIT_INPUT_ERROR,
        })
    })

    describe("天候で姿が変わるポワルン", () => {
        const rangeLineOf = (move: string, options: CalcOptions) =>
            runCalc(move, options, "ja").stdout.split("\n")[1]
        const weatherBallByCastform: CalcOptions = {
            attacker: "ポワルン",
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            defender: "ガブリアス",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            weather: "にほんばれ",
        }

        it("晴れのウェザーボールはほのおタイプのタイプ一致の範囲になること", () => {
            expect(
                rangeLineOf("ウェザーボール", weatherBallByCastform),
            ).toMatch(/^36 - 43 /)
        })

        it("天候の効果を消すと晴れでもノーマルタイプのままの範囲になること", () => {
            expect(
                rangeLineOf("ウェザーボール", {
                    ...weatherBallByCastform,
                    weatherNegated: true,
                }),
            ).toMatch(/^25 - 30 /)
        })

        it("雨のハイドロカノンをみずタイプとして半減で受ける範囲になること", () => {
            expect(
                rangeLineOf("ハイドロカノン", {
                    attacker: "ダイケンキ",
                    attackerNature: "Hardy",
                    attackerSp: "0,0,0,0,0,0",
                    defender: "ポワルン",
                    defenderNature: "おだやか",
                    defenderSp: "d2",
                    weather: "あめ",
                }),
            ).toMatch(/^80 - 95 /)
        })
    })

    describe("攻撃側の味方のきんちょうかん", () => {
        const weavileOnMetagross: CalcOptions = {
            attacker: "マニューラ",
            attackerNature: "いじっぱり",
            attackerSp: "a32",
            attackerAbility: "プレッシャー",
            defender: "メタグロス",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "クリアボディ",
            defenderItem: "ナモのみ",
            battleFormat: "doubles",
        }
        const scizorOnSylveon: Partial<CalcOptions> = {
            attacker: "ハッサム",
            attackerAbility: "テクニシャン",
            defender: "ニンフィア",
            defenderAbility: "メロメロボディ",
            defenderItem: "リリバのみ",
        }
        const linesOf = (move: string, options: Partial<CalcOptions> = {}) =>
            runCalc(
                move,
                { ...weavileOnMetagross, ...options },
                "ja",
            ).stdout.split("\n")

        it.each<[string, string, Partial<CalcOptions>, string, string]>([
            [
                "ナモのみの相手へのはたきおとす",
                "はたきおとす",
                {},
                "69 - 82 ",
                "138 - 164 ",
            ],
            [
                "ナモのみの相手へのつじぎり",
                "つじぎり",
                {},
                "51 - 60 ",
                "102 - 120 ",
            ],
            [
                "リリバのみの相手へのテクニシャンのバレットパンチ",
                "バレットパンチ",
                scizorOnSylveon,
                "81 - 96 ",
                "162 - 192 ",
            ],
        ])("%sの範囲が指定の有無に応じた値になること", (_name, move, options, withoutAlly, withAlly) => {
            expect(linesOf(move, options)).toContainEqual(
                expect.stringMatching(new RegExp(`^${withoutAlly}`)),
            )
            expect(
                linesOf(move, { ...options, unnerveAlly: true }),
            ).toContainEqual(expect.stringMatching(new RegExp(`^${withAlly}`)))
        })

        it("指定するとオボンのみの回復を確定数と確率に含めないこと", () => {
            const sitrusBerryHolder: Partial<CalcOptions> = {
                attackerNature: "Hardy",
                attackerSp: "a16",
                defenderItem: "オボンのみ",
                turns: "2",
            }
            const range = expect.stringMatching(/^84 - 102 /)
            const withoutAlly = linesOf("つじぎり", sitrusBerryHolder)
            const withAlly = linesOf("つじぎり", {
                ...sitrusBerryHolder,
                unnerveAlly: true,
            })

            expect(withoutAlly).toContainEqual(range)
            expect(withAlly).toContainEqual(range)
            // 最大 HP は 155。オボンのみで 38 回復すると、2 回で倒せるのは 256 通りのうち 33 通りになる
            expect(withoutAlly).toContain("確定 3 発 / 乱数 2 発 (12.9%)")
            // 最小ダメージ 84 の 2 回分の 168 が最大 HP を上回る
            expect(withAlly).toContain("確定 2 発")
        })
    })

    describe("場のほかのポケモンのフェアリーオーラ", () => {
        const RANGE_LINE_INDEX = 1
        const KNOCK_OUT_LINE_INDEX = 2
        const gardevoirOnGarchomp: CalcOptions = {
            attacker: "サーナイト",
            attackerNature: "ひかえめ",
            attackerSp: "c32",
            attackerAbility: "シンクロ",
            defender: "ガブリアス",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "さめはだ",
            battleFormat: "doubles",
        }
        const megaGardevoir: Partial<CalcOptions> = {
            attacker: "メガサーナイト",
            attackerAbility: "フェアリースキン",
        }
        const lineOf = (
            move: string,
            options: Partial<CalcOptions>,
            index: number,
        ) =>
            runCalc(
                move,
                { ...gardevoirOnGarchomp, ...options },
                "ja",
            ).stdout.split("\n")[index]

        it.each<[string, Partial<CalcOptions>, string, string]>([
            ["ムーンフォース", {}, "200 - 236 ", "264 - 312 "],
            ["マジカルシャイン", {}, "126 - 150 ", "168 - 198 "],
            ["サイコキネシス", {}, "94 - 112 ", "94 - 112 "],
            ["ハイパーボイス", megaGardevoir, "206 - 246 ", "276 - 326 "],
        ])("%sの範囲が指定の有無に応じた値になること", (move, options, withoutAura, withAura) => {
            expect(lineOf(move, options, RANGE_LINE_INDEX)).toMatch(
                new RegExp(`^${withoutAura}`),
            )
            expect(
                lineOf(
                    move,
                    { ...options, fairyAuraOnField: true },
                    RANGE_LINE_INDEX,
                ),
            ).toMatch(new RegExp(`^${withAura}`))
        })

        it("指定すると確定数にも倍率を反映すること", () => {
            // ガブリアスの HP は 183。指定なしの最大 150 では届かず、指定ありの最大 198 で届く
            expect(lineOf("マジカルシャイン", {}, KNOCK_OUT_LINE_INDEX)).toBe(
                "確定 2 発",
            )
            expect(
                lineOf(
                    "マジカルシャイン",
                    { fairyAuraOnField: true },
                    KNOCK_OUT_LINE_INDEX,
                ),
            ).toMatch(/^確定 2 発 \/ 乱数 1 発 /)
        })
    })

    describe("バトルスイッチのギルガルド", () => {
        const shieldOnGardevoir: CalcOptions = {
            attacker: "ギルガルド(シールドフォルム)",
            attackerNature: "ひかえめ",
            attackerSp: "HC",
            defender: "サーナイト",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "シンクロ",
        }
        const attackFormMessage =
            "攻撃側のギルガルド(シールドフォルム)は、バトルスイッチでギルガルド(ブレードフォルム)に変わって攻撃するものとして計算した。"
        const outcomeLinesOf = (options: CalcOptions) =>
            runCalc("シャドーボール", options, "ja")
                .stdout.split("\n")
                .slice(1, 3)

        it.each<[string, Partial<CalcOptions>]>([
            ["特性を省いた", {}],
            ["バトルスイッチを指定した", { attackerAbility: "バトルスイッチ" }],
        ])("%sシールドフォルムは、ブレードフォルムの実数値で計算してそのことを情報に出すこと", (_name, ability) => {
            const options = { ...shieldOnGardevoir, ...ability }
            expect(outcomeLinesOf(options)).toStrictEqual([
                "144 - 170 (100.7% - 118.9%)",
                "確定 1 発",
            ])
            expect(runCalc("シャドーボール", options, "ja")).toMatchObject({
                stderr: `情報: ${attackFormMessage}`,
                exitCode: 0,
            })
        })

        it("英語では姿が変わった情報を英語名で出すこと", () => {
            expect(
                runCalc("シャドーボール", shieldOnGardevoir, "en").stderr,
            ).toBe(
                "Info: attacker (Aegislash (Shield Forme)) was calculated as attacking in the form of Blade Aegislash because of Stance Change.",
            )
        })

        it("姿が変わった情報を、防御側の特性の情報より先に出すこと", () => {
            const { defenderAbility: _, ...withoutDefenderAbility } =
                shieldOnGardevoir
            expect(
                runCalc("シャドーボール", withoutDefenderAbility, "ja").stderr,
            ).toBe(
                [
                    `情報: ${attackFormMessage}`,
                    "情報: 防御側のサーナイトは特性が指定されていないので、1 つ目の特性のシンクロで計算した（持てる特性: シンクロ、トレース、テレパシー）。",
                ].join("\n"),
            )
        })

        it("jsonでは攻撃するときの姿と実数値を足し、attackerは指定した姿のままにすること", () => {
            const result = runCalc(
                "シャドーボール",
                { ...shieldOnGardevoir, json: true },
                "ja",
            )
            expect(JSON.parse(result.stdout)).toMatchObject({
                attacker: {
                    pokemonId: "Aegislash-Shield-Forme",
                    realStats: { h: 167, a: 63, b: 162, c: 112, d: 160, s: 80 },
                },
                attackForm: {
                    pokemonId: "Blade-Aegislash",
                    realStats: { h: 167, a: 144, b: 72, c: 211, d: 70, s: 80 },
                },
            })
            expect(JSON.parse(result.stderr)).toStrictEqual({
                info: { message: attackFormMessage },
            })
        })

        it.each([
            "ふゆう",
            "none",
        ])("特性に %s を指定したシールドフォルムは、指定した姿の実数値で計算すること", (attackerAbility) => {
            expect(
                outcomeLinesOf({ ...shieldOnGardevoir, attackerAbility }),
            ).toStrictEqual(["78 - 92 (54.5% - 64.3%)", "確定 2 発"])
        })

        it.each<[string, string, Partial<CalcOptions>]>([
            [
                "ブレードフォルム",
                "シャドーボール",
                { attacker: "ギルガルド(ブレードフォルム)" },
            ],
            ["特性なし", "シャドーボール", { attackerAbility: "none" }],
            ["変化技", "キングシールド", {}],
            [
                "防御側だけがシールドフォルム",
                "シャドーボール",
                {
                    attacker: "ゲンガー",
                    defender: "ギルガルド(シールドフォルム)",
                    defenderAbility: "バトルスイッチ",
                },
            ],
        ])("%sの計算では、姿が変わった情報もjsonのattackFormも出さないこと", (_name, move, options) => {
            const result = runCalc(
                move,
                { ...shieldOnGardevoir, ...options, json: true },
                "ja",
            )
            expect(result.exitCode).toBe(0)
            expect(result.stderr).not.toContain("変わって攻撃する")
            expect(JSON.parse(result.stdout)).not.toHaveProperty("attackForm")
        })
    })

    describe("イッカネズミの2つのすがた", () => {
        const zeroSp = "0,0,0,0,0,0"
        const heavySlamRollsOf = (defender: string, language: Language) =>
            runCalc(
                "Heavy-Slam",
                {
                    attacker: "Appletun",
                    attackerNature: "Serious",
                    attackerSp: zeroSp,
                    attackerAbility: "Ripen",
                    defender,
                    defenderNature: "Serious",
                    defenderSp: zeroSp,
                    defenderAbility: "Technician",
                },
                language,
            ).stdout.split("\n")[0]
        // タルップルは 13kg なので、2.3kg の 3 びきかぞくには 5 倍以上で威力 120、2.8kg の 4 ひきかぞくには 4 倍以上 5 倍未満で威力 100 になる
        const heavySlamRollsAgainstThree =
            "53 54 54 55 56 56 57 57 58 59 59 60 61 61 62 63"
        const heavySlamRollsAgainstFour =
            "45 45 46 46 47 47 48 48 49 49 50 50 51 51 52 53"

        it.each([
            ["イッカネズミ", "ja", heavySlamRollsAgainstThree],
            ["Maushold", "en", heavySlamRollsAgainstThree],
            ["イッカネズミ(4ひきかぞく)", "ja", heavySlamRollsAgainstFour],
            ["Maushold (Family of Four)", "en", heavySlamRollsAgainstFour],
        ] as const)("13kgのヘビーボンバーを%sに撃つと体重の比で決まる威力のダメージになること", (defender, language, expected) => {
            expect(heavySlamRollsOf(defender, language)).toBe(expected)
        })

        it.each([
            "イッカネズミ(4ひきかぞく)",
            "Maushold (Family of Four)",
        ])("体重に関係しない技では%sを指定しても3びきかぞくと同じ結果になること", (name) => {
            const asAttacker = (attacker: string) =>
                runCalc(
                    "Double-Edge",
                    {
                        ...baseOptions,
                        attacker,
                        attackerNature: "Jolly",
                        attackerSp: "2,32,0,0,0,32",
                        attackerAbility: "Technician",
                    },
                    "ja",
                )
            const asDefender = (defender: string) =>
                runCalc(
                    "Lumina-Crash",
                    {
                        ...baseOptions,
                        defender,
                        defenderNature: "Jolly",
                        defenderSp: "2,32,0,0,0,32",
                        defenderAbility: "Technician",
                    },
                    "ja",
                )
            expect(asAttacker(name)).toStrictEqual(asAttacker("イッカネズミ"))
            expect(asDefender(name)).toStrictEqual(asDefender("イッカネズミ"))
            expect(asAttacker(name).exitCode).toBe(0)
            expect(asDefender(name).exitCode).toBe(0)
        })
    })

    it("表記揺れのあるIDを登録済みのIDとして計算すること", () => {
        expect(
            runCalc(
                "lumina crash",
                {
                    ...baseOptions,
                    attacker: "espathra",
                    attackerNature: "TIMID",
                    attackerAbility: "speed boost",
                    attackerItem: "twisted spoon",
                    defender: "hippowdon",
                    defenderNature: "impish",
                    defenderAbility: "Sand Stream",
                    weather: "sunny",
                    terrain: "psychic terrain",
                    json: true,
                },
                "ja",
            ),
        ).toStrictEqual(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    attackerItem: "Twisted-Spoon",
                    weather: "Sunny",
                    terrain: "Psychic-Terrain",
                    json: true,
                },
                "ja",
            ),
        )
    })

    it("表記揺れのある防御側の技と手持ちも登録済みのIDにすること", () => {
        expect(
            runCalc(
                "Beat-Up",
                {
                    ...baseOptions,
                    party: "garchomp, Mr. Mime",
                    defenderMove: "quick attack",
                },
                "ja",
            ),
        ).toStrictEqual(
            runCalc(
                "Beat-Up",
                {
                    ...baseOptions,
                    party: "Garchomp,Mr-Mime",
                    defenderMove: "Quick-Attack",
                },
                "ja",
            ),
        )
    })

    it("未登録のポケモンは標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defender: "Unknown" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "ポケモンが見つからない: Unknown",
            exitCode: 2,
        })
    })

    it("未登録のIDに近いIDがあれば候補を標準エラーに出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, attacker: "Espatra" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "ポケモンが見つからない: Espatra（候補: クエスパトラ）",
            exitCode: 2,
        })
    })

    it("未登録の技は標準エラーと終了コード2になること", () => {
        expect(runCalc("Unknown", baseOptions, "ja")).toStrictEqual({
            stdout: "",
            stderr: "技が見つからない: Unknown",
            exitCode: 2,
        })
    })

    it("範囲外の回数は標準エラーと終了コード2になること", () => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, hits: "2" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "hits の値が正しくない: 2",
            exitCode: 2,
        })
    })

    it("範囲外の残りHPは標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderCurrentHp: "0",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "currentHp の値が正しくない: 0",
            exitCode: 2,
        })
    })

    it("範囲外のみがわりの残りHPは標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderSubstitute: true,
                    defenderSubstituteHp: "1000",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "substituteHp の値が正しくない: 1000",
            exitCode: 2,
        })
    })

    it("範囲外のまきびしの層は標準エラーと終了コード2になること", () => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, spikes: "4" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "spikesLayers の値が正しくない: 4",
            exitCode: 2,
        })
    })

    it("攻撃しないのに接触を指定すると標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defenderContacts: true },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "defenderContacts の値が正しくない: 攻撃しない",
            exitCode: 2,
        })
    })

    it("範囲外の能力ランクは標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    attackerRanks: "7,0,0,0,0",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "attackerRanks.a の値が正しくない: 7",
            exitCode: 2,
        })
    })

    it("0回の連続使用は標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, consecutiveUses: "0" },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "consecutiveUses の値が正しくない: 0",
            exitCode: 2,
        })
    })

    it("負の被弾回数は標準エラーと終了コード2になること", () => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, timesHit: "-1" }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: "timesHit の値が正しくない: -1",
            exitCode: 2,
        })
    })

    it("負の受けたダメージは標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    damageTakenThisTurn: "-1",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "damageTakenThisTurn の値が正しくない: -1",
            exitCode: 2,
        })
    })

    it("範囲外のたくわえた回数は標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    stockpileCount: "4",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "stockpileCount の値が正しくない: 4",
            exitCode: 2,
        })
    })

    it("未登録の状態異常は標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    attackerStatus: "burnt",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "状態異常が見つからない: burnt（使える値: burn、poison、badly-poisoned、paralysis、sleep、freeze）",
            exitCode: 2,
        })
    })

    it("未知の性別は標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderGender: "unknown",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "性別が見つからない: unknown（使える値: male、female、genderless）",
            exitCode: 2,
        })
    })

    it("jsonの出力が両者と乱数と集計と確定数を持つこと", () => {
        const result = runCalc(
            "Lumina-Crash",
            { ...baseOptions, json: true },
            "ja",
        )

        expect(Object.keys(JSON.parse(result.stdout))).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "damagePremise",
            "critical",
        ])
        expect(result.stderr).toBe("")
        expect(result.exitCode).toBe(0)
    })

    it("jsonの両者は計算に使った育成と実数値を持つこと", () => {
        const parsed = JSON.parse(
            runCalc("Lumina-Crash", { ...baseOptions, json: true }, "ja")
                .stdout,
        )

        expect(parsed.attacker).toStrictEqual({
            pokemonId: "Espathra",
            types: ["Psychic"],
            natureId: "Timid",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            abilityId: "Speed-Boost",
            itemId: null,
            realStats: { h: 202, a: 72, b: 108, c: 121, d: 80, s: 144 },
        })
        expect(parsed.defender).toStrictEqual({
            pokemonId: "Hippowdon",
            types: ["Ground"],
            natureId: "Impish",
            sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
            abilityId: "Sand-Stream",
            itemId: null,
            realStats: { h: 215, a: 132, b: 154, c: 79, d: 124, s: 67 },
        })
    })

    it("jsonのメガストーンを持つ側はメガシンカ後のポケモンととくせいを出すこと", () => {
        const { attackerAbility: _, ...withoutAttackerAbility } = baseOptions
        const parsed = JSON.parse(
            runCalc(
                "Night-Slash",
                {
                    ...withoutAttackerAbility,
                    attacker: "Absol",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerItem: "Absolite-Z",
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.attacker).toMatchObject({
            pokemonId: "Mega-Absol-Z",
            abilityId: "Sharpness",
            itemId: "Absolite-Z",
        })
    })

    it("jsonでとくせいに none を渡した側はとくせいをnullにして警告を出さないこと", () => {
        const result = runCalc(
            "Lumina-Crash",
            { ...baseOptions, defenderAbility: "none", json: true },
            "ja",
        )

        expect(JSON.parse(result.stdout).defender.abilityId).toBeNull()
        expect(result.stderr).toBe("")
    })

    it("jsonでメガストーンを持たせてとくせいに none を渡すとメガシンカ後を特性なしで出すこと", () => {
        const parsed = JSON.parse(
            runCalc(
                "Night-Slash",
                {
                    ...baseOptions,
                    attacker: "Absol",
                    attackerNature: "Adamant",
                    attackerSp: "2,32,0,0,0,32",
                    attackerAbility: "none",
                    attackerItem: "Absolite-Z",
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.attacker).toMatchObject({
            pokemonId: "Mega-Absol-Z",
            abilityId: null,
            itemId: "Absolite-Z",
        })
    })

    it("jsonの乱数と割合が丸められていないこと", () => {
        const parsed = JSON.parse(
            runCalc("Lumina-Crash", { ...baseOptions, json: true }, "ja")
                .stdout,
        )

        expect(parsed.rolls).toStrictEqual([
            45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
        ])
        expect(parsed.summary).toStrictEqual({
            minDamage: 45,
            maxDamage: 54,
            minDamageRatio: 45 / 215,
            maxDamageRatio: 54 / 215,
            minRemainingHp: 161,
            maxRemainingHp: 170,
        })
    })

    it("jsonの確率が丸められていないこと", () => {
        const parsed = JSON.parse(
            runCalc("Lumina-Crash", { ...baseOptions, json: true }, "ja")
                .stdout,
        )

        expect(parsed.knockOut).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("jsonは技の最終的なタイプ相性を出すこと", () => {
        const typeEffectivenessOf = (options: CalcOptions) =>
            JSON.parse(
                runCalc("Lumina-Crash", { ...options, json: true }, "ja")
                    .stdout,
            ).typeEffectiveness

        expect(typeEffectivenessOf(baseOptions)).toBe(1)
        expect(
            typeEffectivenessOf({ ...baseOptions, defender: "Tyranitar" }),
        ).toBe(0)
        expect(
            typeEffectivenessOf({ ...baseOptions, defender: "Toxicroak" }),
        ).toBe(4)
    })

    it("jsonで変化技のタイプ相性はnullにすること", () => {
        expect(
            JSON.parse(
                runCalc("Protect", { ...baseOptions, json: true }, "ja").stdout,
            ).typeEffectiveness,
        ).toBeNull()
    })

    describe("急所率の行", () => {
        const criticalLineOf = (moveId: string, options: CalcOptions) =>
            runCalc(moveId, options, "ja")
                .stdout.split("\n")
                .find((line) => line.startsWith("急所率: "))

        it("技の急所ランク+1は1/8とランク+1を出すこと", () => {
            expect(criticalLineOf("Psycho-Cut", baseOptions)).toBe(
                "急所率: 1/8（ランク +1）",
            )
        })

        it("入力の急所ランク2を足すと1/2とランク+2を出すこと", () => {
            expect(
                criticalLineOf("Lumina-Crash", {
                    ...baseOptions,
                    criticalStage: "2",
                }),
            ).toBe("急所率: 1/2（ランク +2）")
        })

        it("必ず急所に当たる技は必ず急所とランク+3を出すこと", () => {
            expect(criticalLineOf("Storm-Throw", baseOptions)).toBe(
                "急所率: 必ず急所（ランク +3）",
            )
        })

        it("ひとでなしでどく状態の相手には必ず急所ととくせいの名前を出すこと", () => {
            expect(
                criticalLineOf("Lumina-Crash", {
                    ...baseOptions,
                    attackerAbility: "Merciless",
                    defenderStatus: "poison",
                }),
            ).toBe("急所率: 必ず急所（ひとでなし）")
        })

        it("シェルアーマーの相手には急所に当たらないととくせいの名前を出すこと", () => {
            expect(
                criticalLineOf("Lumina-Crash", {
                    ...baseOptions,
                    defenderAbility: "Shell-Armor",
                }),
            ).toBe("急所率: 急所に当たらない（シェルアーマー）")
        })

        it("固定ダメージの技は急所に当たらないと固定ダメージを出すこと", () => {
            expect(criticalLineOf("Seismic-Toss", baseOptions)).toBe(
                "急所率: 急所に当たらない（固定ダメージ）",
            )
        })

        it("変化技には急所率の行を出さないこと", () => {
            expect(
                runCalc("Protect", baseOptions, "ja").stdout.split("\n"),
            ).toHaveLength(3)
        })
    })

    describe("相手の体重で威力が決まるけたぐり", () => {
        it("240.5kgのメガジジーロンには威力120のダメージと確定数を出すこと", () => {
            const result = runCalc(
                "Low-Kick",
                {
                    attacker: "Sneasler",
                    attackerNature: "Jolly",
                    attackerSp: "AS",
                    attackerAbility: "Pressure",
                    defender: "Mega-Drampa",
                    defenderNature: "Modest",
                    defenderSp: "HC",
                },
                "ja",
            )
            expect(result).toStrictEqual({
                stdout: [
                    "186 188 192 194 194 198 200 204 204 206 210 212 212 216 218 222",
                    "186 - 222 (100.5% - 120.0%)",
                    "確定 1 発",
                    "急所率: 1/24（ランク 0）",
                ].join("\n"),
                stderr: "",
                exitCode: 0,
            })
        })
    })

    describe("使用者がねむり状態でないと失敗するいびき", () => {
        // 24〜28 で、ピクシーの HP は 170。8 回の最小 192 で必ず届き、7 回は合計 168 と 169 だけが届かない
        const onClefable: CalcOptions = {
            attacker: "カビゴン",
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            attackerAbility: "めんえき",
            defender: "ピクシー",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "メロメロボディ",
        }
        const asleep: CalcOptions = { ...onClefable, attackerStatus: "sleep" }
        const DAMAGE_LINES = [
            "24 - 28 (14.1% - 16.5%)",
            "確定 8 発 / 乱数 7 発 (99.8%)",
        ]
        const FAILURE_LINES = ["0 - 0 (0.0% - 0.0%)", "倒せない"]
        const NO_EFFECT_LINES = ["0 - 0 (0.0% - 0.0%)", "効果なし"]

        it.each<[string, CalcOptions, string[]]>([
            [
                "ねむり状態の使用者なら通常どおりの範囲と確定数を出す",
                asleep,
                DAMAGE_LINES,
            ],
            [
                "状態異常の無い使用者なら倒せないと出す",
                onClefable,
                FAILURE_LINES,
            ],
            [
                "まひ状態の使用者なら倒せないと出す",
                { ...onClefable, attackerStatus: "paralysis" },
                FAILURE_LINES,
            ],
            [
                "相手だけがねむり状態なら倒せないと出す",
                { ...onClefable, defenderStatus: "sleep" },
                FAILURE_LINES,
            ],
            [
                "ねむり状態の使用者でもゴーストタイプの相手には効果なしと出す",
                {
                    ...asleep,
                    defender: "ゲンガー",
                    defenderAbility: "のろわれボディ",
                },
                NO_EFFECT_LINES,
            ],
        ])("%sこと", (_name, options, lines) => {
            const result = runCalc("いびき", options, "ja")
            expect(result.stdout.split("\n").slice(1, -1)).toStrictEqual(lines)
            expect(result.stderr).toBe("")
            expect(result.exitCode).toBe(0)
        })
    })

    describe("ドラゴンアローの当たる回数", () => {
        // 1 発は 96〜114 で、ガブリアスの HP は 183
        const singles: CalcOptions = {
            attacker: "ドラパルト",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            attackerAbility: "クリアボディ",
            defender: "ガブリアス",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "さめはだ",
        }
        const doubles: CalcOptions = { ...singles, battleFormat: "doubles" }
        const loneTarget: CalcOptions = { ...doubles, loneTarget: true }
        const ONE_HIT_LINES = ["96 - 114 (52.5% - 62.3%)", "確定 2 発"]
        const TWO_HIT_LINES = ["192 - 228 (104.9% - 124.6%)", "確定 1 発"]

        it.each([
            ["ダブルで--hitsを省くと1発", doubles, ONE_HIT_LINES],
            ["ダブルの--hits 1は1発", { ...doubles, hits: "1" }, ONE_HIT_LINES],
            ["ダブルの--hits 2は2発", { ...doubles, hits: "2" }, TWO_HIT_LINES],
            ["ダブルの--lone-targetは2発", loneTarget, TWO_HIT_LINES],
            ["シングルは2発", singles, TWO_HIT_LINES],
        ])("%sで計算すること", (_, options, lines) => {
            const result = runCalc("ドラゴンアロー", options, "ja")
            expect(result.stdout.split("\n")).toEqual(
                expect.arrayContaining(lines),
            )
            expect(result.stderr).toBe("")
            expect(result.exitCode).toBe(0)
        })

        it.each([
            ["ダブルの--hits 0", doubles, "0"],
            ["ダブルの--hits 3", doubles, "3"],
            ["ダブルで--lone-targetを付けた--hits 1", loneTarget, "1"],
            ["シングルの--hits 1", singles, "1"],
        ])("%sは標準エラーと終了コード2になること", (_, options, hits) => {
            const input = { ...options, hits }
            expect(runCalc("ドラゴンアロー", input, "ja")).toStrictEqual({
                stdout: "",
                stderr: `hits の値が正しくない: ${hits}`,
                exitCode: EXIT_INPUT_ERROR,
            })
            expect(runCalc("ドラゴンアロー", input, "en").stderr).toBe(
                `Invalid hits: ${hits}`,
            )
        })
    })

    describe("トリプルアクセルの当たる回数", () => {
        // ニンフィアの HP は 170
        const weavileOnSylveon: CalcOptions = {
            attacker: "マニューラ",
            attackerNature: "いじっぱり",
            attackerSp: "a32",
            attackerAbility: "プレッシャー",
            defender: "ニンフィア",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "メロメロボディ",
        }
        const defaultHitsMessage =
            "攻撃側のマニューラのトリプルアクセルは当たる回数が指定されていないので、3 発とも当たる前提で計算した。"
        const THREE_HIT_LINES = [
            "152 - 182 (89.4% - 107.1%)",
            "確定 2 発 / 乱数 1 発 (30.0%)",
        ]

        it("回数を省くと3発で計算し、3発とも当たる前提の情報を出すこと", () => {
            const result = runCalc("トリプルアクセル", weavileOnSylveon, "ja")
            expect(result.stdout.split("\n")).toEqual(
                expect.arrayContaining(THREE_HIT_LINES),
            )
            expect(result.stderr).toBe(`情報: ${defaultHitsMessage}`)
            expect(result.exitCode).toBe(0)
        })

        it("英語では、3発とも当たる前提の情報を英語名で出すこと", () => {
            expect(
                runCalc("トリプルアクセル", weavileOnSylveon, "en").stderr,
            ).toBe(
                "Info: attacker (Weavile) has no hit count given for Triple Axel; calculated assuming all 3 hits land.",
            )
        })

        it.each([
            ["1", ["25 - 31 (14.7% - 18.2%)", "確定 7 発 / 乱数 6 発 (46.0%)"]],
            ["2", ["76 - 92 (44.7% - 54.1%)", "確定 3 発 / 乱数 2 発 (39.8%)"]],
            ["3", THREE_HIT_LINES],
        ])("--hits %sを指定するとその回数で計算し、情報を出さないこと", (hits, lines) => {
            const result = runCalc(
                "トリプルアクセル",
                { ...weavileOnSylveon, hits },
                "ja",
            )
            expect(result.stdout.split("\n")).toEqual(
                expect.arrayContaining(lines),
            )
            expect(result.stderr).toBe("")
            expect(result.exitCode).toBe(0)
        })

        it("jsonでは情報を標準エラーに1行のJSONで出し、標準出力は--hits 3と変わらないこと", () => {
            const options = { ...weavileOnSylveon, json: true }
            const result = runCalc("トリプルアクセル", options, "ja")
            expect(JSON.parse(result.stderr)).toStrictEqual({
                info: { message: defaultHitsMessage },
            })
            expect(result.stdout).toBe(
                runCalc("トリプルアクセル", { ...options, hits: "3" }, "ja")
                    .stdout,
            )
        })

        it.each([
            "0",
            "4",
            "1.5",
        ])("--hits %sは標準エラーと終了コード2になること", (hits) => {
            expect(
                runCalc(
                    "トリプルアクセル",
                    { ...weavileOnSylveon, hits },
                    "ja",
                ),
            ).toStrictEqual({
                stdout: "",
                stderr: `hits の値が正しくない: ${hits}`,
                exitCode: EXIT_INPUT_ERROR,
            })
        })

        it("3発とも当たる前提の情報を、防御側の特性の情報より先に出すこと", () => {
            const { defenderAbility: _, ...withoutDefenderAbility } =
                weavileOnSylveon
            const [first, second] = runCalc(
                "トリプルアクセル",
                withoutDefenderAbility,
                "ja",
            ).stderr.split("\n")
            expect(first).toBe(`情報: ${defaultHitsMessage}`)
            expect(second).toContain(
                "防御側のニンフィアは特性が指定されていない",
            )
        })

        it("確定数の前提の行が出る相手でも、3発とも当たる前提の情報を出すこと", () => {
            const result = runCalc(
                "トリプルアクセル",
                {
                    ...weavileOnSylveon,
                    defender: "メガスコヴィラン",
                    defenderAbility: "とびだすハバネロ",
                },
                "ja",
            )
            expect(result.stdout).toContain(
                "前提: この攻撃は当てたあとに補正が変わり",
            )
            expect(result.stderr).toBe(`情報: ${defaultHitsMessage}`)
        })

        it("特性がスキルリンクでも、回数を省くと情報を出すこと", () => {
            expect(
                runCalc(
                    "トリプルアクセル",
                    { ...weavileOnSylveon, attackerAbility: "スキルリンク" },
                    "ja",
                ).stderr,
            ).toContain(defaultHitsMessage)
        })

        it("ネズミざんは、回数を省いても当たる回数の情報を出さないこと", () => {
            expect(
                runCalc(
                    "ネズミざん",
                    {
                        ...weavileOnSylveon,
                        attacker: "イッカネズミ",
                        attackerAbility: "テクニシャン",
                    },
                    "ja",
                ),
            ).toMatchObject({ stderr: "", exitCode: 0 })
        })
    })

    describe("確率で威力が2倍になるきまぐレーザー", () => {
        // AS は H にも 2 振るので、ガブリアスの HP は 185
        const hydrappleOnGarchomp: CalcOptions = {
            attacker: "カミツオロチ",
            attackerNature: "ひかえめ",
            attackerSp: "HC",
            attackerAbility: "さいせいりょく",
            defender: "ガブリアス",
            defenderNature: "Hardy",
            defenderSp: "AS",
            defenderAbility: "さめはだ",
        }
        const doubled: CalcOptions = {
            ...hydrappleOnGarchomp,
            powerDoubled: true,
        }
        const notDoubledMessage =
            "攻撃側のカミツオロチのきまぐレーザーは威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。"
        const doubledMessage =
            "攻撃側のカミツオロチのきまぐレーザーは、2 回目以降の使用も威力が 2 倍になる前提で計算した。"
        const CASES: readonly (readonly [
            string,
            CalcOptions,
            readonly string[],
            string,
            string,
        ])[] = [
            [
                "--power-doubledを省くと",
                hydrappleOnGarchomp,
                ["164 - 194 (88.6% - 104.9%)", "確定 2 発 / 乱数 1 発 (31.3%)"],
                notDoubledMessage,
                "Info: attacker (Hydrapple) may use Fickle Beam with doubled power; calculated assuming the power is not doubled.",
            ],
            [
                "--power-doubledを渡すと",
                doubled,
                ["324 - 384 (175.1% - 207.6%)", "確定 1 発"],
                doubledMessage,
                "Info: attacker (Hydrapple) was calculated assuming the power of Fickle Beam is doubled on every use.",
            ],
        ]

        it.each(
            CASES,
        )("%s、指定に合うダメージと確定数になり、その前提の情報だけを出すこと", (_, options, lines, message) => {
            const result = runCalc("きまぐレーザー", options, "ja")
            expect(result.stdout.split("\n")).toEqual(
                expect.arrayContaining([...lines]),
            )
            expect(result.stderr).toBe(`情報: ${message}`)
            expect(result.exitCode).toBe(0)
        })

        it.each(
            CASES,
        )("英語でも、%sその前提の情報だけを出すこと", (_, options, _lines, _message, english) => {
            expect(runCalc("きまぐレーザー", options, "en").stderr).toBe(
                english,
            )
        })

        it.each(
            CASES,
        )("jsonでは、%sその前提の情報を標準エラーに1行のJSONで出すこと", (_, options, _lines, message) => {
            const result = runCalc(
                "きまぐレーザー",
                { ...options, json: true },
                "ja",
            )
            expect(JSON.parse(result.stderr)).toStrictEqual({
                info: { message },
            })
            expect(result.exitCode).toBe(0)
        })

        describe.each<[string, Partial<CalcOptions>]>([
            [
                "効果なしの相手",
                { defender: "ニンフィア", defenderAbility: "メロメロボディ" },
            ],
            ["まもるを使った相手", { defenderProtected: true }],
        ])("%s", (_target, target) => {
            it.each(
                CASES,
            )("%s、ダメージは0で、その前提の情報を出すこと", (_, options, _lines, message) => {
                const result = runCalc(
                    "きまぐレーザー",
                    { ...options, ...target },
                    "ja",
                )
                expect(result.stdout).toContain("0 - 0 (0.0% - 0.0%)")
                expect(result.stderr).toBe(`情報: ${message}`)
            })
        })

        it.each(
            CASES,
        )("へんしょくの相手では、%s確定数の前提の行と情報の両方を出すこと", (_, options, _lines, message) => {
            const result = runCalc(
                "きまぐレーザー",
                {
                    ...options,
                    defender: "カクレオン",
                    defenderAbility: "へんしょく",
                },
                "ja",
            )
            expect(result.stdout).toContain(
                "前提: この攻撃は当てたあとに補正が変わり",
            )
            expect(result.stderr).toBe(`情報: ${message}`)
        })

        it.each([
            [
                "日本語",
                "ja",
                false,
                "isPowerDoubled の値が正しくない: 確率で威力が 2 倍になる技ではない",
            ],
            [
                "英語",
                "en",
                false,
                "Invalid isPowerDoubled: no chance to double",
            ],
            [
                "json",
                "ja",
                true,
                '{"error":{"code":2,"message":"isPowerDoubled の値が正しくない: 確率で威力が 2 倍になる技ではない"}}',
            ],
        ] as const)("りゅうのはどうに--power-doubledを渡すと、%sの入力の誤りと終了コード2になること", (_, language, json, stderr) => {
            expect(
                runCalc("りゅうのはどう", { ...doubled, json }, language),
            ).toStrictEqual({
                stdout: "",
                stderr,
                exitCode: EXIT_INPUT_ERROR,
            })
        })

        it("2倍にならないりゅうのはどうでは、指定を省いても情報を出さないこと", () => {
            expect(
                runCalc("りゅうのはどう", hydrappleOnGarchomp, "ja"),
            ).toMatchObject({ stderr: "", exitCode: 0 })
        })
    })

    describe("確定数の前提", () => {
        const PREMISE_ID = "first-use-repeats"
        const FIXED_DAMAGE_CRITICAL_LINE =
            "急所率: 急所に当たらない（固定ダメージ）"
        const CHANCE_CRITICAL_LINE = "急所率: 1/24（ランク 0）"
        const unspecifiedBuilds = {
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
        }
        const dragonite: Pick<CalcOptions, "defender" | "defenderAbility"> = {
            defender: "カイリュー",
            defenderAbility: "せいしんりょく",
        }
        const dracoMeteorOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "カイリュー",
            attackerAbility: "せいしんりょく",
            attackerNature: "ひかえめ",
            attackerSp: "CS",
            defender: "カバルドン",
            defenderAbility: "すなおこし",
            defenderSp: "HD",
        }
        const earthquakeOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ガブリアス",
            attackerAbility: "さめはだ",
            defender: "メタグロス",
            defenderAbility: "クリアボディ",
        }
        const linesOf = (moveId: string, options: CalcOptions) =>
            runCalc(moveId, options, "ja").stdout.split("\n")
        const jsonOf = (
            moveId: string,
            options: CalcOptions,
            language: Language = "ja",
        ) =>
            JSON.parse(
                runCalc(moveId, { ...options, json: true }, language).stdout,
            )

        const targetCalculations: [
            string,
            CalcOptions,
            string[],
            Record<string, number>,
        ][] = [
            [
                "いかりのまえば",
                {
                    ...unspecifiedBuilds,
                    attacker: "ホルード",
                    attackerAbility: "ものひろい",
                    ...dragonite,
                },
                [
                    "83 83 83 83 83 83 83 83 83 83 83 83 83 83 83 83",
                    "83 - 83 (50.0% - 50.0%)",
                    "確定 2 発",
                    premiseLine,
                    FIXED_DAMAGE_CRITICAL_LINE,
                ],
                {
                    guaranteedHits: 2,
                    possibleHits: 2,
                    possibleHitsProbability: 1,
                },
            ],
            [
                "がむしゃら",
                {
                    ...unspecifiedBuilds,
                    attacker: "デカヌチャン",
                    attackerAbility: "マイペース",
                    attackerCurrentHp: "1",
                    ...dragonite,
                },
                [
                    "165 165 165 165 165 165 165 165 165 165 165 165 165 165 165 165",
                    "165 - 165 (99.4% - 99.4%)",
                    "確定 2 発",
                    premiseLine,
                    FIXED_DAMAGE_CRITICAL_LINE,
                ],
                {
                    guaranteedHits: 2,
                    possibleHits: 2,
                    possibleHitsProbability: 1,
                },
            ],
            [
                "ハードプレス",
                {
                    ...unspecifiedBuilds,
                    attacker: "デカヌチャン",
                    attackerAbility: "マイペース",
                    defender: "ピクシー",
                    defenderAbility: "マジックガード",
                },
                [
                    "116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138",
                    "116 - 138 (68.2% - 81.2%)",
                    "確定 2 発",
                    premiseLine,
                    CHANCE_CRITICAL_LINE,
                ],
                {
                    guaranteedHits: 2,
                    possibleHits: 2,
                    possibleHitsProbability: 1,
                },
            ],
            [
                "りゅうせいぐん",
                dracoMeteorOptions,
                [
                    "100 100 102 103 105 106 106 108 109 111 112 112 114 115 117 118",
                    "100 - 118 (46.5% - 54.9%)",
                    "確定 3 発 / 乱数 2 発 (62.1%)",
                    premiseLine,
                    CHANCE_CRITICAL_LINE,
                ],
                {
                    guaranteedHits: 3,
                    possibleHits: 2,
                    possibleHitsProbability: 159 / 256,
                },
            ],
        ]

        it.each(
            targetCalculations,
        )("%sは、乱数と確定数を変えずに前提の行を1つ出すこと", (moveId, options, expected) => {
            expect(runCalc(moveId, options, "ja")).toStrictEqual({
                stdout: expected.join("\n"),
                stderr: "",
                exitCode: 0,
            })
        })

        it.each(
            targetCalculations,
        )("%sのjsonは、乱数と確定数を変えずにdamagePremiseを足すこと", (moveId, options, [
            rolls,
        ], knockOut) => {
            const parsed = jsonOf(moveId, options)
            expect(Object.keys(parsed)).toStrictEqual([
                "attacker",
                "defender",
                "typeEffectiveness",
                "rolls",
                "summary",
                "knockOut",
                "damagePremise",
                "critical",
            ])
            expect(parsed.damagePremise).toBe(PREMISE_ID)
            expect(parsed.rolls.join(" ")).toBe(rolls)
            expect(parsed.knockOut).toStrictEqual(knockOut)
        })

        it.each<[string, string, CalcOptions]>([
            ["ダメージが変わらない", "じしん", earthquakeOptions],
            [
                "とくこうの上昇を数えている",
                "メテオビーム",
                {
                    ...unspecifiedBuilds,
                    attacker: "ブリジュラス",
                    attackerAbility: "じきゅうりょく",
                    defender: "カバルドン",
                    defenderAbility: "すなおこし",
                },
            ],
            [
                "とくこうの上昇を数えている",
                "エレクトロビーム",
                {
                    ...unspecifiedBuilds,
                    attacker: "ブリジュラス",
                    attackerAbility: "じきゅうりょく",
                    defender: "カビゴン",
                    defenderAbility: "めんえき",
                },
            ],
            [
                "確率で相手のとくぼうが下がる",
                "シャドーボール",
                {
                    ...unspecifiedBuilds,
                    attacker: "ゲンガー",
                    attackerAbility: "のろわれボディ",
                    defender: "カバルドン",
                    defenderAbility: "すなおこし",
                },
            ],
        ])("%s%sは、テキストにもjsonにも前提を出さないこと", (_reason, moveId, options) => {
            expect(runCalc(moveId, options, "ja").stdout).not.toContain("前提")
            expect(jsonOf(moveId, options)).not.toHaveProperty("damagePremise")
        })

        it("英語では英語の文を出し、jsonの値は日本語と同じであること", () => {
            const { stdout } = runCalc(
                "りゅうせいぐん",
                dracoMeteorOptions,
                "en",
            )
            expect(stdout.split("\n")).toContain(englishPremiseLine)
            expect(stdout).not.toContain(premiseLine)
            expect(
                jsonOf("りゅうせいぐん", dracoMeteorOptions, "en")
                    .damagePremise,
            ).toBe(PREMISE_ID)
        })

        it("急所を含めた確定数を出しても、使用の回数までに倒せる確率の行のすぐあとに1つだけ出すこと", () => {
            const lines = linesOf("りゅうせいぐん", {
                ...dracoMeteorOptions,
                turns: "2",
                criticalByChance: true,
            })
            const turnsLine = lines.find((line) =>
                line.startsWith("2 回の使用までに倒せる確率: "),
            )
            expect(lines.join("\n")).toContain(`${turnsLine}\n${premiseLine}`)
            expect(lines.filter((line) => line === premiseLine)).toStrictEqual([
                premiseLine,
            ])
        })

        it("確定1発でも前提の行を出すこと", () => {
            const lines = linesOf("りゅうせいぐん", {
                ...dracoMeteorOptions,
                defenderCurrentHp: "1",
            })
            expect(lines).toContain("確定 1 発")
            expect(lines).toContain(premiseLine)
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
        const knockOffOptions: CalcOptions = {
            ...unspecifiedBuilds,
            ...dragonite,
            attacker: "マニューラ",
            attackerAbility: "プレッシャー",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defenderSp: "HB",
            defenderItem: "たべのこし",
        }
        const dragonClawOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ガブリアス",
            attackerAbility: "さめはだ",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "メガスコヴィラン",
            defenderAbility: "とびだすハバネロ",
            defenderSp: "32,0,0,0,0,0",
        }
        const burnUpOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ウインディ",
            attackerAbility: "いかく",
            defender: "カバルドン",
            defenderAbility: "すなおこし",
        }

        const auraWheelOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "モルペコ",
            attackerAbility: "はらぺこスイッチ",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "ミロカロス",
            defenderAbility: "ふしぎなうろこ",
        }
        const nuzzleOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ピカチュウ",
            attackerAbility: "せいでんき",
            attackerItem: "でんきだま",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "ミロカロス",
            defenderAbility: "ふしぎなうろこ",
        }
        const mortalSpinOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "キラフロル",
            attackerAbility: "どくげしょう",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "ミロカロス",
            defenderAbility: "ふしぎなうろこ",
        }
        const flareBlitzOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ウインディ",
            attackerAbility: "いかく",
            attackerNature: "いじっぱり",
            attackerSp: "AS",
            defender: "ミロカロス",
            defenderAbility: "ふしぎなうろこ",
            defenderStatus: "freeze",
        }

        const colorChangeOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "ガブリアス",
            attackerAbility: "さめはだ",
            defender: "カクレオン",
            defenderAbility: "へんしょく",
            defenderNature: "わんぱく",
            defenderSp: "h32,b32",
        }
        const mummyOptions: CalcOptions = {
            ...unspecifiedBuilds,
            attacker: "メガクチート",
            attackerAbility: "ちからもち",
            defender: "デスカーン",
            defenderAbility: "ミイラ",
            defenderSp: "h32,b32",
        }

        const laterUsesDifferCalculations: [
            string,
            CalcOptions,
            string[],
            [string, string, string],
        ][] = [
            [
                "もえつきる",
                burnUpOptions,
                [
                    "96 97 99 99 100 102 103 103 105 106 108 108 109 111 112 114",
                    "96 - 114 (52.5% - 62.3%)",
                    "確定 2 発",
                ],
                LATER_USES_SUCCEED,
            ],
            [
                "でんこうそうげき",
                {
                    ...unspecifiedBuilds,
                    ...dragonite,
                    attacker: "パーモット",
                    attackerAbility: "ちくでん",
                },
                [
                    "79 81 81 82 84 84 85 85 87 88 88 90 91 91 93 94",
                    "79 - 94 (47.6% - 56.6%)",
                    "確定 3 発 / 乱数 2 発 (87.5%)",
                ],
                LATER_USES_SUCCEED,
            ],
            [
                "はたきおとす",
                knockOffOptions,
                [
                    "70 72 72 73 73 75 75 76 78 78 79 79 81 81 82 84",
                    "70 - 84 (35.4% - 42.4%)",
                    "確定 3 発",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ドラゴンクロー",
                dragonClawOptions,
                [
                    "87 88 90 90 91 93 93 94 96 96 97 99 99 100 102 103",
                    "87 - 103 (50.6% - 59.9%)",
                    "確定 2 発",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "オーラぐるま",
                auraWheelOptions,
                [
                    "204 204 206 210 212 216 216 218 222 224 228 228 230 234 236 240",
                    "204 - 240 (120.0% - 141.2%)",
                    "確定 1 発",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ほっぺすりすり",
                nuzzleOptions,
                [
                    "54 54 56 56 56 56 60 60 60 60 60 62 62 62 62 66",
                    "54 - 66 (31.8% - 38.8%)",
                    "確定 4 発 / 乱数 3 発 (93.3%)",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "キラースピン",
                mortalSpinOptions,
                [
                    "21 21 21 21 22 22 22 22 22 22 24 24 24 24 24 25",
                    "21 - 25 (12.4% - 14.7%)",
                    "確定 9 発 / 乱数 7 発 (0.1% 未満)",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "フレアドライブ",
                flareBlitzOptions,
                [
                    "41 41 42 42 42 43 44 44 45 45 45 46 47 47 48 48",
                    "41 - 48 (24.1% - 28.2%)",
                    "確定 5 発 / 乱数 4 発 (95.9%)",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "ドラゴンクロー",
                colorChangeOptions,
                [
                    "51 52 52 54 54 54 55 55 57 57 57 58 58 60 60 61",
                    "51 - 61 (30.5% - 36.5%)",
                    "確定 4 発 / 乱数 3 発 (58.8%)",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
            [
                "かみくだく",
                mummyOptions,
                [
                    "78 78 80 80 80 82 82 84 84 86 86 88 88 90 90 92",
                    "78 - 92 (47.3% - 55.8%)",
                    "確定 3 発 / 乱数 2 発 (69.9%)",
                ],
                FIRST_USE_STATE_REPEATS,
            ],
        ]

        it.each(
            laterUsesDifferCalculations,
        )("2回目からが1回目と違う%sは、乱数と確定数を変えずに前提の行を1つ出すこと", (moveId, options, expected, [
            _id,
            japanese,
        ]) => {
            expect(runCalc(moveId, options, "ja")).toStrictEqual({
                stdout: [...expected, japanese, CHANCE_CRITICAL_LINE].join(
                    "\n",
                ),
                stderr: "",
                exitCode: 0,
            })
        })

        it.each(
            laterUsesDifferCalculations,
        )("2回目からが1回目と違う%sは、英語では英語の文を出し、jsonの値は言語で変わらないこと", (moveId, options, _expected, [
            id,
            _japanese,
            english,
        ]) => {
            const lines = runCalc(moveId, options, "en").stdout.split("\n")
            expect(
                lines.filter((line) => line.startsWith("Assumption: ")),
            ).toStrictEqual([english])
            expect(jsonOf(moveId, options, "ja").damagePremise).toBe(id)
            expect(jsonOf(moveId, options, "en").damagePremise).toBe(id)
        })

        it.each(
            laterUsesDifferCalculations,
        )("2回目からが1回目と違う%sは、確定1発でも前提の行を出すこと", (moveId, options, _expected, [
            _id,
            japanese,
        ]) => {
            const lines = linesOf(moveId, {
                ...options,
                defenderCurrentHp: "1",
            })
            expect(lines).toContain("確定 1 発")
            expect(lines).toContain(japanese)
        })

        const { defenderItem: _leftovers, ...knockOffWithoutItemOptions } =
            knockOffOptions
        it.each<[string, string, CalcOptions, string, string]>([
            [
                "持ち物が無い相手への",
                "はたきおとす",
                knockOffWithoutItemOptions,
                "48 - 57 (24.2% - 28.8%)",
                "確定 5 発 / 乱数 4 発 (96.7%)",
            ],
            [
                "自分のメガストーンを持つ相手への",
                "はたきおとす",
                {
                    ...knockOffOptions,
                    defenderItem: "カイリュナイト",
                    defenderSp: "0,0,0,0,0,0",
                },
                "26 - 31 (15.7% - 18.7%)",
                "確定 4 発",
            ],
            [
                "すでにやけどの攻撃側の",
                "ドラゴンクロー",
                { ...dragonClawOptions, attackerStatus: "burn" },
                "43 - 51 (25.0% - 29.7%)",
                "確定 4 発",
            ],
            [
                "やけどで半減しない特殊技の",
                "りゅうのはどう",
                dragonClawOptions,
                "42 - 51 (24.4% - 29.7%)",
                "確定 5 発 / 乱数 4 発 (99.7%)",
            ],
        ])("補正が変わらない%s%sは、テキストにもjsonにも前提を出さないこと", (_reason, moveId, options, range, knockOut) => {
            const lines = linesOf(moveId, options)
            expect(lines).toContain(range)
            expect(lines).toContain(knockOut)
            expect(lines.join("\n")).not.toContain("前提")
            expect(jsonOf(moveId, options)).not.toHaveProperty("damagePremise")
        })

        it.each<[string, Partial<CalcOptions>]>([
            [
                "タイプが入れ替わってもダメージが変わらない相手への",
                { defender: "カビゴン", defenderAbility: "めんえき" },
            ],
            [
                "はらぺこスイッチでなくタイプが入れ替わらないモルペコの",
                { attackerAbility: "せいでんき" },
            ],
        ])("%sオーラぐるまは、テキストにもjsonにも前提を出さないこと", (_reason, options) => {
            const input = { ...auraWheelOptions, ...options }
            expect(runCalc("オーラぐるま", input, "ja").stdout).not.toContain(
                "前提",
            )
            expect(jsonOf("オーラぐるま", input)).not.toHaveProperty(
                "damagePremise",
            )
        })

        it.each<[string, Partial<CalcOptions>]>([
            ["すでにまひの相手への", { defenderStatus: "paralysis" }],
            ["ラムのみを持つ相手への", { defenderItem: "ラムのみ" }],
            ["ミストフィールドにいる相手への", { terrain: "ミストフィールド" }],
            ["ふしぎなうろこでない相手への", { defenderAbility: "かちき" }],
        ])("%sほっぺすりすりは、テキストにもjsonにも前提を出さないこと", (_reason, options) => {
            const input = { ...nuzzleOptions, ...options }
            expect(runCalc("ほっぺすりすり", input, "ja").stdout).not.toContain(
                "前提",
            )
            expect(jsonOf("ほっぺすりすり", input)).not.toHaveProperty(
                "damagePremise",
            )
        })

        const { defenderStatus: _freeze, ...flareBlitzOnHealthyOptions } =
            flareBlitzOptions
        it.each<[string, string, CalcOptions]>([
            [
                "状態異常の無い相手への",
                "フレアドライブ",
                flareBlitzOnHealthyOptions,
            ],
            [
                "ふしぎなうろこでない相手への",
                "フレアドライブ",
                { ...flareBlitzOptions, defenderAbility: "かちき" },
            ],
            ["こおりを解かない", "しんそく", flareBlitzOptions],
            ["とくぼうで受ける", "かえんほうしゃ", flareBlitzOptions],
        ])("%s%sは、テキストにもjsonにも前提を出さないこと", (_reason, moveId, options) => {
            const { stdout, exitCode } = runCalc(moveId, options, "ja")
            expect(exitCode).toBe(0)
            expect(stdout).not.toContain("前提")
            expect(jsonOf(moveId, options)).not.toHaveProperty("damagePremise")
        })

        it("オーラぐるまは、タイプの変化とやけどの半減が打ち消し合って2回目の乱数が変わらない相手でも、前提の行を出すこと", () => {
            const [, japanese] = FIRST_USE_STATE_REPEATS
            const lines = linesOf("オーラぐるま", {
                ...auraWheelOptions,
                defender: "メガスコヴィラン",
                defenderAbility: "とびだすハバネロ",
            })
            expect(lines).toStrictEqual([
                "48 48 49 49 50 51 51 51 52 53 54 54 54 55 56 57",
                "48 - 57 (34.3% - 40.7%)",
                "確定 3 発",
                japanese,
                CHANCE_CRITICAL_LINE,
            ])
        })

        it("オーラぐるまは、2回目のタイプで初めて半減きのみが働く相手なら、前提の行を出すこと", () => {
            const [, japanese] = FIRST_USE_STATE_REPEATS
            const lines = linesOf("オーラぐるま", {
                ...unspecifiedBuilds,
                attacker: "モルペコ",
                attackerAbility: "はらぺこスイッチ",
                defender: "ヤドラン",
                defenderAbility: "マイペース",
                defenderItem: "ナモのみ",
            })
            expect(lines).toContain("確定 2 発")
            expect(lines).toContain(japanese)
        })

        it("オーラぐるまは、効果なしでも次の使用からダメージを与える相手なら前提の行を出すこと", () => {
            const [, japanese] = FIRST_USE_STATE_REPEATS
            const lines = linesOf("オーラぐるま", {
                ...auraWheelOptions,
                defender: "カバルドン",
                defenderAbility: "すなおこし",
            })
            expect(lines).toContain("効果なし")
            expect(lines).toContain(japanese)
        })

        it("続けて使うと失敗する技は、効果なしでも前提の行を出すこと", () => {
            const [, japanese] = LATER_USES_SUCCEED
            const lines = linesOf("もえつきる", {
                ...burnUpOptions,
                defender: "ヒードラン",
                defenderAbility: "もらいび",
            })
            expect(lines).toContain("効果なし")
            expect(lines).toContain(japanese)
        })

        it("前提が2つ当てはまる攻撃でも、前提の行を1つだけ出すこと", () => {
            expect(
                linesOf("ばかぢから", dragonClawOptions).filter((line) =>
                    line.startsWith("前提: "),
                ),
            ).toStrictEqual([premiseLine])
        })

        it("当てて補正が変わる攻撃は、効果なしなら前提の行を出さないこと", () => {
            const lines = linesOf("クリアスモッグ", {
                ...earthquakeOptions,
                defenderRanks: "0,0,0,1,0",
            })
            expect(lines).toContain("効果なし")
            expect(lines.join("\n")).not.toContain("前提")
        })

        it("当てて補正が変わる攻撃は、まもるで防がれると前提の行を出さないこと", () => {
            const lines = linesOf("はたきおとす", {
                ...knockOffOptions,
                defenderProtected: true,
            })
            expect(lines).toContain("倒せない")
            expect(lines.join("\n")).not.toContain("前提")
        })

        it("能力の変化が逆になるあまのじゃくでも同じ前提の行を出すこと", () => {
            expect(
                linesOf("リーフストーム", {
                    ...unspecifiedBuilds,
                    attacker: "ジャローダ",
                    attackerAbility: "あまのじゃく",
                    defender: "カバルドン",
                    defenderAbility: "すなおこし",
                }),
            ).toContain(premiseLine)
        })

        it("未登録のポケモンを渡すと前提の行を出さずに終了コード2になること", () => {
            expect(
                runCalc(
                    "りゅうせいぐん",
                    { ...dracoMeteorOptions, attacker: "Unknown" },
                    "ja",
                ),
            ).toStrictEqual({
                stdout: "",
                stderr: "ポケモンが見つからない: Unknown",
                exitCode: EXIT_INPUT_ERROR,
            })
        })
    })

    describe("シェルアームズの分類", () => {
        // 期待値は docs/research/tricky-moves.md のシェルアームズの事実から手で計算した。
        // SP 0・がんばりやのガラルヤドランは A120 C120、カビゴンは B85 D130 で、物理 55・特殊 36 になる
        const shellSideArmOptions: CalcOptions = {
            attacker: "Galarian-Slowbro",
            attackerNature: "Hardy",
            attackerSp: "0,0,0,0,0,0",
            attackerAbility: "Own-Tempo",
            defender: "Snorlax",
            defenderNature: "Hardy",
            defenderSp: "0,0,0,0,0,0",
            defenderAbility: "Immunity",
        }
        /** とくこうが 2 段階上がると C240 になり、特殊が 73 で物理の 55 より大きくなる */
        const specialRanks = "0,0,2,0,0"
        const linesOf = (options: CalcOptions, language: Language = "ja") =>
            runCalc("Shell-Side-Arm", options, language).stdout.split("\n")

        it("物理技になると確定数の次に物理の分類を出すこと", () => {
            const lines = linesOf(shellSideArmOptions)
            expect(lines[0]).toBe(
                "72 73 73 75 75 76 76 78 79 79 81 81 82 82 84 85",
            )
            expect(lines[3]).toBe("分類: 物理")
        })

        it("特殊技になると確定数の次に特殊の分類を出すこと", () => {
            const lines = linesOf({
                ...shellSideArmOptions,
                attackerRanks: specialRanks,
            })
            expect(lines[0]).toBe(
                "94 96 97 99 99 100 102 103 103 105 106 108 108 109 111 112",
            )
            expect(lines[3]).toBe("分類: 特殊")
        })

        it("英語では分類を英語で出すこと", () => {
            expect(linesOf(shellSideArmOptions, "en")[3]).toBe(
                "Category: physical",
            )
        })

        it("分類の行は急所率の行の前に置くこと", () => {
            expect(linesOf(shellSideArmOptions)[4]).toBe(
                "急所率: 1/24（ランク 0）",
            )
        })

        it("分類の決まっている技には分類の行を出さないこと", () => {
            expect(
                runCalc("Lumina-Crash", baseOptions, "ja").stdout,
            ).not.toContain("分類")
        })

        it("jsonでは計算に使った分類をmoveCategoryに入れること", () => {
            const json = (options: CalcOptions) =>
                JSON.parse(
                    runCalc("Shell-Side-Arm", { ...options, json: true }, "ja")
                        .stdout,
                )
            expect(json(shellSideArmOptions).moveCategory).toBe("physical")
            expect(
                json({ ...shellSideArmOptions, attackerRanks: specialRanks })
                    .moveCategory,
            ).toBe("special")
        })

        it("jsonでは分類の決まっている技にmoveCategoryを入れないこと", () => {
            expect(
                JSON.parse(
                    runCalc(
                        "Lumina-Crash",
                        { ...baseOptions, json: true },
                        "ja",
                    ).stdout,
                ),
            ).not.toHaveProperty("moveCategory")
        })
    })

    describe("jsonのcritical", () => {
        const criticalOf = (moveId: string, options: CalcOptions) =>
            JSON.parse(runCalc(moveId, { ...options, json: true }, "ja").stdout)
                .critical

        it("急所率で当たるときは段階と整数の比を持つこと", () => {
            expect(criticalOf("Psycho-Cut", baseOptions)).toStrictEqual({
                kind: "chance",
                stage: 1,
                chance: { criticals: 1, outOf: 8 },
            })
        })

        it("ランクで必ず急所になるときは要因と段階を持つこと", () => {
            expect(criticalOf("Storm-Throw", baseOptions)).toStrictEqual({
                kind: "always",
                cause: "stage",
                stage: 3,
            })
        })

        it("とくせいで必ず急所になるときは要因ととくせいのIDを持つこと", () => {
            expect(
                criticalOf("Lumina-Crash", {
                    ...baseOptions,
                    attackerAbility: "Merciless",
                    defenderStatus: "badly-poisoned",
                }),
            ).toStrictEqual({
                kind: "always",
                cause: "ability",
                abilityId: "Merciless",
            })
        })

        it("とくせいで急所に当たらないときは要因ととくせいのIDを持つこと", () => {
            expect(
                criticalOf("Lumina-Crash", {
                    ...baseOptions,
                    defenderAbility: "Battle-Armor",
                }),
            ).toStrictEqual({
                kind: "never",
                cause: "ability",
                abilityId: "Battle-Armor",
            })
        })

        it("固定ダメージの技は要因が固定ダメージであること", () => {
            expect(criticalOf("Seismic-Toss", baseOptions)).toStrictEqual({
                kind: "never",
                cause: "fixed-damage",
            })
        })

        it("急所を指定しても構成から導いた急所率のままであること", () => {
            expect(
                criticalOf("Lumina-Crash", { ...baseOptions, critical: true }),
            ).toStrictEqual(criticalOf("Lumina-Crash", baseOptions))
        })

        it("急所を含めた撃破判定を指定しても構成から導いた急所率のままであること", () => {
            expect(
                criticalOf("Lumina-Crash", {
                    ...baseOptions,
                    criticalByChance: true,
                }),
            ).toStrictEqual(criticalOf("Lumina-Crash", baseOptions))
        })

        it("変化技はnullであること", () => {
            expect(criticalOf("Protect", baseOptions)).toBeNull()
        })
    })

    it("jsonで倒せない技は確定数と乱数n発をnullにすること", () => {
        const parsed = JSON.parse(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defender: "Tyranitar",
                    defenderNature: "Adamant",
                    defenderSp: "32,27,0,0,0,7",
                    defenderAbility: "Sand-Stream",
                    criticalByChance: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(parsed.knockOut).toStrictEqual({
            guaranteedHits: null,
            possibleHits: null,
            possibleHitsProbability: 0,
        })
        expect(parsed.criticalByChance.knockOut).toStrictEqual({
            guaranteedHits: null,
            possibleHits: null,
            possibleHitsProbability: 0,
        })
    })

    it("jsonのエラーは標準エラーにJSONを出すこと", () => {
        const result = runCalc("Unknown", { ...baseOptions, json: true }, "ja")

        expect(result.stdout).toBe("")
        expect(JSON.parse(result.stderr)).toStrictEqual({
            error: { code: 2, message: "技が見つからない: Unknown" },
        })
        expect(result.exitCode).toBe(2)
    })

    it("使用の回数までに倒せる確率は残りHPに対して出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderCurrentHp: "100",
                    turns: "2",
                },
                "ja",
            ).stdout.split("\n")[3],
        ).toBe("2 回の使用までに倒せる確率: 36.7%")
    })

    it("使用の回数までに倒せる確率は確定数と同じ撃破判定の入力から出すこと", () => {
        expect(
            runCalc(
                "Energy-Ball",
                {
                    ...baseOptions,
                    defenderItem: "Rindo-Berry",
                    turns: "4",
                },
                "ja",
            ).stdout,
        ).toBe(
            [
                "34 34 34 35 35 36 36 36 37 37 38 38 38 39 39 40",
                "34 - 40 (15.8% - 18.6%)",
                "確定 4 発",
                "4 回の使用までに倒せる確率: 100.0%",
                "急所率: 1/24（ランク 0）",
            ].join("\n"),
        )
    })

    it.each([
        "0",
        "101",
        "1.5",
    ])("範囲外の使用の回数%sは標準エラーと終了コード2になること", (turns) => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, turns }, "ja"),
        ).toStrictEqual({
            stdout: "",
            stderr: `turns の値が正しくない: ${turns}`,
            exitCode: 2,
        })
    })

    it("使用の回数の下限1を受け付けること", () => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, turns: "1" }, "ja"),
        ).toStrictEqual({
            stdout: [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (0.1% 未満)",
                "1 回の使用までに倒せる確率: 0.0%",
                premiseLine,
                luminaCrashCriticalHit,
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("使用の回数の行は確定数の行と定数ダメージの行のあいだに出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    turns: "2",
                    stealthRock: true,
                },
                "ja",
            ).stdout,
        ).toBe(
            [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (15.2%)",
                "2 回の使用までに倒せる確率: 0.0%",
                premiseLine,
                luminaCrashCriticalHit,
                "1 回目の使用の前の定数ダメージ: ステルスロック -13",
                "1 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
        )
    })

    it("jsonに使用の回数までに倒せる確率を足すこと", () => {
        const parsed = JSON.parse(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    turns: "4",
                    stealthRock: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )

        expect(Object.keys(parsed)).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "knockOutWithinTurns",
            "damagePremise",
            "critical",
            "residualDamage",
        ])
        expect(parsed.knockOutWithinTurns).toStrictEqual({
            turns: 4,
            probability: parsed.knockOut.possibleHitsProbability,
        })
    })

    it("使用の回数までに倒せる0でない確率は0.1%未満と出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    turns: "4",
                },
                "ja",
            ).stdout.split("\n")[3],
        ).toBe("4 回の使用までに倒せる確率: 0.1% 未満")
    })

    it("使用の回数の上限100を受け付けること", () => {
        expect(
            runCalc("Lumina-Crash", { ...baseOptions, turns: "100" }, "ja")
                .exitCode,
        ).toBe(0)
    })

    it("きあいのハチマキの確定数は上限のまま使用の回数までの確率を出すこと", () => {
        const metagrossOnBandPikachu: CalcOptions = {
            attacker: "Metagross",
            attackerNature: "Adamant",
            attackerSp: "2,32,0,0,0,32",
            attackerAbility: "Clear-Body",
            defender: "Pikachu",
            defenderNature: "Timid",
            defenderSp: "2,0,0,32,0,32",
            defenderAbility: "Speed-Boost",
            defenderItem: "Focus-Band",
            turns: "2",
        }

        expect(
            runCalc("Zen-Headbutt", metagrossOnBandPikachu, "ja").stdout,
        ).toBe(
            [
                "154 156 159 160 162 163 166 168 169 171 172 175 177 178 180 183",
                "154 - 183 (137.5% - 163.4%)",
                "確定 100 発 / 乱数 1 発 (90.0%)",
                "2 回の使用までに倒せる確率: 99.0%",
                "急所率: 1/24（ランク 0）",
            ].join("\n"),
        )
    })

    it.each([
        "1",
        "2",
    ])("使用の回数%sのあとのすなあらしで倒れる組み合わせは次の使用に数えること", (turns) => {
        expect(
            runCalc(
                "Seismic-Toss",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    weather: "Sandstorm",
                    residualDamage: true,
                    defenderCurrentHp: "55",
                    turns,
                },
                "ja",
            ).stdout.split("\n")[3],
        ).toBe(
            turns === "1"
                ? "1 回の使用までに倒せる確率: 0.0%"
                : "2 回の使用までに倒せる確率: 100.0%",
        )
    })

    it("急所を含めた確定数を確定数の行の後に出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    criticalByChance: true,
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                "34 35 35 36 36 36 37 37 38 38 39 39 39 39 40 41",
                "34 - 41 (16.8% - 20.3%)",
                "確定 3 発",
                premiseLine,
                luminaCrashCriticalHit,
                "急所を含めた確定数: 確定 3 発 / 乱数 2 発 (0.5%)",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("急所を含めた行は急所を含めない行と定数ダメージの行のあいだに出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    turns: "2",
                    stealthRock: true,
                    criticalByChance: true,
                },
                "ja",
            ).stdout,
        ).toBe(
            [
                "34 35 35 36 36 36 37 37 38 38 39 39 39 39 40 41",
                "34 - 41 (16.8% - 20.3%)",
                "確定 3 発 / 乱数 2 発 (55.5%)",
                "2 回の使用までに倒せる確率: 55.5%",
                premiseLine,
                luminaCrashCriticalHit,
                "急所を含めた確定数: 確定 3 発 / 乱数 2 発 (59.1%)",
                "急所を含めた 2 回の使用までに倒せる確率: 59.1%",
                "1 回目の使用の前の定数ダメージ: ステルスロック -25",
                "1 回目以降の使用のあとの定数ダメージ: なし",
            ].join("\n"),
        )
    })

    it("jsonに急所を含めた結果を入れ子で足すこと", () => {
        const parsed = JSON.parse(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    turns: "2",
                    stealthRock: true,
                    criticalByChance: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )
        expect(Object.keys(parsed)).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "knockOutWithinTurns",
            "damagePremise",
            "critical",
            "criticalByChance",
            "residualDamage",
        ])
        expect(Object.keys(parsed.criticalByChance)).toStrictEqual([
            "knockOut",
            "knockOutWithinTurns",
        ])
        expect(parsed.criticalByChance).toStrictEqual({
            knockOut: {
                guaranteedHits: 3,
                possibleHits: 2,
                possibleHitsProbability: 14525 / 24576,
            },
            knockOutWithinTurns: {
                turns: 2,
                probability: 14525 / 24576,
            },
        })
    })

    it("使用の回数を渡さなければjsonの急所を含めた結果は確定数だけであること", () => {
        const parsed = JSON.parse(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    criticalByChance: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )
        expect(Object.keys(parsed.criticalByChance)).toStrictEqual(["knockOut"])
    })

    it("急所と急所率で混ぜる指定を一緒に渡すと標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    critical: true,
                    criticalByChance: true,
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "isCriticalByChance の値が正しくない: 必ず急所に当たる",
            exitCode: 2,
        })
    })

    it("防御側の技を渡すと優先度と素早さと先に動く確率の3行を最後に足すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Earthquake",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (0.1% 未満)",
                premiseLine,
                luminaCrashCriticalHit,
                "優先度: 攻撃側 0 / 防御側 0",
                "素早さ: 攻撃側 144 / 防御側 67",
                "攻撃側が防御側より先に動く確率: 100.0%",
            ].join("\n"),
            stderr: "",
            exitCode: 0,
        })
    })

    it("行動順の行は定数ダメージの行の後に出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Earthquake",
                    stealthRock: true,
                },
                "ja",
            ).stdout,
        ).toBe(
            [
                luminaCrashRolls,
                luminaCrashRange,
                "確定 5 発 / 乱数 4 発 (15.2%)",
                premiseLine,
                luminaCrashCriticalHit,
                "1 回目の使用の前の定数ダメージ: ステルスロック -13",
                "1 回目以降の使用のあとの定数ダメージ: なし",
                "優先度: 攻撃側 0 / 防御側 0",
                "素早さ: 攻撃側 144 / 防御側 67",
                "攻撃側が防御側より先に動く確率: 100.0%",
            ].join("\n"),
        )
    })

    it("jsonは最後にturnOrderを足すこと", () => {
        const parsed = JSON.parse(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Earthquake",
                    stealthRock: true,
                    json: true,
                },
                "ja",
            ).stdout,
        )
        expect(Object.keys(parsed)).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "damagePremise",
            "critical",
            "residualDamage",
            "turnOrder",
        ])
        expect(Object.keys(parsed.turnOrder)).toStrictEqual([
            "attackerPriority",
            "defenderPriority",
            "attackerSpeed",
            "defenderSpeed",
            "attackerMovingBeforeDefenderProbability",
        ])
        expect(parsed.turnOrder).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 144,
            defenderSpeed: 67,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })

    it("行動順の優先度は技ととくせいの加算を足した値を符号付きで出すこと", () => {
        expect(
            runCalc(
                "Quick-Attack",
                {
                    ...baseOptions,
                    defenderMove: "Trick-Room",
                },
                "ja",
            ).stdout.split("\n")[4],
        ).toBe("優先度: 攻撃側 +1 / 防御側 -7")
    })

    it("トリックルームとおいかぜを行動順に渡すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Earthquake",
                    trickRoom: true,
                    defenderTailwind: true,
                },
                "ja",
            )
                .stdout.split("\n")
                .slice(TURN_ORDER_LINES_FROM_END),
        ).toStrictEqual([
            "優先度: 攻撃側 0 / 防御側 0",
            "素早さ: 攻撃側 144 / 防御側 134",
            "攻撃側が防御側より先に動く確率: 0.0%",
        ])
    })

    it("先に動く確率を小数第1位の百分率で出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderMove: "Lumina-Crash",
                    attackerItem: "Quick-Claw",
                },
                "ja",
            )
                .stdout.split("\n")
                .slice(TURN_ORDER_LINES_FROM_END),
        ).toStrictEqual([
            "優先度: 攻撃側 0 / 防御側 0",
            "素早さ: 攻撃側 144 / 防御側 144",
            "攻撃側が防御側より先に動く確率: 60.0%",
        ])
    })

    it("未登録の防御側の技は標準エラーと終了コード2になること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    defenderMove: "Unknown",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "技が見つからない: Unknown",
            exitCode: 2,
        })
    })

    it("未登録の防御側の技と攻撃側の入力の誤りが両方あるとき防御側の技のエラーになること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    attackerRanks: "7,0,0,0,0",
                    defenderMove: "Unknown",
                },
                "ja",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "技が見つからない: Unknown",
            exitCode: 2,
        })
    })

    it.each([
        "trickRoom",
        "attackerTailwind",
        "defenderTailwind",
    ] as const)("防御側の技を渡さなければ%sを渡しても行動順を出さないこと", (option) => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    [option]: true,
                },
                "ja",
            ).stdout,
        ).toBe(runCalc("Lumina-Crash", baseOptions, "ja").stdout)
    })

    it("英語では確定数を英語の文で出すこと", () => {
        expect(runCalc("Lumina-Crash", baseOptions, "en").stdout).toBe(
            [
                luminaCrashRolls,
                luminaCrashRange,
                "guaranteed 5HKO / under 0.1% chance to 4HKO",
                englishPremiseLine,
                "Critical hit chance: 1/24 (stage 0)",
            ].join("\n"),
        )
    })

    it("英語では覚えない技の警告にポケモンと技の英語名を出すこと", () => {
        expect(runCalc("Night-Slash", baseOptions, "en").stderr).toBe(
            "Warning: attacker (Espathra) does not learn Night Slash.",
        )
    })

    it("英語ではjsonの警告のmessageも英語にすること", () => {
        expect(
            JSON.parse(
                runCalc("Night-Slash", { ...baseOptions, json: true }, "en")
                    .stderr,
            ),
        ).toStrictEqual({
            warning: {
                message: "attacker (Espathra) does not learn Night Slash.",
            },
        })
    })

    it("英語では未登録のIDの候補を英語名で出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, attacker: "Espatra" },
                "en",
            ),
        ).toStrictEqual({
            stdout: "",
            stderr: "Unknown pokemon: Espatra (did you mean Espathra?)",
            exitCode: 2,
        })
    })

    it("英語では選択肢の誤りに使える値を添えること", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, attackerStatus: "burnt" },
                "en",
            ).stderr,
        ).toBe(
            "Unknown status: burnt (one of burn, poison, badly-poisoned, paralysis, sleep, freeze)",
        )
    })

    it("英語ではライブラリの誤りを英語のまま出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defenderCurrentHp: "0" },
                "en",
            ).stderr,
        ).toBe("Invalid currentHp: 0")
    })

    it("英語ではjsonのエラーのmessageも英語にすること", () => {
        expect(
            JSON.parse(
                runCalc("Unknown", { ...baseOptions, json: true }, "en").stderr,
            ),
        ).toStrictEqual({
            error: { code: 2, message: "Unknown move: Unknown" },
        })
    })

    it("英語では使用の回数までに倒せる確率を英語の文で出すこと", () => {
        expect(
            runCalc(
                "Energy-Ball",
                {
                    ...baseOptions,
                    defenderItem: "Rindo-Berry",
                    turns: "4",
                },
                "en",
            ).stdout.split("\n")[3],
        ).toBe("Chance to knock out within 4 uses: 100.0%")
    })

    it("英語では1回の使用を単数で書くこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, turns: "1" },
                "en",
            ).stdout.split("\n")[3],
        ).toBe("Chance to knock out within 1 use: 0.0%")
    })

    it("英語では急所を含めた確定数を英語の文で出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    criticalByChance: true,
                },
                "en",
            ).stdout.split("\n"),
        ).toContain(
            "With critical hits by chance: guaranteed 3HKO / 0.5% chance to 2HKO",
        )
    })

    it("英語では行動順を英語の文で出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                { ...baseOptions, defenderMove: "Earthquake" },
                "en",
            )
                .stdout.split("\n")
                .slice(TURN_ORDER_LINES_FROM_END),
        ).toStrictEqual([
            "Priority: attacker 0 / defender 0",
            "Speed: attacker 144 / defender 67",
            "Chance that the attacker moves before the defender: 100.0%",
        ])
    })

    it("英語では急所を含めた確率と定数ダメージの行を英語で出すこと", () => {
        expect(
            runCalc(
                "Lumina-Crash",
                {
                    ...baseOptions,
                    ...espathraDefender,
                    defenderCurrentHp: "100",
                    turns: "2",
                    stealthRock: true,
                    criticalByChance: true,
                },
                "en",
            )
                .stdout.split("\n")
                .slice(2),
        ).toStrictEqual([
            "guaranteed 3HKO / 55.5% chance to 2HKO",
            "Chance to knock out within 2 uses: 55.5%",
            englishPremiseLine,
            "Critical hit chance: 1/24 (stage 0)",
            "With critical hits by chance: guaranteed 3HKO / 59.1% chance to 2HKO",
            "Chance to knock out within 2 uses with critical hits by chance: 59.1%",
            "Residual damage before use 1: Stealth Rock -25",
            "Residual damage after use 1 and later: none",
        ])
    })

    it("jsonの標準出力は言語に関わらず同じであること", () => {
        const options: CalcOptions = {
            ...baseOptions,
            ...espathraDefender,
            defenderCurrentHp: "100",
            turns: "2",
            stealthRock: true,
            criticalByChance: true,
            defenderMove: "Earthquake",
            json: true,
        }

        expect(runCalc("Lumina-Crash", options, "en").stdout).toBe(
            runCalc("Lumina-Crash", options, "ja").stdout,
        )
    })
})

describe("calc --help", () => {
    const command = createCalcCommand("ja")

    it.each([
        ["calc", "--attacker-sp", createCalcCommand],
        ["calc", "--defender-sp", createCalcCommand],
        ["sp", "--attacker-sp", createSpCommand],
        ["sp", "--defender-sp", createSpCommand],
    ])("%sの%sに3通りの書き方とプリセットの内訳を出すこと", (_, flag, create) => {
        const option = create("ja").options.find(
            (candidate) => candidate.long === flag,
        )
        expect(option?.flags).toBe(`${flag} <sp>`)
        expect(option?.description).toContain("0,32,0,0,2,32")
        expect(option?.description).toContain("a32,s32")
        expect(option?.description).toContain("AS (a32,s32,h2)")
        expect(option?.description).toContain("HD (h32,d32,b2)")
    })

    it.each(
        (["ja", "en"] as const).flatMap((language) =>
            (
                [
                    ["calc", "--attacker-sp", createCalcCommand],
                    ["calc", "--defender-sp", createCalcCommand],
                    ["sp", "--attacker-sp", createSpCommand],
                    ["sp", "--defender-sp", createSpCommand],
                ] as const
            ).map(
                ([name, flag, create]) =>
                    [language, name, flag, create] as const,
            ),
        ),
    )("%sで%sの%sに残りの振り先を添える書き方の例を出すこと", (language, _, flag, create) => {
        const description = create(language).options.find(
            (candidate) => candidate.long === flag,
        )?.description
        expect(description).toContain("AS+B2")
        expect(description).toContain("HB+S2")
    })

    it.each([
        ["calc", "--attacker-ability", createCalcCommand],
        ["calc", "--defender-ability", createCalcCommand],
        ["sp", "--attacker-ability", createSpCommand],
        ["sp", "--defender-ability", createSpCommand],
        ["batch", "--attackers", createBatchCommand],
    ])("%sの%sに特性を省いたときの既定と none を出すこと", (_, flag, create) => {
        const descriptionOf = (language: Language) =>
            create(language).options.find(
                (candidate) => candidate.long === flag,
            )?.description
        expect(descriptionOf("ja")).toContain("持てる特性の 1 つ目")
        expect(descriptionOf("ja")).toContain("none")
        expect(descriptionOf("ja")).not.toContain("警告を出す")
        expect(descriptionOf("en")).toContain("first ability")
        expect(descriptionOf("en")).toContain("none")
        expect(descriptionOf("en")).not.toContain("prints a warning")
    })

    it.each([
        ["ja", "AS や a32,s32"],
        ["en", "AS or a32,s32"],
    ] as const)("batchの--attackersにspの短い書き方も使えることを%sで出すこと", (language, text) => {
        const option = createBatchCommand(language).options.find(
            (candidate) => candidate.long === "--attackers",
        )
        expect(option?.description).toContain(text)
    })

    it.each(
        [createCalcCommand, createBatchCommand, createSpCommand].flatMap(
            (create) =>
                (
                    [
                        ["ja", "トリプルアクセルは 1〜3 で、省くと 3。"],
                        ["en", "Triple Axel takes 1 to 3 and defaults to 3."],
                        [
                            "ja",
                            "ダブルのドラゴンアローは 1 か 2 で、省くと 1。--lone-target を付けたときのドラゴンアローは 2 だけ。",
                        ],
                        [
                            "en",
                            "Dragon Darts in doubles takes 1 or 2 and defaults to 1. With --lone-target Dragon Darts is always 2.",
                        ],
                    ] as const
                ).map(
                    ([language, text]) =>
                        [
                            create(language).name(),
                            language,
                            text,
                            create,
                        ] as const,
                ),
        ),
    )("%sの--hitsに、技で決まる当たる回数の範囲と既定を%sで出すこと", (_, language, text, create) => {
        const option = create(language).options.find(
            (candidate) => candidate.long === "--hits",
        )
        expect(option?.description).toContain(text)
    })

    it.each(
        [createCalcCommand, createBatchCommand, createSpCommand].flatMap(
            (create) =>
                (
                    [
                        ["ja", "省くと 2 倍にならないものとして計算する。"],
                        ["en", "Without it, the power is not doubled."],
                    ] as const
                ).map(
                    ([language, text]) =>
                        [
                            create(language).name(),
                            language,
                            text,
                            create,
                        ] as const,
                ),
        ),
    )("%sの--power-doubledに、省いたときの前提を%sで出すこと", (_, language, text, create) => {
        const option = create(language).options.find(
            (candidate) => candidate.long === "--power-doubled",
        )
        expect(option?.description).toContain(text)
    })

    const headingsOf = (target: Command) =>
        target
            .helpInformation()
            .match(/^(?:(?:[A-Z][a-z ]* )?[Oo]ptions|\S*オプション):$/gm)
    const groupOf = (flag: string): string | undefined =>
        command.options.find((option) => option.long === flag)
            ?.helpGroupHeading ?? "Options:"

    it("オプションをコマンドのオプションのあとに用途ごとの見出しに分けること", () => {
        expect(headingsOf(command)).toStrictEqual([
            "オプション:",
            "育成のオプション:",
            "場のオプション:",
            "技のオプション:",
            "戦闘中の状態のオプション:",
            "定数ダメージのオプション:",
        ])
    })

    it("英語では用途ごとの見出しを英語で出すこと", () => {
        expect(headingsOf(createCalcCommand("en"))).toStrictEqual([
            "Options:",
            "Build options:",
            "Field options:",
            "Move options:",
            "Battle state options:",
            "Residual damage options:",
        ])
    })

    it("spとbatchもコマンドのオプションを先頭に出し同じ順で見出しを並べること", () => {
        expect(headingsOf(createSpCommand("ja"))).toStrictEqual(
            headingsOf(command),
        )
        expect(headingsOf(createBatchCommand("ja"))).toStrictEqual([
            "オプション:",
            "場のオプション:",
            "技のオプション:",
            "戦闘中の状態のオプション:",
            "定数ダメージのオプション:",
        ])
    })

    it.each([
        ["--attacker", "育成のオプション:"],
        ["--defender-item", "育成のオプション:"],
        ["--weather", "場のオプション:"],
        ["--steely-spirit-ally", "場のオプション:"],
        ["--unnerve-ally", "場のオプション:"],
        ["--fairy-aura-on-field", "場のオプション:"],
        ["--critical", "技のオプション:"],
        ["--hits", "技のオプション:"],
        ["--stockpile-count", "技のオプション:"],
        ["--attacker-status", "戦闘中の状態のオプション:"],
        ["--defender-endured", "戦闘中の状態のオプション:"],
        ["--attacker-moving-after-defender", "戦闘中の状態のオプション:"],
        ["--attacker-libero-or-protean-used", "戦闘中の状態のオプション:"],
        ["--residual-damage", "定数ダメージのオプション:"],
        ["--defender-contacts", "定数ダメージのオプション:"],
        ["--turns", "Options:"],
        ["--defender-move", "Options:"],
        ["--json", "Options:"],
    ])("%sを%sに出すこと", (flag, heading) => {
        expect(groupOf(flag)).toBe(heading)
    })
})

describe("createCalcCommand", () => {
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
    const hippowdonArgv = [
        "--defender",
        "Hippowdon",
        "--defender-nature",
        "Impish",
        "--defender-sp",
        "32,0,2,0,32,0",
        "--defender-ability",
        "Sand-Stream",
    ]
    const espathraDefenderArgv = [
        "--defender",
        "Espathra",
        "--defender-nature",
        "Timid",
        "--defender-sp",
        "32,0,28,0,0,6",
        "--defender-ability",
        "Speed-Boost",
    ]

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("コマンドラインからダメージを標準出力に出すこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(["Lumina-Crash", ...attackerArgv, ...hippowdonArgv], {
                from: "user",
            })

        expect(log).toHaveBeenCalledWith(
            [
                "45 45 46 46 48 48 48 49 49 49 51 51 51 52 52 54",
                "45 - 54 (20.9% - 25.1%)",
                "確定 5 発 / 乱数 4 発 (0.1% 未満)",
                "前提: この技は使うたびにダメージが変わることがあるが、1 回目のダメージが 2 回目以降も続くものとして数える",
                "急所率: 1/24（ランク 0）",
            ].join("\n"),
        )
        expect(process.exitCode).toBe(0)
    })

    it("入力の誤りを標準エラーに書き終了コードが2になること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                ["Lumina-Crash", ...attackerArgv, "--defender", "Unknown"],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("ポケモンが見つからない: Unknown")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("攻撃側を省くと使用方法の誤りになること", async () => {
        const parse = createCalcCommand("ja")
            .exitOverride()
            .configureOutput({ writeErr: () => {} })
            .parseAsync(["Lumina-Crash", ...hippowdonArgv], { from: "user" })

        await expect(parse).rejects.toThrow(
            "required option '--attacker <pokemonId>' not specified",
        )
        await expect(parse).rejects.toMatchObject({
            exitCode: EXIT_USAGE_ERROR,
        })
    })

    it("負の能力ランクを値として受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...espathraDefenderArgv,
                    "--attacker-ranks",
                    "-1,0,-1,0,0",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            expect.stringContaining(
                "23 23 24 24 24 24 24 25 25 25 26 26 26 27 27 27",
            ),
        )
        expect(process.exitCode).toBe(0)
    })

    it("性別をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--attacker-gender",
                    "unknown",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith(
            "性別が見つからない: unknown（使える値: male、female、genderless）",
        )
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("ひんし数をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--fainted-allies",
                    "-1",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("faintedAllies の値が正しくない: -1")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("受けたダメージをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--damage-taken-this-turn",
                    "-1",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith(
            "damageTakenThisTurn の値が正しくない: -1",
        )
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("参加者をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--party",
                    "Unknown",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("ポケモンが見つからない: Unknown")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("たくわえた回数をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--stockpile-count",
                    "4",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("stockpileCount の値が正しくない: 4")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("みがわりの残りHPをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--defender-substitute",
                    "--defender-substitute-hp",
                    "1000",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith(
            "substituteHp の値が正しくない: 1000",
        )
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("使用の回数をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--turns",
                    "0",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("turns の値が正しくない: 0")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("急所率で混ぜる指定をコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--critical",
                    "--critical-by-chance",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith(
            "isCriticalByChance の値が正しくない: 必ず急所に当たる",
        )
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("防御側の技とトリックルームとおいかぜをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--defender-move",
                    "Earthquake",
                    "--trick-room",
                    "--defender-tailwind",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            expect.stringContaining(
                [
                    "優先度: 攻撃側 0 / 防御側 0",
                    "素早さ: 攻撃側 144 / 防御側 134",
                    "攻撃側が防御側より先に動く確率: 0.0%",
                ].join("\n"),
            ),
        )
        expect(process.exitCode).toBe(0)
    })

    it("バインドの残りターンをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--defender-bound",
                    "--defender-bound-turns",
                    "6",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("boundTurns の値が正しくない: 6")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("まきびしをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--spikes",
                    "1",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            expect.stringContaining(
                "1 回目の使用の前の定数ダメージ: まきびし -26",
            ),
        )
        expect(process.exitCode).toBe(0)
    })

    it("もうどくの経過ターンをコマンドラインから受け取ること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    ...attackerArgv,
                    ...hippowdonArgv,
                    "--defender-status",
                    "badly-poisoned",
                    "--defender-toxic-turns",
                    "16",
                ],
                { from: "user" },
            )

        expect(error).toHaveBeenCalledWith("toxicTurns の値が正しくない: 16")
        expect(log).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(2)
    })

    it("jsonを渡すと標準出力がJSONになること", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                ["Lumina-Crash", ...attackerArgv, ...hippowdonArgv, "--json"],
                { from: "user" },
            )

        const parsed = JSON.parse(log.mock.calls[0]?.[0])

        expect(Object.keys(parsed)).toStrictEqual([
            "attacker",
            "defender",
            "typeEffectiveness",
            "rolls",
            "summary",
            "knockOut",
            "damagePremise",
            "critical",
        ])
        expect(parsed.rolls).toHaveLength(16)
        expect(process.exitCode).toBe(0)
    })
})

describe("calc の能力ポイントの短い書き方", () => {
    const sixValues: CalcOptions = {
        attacker: "Espathra",
        attackerNature: "Timid",
        attackerSp: "32,0,28,0,0,6",
        attackerAbility: "Speed-Boost",
        defender: "Hippowdon",
        defenderNature: "Impish",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
    }
    const shortForms: CalcOptions = {
        ...sixValues,
        attackerSp: "h32,b28,s6",
        defenderSp: "HD",
    }

    afterEach(() => {
        vi.restoreAllMocks()
        // 立てたままだと vitest 自身が非ゼロで終了する
        process.exitCode = undefined
    })

    it("攻撃側の部分指定と防御側のプリセットが6つ並べた形と同じ結果になること", () => {
        expect(runCalc("Lumina-Crash", shortForms, "ja")).toStrictEqual(
            runCalc("Lumina-Crash", sixValues, "ja"),
        )
    })

    it("攻撃側と防御側の残りの振り先を添えたプリセットが6つ並べた形と同じ結果になること", () => {
        const sixValuesOfPresets: CalcOptions = {
            ...sixValues,
            attackerSp: "0,32,0,2,0,32",
            defenderSp: "32,0,32,0,0,2",
        }

        expect(
            runCalc(
                "Lumina-Crash",
                { ...sixValues, attackerSp: "AS+C2", defenderSp: "HB+S2" },
                "ja",
            ),
        ).toStrictEqual(runCalc("Lumina-Crash", sixValuesOfPresets, "ja"))
    })

    it("jsonの両者の能力ポイントは短い書き方を展開した値になること", () => {
        const parsed = JSON.parse(
            runCalc("Lumina-Crash", { ...shortForms, json: true }, "ja").stdout,
        )

        expect(parsed.attacker.sp).toStrictEqual({
            h: 32,
            a: 0,
            b: 28,
            c: 0,
            d: 0,
            s: 6,
        })
        expect(parsed.defender.sp).toStrictEqual({
            h: 32,
            a: 0,
            b: 2,
            c: 0,
            d: 32,
            s: 0,
        })
    })

    it("コマンドラインの--attacker-spと--defender-spでも短い書き方を読むこと", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => {})

        await createCalcCommand("ja")
            .exitOverride()
            .parseAsync(
                [
                    "Lumina-Crash",
                    "--attacker",
                    "Espathra",
                    "--attacker-nature",
                    "Timid",
                    "--attacker-sp",
                    "H32 B28 S6",
                    "--attacker-ability",
                    "Speed-Boost",
                    "--defender",
                    "Hippowdon",
                    "--defender-nature",
                    "Impish",
                    "--defender-sp",
                    "hd",
                    "--defender-ability",
                    "Sand-Stream",
                ],
                { from: "user" },
            )

        expect(log).toHaveBeenCalledWith(
            runCalc("Lumina-Crash", sixValues, "ja").stdout,
        )
        expect(process.exitCode).toBe(0)
    })
})

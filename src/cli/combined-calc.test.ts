import { afterEach, describe, expect, it, vi } from "vitest"
import { createCalcCommand } from "@/cli/calc"
import { toCalculateDamageInput } from "@/cli/damage-input"
import type { Language } from "@/cli/language"
import {
    type CombinedAttack,
    type CombinedAttackInput,
    calculateCombinedAttack,
    calculateDamage,
    createBuild,
    type ItemId,
    type PokemonId,
    pokemon,
} from "@/index"

const PAIR_COUNT = 256
const DEFENDER_SP = 32

interface Output {
    readonly stdout: string
    readonly stderr: string
    readonly exitCode: typeof process.exitCode
}

const runCalcCommand = async (
    argv: readonly string[],
    language: Language = "ja",
): Promise<Output> => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    await createCalcCommand(language)
        .exitOverride()
        .parseAsync([...argv], { from: "user" })
    const output = {
        stdout: log.mock.calls.join("\n"),
        stderr: error.mock.calls.join("\n"),
        exitCode: process.exitCode,
    }
    log.mockRestore()
    error.mockRestore()
    return output
}

const garchomp = ["--attacker", "ガブリアス", "--attacker-ability", "さめはだ"]
const charizard = ["--attacker", "リザードン", "--attacker-ability", "もうか"]
const weavile = [
    "--attacker",
    "マニューラ",
    "--attacker-ability",
    "プレッシャー",
]
const metagross = [
    "--defender",
    "メタグロス",
    "--defender-ability",
    "クリアボディ",
    "--defender-sp",
    "h32",
]
const dragonite = [
    "--defender",
    "カイリュー",
    "--defender-ability",
    "マルチスケイル",
]
const doubles = ["--battle-format", "doubles"]

const earthquakeAndHeatWave = ["じしん", "ねっぷう", ...garchomp, ...charizard]

type Bounds = readonly [min: number, max: number]
const boundsOf = ({
    minDamage,
    maxDamage,
}: {
    minDamage: number
    maxDamage: number
}): Bounds => [minDamage, maxDamage]

const jsonOf = async (argv: readonly string[]) =>
    JSON.parse((await runCalcCommand([...argv, "--json"])).stdout)
const attackBoundsOf = async (argv: readonly string[]) =>
    (await jsonOf(argv)).attacks.map(
        ({ damage }: { damage: Parameters<typeof boundsOf>[0] }) =>
            boundsOf(damage),
    )

afterEach(() => {
    vi.restoreAllMocks()
    // 立てたままだと vitest 自身が非ゼロで終了する
    process.exitCode = undefined
})

describe("2匹で攻撃するcalc", () => {
    describe("結果", () => {
        const real = (
            pokemonId: PokemonId,
            abilityId: Parameters<typeof createBuild>[0]["abilityId"],
            h: number,
            itemId?: ItemId,
        ) => {
            const built = pokemon(
                createBuild({
                    pokemonId,
                    natureId: "Hardy",
                    sp: { h, a: 0, b: 0, c: 0, d: 0, s: 0 },
                    ...(abilityId !== undefined && { abilityId }),
                    ...(itemId !== undefined && { itemId }),
                }),
            )
            if (built === undefined) throw new Error(`Unknown: ${pokemonId}`)
            return built
        }
        const metagrossWith = (itemId?: ItemId) =>
            real("Metagross", "Clear-Body", DEFENDER_SP, itemId)
        const attackOf = {
            じしん: {
                moveId: "Earthquake",
                attacker: real("Garchomp", "Rough-Skin", 0),
            },
            ストーンエッジ: {
                moveId: "Stone-Edge",
                attacker: real("Garchomp", "Rough-Skin", 0),
            },
            ねっぷう: {
                moveId: "Heat-Wave",
                attacker: real("Charizard", "Blaze", 0),
            },
            はたきおとす: {
                moveId: "Knock-Off",
                attacker: real("Weavile", "Pressure", 0),
            },
        } as const satisfies Record<string, CombinedAttack>
        const argvOf = {
            じしん: garchomp,
            ストーンエッジ: garchomp,
            ねっぷう: charizard,
            はたきおとす: weavile,
        } as const

        it.each<
            [
                keyof typeof attackOf,
                keyof typeof attackOf,
                string,
                readonly string[],
                CombinedAttackInput["defender"],
                readonly [Bounds, Bounds],
                number,
            ]
        >([
            [
                "じしん",
                "ねっぷう",
                "持ち物なしのメタグロス",
                metagross,
                metagrossWith(),
                [
                    [84, 102],
                    [96, 114],
                ],
                227,
            ],
            [
                "じしん",
                "ねっぷう",
                "オボンのみのメタグロス",
                [...metagross, "--defender-item", "オボンのみ"],
                metagrossWith("Sitrus-Berry"),
                [
                    [84, 102],
                    [96, 114],
                ],
                131,
            ],
            [
                "ねっぷう",
                "じしん",
                "オボンのみのメタグロス",
                [...metagross, "--defender-item", "オボンのみ"],
                metagrossWith("Sitrus-Berry"),
                [
                    [96, 114],
                    [84, 102],
                ],
                0,
            ],
            [
                "じしん",
                "ねっぷう",
                "シュカのみのメタグロス",
                [...metagross, "--defender-item", "シュカのみ"],
                metagrossWith("Shuca-Berry"),
                [
                    [42, 51],
                    [96, 114],
                ],
                0,
            ],
            [
                "はたきおとす",
                "じしん",
                "シュカのみのメタグロス",
                [...metagross, "--defender-item", "シュカのみ"],
                metagrossWith("Shuca-Berry"),
                [
                    [102, 122],
                    [84, 102],
                ],
                255,
            ],
            [
                "ストーンエッジ",
                "ねっぷう",
                "マルチスケイルのカイリュー",
                dragonite,
                real("Dragonite", "Multiscale", 0),
                [
                    [50, 59],
                    [21, 25],
                ],
                0,
            ],
        ])("%sと%sで%sを攻撃した結果が、ライブラリの結果と一致すること", async (first, second, _name, defenderArgv, defender, bounds, knockOutCount) => {
            const parsed = await jsonOf([
                first,
                second,
                ...argvOf[first],
                ...argvOf[second],
                ...defenderArgv,
            ])

            expect(
                parsed.attacks.map(
                    (attack: { damage: Parameters<typeof boundsOf>[0] }) =>
                        boundsOf(attack.damage),
                ),
            ).toStrictEqual(bounds)
            expect(parsed.knockOutProbability).toBe(knockOutCount / PAIR_COUNT)
            const result = calculateCombinedAttack({
                defender,
                attacks: [attackOf[first], attackOf[second]],
            })
            expect({
                attacks: parsed.attacks.map(
                    (attack: { damage: unknown }) => attack.damage,
                ),
                total: parsed.total,
                knockOutProbability: parsed.knockOutProbability,
                premises: parsed.premises,
            }).toStrictEqual(result)
        })

        it("1匹ずつのダメージ、合計、倒せる確率を日本語で出すこと", async () => {
            expect(
                await runCalcCommand([
                    ...earthquakeAndHeatWave,
                    ...metagross,
                    ...doubles,
                ]),
            ).toStrictEqual({
                stdout: [
                    "1. ガブリアスのじしん: 84 - 102 (44.9% - 54.5%)",
                    "2. リザードンのねっぷう: 96 - 114 (51.3% - 61.0%)",
                    "合計: 180 - 216 (96.3% - 115.5%)",
                    "2 匹の攻撃で倒せる確率: 88.7%",
                ].join("\n"),
                stderr: "",
                exitCode: 0,
            })
        })

        it("1匹ずつのダメージ、合計、倒せる確率を英語で出すこと", async () => {
            expect(
                (
                    await runCalcCommand(
                        [...earthquakeAndHeatWave, ...metagross, ...doubles],
                        "en",
                    )
                ).stdout,
            ).toBe(
                [
                    "1. Garchomp's Earthquake: 84 - 102 (44.9% - 54.5%)",
                    "2. Charizard's Heat Wave: 96 - 114 (51.3% - 61.0%)",
                    "Total: 180 - 216 (96.3% - 115.5%)",
                    "Chance to knock out with both attacks: 88.7%",
                ].join("\n"),
            )
        })

        it("--jsonで2匹の攻撃側と技、防御側を出し、前提が無ければ空の配列にすること", async () => {
            const parsed = await jsonOf([
                ...earthquakeAndHeatWave,
                ...metagross,
            ])

            expect(Object.keys(parsed)).toStrictEqual([
                "attacks",
                "defender",
                "total",
                "knockOutProbability",
                "premises",
            ])
            expect(parsed.attacks).toMatchObject([
                { attacker: { pokemonId: "Garchomp" }, moveId: "Earthquake" },
                { attacker: { pokemonId: "Charizard" }, moveId: "Heat-Wave" },
            ])
            expect(parsed.defender.pokemonId).toBe("Metagross")
            expect(boundsOf(parsed.total)).toStrictEqual([180, 216])
            expect(parsed.premises).toStrictEqual([])
        })

        it("--jsonで、姿が変わって攻撃する攻撃側だけに攻撃するときの姿を出すこと", async () => {
            const { attacks } = await jsonOf([
                "せいなるつるぎ",
                "じしん",
                "--attacker",
                "ギルガルド(シールドフォルム)",
                ...garchomp,
                ...metagross,
            ])

            expect(attacks[0].attackForm.pokemonId).toBe("Blade-Aegislash")
            expect(attacks[1]).not.toHaveProperty("attackForm")
        })

        it.each<[string, readonly string[], string, string]>([
            [
                "確率で起きる追加効果",
                ["ねっぷう", "じしん", ...charizard, ...garchomp, ...metagross],
                "前提: 1 匹目の技の確率で起きる追加効果と変化技の効果は、2 匹目の計算に入れない。必ず起きる追加効果にも、こごえるかぜで下がる素早さのように入れないものがある",
                "Assumption: chance-based added effects and status move effects of the first move are not counted in the second attack, nor are some guaranteed added effects such as the Speed drop of Icy Wind",
            ],
            [
                "必ず起きる追加効果",
                [
                    "こごえるかぜ",
                    "じしん",
                    ...weavile,
                    ...garchomp,
                    ...dragonite,
                ],
                "前提: 1 匹目の技の確率で起きる追加効果と変化技の効果は、2 匹目の計算に入れない。必ず起きる追加効果にも、こごえるかぜで下がる素早さのように入れないものがある",
                "Assumption: chance-based added effects and status move effects of the first move are not counted in the second attack, nor are some guaranteed added effects such as the Speed drop of Icy Wind",
            ],
            [
                "防御側の持ち物の反応",
                [
                    ...earthquakeAndHeatWave,
                    ...metagross,
                    "--defender-item",
                    "じゃくてんほけん",
                ],
                "前提: 1 匹目の攻撃を受けた防御側の特性や持ち物による能力の変化と交代は、2 匹目の計算に入れない",
                "Assumption: stat changes and switching caused by the defender's ability or item after the first attack are not counted in the second attack",
            ],
            [
                "はたきおとすの前に食べるきのみ",
                [
                    "はたきおとす",
                    "じしん",
                    ...weavile,
                    ...garchomp,
                    ...metagross,
                    "--defender-item",
                    "オボンのみ",
                ],
                "前提: 1 匹目のはたきおとすで持ち物が無くなる前に、防御側が回復のきのみを食べるものとして数える",
                "Assumption: the defender is counted as eating its healing berry before the first attacker's Knock Off removes it",
            ],
            [
                "まもるの解除",
                [
                    "フェイント",
                    "じしん",
                    ...weavile,
                    ...garchomp,
                    ...metagross,
                    "--defender-protected",
                ],
                "前提: 1 匹目の技でまもるが解けることは、2 匹目の計算に入れない",
                "Assumption: the first move lifting the defender's protection is not counted in the second attack",
            ],
        ])("引き継がない%sを前提の行に出すこと", async (_name, argv, ja, en) => {
            expect(
                (await runCalcCommand(argv, "ja")).stdout.split("\n").at(-1),
            ).toBe(ja)
            expect(
                (await runCalcCommand(argv, "en")).stdout.split("\n").at(-1),
            ).toBe(en)
        })
    })

    describe("オプションを掛ける相手", () => {
        it("いのちのたまとてだすけを、直前に書いたリザードンだけに掛けること", async () => {
            const boosts = ["--attacker-item", "いのちのたま", "--helping-hand"]
            expect(
                await attackBoundsOf([
                    "じしん",
                    "ねっぷう",
                    ...garchomp,
                    ...charizard,
                    ...boosts,
                    ...metagross,
                ]),
            ).toStrictEqual([
                [84, 102],
                [182, 218],
            ])
        })

        it("1匹目のあとに書いた攻撃側のオプションを2匹目に掛けないこと", async () => {
            const [first, second] = await attackBoundsOf([
                "じしん",
                "ねっぷう",
                ...garchomp,
                "--attacker-sp=a32",
                "--critical",
                ...charizard,
                ...metagross,
            ])
            expect(second).toStrictEqual([96, 114])
            const { moveId, attacker, defender } = toCalculateDamageInput(
                "じしん",
                {
                    attacker: "ガブリアス",
                    attackerNature: "Hardy",
                    attackerSp: "a32",
                    attackerAbility: "さめはだ",
                    defender: "メタグロス",
                    defenderNature: "Hardy",
                    defenderSp: "h32",
                    defenderAbility: "クリアボディ",
                },
            )
            const rolls = calculateDamage({
                moveId,
                attacker,
                defender,
                isCritical: true,
                battleFormat: "doubles",
            })
            expect(first).toStrictEqual([
                Math.min(...rolls),
                Math.max(...rolls),
            ])
        })

        it("防御側と場のオプションは、どこに書いても2匹に共通で掛けること", async () => {
            const field = [
                ...metagross,
                "--weather",
                "にほんばれ",
                "--light-screen",
                "--friend-guarded",
                "--attacker-tailwind",
            ]
            const atEnd = await runCalcCommand([
                ...earthquakeAndHeatWave,
                ...field,
            ])
            const atStart = await runCalcCommand([
                ...field,
                ...earthquakeAndHeatWave,
            ])
            const inMiddle = await runCalcCommand([
                "じしん",
                ...garchomp,
                ...field,
                "ねっぷう",
                ...charizard,
            ])

            expect(atEnd.exitCode).toBe(0)
            expect(atStart).toStrictEqual(atEnd)
            expect(inMiddle).toStrictEqual(atEnd)
            expect(atEnd.stdout).not.toBe(
                (await runCalcCommand([...earthquakeAndHeatWave, ...metagross]))
                    .stdout,
            )
        })
    })

    describe("情報と警告", () => {
        it("バトルの形式を省くと、doublesと同じ結果にして情報の行を出すこと", async () => {
            const argv = [...earthquakeAndHeatWave, ...metagross]
            const omitted = await runCalcCommand(argv)
            const explicit = await runCalcCommand([...argv, ...doubles])

            expect(omitted.stdout).toBe(explicit.stdout)
            expect(omitted.stderr).toBe(
                "情報: --battle-format が指定されていないので、ダブルバトルとして計算した。",
            )
            expect(explicit.stderr).toBe("")
        })

        const dragonDartsOnce = [
            "--attacker",
            "ドラパルト",
            "--attacker-ability",
            "クリアボディ",
            "--hits",
            "1",
        ]

        it.each<[string, readonly string[]]>([
            [
                "1匹目",
                ["ドラゴンアロー", "じしん", ...dragonDartsOnce, ...garchomp],
            ],
            [
                "2匹目",
                ["じしん", "ドラゴンアロー", ...garchomp, ...dragonDartsOnce],
            ],
        ])("%sのドラゴンアローが1回だけ当たる計算でも、バトルの形式の省略とdoublesの結果が同じになること", async (_name, attacks) => {
            const argv = [...attacks, ...metagross]
            const omitted = await runCalcCommand(argv)
            const explicit = await runCalcCommand([...argv, ...doubles])

            expect(explicit.exitCode).toBe(0)
            expect(omitted.exitCode).toBe(0)
            expect(omitted.stdout).toBe(explicit.stdout)
        })

        it("範囲に防御側だけがいるドラゴンアローを1回にすると、バトルの形式を省いてもdoublesと同じエラーになること", async () => {
            const argv = [
                "ドラゴンアロー",
                "じしん",
                ...dragonDartsOnce,
                "--lone-target",
                ...garchomp,
                ...metagross,
            ]
            const omitted = await runCalcCommand(argv)

            expect(omitted).toStrictEqual({
                stdout: "",
                stderr: "1 匹目の攻撃側: hits の値が正しくない: 1",
                exitCode: 2,
            })
            expect(await runCalcCommand([...argv, ...doubles])).toStrictEqual(
                omitted,
            )
        })

        it("特性の省略と覚えない技を、何匹目の攻撃側かを添えて出すこと", async () => {
            const argv = [
                "ねっぷう",
                "じしん",
                "--attacker",
                "ガブリアス",
                "--attacker",
                "リザードン",
                "--attacker-ability",
                "さめはだ",
                ...metagross,
                ...doubles,
            ]

            expect((await runCalcCommand(argv)).stderr.split("\n")).toEqual([
                "情報: 1 匹目のガブリアスは特性が指定されていないので、1 つ目の特性のすながくれで計算した（持てる特性: すながくれ、さめはだ）。",
                "警告: 1 匹目のガブリアスは ねっぷうを覚えない。",
                "警告: 2 匹目のリザードンはさめはだを特性に持てない。",
            ])
            expect((await runCalcCommand(argv, "en")).stderr).toContain(
                "Warning: attacker 1 (Garchomp) does not learn Heat Wave.",
            )
        })

        it.each<[string, readonly string[], string, string]>([
            [
                "省いた",
                [],
                "情報: 1 匹目のカミツオロチのきまぐレーザーは威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。",
                "Info: attacker 1 (Hydrapple) may use Fickle Beam with doubled power; calculated assuming the power is not doubled.",
            ],
            [
                "付けた",
                ["--power-doubled"],
                "情報: 1 匹目のカミツオロチのきまぐレーザーは、威力が 2 倍になる前提で計算した。",
                "Info: attacker 1 (Hydrapple) was calculated assuming the power of Fickle Beam is doubled.",
            ],
        ])("--power-doubledを%sとき、計算に使った威力の前提を出すこと", async (_name, powerDoubled, ja, en) => {
            const argv = [
                "きまぐレーザー",
                "ねっぷう",
                "--attacker",
                "カミツオロチ",
                "--attacker-ability",
                "さいせいりょく",
                ...powerDoubled,
                ...charizard,
                ...metagross,
                ...doubles,
            ]

            expect((await runCalcCommand(argv, "ja")).stderr).toBe(ja)
            expect((await runCalcCommand(argv, "en")).stderr).toBe(en)
        })
    })

    describe("エラーになる入力", () => {
        const optionErrors: [string, readonly string[], string, string][] = [
            "--turns=2",
            "--critical-by-chance",
            "--defender-move=バレットパンチ",
            "--residual-damage",
            "--stealth-rock",
            "--spikes=1",
            "--defender-toxic-turns=1",
            "--defender-bound",
            "--defender-bound-turns=4",
            "--defender-attacks",
            "--defender-contacts",
        ].map((argument) => {
            const flag = argument.replace(/=.*/, "")
            return [
                `${flag}を渡す`,
                [...earthquakeAndHeatWave, argument],
                `${flag} は 2 匹の攻撃と一緒に使えない`,
                `${flag} can't be used with two attackers`,
            ]
        })

        it.each<[string, readonly string[], string, string]>([
            [
                "シングルバトルを指定する",
                [...earthquakeAndHeatWave, "--battle-format", "singles"],
                "2 匹の攻撃はダブルバトルでだけ計算できる: --battle-format を省くか doubles を渡す",
                "two attackers can only be calculated in doubles: leave out --battle-format or give doubles",
            ],
            [
                "攻撃側を3匹書く",
                [...earthquakeAndHeatWave, ...weavile],
                "--attacker は 2 つまで指定できる: 3 つある",
                "--attacker can be given up to 2 times but got 3",
            ],
            [
                "攻撃側が2匹で技が1つ",
                ["じしん", ...garchomp, ...charizard],
                "--attacker と技の数が合わない: --attacker は 2 つ、技は 1 つある",
                "the numbers of --attacker and moves differ (--attacker: 2, moves: 1)",
            ],
            [
                "攻撃側が1匹で技が2つ",
                ["じしん", "ねっぷう", ...garchomp],
                "--attacker と技の数が合わない: --attacker は 1 つ、技は 2 つある",
                "the numbers of --attacker and moves differ (--attacker: 1, moves: 2)",
            ],
            [
                "攻撃側のオプションを最初の--attackerより前に書く",
                ["--helping-hand", ...earthquakeAndHeatWave],
                "--helping-hand が最初の --attacker より前にある: --attacker を 2 つ書くときは、掛けるポケモンの --attacker のあとに書く",
                "--helping-hand is before the first --attacker: with two --attacker options, write it after the --attacker it applies to",
            ],
            ...optionErrors,
        ])("%sと、理由を出して終了コードが2になること", async (_name, argv, ja, en) => {
            const input = [...argv, ...metagross]

            expect(await runCalcCommand(input, "ja")).toStrictEqual({
                stdout: "",
                stderr: ja,
                exitCode: 2,
            })
            expect((await runCalcCommand(input, "en")).stderr).toBe(en)
            expect(
                await runCalcCommand([...input, "--json"], "ja"),
            ).toStrictEqual({
                stdout: "",
                stderr: JSON.stringify({ error: { code: 2, message: ja } }),
                exitCode: 2,
            })
        })

        it.each<[string, readonly string[], string, string]>([
            [
                "ポケモンの名前",
                ["--attacker", "Unknown"],
                "ポケモンが見つからない: Unknown",
                "Unknown pokemon: Unknown",
            ],
            [
                "能力ポイント",
                [...garchomp, "--attacker-sp", "a3x"],
                "sp.a の値が正しくない: 3x",
                "Invalid sp.a: 3x",
            ],
            [
                "最大HPを超える残りHP",
                [...garchomp, "--attacker-current-hp", "9999"],
                "currentHp の値が正しくない: 9999",
                "Invalid currentHp: 9999",
            ],
            [
                "技に合わない当たる回数",
                [...garchomp, "--hits", "3"],
                "hits の値が正しくない: 3",
                "Invalid hits: 3",
            ],
        ])("攻撃側の%sの誤りに、何匹目かを添えること", async (_name, invalid, ja, en) => {
            const asFirst = [
                "じしん",
                "ねっぷう",
                ...invalid,
                ...charizard,
                ...metagross,
            ]
            const asSecond = [
                "ねっぷう",
                "じしん",
                ...charizard,
                ...invalid,
                ...metagross,
            ]

            expect(await runCalcCommand(asFirst, "ja")).toStrictEqual({
                stdout: "",
                stderr: `1 匹目の攻撃側: ${ja}`,
                exitCode: 2,
            })
            expect((await runCalcCommand(asSecond, "ja")).stderr).toBe(
                `2 匹目の攻撃側: ${ja}`,
            )
            expect((await runCalcCommand(asFirst, "en")).stderr).toBe(
                `attacker 1: ${en}`,
            )
            expect((await runCalcCommand(asSecond, "en")).stderr).toBe(
                `attacker 2: ${en}`,
            )
        })

        it.each<[string, readonly string[], string]>([
            [
                "ポケモンの名前",
                ["--defender", "Unknown"],
                "ポケモンが見つからない: Unknown",
            ],
            [
                "能力ポイント",
                [...metagross, "--defender-sp", "a3x"],
                "sp.a の値が正しくない: 3x",
            ],
            [
                "最大HPを超える残りHP",
                [...metagross, "--defender-current-hp", "9999"],
                "currentHp の値が正しくない: 9999",
            ],
            [
                "みがわりの残りHP",
                [
                    ...metagross,
                    "--defender-substitute",
                    "--defender-substitute-hp",
                    "0",
                ],
                "substituteHp の値が正しくない: 0",
            ],
            [
                "天候",
                [...metagross, "--weather", "Unknown"],
                "天候が見つからない: Unknown",
            ],
        ])("防御側と場の%sの誤りには、何匹目かを添えないこと", async (_name, target, ja) => {
            expect(
                await runCalcCommand([...earthquakeAndHeatWave, ...target]),
            ).toStrictEqual({ stdout: "", stderr: ja, exitCode: 2 })
        })

        it("攻撃側が1匹なら、攻撃側の誤りに何匹目かを添えないこと", async () => {
            expect(
                await runCalcCommand([
                    "じしん",
                    ...garchomp,
                    "--attacker-sp",
                    "a3x",
                    ...metagross,
                ]),
            ).toStrictEqual({
                stdout: "",
                stderr: "sp.a の値が正しくない: 3x",
                exitCode: 2,
            })
        })
    })
})

describe("1匹で攻撃するcalc", () => {
    it("攻撃側のオプションを--attackerの前、後、技の前に書いても同じ結果になること", async () => {
        const boosts = ["--attacker-sp", "a32", "--helping-hand"]
        const after = await runCalcCommand([
            "じしん",
            ...garchomp,
            ...boosts,
            ...metagross,
        ])
        const before = await runCalcCommand([
            "じしん",
            ...boosts,
            ...garchomp,
            ...metagross,
        ])
        const beforeMove = await runCalcCommand([
            ...boosts,
            ...garchomp,
            ...metagross,
            "じしん",
        ])

        expect(after.exitCode).toBe(0)
        expect(before).toStrictEqual(after)
        expect(beforeMove).toStrictEqual(after)
        expect(after.stdout).not.toBe(
            (await runCalcCommand(["じしん", ...garchomp, ...metagross]))
                .stdout,
        )
    })
})

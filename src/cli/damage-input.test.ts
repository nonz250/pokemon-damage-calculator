import { describe, expect, it } from "vitest"
import { type BuildOptions, NO_ABILITY_ID } from "@/cli/build"
import { createCalcCommand } from "@/cli/calc"
import {
    attackerBuildOptions,
    CALC_OPTION_SCOPES,
    type CalcOptions,
    defenderBuildOptions,
    learnsetWarningsOf,
    parsePokemonReal,
    parseRanks,
    parseTurns,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import { uncheckedId } from "@/domain/test-helper"

describe("parseRanks", () => {
    it("5個の整数を能力ランクにすること", () => {
        expect(parseRanks("1,0,-1,0,2")).toStrictEqual({
            a: 1,
            b: 0,
            c: -1,
            d: 0,
            s: 2,
        })
    })

    it("値の前後の空白を無視すること", () => {
        expect(parseRanks(" 1 ,0, -1,0,2 ")).toStrictEqual({
            a: 1,
            b: 0,
            c: -1,
            d: 0,
            s: 2,
        })
    })

    it("値の範囲は見ないこと", () => {
        expect(parseRanks("7,-7,0,0,0")).toStrictEqual({
            a: 7,
            b: -7,
            c: 0,
            d: 0,
            s: 0,
        })
    })

    it("4個しかなければ例外になること", () => {
        expect(() => parseRanks("0,0,0,0")).toThrow("Invalid ranks: 0,0,0,0")
    })

    it("6個あれば例外になること", () => {
        expect(() => parseRanks("0,0,0,0,0,0")).toThrow(
            "Invalid ranks: 0,0,0,0,0,0",
        )
    })

    it("空文字は例外になること", () => {
        expect(() => parseRanks("")).toThrow("Invalid ranks: ")
    })

    it("小数は例外になること", () => {
        expect(() => parseRanks("0,1.5,0,0,0")).toThrow("Invalid ranks.b: 1.5")
    })
})

describe("parseTurns", () => {
    it("使用の回数を整数にすること", () => {
        expect(parseTurns("2")).toBe(2)
    })

    it("前後の空白を無視すること", () => {
        expect(parseTurns(" 3 ")).toBe(3)
    })

    it("上限ちょうどの回数を受け付けること", () => {
        expect(parseTurns("100")).toBe(100)
    })

    it.each(["0", "101"])("範囲外の%s回は例外になること", (raw) => {
        expect(() => parseTurns(raw)).toThrow(`Invalid turns: ${raw}`)
    })

    it("整数でない回数は例外になること", () => {
        expect(() => parseTurns("1.5")).toThrow("Invalid turns: 1.5")
    })
})

describe("parsePokemonReal", () => {
    const espathra: BuildOptions = {
        pokemonId: "Espathra",
        natureId: "Timid",
        sp: "32,0,28,0,0,6",
        abilityId: "Speed-Boost",
        itemId: undefined,
    }
    const kangaskhan: BuildOptions = {
        pokemonId: "Kangaskhan",
        natureId: "Jolly",
        sp: "2,32,0,0,0,32",
        abilityId: undefined,
        itemId: "Kangaskhanite",
    }

    it("育成内容から実数値のポケモンを作ること", () => {
        expect(parsePokemonReal(espathra).realStats).toStrictEqual({
            h: 202,
            a: 72,
            b: 108,
            c: 121,
            d: 80,
            s: 144,
        })
    })

    it("メガストーンを持たせるとメガシンカ後になること", () => {
        const real = parsePokemonReal(kangaskhan)
        expect(real.pokemonId).toBe("Mega-Kangaskhan")
        expect(real.abilityId).toBe("Parental-Bond")
    })

    it("とくせいを指定してメガストーンを持たせるとメガシンカ後のとくせいになること", () => {
        expect(
            parsePokemonReal({ ...kangaskhan, abilityId: "Scrappy" }).abilityId,
        ).toBe("Parental-Bond")
    })

    it("とくせいに none を渡すとメガシンカしても特性なしのままになること", () => {
        const real = parsePokemonReal({ ...kangaskhan, abilityId: "none" })
        expect(real.pokemonId).toBe("Mega-Kangaskhan")
        expect(real.abilityId).toBe(NO_ABILITY_ID)
    })

    it("種が合わないメガストーンではメガシンカしないこと", () => {
        const real = parsePokemonReal({
            ...espathra,
            itemId: "Kangaskhanite",
        })
        expect(real.pokemonId).toBe("Espathra")
        expect(real.itemId).toBe("Kangaskhanite")
    })

    it("メガストーンでないもちものではメガシンカしないこと", () => {
        expect(
            parsePokemonReal({ ...espathra, itemId: "Life-Orb" }).pokemonId,
        ).toBe("Espathra")
    })

    it("未登録のポケモンは例外になること", () => {
        expect(() =>
            parsePokemonReal({ ...espathra, pokemonId: "Unknown" }),
        ).toThrow("Unknown pokemon: Unknown")
    })
})

describe("attackerBuildOptions", () => {
    const options: CalcOptions = {
        attacker: "Espathra",
        attackerNature: "Timid",
        attackerSp: "32,0,28,0,0,6",
        attackerAbility: "Speed-Boost",
        defender: "Hippowdon",
        defenderNature: "Impish",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
        defenderItem: "Leftovers",
    }

    it("攻撃側の育成のオプションを取り出すこと", () => {
        expect(attackerBuildOptions(options)).toStrictEqual({
            pokemonId: "Espathra",
            natureId: "Timid",
            sp: "32,0,28,0,0,6",
            abilityId: "Speed-Boost",
            itemId: undefined,
        })
    })
})

describe("defenderBuildOptions", () => {
    const options: CalcOptions = {
        attacker: "Espathra",
        attackerNature: "Timid",
        attackerSp: "32,0,28,0,0,6",
        attackerAbility: "Speed-Boost",
        defender: "Hippowdon",
        defenderNature: "Impish",
        defenderSp: "32,0,2,0,32,0",
        defenderAbility: "Sand-Stream",
        defenderItem: "Leftovers",
    }

    it("防御側の育成のオプションを取り出すこと", () => {
        expect(defenderBuildOptions(options)).toStrictEqual({
            pokemonId: "Hippowdon",
            natureId: "Impish",
            sp: "32,0,2,0,32,0",
            abilityId: "Sand-Stream",
            itemId: "Leftovers",
        })
    })
})

/** 計算の入力ではなく、出力の形か、同じ入力から追加で出す結果を選ぶだけなので、真偽のオプションの総覧から外す */
const OUTPUT_OPTIONS = [
    "json",
    "criticalByChance",
] as const satisfies readonly (keyof CalcOptions)[]

type BooleanOptionKey = {
    [K in keyof CalcOptions]-?: NonNullable<CalcOptions[K]> extends boolean
        ? K
        : never
}[keyof CalcOptions]

describe("learnsetWarningsOf", () => {
    it("習得技のデータが無いポケモンには覚えない技の警告を出さないこと", () => {
        expect(
            learnsetWarningsOf(
                "attacker",
                uncheckedId("Unknown"),
                "Night-Slash",
            ),
        ).toStrictEqual([])
    })
})

describe("toCalculateDamageInput", () => {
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
    const allTrueOptions: CalcOptions &
        Record<
            Exclude<BooleanOptionKey, (typeof OUTPUT_OPTIONS)[number]>,
            true
        > = {
        ...baseOptions,
        loneTarget: true,
        reflect: true,
        lightScreen: true,
        auroraVeil: true,
        friendGuarded: true,
        helpingHand: true,
        plusMinusAlly: true,
        steelySpiritAlly: true,
        unnerveAlly: true,
        fairyAuraOnField: true,
        weatherNegated: true,
        critical: true,
        defenderSwitchedIn: true,
        defenderMinimized: true,
        defenderProtected: true,
        defenderDefenseless: true,
        defenderSubstitute: true,
        defenderEndured: true,
        residualDamage: true,
        stealthRock: true,
        defenderBound: true,
        defenderAttacks: true,
        defenderContacts: true,
        attackerMovingAfterDefender: true,
        attackerMovingLast: true,
        attackerDamagedThisTurn: true,
        defenderDamagedThisTurn: true,
        defenderDisguiseBroken: true,
        attackerRanksLoweredThisTurn: true,
        attackerMoveFailedLastTurn: true,
        moveAlreadyUsedThisTurn: true,
        powerDoubled: true,
        attackerCharged: true,
        attackerFireBoosted: true,
        attackerLiberoOrProteanUsed: true,
        attackerConsumedItem: true,
        defenderConsumedItem: true,
        attackerIngrained: true,
        defenderIngrained: true,
        attackerMagnetRisen: true,
        defenderMagnetRisen: true,
        attackerSlowStartEnded: true,
        defenderSlowStartEnded: true,
        gravity: true,
        trickRoom: true,
        attackerTailwind: true,
        defenderTailwind: true,
    }

    it("未指定の項目をキーごと省くこと", () => {
        expect(
            Object.keys(toCalculateDamageInput("Lumina-Crash", baseOptions)),
        ).toStrictEqual(["moveId", "attacker", "defender"])
    })

    it("未指定の状態をポケモンのキーごと省くこと", () => {
        const { attacker, defender } = toCalculateDamageInput(
            "Lumina-Crash",
            baseOptions,
        )
        for (const key of ["status", "ranks", "currentHp"]) {
            expect(Object.hasOwn(attacker, key)).toBe(false)
            expect(Object.hasOwn(defender, key)).toBe(false)
        }
    })

    it("技IDと両方のポケモンを載せること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", baseOptions)
        expect(input.moveId).toBe("Lumina-Crash")
        expect(input.attacker.pokemonId).toBe("Espathra")
        expect(input.defender.pokemonId).toBe("Hippowdon")
    })

    it("真偽のオプションをtrueで載せること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            critical: true,
            loneTarget: true,
        })
        expect(input.isCritical).toBe(true)
        expect(input.isLoneTarget).toBe(true)
    })

    it("真偽のオプションをすべてtrueで載せること", () => {
        const base = toCalculateDamageInput("Lumina-Crash", baseOptions)
        expect(
            toCalculateDamageInput("Lumina-Crash", allTrueOptions),
        ).toStrictEqual({
            ...base,
            attacker: {
                ...base.attacker,
                consumedItem: true,
                ingrained: true,
                magnetRisen: true,
                slowStartEnded: true,
            },
            defender: {
                ...base.defender,
                consumedItem: true,
                ingrained: true,
                magnetRisen: true,
                slowStartEnded: true,
            },
            isGravity: true,
            isTrickRoom: true,
            isAttackerTailwind: true,
            isDefenderTailwind: true,
            isLoneTarget: true,
            screens: {
                isReflect: true,
                isLightScreen: true,
                isAuroraVeil: true,
            },
            isFriendGuarded: true,
            isHelpingHand: true,
            hasPlusMinusAlly: true,
            hasSteelySpiritAlly: true,
            hasUnnerveAlly: true,
            isFairyAuraOnField: true,
            isWeatherNegated: true,
            isCritical: true,
            isDefenderSwitchedIn: true,
            defenderState: {
                minimized: true,
                protected: true,
                defenseless: true,
                substitute: true,
                endured: true,
            },
            isAttackerMovingAfterDefender: true,
            isAttackerMovingLast: true,
            isAttackerDamagedThisTurn: true,
            isDefenderDamagedThisTurn: true,
            isDefenderDisguiseBroken: true,
            isAttackerRanksLoweredThisTurn: true,
            isAttackerMoveFailedLastTurn: true,
            isMoveAlreadyUsedThisTurn: true,
            isPowerDoubled: true,
            isAttackerCharged: true,
            isAttackerFireBoosted: true,
            isAttackerLiberoOrProteanUsed: true,
            residualDamage: {
                stealthRock: true,
                bound: true,
                defenderAttacks: true,
                defenderContacts: true,
            },
        })
    })

    it("calcに登録した真偽のフラグが総覧のキーと一致すること", () => {
        const registered = createCalcCommand("ja")
            .options.filter((option) => option.isBoolean())
            .map((option) => option.attributeName())
            .filter((name) => !OUTPUT_OPTIONS.some((option) => option === name))
            .sort()
        const listed = Object.entries(allTrueOptions)
            .filter(([, value]) => value === true)
            .map(([key]) => key)
            .sort()
        expect(registered).toStrictEqual(listed)
    })

    it.each(
        Object.entries(allTrueOptions)
            .filter(([, value]) => value === true)
            .map(([key]) => key),
    )("総覧の%sを1つだけtrueにすると計算の入力が変わること", (key) => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                [key]: true,
            }),
        ).not.toStrictEqual(toCalculateDamageInput("Lumina-Crash", baseOptions))
    })

    it("急所率で混ぜる指定は計算の入力に写さないこと", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                criticalByChance: true,
            }),
        ).toStrictEqual(toCalculateDamageInput("Lumina-Crash", baseOptions))
    })

    it("防御側の技は計算の入力に写さないこと", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderMove: "Earthquake",
            }),
        ).toStrictEqual(toCalculateDamageInput("Lumina-Crash", baseOptions))
    })

    it("壁のオプションをscreensにまとめること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                reflect: true,
                lightScreen: true,
            }).screens,
        ).toStrictEqual({ isReflect: true, isLightScreen: true })
    })

    it("壁を1つも指定しなければscreensを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "screens",
            ),
        ).toBe(false)
    })

    it("防御側の一時状態をdefenderStateにまとめること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderMinimized: true,
                defenderProtected: true,
            }).defenderState,
        ).toStrictEqual({ minimized: true, protected: true })
    })

    it("防御側の一時状態を1つも指定しなければdefenderStateを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "defenderState",
            ),
        ).toBe(false)
    })

    it("みがわりの残りHPを整数にしてdefenderStateに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderSubstitute: true,
                defenderSubstituteHp: "20",
            }).defenderState,
        ).toStrictEqual({ substitute: true, substituteHp: 20 })
    })

    it("整数でないみがわりの残りHPは例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderSubstitute: true,
                defenderSubstituteHp: "1.5",
            }),
        ).toThrow("Invalid substituteHp: 1.5")
    })

    it("定数ダメージの数値のオプションを整数にしてresidualDamageに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                spikes: "3",
                defenderToxicTurns: "2",
                defenderBound: true,
                defenderBoundTurns: "5",
            }).residualDamage,
        ).toStrictEqual({
            spikesLayers: 3,
            toxicTurns: 2,
            bound: true,
            boundTurns: 5,
        })
    })

    it("residual-damageだけなら空のresidualDamageを載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                residualDamage: true,
            }).residualDamage,
        ).toStrictEqual({})
    })

    it("定数ダメージのオプションが無ければresidualDamageを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "residualDamage",
            ),
        ).toBe(false)
    })

    it("整数でないまきびしの層は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                spikes: "1.5",
            }),
        ).toThrow("Invalid spikesLayers: 1.5")
    })

    it("整数でないもうどくの経過ターンは例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderToxicTurns: "x",
            }),
        ).toThrow("Invalid toxicTurns: x")
    })

    it("整数でないバインドの残りターンは例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderBoundTurns: "2.5",
            }),
        ).toThrow("Invalid boundTurns: 2.5")
    })

    it("能力ランクを5個に分けてポケモンに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                attackerRanks: "0,0,1,0,0",
            }).attacker.ranks,
        ).toStrictEqual({ a: 0, b: 0, c: 1, d: 0, s: 0 })
    })

    it("状態異常をポケモンに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderStatus: "burn",
            }).defender.status,
        ).toBe("burn")
    })

    it("性別をポケモンに載せること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            attackerGender: "male",
            defenderGender: "genderless",
        })
        expect(input.attacker.gender).toBe("male")
        expect(input.defender.gender).toBe("genderless")
    })

    it("性別を指定しなければポケモンのキーごと省くこと", () => {
        const { attacker, defender } = toCalculateDamageInput(
            "Lumina-Crash",
            baseOptions,
        )
        expect(Object.hasOwn(attacker, "gender")).toBe(false)
        expect(Object.hasOwn(defender, "gender")).toBe(false)
    })

    it("未知の性別は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                attackerGender: "unknown",
            }),
        ).toThrow("Unknown gender: unknown")
    })

    it("道具が無くなった状態をポケモンに載せること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            attackerConsumedItem: true,
            defenderConsumedItem: true,
        })
        expect(input.attacker.consumedItem).toBe(true)
        expect(input.defender.consumedItem).toBe(true)
    })

    it("道具が無くなった状態を指定しなければポケモンのキーごと省くこと", () => {
        const { attacker, defender } = toCalculateDamageInput(
            "Lumina-Crash",
            baseOptions,
        )
        expect(Object.hasOwn(attacker, "consumedItem")).toBe(false)
        expect(Object.hasOwn(defender, "consumedItem")).toBe(false)
    })

    it("攻撃側のねをはると防御側のでんじふゆうをそれぞれのポケモンに載せること", () => {
        const { attacker, defender } = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            attackerIngrained: true,
            defenderMagnetRisen: true,
        })
        expect(attacker.ingrained).toBe(true)
        expect(Object.hasOwn(attacker, "magnetRisen")).toBe(false)
        expect(defender.magnetRisen).toBe(true)
        expect(Object.hasOwn(defender, "ingrained")).toBe(false)
    })

    it("攻撃側のでんじふゆうと防御側のねをはるをそれぞれのポケモンに載せること", () => {
        const { attacker, defender } = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            attackerMagnetRisen: true,
            defenderIngrained: true,
        })
        expect(attacker.magnetRisen).toBe(true)
        expect(Object.hasOwn(attacker, "ingrained")).toBe(false)
        expect(defender.ingrained).toBe(true)
        expect(Object.hasOwn(defender, "magnetRisen")).toBe(false)
    })

    it("ねをはるとでんじふゆうを指定しなければポケモンのキーごと省くこと", () => {
        const { attacker, defender } = toCalculateDamageInput(
            "Lumina-Crash",
            baseOptions,
        )
        for (const key of ["ingrained", "magnetRisen"]) {
            expect(Object.hasOwn(attacker, key)).toBe(false)
            expect(Object.hasOwn(defender, key)).toBe(false)
        }
    })

    it("攻撃側のスロースタートの解除を攻撃側だけに載せること", () => {
        const { attacker, defender } = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            attackerSlowStartEnded: true,
        })
        expect(attacker.slowStartEnded).toBe(true)
        expect(Object.hasOwn(defender, "slowStartEnded")).toBe(false)
    })

    it("防御側のスロースタートの解除を防御側だけに載せること", () => {
        const { attacker, defender } = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            defenderSlowStartEnded: true,
        })
        expect(Object.hasOwn(attacker, "slowStartEnded")).toBe(false)
        expect(defender.slowStartEnded).toBe(true)
    })

    it("じゅうでん状態をisAttackerChargedに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                attackerCharged: true,
            }).isAttackerCharged,
        ).toBe(true)
    })

    it("じゅうでん状態を指定しなければisAttackerChargedのキーを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "isAttackerCharged",
            ),
        ).toBe(false)
    })

    it("ほのお威力アップ状態をisAttackerFireBoostedに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                attackerFireBoosted: true,
            }).isAttackerFireBoosted,
        ).toBe(true)
    })

    it("ほのお威力アップ状態を指定しなければisAttackerFireBoostedのキーを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "isAttackerFireBoosted",
            ),
        ).toBe(false)
    })

    it("発動済みのオプションを入力に載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                attackerLiberoOrProteanUsed: true,
            }).isAttackerLiberoOrProteanUsed,
        ).toBe(true)
    })

    it("発動済みのオプションが無ければキーごと省くこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "isAttackerLiberoOrProteanUsed",
            ),
        ).toBe(false)
    })

    it("登録済みの天候を載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                weather: "Sandstorm",
            }).weatherId,
        ).toBe("Sandstorm")
    })

    it("登録済みのフィールドを載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                terrain: "Grassy-Terrain",
            }).terrainId,
        ).toBe("Grassy-Terrain")
    })

    it("じゅうりょくをisGravityに載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                gravity: true,
            }).isGravity,
        ).toBe(true)
    })

    it("じゅうりょくを指定しなければisGravityのキーを持たないこと", () => {
        expect(
            Object.hasOwn(
                toCalculateDamageInput("Lumina-Crash", baseOptions),
                "isGravity",
            ),
        ).toBe(false)
    })

    it("対戦形式を載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                battleFormat: "doubles",
            }).battleFormat,
        ).toBe("doubles")
    })

    it("数値のオプションを整数にすること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            hits: "3",
            criticalStage: "1",
            attackerCurrentHp: "50",
            defenderCurrentHp: "100",
            consecutiveUses: "2",
        })
        expect(input.hits).toBe(3)
        expect(input.criticalStage).toBe(1)
        expect(input.attacker.currentHp).toBe(50)
        expect(input.defender.currentHp).toBe(100)
        expect(input.consecutiveUses).toBe(2)
    })

    it("回数のオプションを整数にすること", () => {
        const input = toCalculateDamageInput("Lumina-Crash", {
            ...baseOptions,
            timesHit: "6",
            faintedAllies: "2",
        })
        expect(input.timesHit).toBe(6)
        expect(input.faintedAllies).toBe(2)
    })

    it("0回の被弾回数をそのまま載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                timesHit: "0",
            }).timesHit,
        ).toBe(0)
    })

    it("0回のひんし数もそのまま載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                faintedAllies: "0",
            }).faintedAllies,
        ).toBe(0)
    })

    it("受けたダメージのオプションを整数にすること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                damageTakenThisTurn: "60",
            }).damageTakenThisTurn,
        ).toBe(60)
    })

    it("0の受けたダメージもそのまま載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                damageTakenThisTurn: "0",
            }).damageTakenThisTurn,
        ).toBe(0)
    })

    it("参加者のオプションをポケモンIDの配列にすること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                party: "Hippowdon,Corviknight",
            }).party,
        ).toStrictEqual(["Hippowdon", "Corviknight"])
    })

    it("参加者のオプションの空白を落とすこと", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                party: "Hippowdon, Corviknight",
            }).party,
        ).toStrictEqual(["Hippowdon", "Corviknight"])
    })

    it("たくわえた回数のオプションを整数にすること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                stockpileCount: "3",
            }).stockpileCount,
        ).toBe(3)
    })

    it("0のたくわえた回数もそのまま載せること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                stockpileCount: "0",
            }).stockpileCount,
        ).toBe(0)
    })

    it("急所ランクの下限ちょうどを受け付けること", () => {
        expect(
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                criticalStage: "0",
            }).criticalStage,
        ).toBe(0)
    })

    it("未登録の技は例外になること", () => {
        expect(() => toCalculateDamageInput("Unknown", baseOptions)).toThrow(
            "Unknown move: Unknown",
        )
    })

    it("プロトタイプ由来の技は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("constructor", baseOptions),
        ).toThrow("Unknown move: constructor")
    })

    it("未登録の状態異常は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                defenderStatus: "burnt",
            }),
        ).toThrow("Unknown status: burnt")
    })

    it("未登録の天候は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                weather: "Unknown",
            }),
        ).toThrow("Unknown weather: Unknown")
    })

    it("未登録のフィールドは例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                terrain: "Unknown",
            }),
        ).toThrow("Unknown terrain: Unknown")
    })

    it("singlesとdoubles以外の対戦形式は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                battleFormat: "triples",
            }),
        ).toThrow("Unknown battle format: triples")
    })

    it("整数でない回数は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                hits: "1.5",
            }),
        ).toThrow("Invalid hits: 1.5")
    })

    it("負の急所ランクは例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                criticalStage: "-1",
            }),
        ).toThrow("Invalid criticalStage: -1")
    })

    it("未登録の参加者は例外になること", () => {
        expect(() =>
            toCalculateDamageInput("Lumina-Crash", {
                ...baseOptions,
                party: "Unknown",
            }),
        ).toThrow("Unknown pokemon: Unknown")
    })
})

describe("CALC_OPTION_SCOPES", () => {
    const registered = createCalcCommand("ja").options
    const flagsOf = (scope: string) =>
        registered
            .filter(
                (option) =>
                    CALC_OPTION_SCOPES[
                        option.attributeName() as keyof CalcOptions
                    ] === scope,
            )
            .map((option) => option.long)

    it("分類した項目がcalcに登録したオプションと一致すること", () => {
        expect(Object.keys(CALC_OPTION_SCOPES).sort()).toStrictEqual(
            registered.map((option) => option.attributeName()).sort(),
        )
    })

    it("--attacker-で始まるオプションのうち、おいかぜだけを2匹に共通にすること", () => {
        expect(
            flagsOf("shared").filter((flag) => flag?.startsWith("--attacker")),
        ).toStrictEqual(["--attacker-tailwind"])
    })

    it("防御側のオプションを1匹の攻撃だけに掛けないこと", () => {
        expect(
            flagsOf("attack").filter((flag) => flag?.startsWith("--defender")),
        ).toStrictEqual([])
    })
})

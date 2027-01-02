import { describe, expect, expectTypeOf, it } from "vitest"
import * as api from "@/index"

describe("公開 API", () => {
    const luminaCrashRolls = [
        45, 45, 46, 46, 48, 48, 48, 49, 49, 49, 51, 51, 51, 52, 52, 54,
    ]
    // カバルドンの最大 HP（種族値 108 + SP 32 + 75）
    const hippowdonMaxHp = 215

    const espathra = api.pokemon({
        pokemonId: "Espathra",
        sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
        natureId: "Timid",
        abilityId: "Speed-Boost",
    }) as api.PokemonReal

    const hippowdon = api.pokemon({
        pokemonId: "Hippowdon",
        sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId: "Sand-Stream",
    }) as api.PokemonReal

    const input: api.CalculateDamageInput = {
        moveId: "Lumina-Crash",
        attacker: espathra,
        defender: hippowdon,
    }

    it("公開している関数と定数の一覧が変わっていないこと", () => {
        expect(Object.keys(api).sort()).toStrictEqual([
            "CATALOG_KINDS",
            "DATA_VERSION",
            "GENDERS",
            "MAXIMUM_STAT_POINT",
            "MAXIMUM_TOTAL_STAT_POINTS",
            "POKEMON_CHAMPIONS_LEVEL",
            "STATUS_CONDITIONS",
            "STAT_KEYS",
            "TYPELESS",
            "assumesRepeatedFirstUseDamage",
            "calculateCombinedAttack",
            "calculateConfusionSelfDamage",
            "calculateCriticalHit",
            "calculateDamage",
            "calculateDamageDistribution",
            "calculateDamageFactors",
            "calculateDamageSummary",
            "calculateDefensiveTypeMultiplier",
            "calculateKnockOut",
            "calculateKnockOutDamage",
            "calculateKnockOutProbability",
            "calculateKnockOutStatPoints",
            "calculateResidualDamage",
            "calculateSurvivalStatPoints",
            "calculateTurnOrder",
            "calculateTypeEffectiveness",
            "createBuild",
            "getAbility",
            "getAttackForm",
            "getCatalog",
            "getDamagePremise",
            "getItem",
            "getLearnset",
            "getMega",
            "getMoves",
            "getNatureModifiers",
            "getPokemonAbilities",
            "getTerrain",
            "getType",
            "getWeather",
            "hasChanceToDoublePower",
            "isAbilityId",
            "isItemId",
            "isMoveId",
            "isNatureId",
            "isPokemonId",
            "isTerrainId",
            "isTypeId",
            "isWeatherId",
            "megaPokemon",
            "pokemon",
            "validateStatPoints",
        ])
    })

    it("わるあがきの途中の値の技のタイプを公開しているタイプなしと比べられること", () => {
        expect(
            api.calculateDamageFactors({ ...input, moveId: "Struggle" })
                ?.moveType,
        ).toBe(api.TYPELESS)
    })

    it("能力ポイントの上限と能力の並びを公開していること", () => {
        expect(api.MAXIMUM_STAT_POINT).toBe(32)
        expect(api.MAXIMUM_TOTAL_STAT_POINTS).toBe(66)
        expect(api.STAT_KEYS).toStrictEqual(["h", "a", "b", "c", "d", "s"])
    })

    it("公開 API だけで外から受け取った文字列がタイプ ID か判定できること", () => {
        expect(api.isTypeId("Psychic")).toBe(true)
        expect(api.isTypeId("Unknown-Type")).toBe(false)
        expect(api.isTypeId("constructor")).toBe(false)
    })

    it("1 回の使用だけの分布の型を SingleUseDamage で公開し、FirstUseDamage も同じ型として残していること", () => {
        expectTypeOf<api.FirstUseDamage>().toEqualTypeOf<api.SingleUseDamage>()
        expectTypeOf<
            NonNullable<api.KnockOutDamage["firstUse"]>
        >().toEqualTypeOf<api.SingleUseDamage>()
        expectTypeOf<
            NonNullable<api.KnockOutDamage["laterUses"]>
        >().toEqualTypeOf<readonly api.SingleUseDamage[]>()
        expectTypeOf<
            NonNullable<api.KnockOutDamage["usesBySubstituteHits"]>
        >().toEqualTypeOf<readonly api.UseHits[]>()
    })

    it("攻撃するときに変わる姿の型を AttackForm で公開していること", () => {
        expectTypeOf(api.getAttackForm).returns.toEqualTypeOf<
            api.AttackForm | undefined
        >()
    })

    it("公開 API だけでルミナコリジョンの乱数 16 個が求まること", () => {
        expect(api.calculateDamage(input)).toStrictEqual(luminaCrashRolls)
    })

    it("公開 API だけでルミナコリジョンの途中の値が求まること", () => {
        const luminaCrashPower = 80
        const noPowerModifier = 1
        const sameTypeAttackBonus = 1.5
        const hit: api.DamageHitFactors = {
            power: luminaCrashPower,
            powerModifier: noPowerModifier,
        }
        const formula: api.DamageFormulaFactors = {
            attack: espathra.realStats.c,
            defense: hippowdon.realStats.d,
            hits: [hit],
        }
        const expected: api.DamageFactors = {
            moveType: "Psychic",
            moveCategory: "special",
            isStab: true,
            stab: sameTypeAttackBonus,
            weatherId: undefined,
            terrainId: undefined,
            formula,
        }
        expect(api.calculateDamageFactors(input)).toStrictEqual(expected)
    })

    it("公開 API だけで割合と確定数まで求まること", () => {
        const rolls = api.calculateDamage(input)
        expect(api.calculateDamageSummary(rolls, hippowdonMaxHp)).toStrictEqual(
            {
                minDamage: 45,
                maxDamage: 54,
                minDamageRatio: 45 / 215,
                maxDamageRatio: 54 / 215,
                minRemainingHp: 161,
                maxRemainingHp: 170,
            },
        )
        expect(api.calculateKnockOut(rolls, hippowdonMaxHp)).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("公開APIだけで分布から確定数が求まること", () => {
        expect(
            api.calculateKnockOut(
                api.calculateDamageDistribution(input),
                hippowdonMaxHp,
            ),
        ).toStrictEqual({
            guaranteedHits: 5,
            possibleHits: 4,
            possibleHitsProbability: 1 / 65536,
        })
    })

    it("公開 API だけで育成内容からメガシンカ後のポケモンが作れること", () => {
        const build = api.createBuild({
            pokemonId: "Kangaskhan",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Jolly",
            abilityId: "Scrappy",
            itemId: "Kangaskhanite",
        })
        expect(api.megaPokemon(build)?.pokemonId).toBe("Mega-Kangaskhan")
    })

    it("公開 API だけで特性を省略した育成内容からダメージが求まること", () => {
        const azumarillOf = (abilityId?: api.AbilityId) =>
            api.pokemon(
                api.createBuild({
                    pokemonId: "Azumarill",
                    sp: { h: 32, a: 32, b: 0, c: 0, d: 0, s: 2 },
                    natureId: "Adamant",
                    ...(abilityId !== undefined && { abilityId }),
                }),
            ) as api.PokemonReal
        const damageOf = (attacker: api.PokemonReal) =>
            api.calculateDamage({
                moveId: "Liquidation",
                attacker,
                defender: hippowdon,
            })

        expect(azumarillOf().abilityId).toBe("Thick-Fat")
        expect(damageOf(azumarillOf())).toStrictEqual(
            damageOf(azumarillOf("Thick-Fat")),
        )
        expect(damageOf(azumarillOf())).not.toStrictEqual(
            damageOf(azumarillOf("Huge-Power")),
        )
    })

    it("公開 API だけで耐久調整ができること", () => {
        expect(
            api.calculateSurvivalStatPoints(
                input,
                {
                    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
                    natureId: "Impish",
                },
                3,
            ),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [
                { h: 0, a: 0, b: 2, c: 0, d: 18, s: 0 },
                { h: 1, a: 0, b: 2, c: 0, d: 15, s: 0 },
                { h: 7, a: 0, b: 2, c: 0, d: 12, s: 0 },
                { h: 10, a: 0, b: 2, c: 0, d: 10, s: 0 },
                { h: 16, a: 0, b: 2, c: 0, d: 8, s: 0 },
                { h: 19, a: 0, b: 2, c: 0, d: 5, s: 0 },
                { h: 25, a: 0, b: 2, c: 0, d: 3, s: 0 },
                { h: 28, a: 0, b: 2, c: 0, d: 1, s: 0 },
            ],
        })
    })

    it("公開APIだけで火力調整ができること", () => {
        expect(
            api.calculateKnockOutStatPoints(
                input,
                {
                    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                    natureId: "Timid",
                },
                5,
            ),
        ).toStrictEqual({
            attackStatKey: "c",
            statPoints: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
        })
    })

    it("公開 API だけで急所ランクと急所率が求まること", () => {
        const critical: api.CriticalHit | undefined =
            api.calculateCriticalHit(input)
        expect(critical).toStrictEqual({
            kind: "chance",
            stage: 0,
            chance: { criticals: 1, outOf: 24 },
        })
    })

    it("公開APIだけで行動順が求まること", () => {
        expect(api.calculateTurnOrder(input, "Earthquake")).toStrictEqual({
            attackerPriority: 0,
            defenderPriority: 0,
            attackerSpeed: 144,
            defenderSpeed: 67,
            attackerMovingBeforeDefenderProbability: 1,
        })
    })
})

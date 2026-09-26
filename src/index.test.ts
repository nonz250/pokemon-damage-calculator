import { describe, expect, it } from "vitest"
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
            "DATA_VERSION",
            "GENDERS",
            "POKEMON_CHAMPIONS_LEVEL",
            "STATUS_CONDITIONS",
            "calculateConfusionSelfDamage",
            "calculateDamage",
            "calculateDamageDistribution",
            "calculateDamageSummary",
            "calculateKnockOut",
            "calculateKnockOutDamage",
            "calculateKnockOutProbability",
            "calculateResidualDamage",
            "createBuild",
            "getAbility",
            "getItem",
            "getLearnset",
            "getMega",
            "getMoves",
            "getNatureModifiers",
            "getTerrain",
            "getType",
            "getWeather",
            "isAbilityId",
            "isItemId",
            "isMoveId",
            "isNatureId",
            "isPokemonId",
            "isTerrainId",
            "isWeatherId",
            "megaPokemon",
            "pokemon",
            "validateStatPoints",
        ])
    })

    it("公開 API だけでルミナコリジョンの乱数 16 個が求まること", () => {
        expect(api.calculateDamage(input)).toStrictEqual(luminaCrashRolls)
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
})

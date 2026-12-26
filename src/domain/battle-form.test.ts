import { describe, expect, it } from "vitest"
import pokemonsJson from "@/data/pokemons.json"
import { type AbilityId, getWeatherFormIdByAbility } from "@/domain/ability"
import { getBattleStartFormId } from "@/domain/battle-form"
import { getMegaSource } from "@/domain/mega"
import type { PokemonId } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import type { WeatherId } from "@/domain/weather"

const CHANGED_FORMS: readonly {
    name: string
    pokemonId: PokemonId
    startFormId: PokemonId
}[] = [
    {
        name: "ギルガルド(ブレードフォルム)",
        pokemonId: "Blade-Aegislash",
        startFormId: "Aegislash-Shield-Forme",
    },
    {
        name: "イルカマン(マイティ)",
        pokemonId: "Hero-Form-Palafin",
        startFormId: "Palafin-Zero-Form",
    },
    {
        name: "モルペコ(はらぺこもよう)",
        pokemonId: "Morpeko-Hangry-Mode",
        startFormId: "Morpeko",
    },
    {
        name: "ポワルン(たいようのすがた)",
        pokemonId: "Sunny-Castform",
        startFormId: "Castform",
    },
    {
        name: "ポワルン(あまみずのすがた)",
        pokemonId: "Rainy-Castform",
        startFormId: "Castform",
    },
    {
        name: "ポワルン(ゆきぐものすがた)",
        pokemonId: "Snowy-Castform",
        startFormId: "Castform",
    },
]

describe("getBattleStartFormId", () => {
    it.each(CHANGED_FORMS)("$nameから場に出たときの姿が取得できること", ({
        pokemonId,
        startFormId,
    }) => {
        expect(getBattleStartFormId(pokemonId)).toBe(startFormId)
    })

    it.each<{ name: string; pokemonId: PokemonId }>([
        {
            name: "ギルガルド(シールドフォルム)",
            pokemonId: "Aegislash-Shield-Forme",
        },
        { name: "イルカマン(ナイーブ)", pokemonId: "Palafin-Zero-Form" },
        { name: "モルペコ", pokemonId: "Morpeko" },
        { name: "ポワルン", pokemonId: "Castform" },
    ])("場に出たときの姿の$nameは同じ ID を返すこと", ({ pokemonId }) => {
        expect(getBattleStartFormId(pokemonId)).toBe(pokemonId)
    })

    it("存在しないポケモンは同じ ID を返すこと", () => {
        expect(getBattleStartFormId(uncheckedId("Unknown"))).toBe("Unknown")
    })

    it("プロトタイプ由来のポケモンは同じ ID を返すこと", () => {
        expect(getBattleStartFormId(uncheckedId("constructor"))).toBe(
            "constructor",
        )
    })
})

describe("場に出たときの姿のデータ整合性", () => {
    const pokemonIds = Object.keys(pokemonsJson) as PokemonId[]
    const pokemonIdsWith = (abilityId: AbilityId) =>
        Object.entries(pokemonsJson)
            .filter(
                ([, pokemon]) =>
                    "abilities" in pokemon &&
                    pokemon.abilities.some((id) => id === abilityId),
            )
            .map(([id]) => id as PokemonId)

    it("対戦中に姿が変わらないポケモンはすべて同じ ID を返すこと", () => {
        // 全 384 件から、メガシンカ後の姿 86 件と変化後の姿 6 件を除いた数
        const UNCHANGED_POKEMON_COUNT = 292
        const changedFormIds = CHANGED_FORMS.map(({ pokemonId }) => pokemonId)
        const unchanged = pokemonIds.filter(
            (id) =>
                getMegaSource(id) === undefined && !changedFormIds.includes(id),
        )
        expect(unchanged).toHaveLength(UNCHANGED_POKEMON_COUNT)
        expect(
            unchanged.filter((id) => getBattleStartFormId(id) !== id),
        ).toStrictEqual([])
    })

    it.each<{ name: string; abilityId: AbilityId; startFormId: PokemonId }>([
        {
            name: "バトルスイッチ",
            abilityId: "Stance-Change",
            startFormId: "Aegislash-Shield-Forme",
        },
        {
            name: "マイティチェンジ",
            abilityId: "Zero-to-Hero",
            startFormId: "Palafin-Zero-Form",
        },
        {
            name: "はらぺこスイッチ",
            abilityId: "Hunger-Switch",
            startFormId: "Morpeko",
        },
        {
            name: "てんきや",
            abilityId: "Forecast",
            startFormId: "Castform",
        },
    ])("$nameを持つポケモンの場に出たときの姿が 1 つにまとまること", ({
        abilityId,
        startFormId,
    }) => {
        const startFormIds = new Set(
            pokemonIdsWith(abilityId).map(getBattleStartFormId),
        )
        expect([...startFormIds]).toStrictEqual([startFormId])
    })

    it.each<{ name: string; weatherId: WeatherId }>([
        { name: "晴れ", weatherId: "Sunny" },
        { name: "雨", weatherId: "Rain" },
        { name: "雪", weatherId: "Snow" },
    ])("てんきやで$nameの姿になったポワルンが元の姿に戻ること", ({
        weatherId,
    }) => {
        const formId = getWeatherFormIdByAbility(
            "Forecast",
            "Castform",
            weatherId,
        )
        expect(formId && getBattleStartFormId(formId)).toBe("Castform")
        expect(formId).not.toBe("Castform")
    })
})

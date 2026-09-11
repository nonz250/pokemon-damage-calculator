import { describe, expect, it } from "vitest"
import megasJson from "@/data/megas.json"
import pokemonsJson from "@/data/pokemons.json"
import { getAbility } from "@/domain/ability"
import { getItem } from "@/domain/item"
import { getMega, type Megas } from "@/domain/mega"

describe("getMega", () => {
    it("ガルーラナイトのメガシンカ情報が取得できること", () => {
        expect(getMega("Kangaskhanite")).toStrictEqual({
            pokemonId: "Kangaskhan",
            megaPokemonId: "Mega-Kangaskhan",
            abilityId: "Parental-Bond",
        })
    })

    it("メガストーンでないもちものは undefined を返すこと", () => {
        expect(getMega("Life-Orb")).toBe(undefined)
    })

    it("存在しないもちものは undefined を返すこと", () => {
        expect(getMega("Unknown")).toBe(undefined)
    })
})

describe("megas.json のデータ整合性", () => {
    const megas: Megas = megasJson
    const pokemons: Record<string, unknown> = pokemonsJson

    it("メガシンカ前の pokemonId が pokemons.json に存在すること", () => {
        const invalid = Object.entries(megas)
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.pokemonId))
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後の pokemonId が pokemons.json に存在すること", () => {
        const invalid = Object.entries(megas)
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.megaPokemonId))
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("メガストーンが items.json に存在すること", () => {
        const invalid = Object.keys(megas).filter(
            (id) => getItem(id) === undefined,
        )
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後のとくせいが abilities.json に存在すること", () => {
        const invalid = Object.entries(megas)
            .filter(([, mega]) => getAbility(mega.abilityId) === undefined)
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後の pokemonId が重複しないこと", () => {
        const ids = Object.values(megas).map((mega) => mega.megaPokemonId)
        const duplicated = ids.filter((id, i) => ids.indexOf(id) !== i)
        expect(duplicated).toStrictEqual([])
    })
})

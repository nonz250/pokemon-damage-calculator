import { describe, expect, it } from "vitest"
import megasJson from "@/data/megas.json"
import pokemonsJson from "@/data/pokemons.json"
import { getAbility } from "@/domain/ability"
import type { ItemId } from "@/domain/item"
import { getItem } from "@/domain/item"
import { getMega, type Megas, megaPokemon } from "@/domain/mega"
import { type Build, pokemon, type StatPoints } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const sp: StatPoints = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }

const kangaskhanBuild = (itemId?: ItemId): Build => ({
    pokemonId: "Kangaskhan",
    sp,
    natureId: "Jolly",
    abilityId: "Scrappy",
    ...(itemId !== undefined && { itemId }),
})

const espathraWithKangaskhanite: Build = {
    pokemonId: "Espathra",
    sp,
    natureId: "Timid",
    abilityId: "Speed-Boost",
    itemId: "Kangaskhanite",
}

describe("getMega", () => {
    it("ガルーラナイトのメガシンカ情報が取得できること", () => {
        expect(getMega("Kangaskhanite")).toStrictEqual([
            {
                pokemonId: "Kangaskhan",
                megaPokemonId: "Mega-Kangaskhan",
                abilityId: "Parental-Bond",
            },
        ])
    })

    it("メガストーンでないもちものは undefined を返すこと", () => {
        expect(getMega("Life-Orb")).toBe(undefined)
    })

    it("存在しないもちものは undefined を返すこと", () => {
        expect(getMega(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のもちものは undefined を返すこと", () => {
        expect(getMega(uncheckedId("constructor"))).toBe(undefined)
    })

    it("メガシンカ情報は読み込み時に凍結され、書き換えられないこと", () => {
        const mutableMegas = getMega("Kangaskhanite") as unknown as [
            { pokemonId: string },
        ]
        expect(() => mutableMegas.push({ pokemonId: "Espathra" })).toThrow(
            TypeError,
        )
        expect(() => {
            mutableMegas[0].pokemonId = "Espathra"
        }).toThrow(TypeError)
        expect(megaPokemon(kangaskhanBuild("Kangaskhanite"))?.pokemonId).toBe(
            "Mega-Kangaskhan",
        )
    })
})

describe("megaPokemon", () => {
    it("ガルーラナイトを持たせたガルーラがメガガルーラになること", () => {
        expect(megaPokemon(kangaskhanBuild("Kangaskhanite"))).toStrictEqual({
            pokemonId: "Mega-Kangaskhan",
            types: ["Normal"],
            weightHg: 1000,
            realStats: {
                h: 182,
                a: 177,
                b: 120,
                c: 72,
                d: 120,
                s: 167,
            },
            abilityId: "Parental-Bond",
            itemId: "Kangaskhanite",
        })
    })

    it("メガシンカ後の実数値はメガガルーラを直接指定した場合と一致すること", () => {
        const actual = megaPokemon(kangaskhanBuild("Kangaskhanite"))
        const direct = pokemon({
            pokemonId: "Mega-Kangaskhan",
            sp,
            natureId: "Jolly",
            abilityId: "Parental-Bond",
        })
        expect(actual?.realStats).toStrictEqual(direct?.realStats)
    })

    it("メガストーンを持っていなければ undefined であること", () => {
        expect(megaPokemon(kangaskhanBuild())).toBe(undefined)
    })

    it("メガストーン以外のもちものでは undefined であること", () => {
        expect(megaPokemon(kangaskhanBuild("Life-Orb"))).toBe(undefined)
    })

    it("対応しない種がメガストーンを持っても undefined であること", () => {
        expect(megaPokemon(espathraWithKangaskhanite)).toBe(undefined)
    })
})

describe("megas.json のデータ整合性", () => {
    const megas = megasJson as unknown as Megas
    const pokemons: Record<string, unknown> = pokemonsJson
    const all = Object.entries(megas).flatMap(([itemId, list]) =>
        list.map((mega) => [itemId, mega] as const),
    )

    it("メガシンカ前の pokemonId が pokemons.json に存在すること", () => {
        const invalid = all
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.pokemonId))
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後の pokemonId が pokemons.json に存在すること", () => {
        const invalid = all
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.megaPokemonId))
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("メガストーンが items.json に存在すること", () => {
        const invalid = Object.keys(megas).filter(
            (id) => getItem(uncheckedId(id)) === undefined,
        )
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後のとくせいが abilities.json に存在すること", () => {
        const invalid = all
            .filter(([, mega]) => getAbility(mega.abilityId) === undefined)
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("異なるメガストーンが同じメガシンカ後を指さないこと", () => {
        const stonesByMega = new Map<string, Set<string>>()
        for (const [itemId, mega] of all) {
            const stones = stonesByMega.get(mega.megaPokemonId)
            if (stones === undefined)
                stonesByMega.set(mega.megaPokemonId, new Set([itemId]))
            else stones.add(itemId)
        }
        const invalid = [...stonesByMega]
            .filter(([, stones]) => stones.size > 1)
            .map(([megaPokemonId]) => megaPokemonId)
        expect(invalid).toStrictEqual([])
    })
})

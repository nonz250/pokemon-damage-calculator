import { describe, expect, expectTypeOf, it } from "vitest"
import movesJson from "@/data/moves.json"
import pokemonsJson from "@/data/pokemons.json"
import terrainsJson from "@/data/terrains.json"
import typesJson from "@/data/types.json"
import weathersJson from "@/data/weathers.json"
import { type AbilityId, isAbilityId } from "@/domain/ability"
import { type ItemId, isItemId } from "@/domain/item"
import { isMoveId, type MoveId } from "@/domain/move"
import { isNatureId, type NatureId } from "@/domain/nature"
import { isPokemonId, type PokemonId } from "@/domain/pokemon"
import { isTerrainId, type TerrainId } from "@/domain/terrain"
import { isTypeId, TYPELESS, type TypeId } from "@/domain/type"
import { isWeatherId, type WeatherId } from "@/domain/weather"

describe("JSON 由来のドメイン ID", () => {
    const cases = [
        [isAbilityId, "Technician", "Unknown-Ability"],
        [isItemId, "Life-Orb", "Unknown-Item"],
        [isMoveId, "Earthquake", "Unknown-Move"],
        [isPokemonId, "Pikachu", "Unknown-Pokemon"],
        [isTypeId, "Electric", "Unknown-Type"],
        [isNatureId, "Timid", "Unknown-Nature"],
        [isTerrainId, "Electric-Terrain", "Unknown-Terrain"],
        [isWeatherId, "Sunny", "Unknown-Weather"],
    ] as const

    it.each(
        cases,
    )("既知 ID と未知の文字列を区別すること", (guard, known, unknown) => {
        expect(guard(known)).toBe(true)
        expect(guard(unknown)).toBe(false)
    })

    it("ID 型を JSON キーの union として公開すること", () => {
        expectTypeOf<"Technician">().toExtend<AbilityId>()
        expectTypeOf<"Life-Orb">().toExtend<ItemId>()
        expectTypeOf<"Earthquake">().toExtend<MoveId>()
        expectTypeOf<"Pikachu">().toExtend<PokemonId>()
        expectTypeOf<"Electric">().toExtend<TypeId>()
        expectTypeOf<"Timid">().toExtend<NatureId>()
        expectTypeOf<"Electric-Terrain">().toExtend<TerrainId>()
        expectTypeOf<"Sunny">().toExtend<WeatherId>()
    })
})

describe("JSON 間参照", () => {
    it("技がタイプなしのほかは既知のタイプだけを参照すること", () => {
        const references = Object.values(movesJson).flatMap((move) => [
            ...(move.type === TYPELESS ? [] : [move.type]),
            ...("extraMatchupTypes" in move ? move.extraMatchupTypes : []),
            ...Object.keys(
                "matchupOverrides" in move ? move.matchupOverrides : {},
            ),
        ])
        expect(references.every(isTypeId)).toBe(true)
    })

    it("ポケモンが既知のタイプだけを参照すること", () => {
        const references = Object.values(pokemonsJson).flatMap(
            (pokemon) => pokemon.types,
        )
        expect(references.every(isTypeId)).toBe(true)
    })

    it("相性表が既知のタイプだけを参照すること", () => {
        const references = Object.values(typesJson).flatMap((type) =>
            Object.keys(type.matchups),
        )
        expect(references.every(isTypeId)).toBe(true)
    })

    it("天候表が既知のタイプだけを参照すること", () => {
        const references = Object.values(weathersJson).flatMap((weather) => [
            weather.typeId,
            ...Object.keys(weather.moveDamage),
            ...Object.keys(weather.statBoost),
        ])
        expect(references.every(isTypeId)).toBe(true)
    })

    it("フィールド表が既知のタイプと技だけを参照すること", () => {
        const typeReferences = Object.values(terrainsJson).flatMap(
            (terrain) => [
                ...Object.keys(terrain.attackerPower),
                ...Object.keys(terrain.defenderPower),
            ],
        )
        const moveReferences = Object.values(terrainsJson).flatMap((terrain) =>
            Object.keys(terrain.defenderPowerByMove),
        )
        expect(typeReferences.every(isTypeId)).toBe(true)
        expect(moveReferences.every(isMoveId)).toBe(true)
    })
})

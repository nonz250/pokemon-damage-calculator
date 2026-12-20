import terrainsJson from "@/data/terrains.json"
import type { MoveId } from "@/domain/move"
import type { MoveTypeId, TypeId } from "@/domain/type"

export type TerrainId = keyof typeof terrainsJson

export const isTerrainId = (value: string): value is TerrainId =>
    Object.hasOwn(terrainsJson, value)

export const GRASSY_TERRAIN_ID: TerrainId = "Grassy-Terrain"

type Terrain = {
    name: { ja: string; en: string }
    /** フィールドに対応するタイプ。だいちのはどうがこのタイプになる。 */
    typeId: TypeId
    attackerPower: Partial<Record<MoveTypeId, number>>
    defenderPower: Partial<Record<MoveTypeId, number>>
    defenderPowerByMove: Partial<Record<MoveId, number>>
}

type Terrains = Record<TerrainId, Terrain>

export const getTerrain = (terrainId: TerrainId) => {
    const terrains = terrainsJson as unknown as Terrains
    // Object.prototype 由来のキー("constructor" など)をフィールドとして拾わないため
    return isTerrainId(terrainId) ? terrains[terrainId] : undefined
}

export const getTerrainTypeId = (terrainId: TerrainId): TypeId | undefined =>
    getTerrain(terrainId)?.typeId

export const getTerrainAttackerPowerModifier = (
    terrainId: TerrainId,
    moveTypeId: MoveTypeId,
) => {
    const terrain = getTerrain(terrainId)
    if (terrain === undefined) return 1.0
    return terrain.attackerPower[moveTypeId] ?? 1.0
}

export const getTerrainDefenderPowerModifier = (
    terrainId: TerrainId,
    moveId: MoveId,
    moveTypeId: MoveTypeId,
) => {
    const terrain = getTerrain(terrainId)
    if (terrain === undefined) return 1.0
    return (
        (terrain.defenderPowerByMove[moveId] ?? 1.0) *
        (terrain.defenderPower[moveTypeId] ?? 1.0)
    )
}

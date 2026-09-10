import terrainsJson from "@/data/terrains.json"
import type { MoveId } from "@/domain/move"
import type { TypeId } from "@/domain/type"

export type TerrainId = string

type Terrain = {
    name: { ja: string; en: string }
    attackerPower: Record<TypeId, number>
    defenderPower: Record<TypeId, number>
    defenderPowerByMove: Record<MoveId, number>
}

type Terrains = Record<string, Terrain>

export const getTerrain = (terrainId: TerrainId) => {
    const terrains: Terrains = terrainsJson
    return terrains[terrainId]
}

export const getTerrainAttackerPowerModifier = (
    terrainId: TerrainId,
    moveTypeId: TypeId,
) => {
    const terrain = getTerrain(terrainId)
    if (terrain === undefined) return 1.0
    return terrain.attackerPower[moveTypeId] ?? 1.0
}

export const getTerrainDefenderPowerModifier = (
    terrainId: TerrainId,
    moveId: MoveId,
    moveTypeId: TypeId,
) => {
    const terrain = getTerrain(terrainId)
    if (terrain === undefined) return 1.0
    return (
        (terrain.defenderPowerByMove[moveId] ?? 1.0) *
        (terrain.defenderPower[moveTypeId] ?? 1.0)
    )
}

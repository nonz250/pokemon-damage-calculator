import typesJson from "@/data/types.json"

export type TypeId = string

export interface Type {
    name: { ja: string; en: string }
    matchups: Record<TypeId, number>
}
export type Types = Record<string, Type>

export const getType = (typeId: TypeId): Type | undefined => {
    const types: Types = typesJson
    return types[typeId]
}

export const getTypeEffectiveness = (
    attackerTypeId: TypeId,
    defenderTypeIds: TypeId[],
) => {
    const attackerType = getType(attackerTypeId)
    if (attackerType === undefined) throw new Error("Invalid type ID")

    return defenderTypeIds.reduce((acc, defenderTypeId) => {
        return acc * (attackerType.matchups[defenderTypeId] ?? 1.0)
    }, 1.0)
}

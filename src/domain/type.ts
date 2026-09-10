import typesJson from "@/data/types.json"

export type TypeId = string

export interface Type {
    name: { ja: string; en: string }
    matchups: Record<TypeId, number>
}
export type Types = Record<string, Type>

export const NO_EFFECT = 0

export const getType = (typeId: TypeId): Type | undefined => {
    const types: Types = typesJson
    return types[typeId]
}

export const getTypeMatchup = (
    attackerTypeId: TypeId,
    defenderTypeId: TypeId,
) => {
    const attackerType = getType(attackerTypeId)
    if (attackerType === undefined) throw new Error("Invalid type ID")

    return attackerType.matchups[defenderTypeId] ?? 1.0
}

export const getTypeEffectiveness = (
    attackerTypeId: TypeId,
    defenderTypeIds: TypeId[],
) =>
    defenderTypeIds.reduce(
        (acc, defenderTypeId) =>
            acc * getTypeMatchup(attackerTypeId, defenderTypeId),
        1.0,
    )

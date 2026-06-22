import typesJson from "@/data/types.json"

export type TypeId = string

export type Type = Record<TypeId, number>
export type Types = Record<string, Type>

export const getType = (typeId: TypeId) => {
    const types: Types = typesJson
    const type = types[typeId]
    if (type === undefined) return null
    return type
}

export const getTypeEffectiveness = (
    attackerTypeId: TypeId,
    defenderTypeId: TypeId,
) => {
    const attackerType = getType(attackerTypeId)
    const defenderType = getType(defenderTypeId)
    if (attackerType === null || defenderType === null)
        throw new Error("Invalid type ID")

    return attackerType[defenderTypeId] ?? 1.0
}

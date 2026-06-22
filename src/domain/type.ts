import typesJson from "@/data/types.json"

export type TypeId = string

export type Type = Record<TypeId, number>
export type Types = Record<string, Type>

export const getTypeEffectiveness = (typeId: TypeId) => {
    const types: Types = typesJson
    const type = types[typeId]
    if (type === undefined) return null
    return type
}

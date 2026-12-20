import typesJson from "@/data/types.json"

export type TypeId = keyof typeof typesJson

/** タイプを持たない技のタイプ。相性表とポケモンのタイプには現れない */
export const TYPELESS = "Typeless"
/** 技のタイプ。タイプを持たない技は TYPELESS になる */
export type MoveTypeId = TypeId | typeof TYPELESS

export const isTypeId = (value: string): value is TypeId =>
    Object.hasOwn(typesJson, value)

export interface Type {
    name: { ja: string; en: string }
    matchups: Partial<Record<TypeId, number>>
}
export type Types = Record<TypeId, Type>

/** タイプ相性によって技が無効になる倍率。 */
export const NO_EFFECT = 0

/** タイプ ID に対応するタイプデータを取得する。 */
export const getType = (typeId: TypeId): Type | undefined => {
    const types: Types = typesJson
    // Object.prototype 由来のキー("constructor" など)をタイプとして拾わないため
    return isTypeId(typeId) ? types[typeId] : undefined
}

/** 攻撃・防御の単一タイプ間におけるタイプ表上の倍率を取得する。 */
export const getTypeMatchup = (
    attackerTypeId: TypeId,
    defenderTypeId: TypeId,
) => {
    const attackerType = getType(attackerTypeId)
    if (attackerType === undefined) throw new Error("Invalid type ID")

    return attackerType.matchups[defenderTypeId] ?? 1.0
}

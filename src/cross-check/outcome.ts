import type { Move } from "@/domain/move"
import type { DataField, FieldDifference } from "./data-difference"
import { formatKnockOut, type KnockOutSummary } from "./knock-out"

/** 片方の計算の結果。実数値は H-A-B-C-D-S の形の文字列 */
export interface SideResult {
    readonly rolls: readonly number[]
    readonly knockOut: KnockOutSummary
    /** 確定数がターン終わりの効果を含む。pdc の確定数は含まないので、立っていれば確定数は比べられない */
    readonly knockOutIncludesResidual?: boolean
    readonly attackerStats: string
    readonly defenderStats: string
}

/** residualKnockOut は、ai-rotom がターン終わりの効果を含めたために比べられない確定数 */
export type Aspect =
    | "rolls"
    | "knockOut"
    | "residualKnockOut"
    | "attackerStats"
    | "defenderStats"

export interface AspectDifference {
    readonly aspect: Aspect
    readonly pdc: string
    readonly aiRotom: string
}

/** マスターの種類。ID と合わせて食い違いの鍵にする */
export type EntityKind = "pokemon" | "move" | "ability" | "item"

/** マスターの 1 件の食い違い。 */
export interface EntityDifference {
    readonly kind: EntityKind
    readonly id: string
    readonly nameJa: string
    readonly differences: readonly FieldDifference[]
}

/** 組み合わせの結果を変えうるデータの食い違い。 */
export interface DataCause {
    readonly nameJa: string
    readonly field: DataField
    readonly pdc: string
    readonly aiRotom: string
}

export type CombinationOutcome =
    | { readonly kind: "match" }
    | {
          readonly kind: "data"
          readonly causes: readonly DataCause[]
          readonly differences: readonly AspectDifference[]
      }
    | {
          readonly kind: "calculation"
          readonly differences: readonly AspectDifference[]
      }
    | {
          readonly kind: "residual"
          readonly differences: readonly AspectDifference[]
      }

/** 組み合わせに出てくるマスターの ID。ポケモンはメガシンカ後の姿 */
export interface CombinationEntities {
    readonly attackerFormId: string
    readonly defenderFormId: string
    readonly attackerAbilityId: string
    readonly defenderAbilityId: string
    readonly attackerItemId?: string | undefined
    readonly defenderItemId?: string | undefined
    readonly moveId: string
    readonly move: Move
}

/**
 * ja: マスターの種類と ID から、食い違いを引く鍵を作ります。
 * en: Builds the key to look up the difference of an entity.
 */
export const entityKey = (kind: EntityKind, id: string): string =>
    `${kind}:${id}`

/**
 * ja: 2 つの計算の結果を項目ごとに比べ、違う項目を返します。
 * en: Compares the two results and returns the differing aspects.
 */
export const compareResults = (
    pdc: SideResult,
    aiRotom: SideResult,
): AspectDifference[] => {
    const pairs: [Aspect, string, string][] = [
        ["rolls", pdc.rolls.join(","), aiRotom.rolls.join(",")],
        [
            aiRotom.knockOutIncludesResidual === true
                ? "residualKnockOut"
                : "knockOut",
            formatKnockOut(pdc.knockOut),
            formatKnockOut(aiRotom.knockOut),
        ],
        ["attackerStats", pdc.attackerStats, aiRotom.attackerStats],
        ["defenderStats", pdc.defenderStats, aiRotom.defenderStats],
    ]
    return pairs
        .filter(([, left, right]) => left !== right)
        .map(([aspect, left, right]) => ({
            aspect,
            pdc: left,
            aiRotom: right,
        }))
}

const POKEMON_CAUSE_FIELDS: ReadonlySet<DataField> = new Set([
    "baseStats",
    "types",
])
const MOVE_CAUSE_FIELDS: ReadonlySet<DataField> = new Set([
    "type",
    "category",
    "power",
])
const NAME_CAUSE_FIELDS: ReadonlySet<DataField> = new Set(["englishName"])

const causesOf = (
    entityDifferences: ReadonlyMap<string, EntityDifference>,
    kind: EntityKind,
    id: string | undefined,
    fields: ReadonlySet<DataField>,
): DataCause[] => {
    if (id === undefined) return []
    const entity = entityDifferences.get(entityKey(kind, id))
    if (entity === undefined) return []
    return entity.differences
        .filter(({ field }) => fields.has(field))
        .map(({ field, pdc, aiRotom }) => ({
            nameJa: entity.nameJa,
            field,
            pdc,
            aiRotom,
        }))
}

/**
 * ja: 組み合わせの結果を変えうるデータの食い違いを返します。命中・優先度・持てる特性の一覧は 1 回のダメージに効かないので含めません。体重は体重で威力が変わる技のときだけ含めます。
 * en: Returns the data differences that can change the result of the combination.
 */
export const findDataCauses = (
    entities: CombinationEntities,
    entityDifferences: ReadonlyMap<string, EntityDifference>,
): DataCause[] => {
    const { move } = entities
    const attackerFields = new Set(POKEMON_CAUSE_FIELDS)
    const defenderFields = new Set(POKEMON_CAUSE_FIELDS)
    if (move.powerFormula === "target-weight-tiers")
        defenderFields.add("weight")
    if (move.powerFormula === "weight-ratio-tiers") {
        attackerFields.add("weight")
        defenderFields.add("weight")
    }
    const causes = [
        ...causesOf(
            entityDifferences,
            "pokemon",
            entities.attackerFormId,
            attackerFields,
        ),
        ...causesOf(
            entityDifferences,
            "pokemon",
            entities.defenderFormId,
            defenderFields,
        ),
        ...causesOf(
            entityDifferences,
            "move",
            entities.moveId,
            MOVE_CAUSE_FIELDS,
        ),
        ...causesOf(
            entityDifferences,
            "ability",
            entities.attackerAbilityId,
            NAME_CAUSE_FIELDS,
        ),
        ...causesOf(
            entityDifferences,
            "ability",
            entities.defenderAbilityId,
            NAME_CAUSE_FIELDS,
        ),
        ...causesOf(
            entityDifferences,
            "item",
            entities.attackerItemId,
            NAME_CAUSE_FIELDS,
        ),
        ...causesOf(
            entityDifferences,
            "item",
            entities.defenderItemId,
            NAME_CAUSE_FIELDS,
        ),
    ]
    // 攻撃側と防御側が同じ姿だと同じ食い違いが 2 回出る
    return causes.filter(
        (cause, index) =>
            causes.findIndex(
                (other) =>
                    other.nameJa === cause.nameJa &&
                    other.field === cause.field,
            ) === index,
    )
}

/**
 * ja: 結果の違いを、データの差と計算の差に分けます。結果を変えうるデータの食い違いがあればデータの差にします。違いが比べられない確定数だけなら、比べられないとします。
 * en: Classifies the result differences into data differences and calculation differences.
 */
export const classifyOutcome = (
    differences: readonly AspectDifference[],
    causes: readonly DataCause[],
): CombinationOutcome => {
    if (differences.length === 0) return { kind: "match" }
    if (differences.every(({ aspect }) => aspect === "residualKnockOut"))
        return { kind: "residual", differences }
    if (causes.length > 0) return { kind: "data", causes, differences }
    return { kind: "calculation", differences }
}

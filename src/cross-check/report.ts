import { getCatalog } from "@/domain/catalog"
import { megaPokemon } from "@/domain/mega"
import { type Build, pokemon } from "@/domain/pokemon"
import type { Combination } from "./combination"
import type { CoverageKind } from "./coverage"
import type { DataField } from "./data-difference"
import type { Aspect, DataCause } from "./outcome"
import type { CombinationRecord, CrossCheckResult } from "./run"
import { formatStats } from "./sides"

export interface ReportConditions {
    readonly seed: number
    readonly aiRotomVersion: string
    readonly dataVersion: string
}

export interface OutcomeCounts {
    readonly match: number
    readonly data: number
    readonly calculation: number
    readonly residual: number
    readonly aiRotomError: number
    readonly pdcError: number
}

const KIND_LABELS: Readonly<Record<CoverageKind, string>> = {
    pokemon: "ポケモン",
    move: "技",
    ability: "特性",
    item: "持ち物",
    nature: "性格",
}

const FIELD_LABELS: Readonly<Record<DataField, string>> = {
    baseStats: "種族値",
    types: "タイプ",
    weight: "体重",
    abilities: "持てる特性",
    type: "技のタイプ",
    category: "分類",
    power: "威力",
    accuracy: "命中",
    priority: "優先度",
    englishName: "英語名",
}

const ASPECT_LABELS: Readonly<Record<Aspect, string>> = {
    rolls: "乱数",
    knockOut: "確定数",
    residualKnockOut: "確定数（ai-rotom はターン終わりの効果込み）",
    attackerStats: "攻撃側の実数値",
    defenderStats: "防御側の実数値",
}

const NO_DAMAGE = 0

const namesOf = (kind: CoverageKind) =>
    new Map(getCatalog(kind).map(({ id, name }) => [id, name.ja]))
const names: Readonly<Record<CoverageKind, ReadonlyMap<string, string>>> = {
    pokemon: namesOf("pokemon"),
    move: namesOf("move"),
    ability: namesOf("ability"),
    item: namesOf("item"),
    nature: namesOf("nature"),
}

const nameOf = (kind: CoverageKind, id: string): string =>
    names[kind].get(id) ?? id

/**
 * ja: 育成を「メガリザードンY（ひかえめ 0-0-0-32-0-32 ひでり・リザードナイトY）」の形にします。メガストーンを持たせた育成はメガシンカ後の姿ととくせいで出します。
 * en: Formats a build with its form after Mega Evolution, nature, stat points, ability and item.
 */
export const formatBuild = (build: Build): string => {
    const real = megaPokemon(build) ?? pokemon(build)
    const pokemonId = real?.pokemonId ?? build.pokemonId
    const abilityId = real?.abilityId ?? build.abilityId
    const details = [
        nameOf("nature", build.natureId),
        formatStats(build.sp),
        [
            nameOf("ability", abilityId),
            ...(build.itemId === undefined
                ? []
                : [nameOf("item", build.itemId)]),
        ].join("・"),
    ]
    return `${nameOf("pokemon", pokemonId)}（${details.join(" ")}）`
}

/**
 * ja: 組み合わせを「攻撃側の技 → 防御側」の形にします。
 * en: Formats a combination as "attacker's move -> defender".
 */
export const formatCombination = ({
    attacker,
    defender,
    moveId,
}: Combination): string =>
    `${formatBuild(attacker)} の${nameOf("move", moveId)} → ${formatBuild(defender)}`

/**
 * ja: 組み合わせの結果を分類ごとに数えます。
 * en: Counts the combinations by outcome.
 */
export const countOutcomes = (
    records: readonly CombinationRecord[],
): OutcomeCounts => {
    const counts = {
        match: 0,
        data: 0,
        calculation: 0,
        residual: 0,
        aiRotomError: 0,
        pdcError: 0,
    }
    for (const { outcome } of records) {
        if (outcome.kind !== "error") counts[outcome.kind]++
        else if (outcome.side === "aiRotom") counts.aiRotomError++
        else counts.pdcError++
    }
    return counts
}

/** 表のセルに入る値は ai-rotom の応答や例外の文面を含むので、表を崩す文字を逃がす */
const escapeCell = (value: string): string =>
    value.replaceAll("|", "\\|").replace(/\r?\n/g, " ")

const table = (
    header: readonly string[],
    rows: readonly (readonly string[])[],
): string[] => [
    `| ${header.join(" | ")} |`,
    `|${header.map(() => "---").join("|")}|`,
    ...rows.map((row) => `| ${row.map(escapeCell).join(" | ")} |`),
]

const NONE = "なし"

const formatCause = ({ nameJa, field, pdc, aiRotom }: DataCause): string =>
    `${nameJa}の${FIELD_LABELS[field]}（pdc ${pdc}、ai-rotom ${aiRotom}）`

const formatRange = (rolls: readonly number[]): string =>
    `${Math.min(...rolls)}〜${Math.max(...rolls)}`

const coverageSection = ({ coverage }: CrossCheckResult): string[] => {
    const commonCounts: Readonly<Record<CoverageKind, number>> = {
        pokemon: coverage.common.pokemonIds.length,
        move: coverage.common.moveIds.size,
        ability: coverage.common.abilityIds.size,
        item: coverage.common.itemIds.length,
        nature: coverage.common.natureIds.length,
    }
    const kinds = Object.keys(KIND_LABELS) as CoverageKind[]
    return [
        "## 共通の範囲",
        "",
        "pdc の名前を日本語名で ai-rotom に引き、引けたものを共通の範囲にした。",
        "",
        ...table(
            ["種類", "pdc", "共通", "ai-rotom に無い"],
            kinds.map((kind) => [
                KIND_LABELS[kind],
                String(getCatalog(kind).length),
                String(commonCounts[kind]),
                coverage.missing[kind].join("、") || NONE,
            ]),
        ),
    ]
}

const entitySection = ({ coverage }: CrossCheckResult): string[] => {
    const rows = [...coverage.entityDifferences.values()].flatMap(
        ({ kind, nameJa, differences }) =>
            differences.map(({ field, pdc, aiRotom }) => [
                KIND_LABELS[kind],
                nameJa,
                FIELD_LABELS[field],
                pdc,
                aiRotom,
            ]),
    )
    return [
        "## マスターのデータの差",
        "",
        "共通の範囲のマスターを項目ごとに比べた。",
        "",
        ...(rows.length === 0
            ? [NONE]
            : table(["種類", "名前", "項目", "pdc", "ai-rotom"], rows)),
    ]
}

const dataSection = (records: readonly CombinationRecord[]): string[] => {
    const groups = new Map<string, CombinationRecord[]>()
    const rows: string[][] = []
    for (const { combination, outcome } of records) {
        if (outcome.kind !== "data") continue
        const key = outcome.causes.map(formatCause).join("、")
        groups.set(key, [...(groups.get(key) ?? []), { combination, outcome }])
        for (const { aspect, pdc, aiRotom } of outcome.differences)
            rows.push([
                formatCombination(combination),
                key,
                ASPECT_LABELS[aspect],
                pdc,
                aiRotom,
            ])
    }
    const heading = [
        "## データの差による組み合わせ",
        "",
        "結果が違い、結果を変えうるデータの差が見つかった組み合わせ。",
    ]
    if (groups.size === 0) return [...heading, "", NONE]
    return [
        ...heading,
        "",
        ...table(
            ["データの差", "件数", "代表例"],
            [...groups].map(([key, group]) => [
                key,
                String(group.length),
                formatCombination((group[0] as CombinationRecord).combination),
            ]),
        ),
        "",
        "データの差が結果を変えたとは限らないので、組み合わせごとの違いも出す。",
        "",
        ...table(["組み合わせ", "データの差", "項目", "pdc", "ai-rotom"], rows),
    ]
}

const differenceSection = (
    records: readonly CombinationRecord[],
    kind: "calculation" | "residual",
    heading: readonly string[],
): string[] => {
    const rows = records.flatMap(({ combination, outcome }) =>
        outcome.kind === kind
            ? outcome.differences.map(({ aspect, pdc, aiRotom }) => [
                  formatCombination(combination),
                  ASPECT_LABELS[aspect],
                  pdc,
                  aiRotom,
              ])
            : [],
    )
    return [
        ...heading,
        "",
        ...(rows.length === 0
            ? [NONE]
            : table(["組み合わせ", "項目", "pdc", "ai-rotom"], rows)),
    ]
}

const errorSection = (records: readonly CombinationRecord[]): string[] => {
    const rows = records.flatMap(({ combination, outcome }) => {
        if (outcome.kind !== "error") return []
        const pdc =
            outcome.side === "pdc"
                ? "例外"
                : outcome.pdcRolls.every((damage) => damage === NO_DAMAGE)
                  ? "0 ダメージ"
                  : formatRange(outcome.pdcRolls)
        return [
            [
                formatCombination(combination),
                outcome.side === "pdc" ? "pdc" : "ai-rotom",
                pdc,
                outcome.message,
            ],
        ]
    })
    return [
        "## 計算できなかった組み合わせ",
        "",
        ...(rows.length === 0
            ? [NONE]
            : table(
                  ["組み合わせ", "例外を出した側", "pdc の結果", "例外"],
                  rows,
              )),
    ]
}

/**
 * ja: 検算の結果を Markdown の報告にします。
 * en: Renders the cross-check result as a Markdown report.
 */
export const renderReport = (
    result: CrossCheckResult,
    conditions: ReportConditions,
): string => {
    const counts = countOutcomes(result.records)
    return [
        "# ai-rotom との検算",
        "",
        `- seed: ${conditions.seed}`,
        `- 組み合わせ: ${result.records.length} 件`,
        `- ai-rotom: ${conditions.aiRotomVersion}`,
        `- pdc のデータ: ${conditions.dataVersion}`,
        "",
        "## 結果",
        "",
        ...table(
            ["分類", "件数"],
            [
                ["一致", String(counts.match)],
                ["データの差", String(counts.data)],
                ["計算の差", String(counts.calculation)],
                ["確定数を比べられなかった", String(counts.residual)],
                ["ai-rotom が計算できなかった", String(counts.aiRotomError)],
                ["pdc が計算できなかった", String(counts.pdcError)],
            ],
        ),
        "",
        ...coverageSection(result),
        "",
        ...entitySection(result),
        "",
        ...dataSection(result.records),
        "",
        ...differenceSection(result.records, "calculation", [
            "## 計算の差",
            "",
            "結果が違い、結果を変えうるデータの差が見つからなかった組み合わせ。",
        ]),
        "",
        ...differenceSection(result.records, "residual", [
            "## 確定数を比べられなかった組み合わせ",
            "",
            "違いが確定数だけで、ai-rotom の確定数がたべのこしやバインド技の継続ダメージなどターン終わりの効果を含む組み合わせ。pdc の確定数はターン終わりの効果を含まないので比べていない。",
        ]),
        "",
        ...errorSection(result.records),
        "",
    ].join("\n")
}

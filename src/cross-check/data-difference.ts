import pokemonsJson from "@/data/pokemons.json"
import { getAbility } from "@/domain/ability"
import type { Move } from "@/domain/move"
import { getPokemonAbilities, type PokemonId } from "@/domain/pokemon"

/** ai-rotom の get_pokemon_info の応答のうち、突き合わせに使う項目 */
export interface AiRotomPokemonInfo {
    readonly name: string
    readonly types: readonly string[]
    readonly baseStats: {
        readonly hp: number
        readonly atk: number
        readonly def: number
        readonly spa: number
        readonly spd: number
        readonly spe: number
    }
    readonly abilitiesJa: readonly string[]
    readonly weightkg: number
}

/** ai-rotom の get_move_info の応答のうち、突き合わせに使う項目。命中判定をしない技の accuracy は true、変化技の basePower は null */
export interface AiRotomMoveInfo {
    readonly name: string
    readonly type: string
    readonly category: string
    readonly basePower: number | null
    readonly accuracy: number | true
    readonly priority: number
}

/** 突き合わせる項目。 */
export type DataField =
    | "baseStats"
    | "types"
    | "weight"
    | "abilities"
    | "type"
    | "category"
    | "power"
    | "accuracy"
    | "priority"
    | "englishName"

/** 項目ごとの値の食い違い。値は報告に出す形の文字列 */
export interface FieldDifference {
    readonly field: DataField
    readonly pdc: string
    readonly aiRotom: string
}

const NO_ACCURACY_CHECK = "必中"
const DEFAULT_PRIORITY = 0
const NO_POWER = 0

const differenceOf = (
    field: DataField,
    pdc: string,
    aiRotom: string,
): FieldDifference[] => (pdc === aiRotom ? [] : [{ field, pdc, aiRotom }])

/**
 * ja: 照合のために日本語名をそろえます。データには全角と半角の英数字が混ざるので NFKC にします。
 * en: Normalizes a Japanese name with NFKC to match full-width and half-width letters.
 */
export const normalizeJapaneseName = (name: string): string =>
    name.normalize("NFKC")

/**
 * ja: 英語名を、大文字・小文字と記号・空白の違いを無視して比べられる形にします。
 * en: Normalizes an English name, ignoring case, symbols and spaces.
 */
export const normalizeEnglishName = (name: string): string =>
    name.toLowerCase().replace(/[^a-z0-9]/g, "")

const abilityNamesOf = (pokemonId: PokemonId): string[] =>
    (getPokemonAbilities(pokemonId) ?? []).map((abilityId) =>
        normalizeJapaneseName(getAbility(abilityId)?.name.ja ?? abilityId),
    )

const sortedJoin = (names: readonly string[]): string =>
    [...names].sort().join("・")

/**
 * ja: ポケモンの種族値・タイプ・体重・持てる特性を ai-rotom の値と比べ、食い違う項目を返します。持てる特性は並びを見ません。
 * en: Compares base stats, types, weight and abilities with ai-rotom and returns the differing fields. The order of abilities is ignored.
 */
export const comparePokemon = (
    pokemonId: PokemonId,
    info: AiRotomPokemonInfo,
): FieldDifference[] => {
    const { types, weight, baseStats } = pokemonsJson[pokemonId]
    const { hp, atk, def, spa, spd, spe } = info.baseStats
    return [
        ...differenceOf(
            "baseStats",
            [
                baseStats.h,
                baseStats.a,
                baseStats.b,
                baseStats.c,
                baseStats.d,
                baseStats.s,
            ].join("-"),
            [hp, atk, def, spa, spd, spe].join("-"),
        ),
        ...differenceOf("types", types.join("/"), info.types.join("/")),
        ...differenceOf("weight", `${weight}kg`, `${info.weightkg}kg`),
        ...differenceOf(
            "abilities",
            sortedJoin(abilityNamesOf(pokemonId)),
            sortedJoin(info.abilitiesJa.map(normalizeJapaneseName)),
        ),
    ]
}

/**
 * ja: 技のタイプ・分類・威力・命中・優先度を ai-rotom の値と比べ、食い違う項目を返します。
 * en: Compares type, category, power, accuracy and priority of a move with ai-rotom and returns the differing fields.
 */
export const compareMove = (
    move: Move,
    info: AiRotomMoveInfo,
): FieldDifference[] => [
    ...differenceOf("type", move.type, info.type),
    ...differenceOf("category", move.category, info.category.toLowerCase()),
    ...differenceOf(
        "power",
        String(move.power),
        String(info.basePower ?? NO_POWER),
    ),
    ...differenceOf(
        "accuracy",
        move.accuracy === undefined ? NO_ACCURACY_CHECK : String(move.accuracy),
        info.accuracy === true ? NO_ACCURACY_CHECK : String(info.accuracy),
    ),
    ...differenceOf(
        "priority",
        String(move.priority ?? DEFAULT_PRIORITY),
        String(info.priority),
    ),
]

/**
 * ja: 特性・持ち物の英語名を比べます。ai-rotom は計算エンジンに英語名で渡すので、日本語名が同じでも英語名が違うと効果が働かないことがあります。
 * en: Compares the English names of an ability or an item, which ai-rotom passes to its engine.
 */
export const compareEnglishName = (
    pdcName: string,
    aiRotomName: string,
): FieldDifference[] =>
    normalizeEnglishName(pdcName) === normalizeEnglishName(aiRotomName)
        ? []
        : [{ field: "englishName", pdc: pdcName, aiRotom: aiRotomName }]

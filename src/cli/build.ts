import { resolveId, unknownIdError } from "@/cli/id"
import { InputError, invalidValueError } from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { StatPointsSubject } from "@/cli/messages/messages"
import type { CliInfo, CliWarning, Who } from "@/cli/result"
import {
    type AbilityId,
    type Build,
    createBuild,
    getAttackForm,
    getPokemonAbilities,
    isAbilityId,
    isItemId,
    isNatureId,
    isPokemonId,
    MAXIMUM_STAT_POINT,
    MAXIMUM_TOTAL_STAT_POINTS,
    type MoveId,
    type PokemonReal,
    STAT_KEYS,
    type StatPoints,
} from "@/index"

export interface BuildOptions {
    pokemonId: string
    natureId: string
    sp: string
    abilityId: string | undefined
    itemId: string | undefined
}

export const DEFAULT_NATURE_ID = "Hardy"
export const DEFAULT_STAT_POINTS = "0,0,0,0,0,0"
// Build はとくせいを必須にしているが、abilities.json に無い ID はどの補正も
// 掛からない。特性なしはこの ID で表す。登録済みの ID ではないので型は偽る
export const NO_ABILITY_ID = "" as AbilityId
/** 特性なしで計算するときに特性の指定に渡す値 */
export const NO_ABILITY_ARGUMENT = "none"

/**
 * ja: 特性の指定が none（特性なし）かを返します。前後の空白と大文字小文字は無視します。
 * en: Tells whether the ability is given as none. Ignores surrounding spaces and case.
 */
export const choosesNoAbility = (
    options: Pick<BuildOptions, "abilityId">,
): boolean => options.abilityId?.trim().toLowerCase() === NO_ABILITY_ARGUMENT

/** 1 つ目の特性で計算したことを知らせる、持てる特性の最小の数 */
const MIN_ABILITY_COUNT_TO_NOTE = 2

/**
 * ja: 特性を省略して 1 つ目の特性で計算したことの情報を返します。持てる特性が 1 つのポケモンとメガシンカしたポケモンには出しません。
 * en: Tells that the first ability was used for an omitted ability, unless the Pokemon has only one or mega evolved.
 */
export const defaultAbilityInfosOf = (
    who: Who,
    options: BuildOptions,
    real: PokemonReal,
): readonly CliInfo[] => {
    if (options.abilityId !== undefined) return []
    // メガシンカ後の姿は特性を 1 つしか持たないので、メガシンカしたポケモンはここで外れる
    const abilities = getPokemonAbilities(real.pokemonId) ?? []
    if (abilities.length < MIN_ABILITY_COUNT_TO_NOTE) return []
    return [
        {
            kind: "defaultAbility",
            who,
            pokemonId: real.pokemonId,
            abilityId: real.abilityId,
            abilities,
        },
    ]
}

/**
 * ja: 姿が変わって攻撃するものとして計算したことの情報を返します。moveIds のどれを使っても姿が変わらなければ出しません。
 * en: Tells that the attacker was calculated in the form it changes into when attacking, unless none of the moves change it.
 */
export const attackFormInfosOf = (
    who: Who,
    attacker: PokemonReal,
    moveIds: readonly MoveId[],
): readonly CliInfo[] => {
    const attackForm = moveIds
        .map((moveId) => getAttackForm(attacker, moveId))
        .find((form) => form !== undefined)
    if (attackForm === undefined) return []
    return [
        {
            kind: "attackForm",
            who,
            pokemonId: attacker.pokemonId,
            abilityId: attacker.abilityId,
            attackFormId: attackForm.pokemonId,
        },
    ]
}

/**
 * ja: 明示した特性がそのポケモンの持てる特性でないときの警告を返します。メガシンカするときはメガシンカ後の姿の特性も持てる特性とみなします。省略と none には出しません。
 * en: Warns when the given ability is not one the Pokemon can have, counting the mega form's ability when it mega evolves. Not for an omitted ability or none.
 */
export const unownedAbilityWarningsOf = (
    who: Who,
    options: Pick<BuildOptions, "abilityId">,
    build: Pick<Build, "pokemonId" | "abilityId">,
    real: Pick<PokemonReal, "pokemonId">,
): readonly CliWarning[] => {
    if (options.abilityId === undefined || choosesNoAbility(options)) return []
    // トレースやスキルスワップで対戦中に持てない特性になる場面があるので、計算は止めない。
    const { pokemonId, abilityId } = build
    const abilities = getPokemonAbilities(pokemonId)
    if (abilities === undefined || abilities.includes(abilityId)) return []
    // メガシンカ後の姿の特性は、計算に実際に使う特性なので書いても誤りではない
    const realAbilities = getPokemonAbilities(real.pokemonId) ?? []
    if (realAbilities.includes(abilityId)) return []
    return [{ kind: "unownedAbility", who, pokemonId, abilityId }]
}

const STAT_POINT_COUNT = 6
const INTEGER_PATTERN = /^-?\d+$/

const parseStatPoint = (
    key: keyof StatPoints,
    part: string | undefined,
): number => {
    const text = part?.trim() ?? ""
    if (!INTEGER_PATTERN.test(text)) throw invalidValueError(`sp.${key}`, text)
    return Number(text)
}

const PRESET_NAME_PATTERN = /^[a-z]+$/i
// 名前が 1 文字のものはプリセットの形として読まない。a+32 は部分指定の値の符号の誤りとして今のエラーを出すため
const PRESET_WITH_REMAINDER_PATTERN = /^([a-z]{2,})\+(.*)$/i
const REMAINDER_TARGET_PATTERN = /^([a-z])(\d+)$/i
const PARTIAL_STAT_POINTS_PATTERN = /^[a-z]/i
const PARTIAL_STAT_POINTS_SEPARATOR = /[\s,]+/
const OUTER_SEPARATORS = /^[\s,]+|[\s,]+$/g
const OMITTED_STAT_POINT = 0

const emptyStatPoints = (): StatPoints => ({
    h: OMITTED_STAT_POINT,
    a: OMITTED_STAT_POINT,
    b: OMITTED_STAT_POINT,
    c: OMITTED_STAT_POINT,
    d: OMITTED_STAT_POINT,
    s: OMITTED_STAT_POINT,
})

const isStatKey = (letter: string): letter is keyof StatPoints =>
    STAT_KEYS.some((key) => key === letter)

interface StatPointsPreset {
    readonly name: string
    readonly maxed: readonly (keyof StatPoints)[]
}

const STAT_POINTS_PRESETS: readonly StatPointsPreset[] = [
    { name: "AS", maxed: ["a", "s"] },
    { name: "CS", maxed: ["c", "s"] },
    { name: "HA", maxed: ["h", "a"] },
    { name: "HC", maxed: ["h", "c"] },
    { name: "HB", maxed: ["h", "b"] },
    { name: "HD", maxed: ["h", "d"] },
]
const REMAINDER_STAT_ORDER: readonly (keyof StatPoints)[] = ["h", "b", "d"]

const presetRemainder = (preset: StatPointsPreset): number =>
    MAXIMUM_TOTAL_STAT_POINTS - preset.maxed.length * MAXIMUM_STAT_POINT

const defaultRemainderKey = (
    preset: StatPointsPreset,
): keyof StatPoints | undefined =>
    REMAINDER_STAT_ORDER.find((key) => !preset.maxed.includes(key))

const presetStatKeys = (
    preset: StatPointsPreset,
): readonly (keyof StatPoints)[] => {
    const remainderKey = defaultRemainderKey(preset)
    return remainderKey === undefined
        ? preset.maxed
        : [...preset.maxed, remainderKey]
}

interface PresetRemainder {
    readonly key: keyof StatPoints
    readonly points: number
}

const defaultRemainder = (
    preset: StatPointsPreset,
): PresetRemainder | undefined => {
    const key = defaultRemainderKey(preset)
    return key === undefined
        ? undefined
        : { key, points: presetRemainder(preset) }
}

const presetStatPoints = (
    preset: StatPointsPreset,
    remainder: PresetRemainder | undefined = defaultRemainder(preset),
): StatPoints => {
    const sp = emptyStatPoints()
    for (const key of preset.maxed) sp[key] = MAXIMUM_STAT_POINT
    if (remainder !== undefined) sp[remainder.key] = remainder.points
    return sp
}

const describePreset = (preset: StatPointsPreset): string => {
    const sp = presetStatPoints(preset)
    const values = presetStatKeys(preset).map((key) => `${key}${sp[key]}`)
    return `${preset.name} (${values.join(",")})`
}

const describedPresets = STAT_POINTS_PRESETS.map(describePreset)
const presetsRemainder = Math.max(...STAT_POINTS_PRESETS.map(presetRemainder))

/**
 * ja: 能力ポイントのオプションの説明を表示の言語で作ります。3 通りの書き方とプリセットの内訳、プリセットの残りの振り先の添え方を並べます。
 * en: Describes a stat points option in the language with its three forms, the values of the presets and how to choose where their rest goes.
 */
export const statPointsDescription = (
    subject: StatPointsSubject,
    language: Language,
): string =>
    messagesOf(language).help.statPoints(
        subject,
        describedPresets,
        presetsRemainder,
    )

const findPreset = (name: string): StatPointsPreset | undefined =>
    STAT_POINTS_PRESETS.find(
        (candidate) => candidate.name === name.toUpperCase(),
    )

const presetOf = (name: string): StatPointsPreset => {
    const preset = findPreset(name)
    if (preset === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "spPreset",
            raw: name,
            choices: STAT_POINTS_PRESETS.map((candidate) => candidate.name),
        })
    return preset
}

const parsePresetStatPoints = (name: string): StatPoints =>
    presetStatPoints(presetOf(name))

const parsePresetWithRemainder = (
    name: string,
    written: string,
): StatPoints => {
    const preset = presetOf(name)
    const [, letter = "", digits = ""] =
        REMAINDER_TARGET_PATTERN.exec(written) ?? []
    const key = letter.toLowerCase()
    if (!isStatKey(key))
        throw new InputError({
            kind: "invalid",
            field: "sp",
            reason: { kind: "remainderForm", preset: name, written },
        })
    if (preset.maxed.includes(key))
        throw new InputError({
            kind: "invalid",
            field: "sp",
            reason: {
                kind: "maxedStat",
                preset: name,
                stat: key,
                points: MAXIMUM_STAT_POINT,
            },
        })
    const points = Number(digits)
    const remainder = presetRemainder(preset)
    if (points > remainder)
        throw new InputError({
            kind: "invalid",
            field: "sp",
            reason: {
                kind: "remainderExceeded",
                preset: name,
                stat: key,
                points: digits,
                remainder,
            },
        })
    return presetStatPoints(preset, { key, points })
}

const parsePartialStatPoints = (text: string): StatPoints => {
    const sp = emptyStatPoints()
    const written = new Set<keyof StatPoints>()
    for (const word of text.split(PARTIAL_STAT_POINTS_SEPARATOR)) {
        const presetName = PRESET_WITH_REMAINDER_PATTERN.exec(word)?.[1] ?? word
        if (findPreset(presetName) !== undefined)
            throw new InputError({
                kind: "invalid",
                field: "sp",
                reason: { kind: "presetNotAlone", preset: presetName },
            })
        const key = word.charAt(0).toLowerCase()
        if (!isStatKey(key))
            throw new InputError({
                kind: "invalid",
                field: "sp",
                reason: { kind: "noStatLetter", word, letters: STAT_KEYS },
            })
        if (written.has(key))
            throw new InputError({
                kind: "invalid",
                field: "sp",
                reason: { kind: "duplicateStat", stat: key },
            })
        written.add(key)
        sp[key] = parseStatPoint(key, word.slice(1))
    }
    return sp
}

const parseSixStatPoints = (raw: string): StatPoints => {
    const parts = raw.split(",")
    if (parts.length !== STAT_POINT_COUNT) throw invalidValueError("sp", raw)
    return {
        h: parseStatPoint("h", parts[0]),
        a: parseStatPoint("a", parts[1]),
        b: parseStatPoint("b", parts[2]),
        c: parseStatPoint("c", parts[3]),
        d: parseStatPoint("d", parts[4]),
        s: parseStatPoint("s", parts[5]),
    }
}

/**
 * ja: 能力ポイントの文字列を読みます。カンマ区切りの 6 個の整数、a32,s32 のように能力の文字と値で書いた部分指定、AS のようなプリセットの名前、AS+B2 のように残りの振り先を添えたプリセットを受けます。値の範囲は見ませんが、プリセットに添えた値が残りを超えるときはここで例外にします。
 * en: Parses stat points written as six comma separated integers, as stat letters with values (a32,s32), as a preset name (AS) or as a preset with where its rest goes (AS+B2). Ignores ranges except that the value added to a preset must fit in its rest.
 */
export const parseStatPoints = (raw: string): StatPoints => {
    const text = raw.replace(OUTER_SEPARATORS, "")
    // 部分指定より先に見ないと、AS が「a の値が S」と読まれる
    if (PRESET_NAME_PATTERN.test(text)) return parsePresetStatPoints(text)
    const withRemainder = PRESET_WITH_REMAINDER_PATTERN.exec(text)
    if (withRemainder !== null)
        return parsePresetWithRemainder(
            withRemainder[1] ?? "",
            withRemainder[2] ?? "",
        )
    if (PARTIAL_STAT_POINTS_PATTERN.test(text))
        return parsePartialStatPoints(text)
    return parseSixStatPoints(raw)
}

/**
 * ja: コマンドラインの文字列を育成内容にします。表記揺れのある ID を解決し、登録済みかもここで見ます。
 * en: Turns command line strings into a build. Resolves loosely written IDs and checks they are registered.
 */
export const parseBuild = (options: BuildOptions): Build => {
    const pokemonId = resolveId("pokemon", options.pokemonId)
    const natureId = resolveId("nature", options.natureId)
    // resolveId に渡すと未登録の ID として扱われ、表記揺れの候補探しに回ってしまう
    const noAbility = choosesNoAbility(options)
    const abilityId =
        options.abilityId === undefined || noAbility
            ? undefined
            : resolveId("ability", options.abilityId)
    const itemId =
        options.itemId === undefined
            ? undefined
            : resolveId("item", options.itemId)
    const sp = parseStatPoints(options.sp)
    if (!isNatureId(natureId)) throw unknownIdError("nature", natureId)
    if (abilityId !== undefined && !isAbilityId(abilityId))
        throw unknownIdError("ability", abilityId)
    if (itemId !== undefined && !isItemId(itemId))
        throw unknownIdError("item", itemId)
    if (!isPokemonId(pokemonId)) throw unknownIdError("pokemon", pokemonId)
    return createBuild({
        pokemonId,
        sp,
        natureId,
        ...(noAbility && { abilityId: NO_ABILITY_ID }),
        ...(abilityId !== undefined && { abilityId }),
        ...(itemId !== undefined && { itemId }),
    })
}

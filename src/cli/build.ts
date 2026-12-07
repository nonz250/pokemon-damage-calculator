import { resolveId, unknownIdError } from "@/cli/id"
import {
    type AbilityId,
    type Build,
    createBuild,
    isAbilityId,
    isItemId,
    isNatureId,
    isPokemonId,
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
// 掛からない。未指定のとくせいはこの ID で表す。登録済みの ID ではないので型は偽る
export const NO_ABILITY_ID = "" as AbilityId

/**
 * ja: とくせいを指定しなかったポケモンの警告を返します。メガシンカでとくせいが決まったポケモンには出しません。
 * en: Warns when the Pokemon got no ability, unless mega evolution gave it one.
 */
export const abilityWarningsOf = (
    who: string,
    real: PokemonReal,
): readonly string[] =>
    // 未指定のとくせいはどの補正も掛からないまま計算できてしまい、出力からは気づけない
    real.abilityId === NO_ABILITY_ID
        ? [`${who} has no ability given; calculated without an ability.`]
        : []

const STAT_POINT_COUNT = 6
const INTEGER_PATTERN = /^-?\d+$/

const parseStatPoint = (
    key: keyof StatPoints,
    part: string | undefined,
): number => {
    const text = part?.trim() ?? ""
    if (!INTEGER_PATTERN.test(text))
        throw new Error(`Invalid sp.${key}: ${text}`)
    return Number(text)
}

const PARTIAL_STAT_POINTS_PATTERN = /^[a-z]/i
const PARTIAL_STAT_POINTS_SEPARATOR = /[\s,]+/
const OMITTED_STAT_POINT = 0

const isStatKey = (letter: string): letter is keyof StatPoints =>
    STAT_KEYS.some((key) => key === letter)

const parsePartialStatPoints = (text: string): StatPoints => {
    const sp: StatPoints = {
        h: OMITTED_STAT_POINT,
        a: OMITTED_STAT_POINT,
        b: OMITTED_STAT_POINT,
        c: OMITTED_STAT_POINT,
        d: OMITTED_STAT_POINT,
        s: OMITTED_STAT_POINT,
    }
    const written = new Set<keyof StatPoints>()
    const words = text
        .split(PARTIAL_STAT_POINTS_SEPARATOR)
        .filter((word) => word !== "")
    for (const word of words) {
        const key = word.charAt(0).toLowerCase()
        if (!isStatKey(key)) throw new Error(`Invalid sp: ${word}`)
        if (written.has(key)) throw new Error(`Invalid sp: duplicate ${key}`)
        written.add(key)
        sp[key] = parseStatPoint(key, word.slice(1))
    }
    return sp
}

const parseSixStatPoints = (raw: string): StatPoints => {
    const parts = raw.split(",")
    if (parts.length !== STAT_POINT_COUNT) throw new Error(`Invalid sp: ${raw}`)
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
 * ja: 能力ポイントの文字列を読みます。カンマ区切りの 6 個の整数と、能力の文字と値で書いた部分指定（a32,s32）を受けます。値の範囲は見ません。
 * en: Parses stat points written as six comma separated integers or as stat letters with values (a32,s32). Ignores ranges.
 */
export const parseStatPoints = (raw: string): StatPoints => {
    const text = raw.trim()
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
    const abilityId =
        options.abilityId === undefined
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
        abilityId: abilityId ?? NO_ABILITY_ID,
        ...(itemId !== undefined && { itemId }),
    })
}

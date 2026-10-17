import { resolveId } from "@/cli/id"
import {
    type AbilityId,
    type Build,
    createBuild,
    isAbilityId,
    isItemId,
    isNatureId,
    isPokemonId,
    type PokemonReal,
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

/**
 * ja: カンマ区切りの 6 個の整数を能力ポイントにします。値の範囲は見ません。
 * en: Parses six comma separated integers into stat points. Ignores ranges.
 */
export const parseStatPoints = (raw: string): StatPoints => {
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
    if (!isNatureId(natureId)) throw new Error(`Unknown nature: ${natureId}`)
    if (abilityId !== undefined && !isAbilityId(abilityId))
        throw new Error(`Unknown ability: ${abilityId}`)
    if (itemId !== undefined && !isItemId(itemId))
        throw new Error(`Unknown item: ${itemId}`)
    if (!isPokemonId(pokemonId))
        throw new Error(`Unknown pokemon: ${pokemonId}`)
    return createBuild({
        pokemonId,
        sp,
        natureId,
        abilityId: abilityId ?? NO_ABILITY_ID,
        ...(itemId !== undefined && { itemId }),
    })
}

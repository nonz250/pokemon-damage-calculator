import { InputError } from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { type CatalogEntry, type CatalogKind, getCatalog } from "@/index"

/** 同じ表記に複数の ID が当たることを表す。 */
const AMBIGUOUS = null

const HIRAGANA = /[\u3041-\u3096]/g
const HIRAGANA_TO_KATAKANA = 0x60

/** 大文字小文字・空白・記号・アクセント記号・全角と半角・ひらがなとカタカナの違いを落とした比べるための表記。 */
const normalize = (text: string): string =>
    text
        .normalize("NFKD")
        // 分解した濁点・半濁点も結合文字なので、ラテン文字に付いた記号だけを落とす
        .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
        .normalize("NFKC")
        .toLowerCase()
        .replace(HIRAGANA, (character) =>
            String.fromCharCode(character.charCodeAt(0) + HIRAGANA_TO_KATAKANA),
        )
        .replace(/[^\p{L}\p{N}]/gu, "")

/** 項目と、その ID・英語名・日本語名を比べるための表記にしたもの。 */
interface KeyedEntry {
    readonly entry: CatalogEntry
    readonly keys: readonly string[]
}

const keyedEntries = new Map<CatalogKind, readonly KeyedEntry[]>()

/** 解決・候補・検索で同じ表記を使い、毎回すべての項目を正規化し直さないよう、種類ごとに 1 回だけ作る */
const keyedEntriesOf = (kind: CatalogKind): readonly KeyedEntry[] => {
    const cached = keyedEntries.get(kind)
    if (cached !== undefined) return cached
    const entries = getCatalog(kind).map((entry) => ({
        entry,
        keys: [
            ...new Set([
                normalize(entry.id),
                normalize(entry.name.en),
                normalize(entry.name.ja),
            ]),
        ],
    }))
    keyedEntries.set(kind, entries)
    return entries
}

const lookups = new Map<CatalogKind, ReadonlyMap<string, string | null>>()

const lookupOf = (kind: CatalogKind): ReadonlyMap<string, string | null> => {
    const cached = lookups.get(kind)
    if (cached !== undefined) return cached
    const lookup = new Map<string, string | null>()
    for (const { entry, keys } of keyedEntriesOf(kind)) {
        for (const key of keys) {
            const found = lookup.get(key)
            // ♂ と ♀ だけが違う名前は同じ表記になる。どちらかに決めず、解決しない
            lookup.set(
                key,
                found === undefined || found === entry.id
                    ? entry.id
                    : AMBIGUOUS,
            )
        }
    }
    lookups.set(kind, lookup)
    return lookup
}

/**
 * ja: 表記揺れのある ID や英語名・日本語名を登録済みの ID にします。当たらなければ入力をそのまま返し、未登録のエラーは呼び出し側に任せます。
 * en: Resolves a loosely written ID, English name or Japanese name to the registered ID. Returns the input as is when nothing matches.
 */
export const resolveId = (kind: CatalogKind, raw: string): string =>
    lookupOf(kind).get(normalize(raw)) ?? raw

/** 候補にする表記の違いの上限。1 文字の打ち間違いと 1 文字の抜けが重なっても拾う */
const MAX_EDIT_DISTANCE = 2
/** 表記の長さをこれで割った数までの違いを拾う。短い表記はほとんどの名前と 2 文字以内の差になるため */
const EDIT_DISTANCE_LENGTH_DIVISOR = 3
/** 語をすべて含むかで候補を探す表記の最短の長さ。短い語はほとんどの名前に含まれるため */
const MIN_TOKEN_MATCH_LENGTH = 3
/** 語をすべて含む候補の順位。打ち間違いの候補より後ろに並べる */
const TOKEN_MATCH_SCORE = MAX_EDIT_DISTANCE + 1
const MAX_SUGGESTIONS = 5

/**
 * ja: 2 つの表記のあいだの編集距離です。サロゲートペアの文字も 1 文字として数えます。
 * en: The edit distance between two spellings, counting a surrogate pair as one character.
 */
export const editDistance = (a: string, b: string): number => {
    const charsA = [...a]
    const charsB = [...b]
    let previous = Array.from(
        { length: charsB.length + 1 },
        (_, index) => index,
    )
    for (const [i, charA] of charsA.entries()) {
        const current = [i + 1]
        for (const [j, charB] of charsB.entries()) {
            current.push(
                Math.min(
                    (previous[j + 1] ?? 0) + 1,
                    (current[j] ?? 0) + 1,
                    (previous[j] ?? 0) + (charA === charB ? 0 : 1),
                ),
            )
        }
        previous = current
    }
    return previous[charsB.length] ?? 0
}

/**
 * ja: 未登録の表記に近い登録済みの ID を、近い順に 5 件まで返します。打ち間違いと、語順の違うフォルム名を拾います。
 * en: Returns up to five registered IDs close to an unknown spelling, catching typos and form names in another order.
 */
export const suggestIds = (
    kind: CatalogKind,
    raw: string,
): readonly string[] => {
    const key = normalize(raw)
    const keyLength = [...key].length
    const maxDistance = Math.min(
        MAX_EDIT_DISTANCE,
        Math.floor(keyLength / EDIT_DISTANCE_LENGTH_DIVISOR),
    )
    const tokens = raw
        .split(/[^\p{L}\p{N}]+/u)
        .map(normalize)
        .filter((token) => token !== "")
    const matchesTokens = keyLength >= MIN_TOKEN_MATCH_LENGTH
    const scored: { readonly id: string; readonly score: number }[] = []
    for (const { entry, keys } of keyedEntriesOf(kind)) {
        const distance = Math.min(
            ...keys.map((candidate) => editDistance(key, candidate)),
        )
        if (distance <= maxDistance)
            scored.push({ id: entry.id, score: distance })
        else if (
            matchesTokens &&
            keys.some((candidate) =>
                tokens.every((token) => candidate.includes(token)),
            )
        )
            scored.push({ id: entry.id, score: TOKEN_MATCH_SCORE })
    }
    return scored
        .sort((a, b) => a.score - b.score)
        .slice(0, MAX_SUGGESTIONS)
        .map(({ id }) => id)
}

/**
 * ja: 未登録の ID のエラーを作ります。近い ID を候補として持たせます。
 * en: Creates the error for an unknown ID with the close IDs as suggestions.
 */
export const unknownIdError = (kind: CatalogKind, raw: string): InputError =>
    new InputError({
        kind: "unknownId",
        catalogKind: kind,
        raw,
        suggestions: suggestIds(kind, raw),
    })

const namesById = new Map<
    CatalogKind,
    ReadonlyMap<string, CatalogEntry["name"]>
>()

const namesOf = (
    kind: CatalogKind,
): ReadonlyMap<string, CatalogEntry["name"]> => {
    const cached = namesById.get(kind)
    if (cached !== undefined) return cached
    const names = new Map(getCatalog(kind).map(({ id, name }) => [id, name]))
    namesById.set(kind, names)
    return names
}

/**
 * ja: 登録済みの ID を、表示の言語の名前にします。未登録の ID はそのまま返します。
 * en: Returns the name of a registered ID in the language, or the ID as is when unregistered.
 */
export const displayNameOf = (
    kind: CatalogKind,
    id: string,
    language: Language,
): string => namesOf(kind).get(id)?.[language] ?? id

/**
 * ja: 登録済みの ID を、そのまま入力に使える表示の言語の名前にします。名前が元の ID に戻らないときは ID を返します。
 * en: Returns the name of a registered ID in the language that resolves back to it as input, or the ID when the name does not.
 */
export const inputNameOf = (
    kind: CatalogKind,
    id: string,
    language: Language,
): string => {
    const name = displayNameOf(kind, id, language)
    // 英語の Pyroar ♂ と Pyroar ♀ のように記号だけが違う名前は同じ表記になり、どちらにも決まらない
    return resolveId(kind, name) === id ? name : id
}

/**
 * ja: ID・英語名・日本語名のどれかに語を含む項目を data の並びで返します。表記揺れは無視し、語を含む項目が無ければ近い ID の項目を返します。語を省くとすべて返します。
 * en: Returns the entries whose ID or names contain the query, ignoring loose spelling, or the close IDs when none does. Returns all without a query.
 */
export const searchCatalog = (
    kind: CatalogKind,
    query: string | undefined,
): readonly CatalogEntry[] => {
    const entries = getCatalog(kind)
    if (query === undefined) return entries
    const key = normalize(query)
    // 記号だけの語は空の表記になり、どの名前にも含まれてしまう
    if (key === "") return []
    const found = keyedEntriesOf(kind)
        .filter(({ keys }) => keys.some((candidate) => candidate.includes(key)))
        .map(({ entry }) => entry)
    if (found.length > 0) return found
    return suggestIds(kind, query).flatMap((suggested) =>
        entries.filter(({ id }) => id === suggested),
    )
}

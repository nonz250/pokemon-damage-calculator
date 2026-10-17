import { type CatalogKind, getCatalog } from "@/index"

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

const lookups = new Map<CatalogKind, ReadonlyMap<string, string | null>>()

const lookupOf = (kind: CatalogKind): ReadonlyMap<string, string | null> => {
    const cached = lookups.get(kind)
    if (cached !== undefined) return cached
    const lookup = new Map<string, string | null>()
    for (const { id, name } of getCatalog(kind)) {
        const keys = [normalize(id), normalize(name.en), normalize(name.ja)]
        for (const key of new Set(keys)) {
            const found = lookup.get(key)
            // ♂ と ♀ だけが違う名前は同じ表記になる。どちらかに決めず、解決しない
            lookup.set(
                key,
                found === undefined || found === id ? id : AMBIGUOUS,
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

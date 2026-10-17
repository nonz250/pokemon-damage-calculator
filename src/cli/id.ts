import { type CatalogKind, getCatalog } from "@/index"

/** 同じ表記に複数の ID が当たることを表す。 */
const AMBIGUOUS = null

/** 大文字小文字・空白・記号・アクセント記号を落とした比べるための表記。 */
const normalize = (text: string): string =>
    text
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "")

const lookups = new Map<CatalogKind, ReadonlyMap<string, string | null>>()

const lookupOf = (kind: CatalogKind): ReadonlyMap<string, string | null> => {
    const cached = lookups.get(kind)
    if (cached !== undefined) return cached
    const lookup = new Map<string, string | null>()
    for (const { id, name } of getCatalog(kind)) {
        for (const key of new Set([normalize(id), normalize(name.en)])) {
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
 * ja: 表記揺れのある ID や英語名を登録済みの ID にします。当たらなければ入力をそのまま返し、未登録のエラーは呼び出し側に任せます。
 * en: Resolves a loosely written ID or English name to the registered ID. Returns the input as is when nothing matches.
 */
export const resolveId = (kind: CatalogKind, raw: string): string =>
    lookupOf(kind).get(normalize(raw)) ?? raw

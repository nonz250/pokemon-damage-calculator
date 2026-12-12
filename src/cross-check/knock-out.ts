import type { KnockOut } from "@/domain/roll"

/**
 * 確定数を ai-rotom の文面と同じ粒度で表したもの。
 * guaranteed は確定 n 発、chance は乱数 n 発とその百分率、possible は確率を出さない乱数 n 発、none は 9 発以内に倒せないこと
 */
export type KnockOutSummary =
    | { readonly kind: "guaranteed"; readonly hits: number }
    | {
          readonly kind: "chance"
          readonly hits: number
          readonly percent: number
      }
    | { readonly kind: "possible"; readonly hits: number }
    | { readonly kind: "none" }

/** ai-rotom が確率を出す発数の上限。これより多い発数は確率を出さない */
const MAXIMUM_CHANCE_HITS = 4

/** ai-rotom が確定数を出す発数の上限。 */
const MAXIMUM_SUMMARIZED_HITS = 9

const PERMILLE = 1000
const PERMILLE_PER_PERCENT = 10
const MINIMUM_CHANCE_PERMILLE = 1
const MAXIMUM_CHANCE_PERMILLE = 999

const ONE_HIT = 1
const CERTAIN = 1

/**
 * ja: 確率を ai-rotom と同じく 0.1% 単位に丸め、0.1% 以上 99.9% 以下に収めます。
 * en: Rounds a probability to 0.1% and clamps it within 0.1% to 99.9%, as ai-rotom does.
 */
export const roundChancePercent = (probability: number): number =>
    Math.max(
        Math.min(Math.round(probability * PERMILLE), MAXIMUM_CHANCE_PERMILLE),
        MINIMUM_CHANCE_PERMILLE,
    ) / PERMILLE_PER_PERCENT

const HITS_PATTERN = /^(?:OHKO|(\d+)HKO)/
const GUARANTEED_PREFIX = "guaranteed "
const POSSIBLE_PREFIX = "possible "
const APPROXIMATE_PREFIX = "approx. "
const CHANCE_PATTERN = /^(\d+(?:\.\d+)?)% chance to /

const parseHits = (text: string): number | undefined => {
    const match = HITS_PATTERN.exec(text)
    if (match === null) return undefined
    return match[1] === undefined ? ONE_HIT : Number(match[1])
}

/**
 * ja: ai-rotom の koChance の文面を読みます。後ろに付く天候や持ち物の注記は読まず、先頭の確定数だけを返します。読めない文面は undefined です。
 * en: Parses ai-rotom's koChance text. Reads only the leading result and ignores the trailing notes. Returns undefined for unknown text.
 */
export const parseKoChance = (text: string): KnockOutSummary | undefined => {
    if (text === "" || text === "not a KO") return { kind: "none" }
    const body = text.startsWith(APPROXIMATE_PREFIX)
        ? text.slice(APPROXIMATE_PREFIX.length)
        : text
    if (body.startsWith(GUARANTEED_PREFIX)) {
        const hits = parseHits(body.slice(GUARANTEED_PREFIX.length))
        return hits === undefined ? undefined : { kind: "guaranteed", hits }
    }
    if (body.startsWith(POSSIBLE_PREFIX)) {
        const hits = parseHits(body.slice(POSSIBLE_PREFIX.length))
        return hits === undefined ? undefined : { kind: "possible", hits }
    }
    const chance = CHANCE_PATTERN.exec(body)
    if (chance === null) return undefined
    const hits = parseHits(body.slice(chance[0].length))
    return hits === undefined
        ? undefined
        : { kind: "chance", hits, percent: Number(chance[1]) }
}

const RESIDUAL_NOTE = " after "
const ALTERNATIVE_NOTE_START = " ("

/**
 * ja: ai-rotom の確定数が、たべのこしやバインド技の継続ダメージなどターン終わりの効果を含むかを返します。ターン終わりの効果が起こる組み合わせかは入力から決めて渡します。確率を出さない乱数と倒せないときは ai-rotom が注記を付けないので入力だけで決め、それ以外は koChance の先頭の確定数に注記があるかで決めます。括弧の中の別の見積もりは見ません。
 * en: Returns whether ai-rotom's knock-out includes end-of-turn effects, deciding by the input when the text carries no note and by the note otherwise.
 */
export const includesResidual = (
    text: string,
    summary: KnockOutSummary,
    hasEndOfTurnEffect: boolean,
): boolean => {
    if ((text.split(ALTERNATIVE_NOTE_START)[0] ?? "").includes(RESIDUAL_NOTE))
        return true
    return (
        hasEndOfTurnEffect &&
        (summary.kind === "possible" || summary.kind === "none")
    )
}

/**
 * ja: pdc の確定数を、ai-rotom の文面と同じ粒度にそろえます。
 * en: Summarizes pdc's knock-out result at the granularity of ai-rotom's text.
 */
export const summarizeKnockOut = ({
    guaranteedHits,
    possibleHits,
    possibleHitsProbability,
}: KnockOut): KnockOutSummary => {
    if (possibleHitsProbability === 0 || possibleHits > MAXIMUM_SUMMARIZED_HITS)
        return { kind: "none" }
    if (guaranteedHits === possibleHits)
        return { kind: "guaranteed", hits: possibleHits }
    if (possibleHits > MAXIMUM_CHANCE_HITS)
        return { kind: "possible", hits: possibleHits }
    return possibleHitsProbability === CERTAIN
        ? { kind: "guaranteed", hits: possibleHits }
        : {
              kind: "chance",
              hits: possibleHits,
              percent: roundChancePercent(possibleHitsProbability),
          }
}

/**
 * ja: 確定数を読みやすい文にします。
 * en: Formats a knock-out summary for the report.
 */
export const formatKnockOut = (summary: KnockOutSummary): string => {
    switch (summary.kind) {
        case "guaranteed":
            return `確定 ${summary.hits} 発`
        case "chance":
            return `乱数 ${summary.hits} 発（${summary.percent}%）`
        case "possible":
            return `乱数 ${summary.hits} 発`
        case "none":
            return `${MAXIMUM_SUMMARIZED_HITS} 発で倒せない`
    }
}

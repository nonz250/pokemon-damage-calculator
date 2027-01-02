import { NO_ABILITY_ID } from "@/cli/build"
import { displayNameOf } from "@/cli/id"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type {
    Build,
    CombinedAttackResult,
    CriticalHit,
    DamageRange,
    DamageSummary,
    KnockOut,
    KnockOutStatPoints,
    MoveId,
    PokemonId,
    PokemonReal,
    ResidualDamage,
    ResidualHpChange,
    StatPoints,
    StatsValues,
    SurvivalStatPoints,
    TurnOrder,
} from "@/index"

/**
 * ja: 実数値を H から S まで 1 行ずつ並べます。末尾に改行は付けません。
 * en: Lays out real stats from H to S, one per line. No trailing newline.
 */
export const formatRealStats = (stats: StatsValues): string => {
    const rows: [string, number][] = [
        ["H", stats.h],
        ["A", stats.a],
        ["B", stats.b],
        ["C", stats.c],
        ["D", stats.d],
        ["S", stats.s],
    ]
    const width = Math.max(...rows.map(([, value]) => String(value).length))
    return rows
        .map(([label, value]) => `${label} ${String(value).padStart(width)}`)
        .join("\n")
}

const PERCENT_SCALE = 100
const PERCENT_FRACTION_DIGITS = 1
const NO_KNOCK_OUT_PROBABILITY = 0

const ZERO_RATIO = 0
const FULL_RATIO = 1
const toPercentText = (percent: number): string =>
    percent.toFixed(PERCENT_FRACTION_DIGITS)
const ZERO_PERCENT = toPercentText(ZERO_RATIO)
const FULL_PERCENT = toPercentText(PERCENT_SCALE)
/** 表記できる最小の刻み（小数第 1 位なら 0.1）。 */
const PERCENT_STEP = 10 ** -PERCENT_FRACTION_DIGITS

/**
 * ja: 割合を小数第 1 位までの % 表記にします。四捨五入します。0 でないのに 0.0%、1 未満なのに 100.0% に丸まる割合は、0.1% 未満・99.9% 超と出します。
 * en: Formats a ratio as a percentage with one decimal, rounding half up. A ratio that would round to 0.0% or 100.0% without being 0 or 1 reads as under 0.1% or over 99.9%.
 */
export const formatPercent = (ratio: number, language: Language): string => {
    const { output } = messagesOf(language)
    const text = toPercentText(ratio * PERCENT_SCALE)
    // 0 でない確率の 0.0% や 1 未満の 100.0% は、起こりうるのか・必ず起きるのかを逆に読ませる
    if (ratio > ZERO_RATIO && text === ZERO_PERCENT)
        return output.percentUnder(toPercentText(PERCENT_STEP))
    if (ratio < FULL_RATIO && text === FULL_PERCENT)
        return output.percentOver(toPercentText(PERCENT_SCALE - PERCENT_STEP))
    return `${text}%`
}

/** テキストの「倒せない」と JSON の null が同じ条件になるよう、判定をここに置く */
const cannotKnockOut = (knockOut: KnockOut): boolean =>
    // 確率 0 は上限の発数まで倒せないか、確率が極めて小さく計算の途中で 0 に丸まったことを指す（5-2）
    knockOut.possibleHitsProbability === NO_KNOCK_OUT_PROBABILITY

/**
 * ja: 確定数と乱数 n 発を 1 行にします。倒しきれない入力は倒せない扱いです。
 * en: Formats the knock out line. Treats an unreachable input as no knock out.
 */
export const formatKnockOut = (
    knockOut: KnockOut,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    if (cannotKnockOut(knockOut)) return output.cannotKnockOut
    const { guaranteedHits, possibleHits, possibleHitsProbability } = knockOut
    if (guaranteedHits === possibleHits)
        return output.guaranteedHits(guaranteedHits)
    return output.guaranteedAndPossibleHits(
        guaranteedHits,
        possibleHits,
        formatPercent(possibleHitsProbability, language),
    )
}

/** JSON に出す確定数。倒せないときの発数は null にする */
export interface KnockOutJson {
    readonly guaranteedHits: number | null
    readonly possibleHits: number | null
    readonly possibleHitsProbability: number
}

/**
 * ja: 確定数を JSON に出す形にします。倒せない扱いの入力は発数を null にします。
 * en: Shapes the knock out for JSON. Nulls the hits when it can't knock out.
 */
export const toKnockOutJson = (knockOut: KnockOut): KnockOutJson => {
    const { guaranteedHits, possibleHits, possibleHitsProbability } = knockOut
    // 倒せないときの発数は上限の 100 で、100 発で倒せると読める
    if (cannotKnockOut(knockOut))
        return {
            guaranteedHits: null,
            possibleHits: null,
            possibleHitsProbability,
        }
    return { guaranteedHits, possibleHits, possibleHitsProbability }
}

/** JSON に出す、計算に使ったポケモン。指定しなかったとくせい・もちものは null にする */
export interface PokemonJson {
    readonly pokemonId: PokemonReal["pokemonId"]
    readonly types: PokemonReal["types"]
    readonly natureId: Build["natureId"]
    readonly sp: Build["sp"]
    readonly abilityId: PokemonReal["abilityId"] | null
    readonly itemId: NonNullable<PokemonReal["itemId"]> | null
    readonly realStats: PokemonReal["realStats"]
}

/**
 * ja: 育成内容と計算に使ったポケモンを JSON に出す形にします。メガシンカ後のポケモンととくせいを出します。
 * en: Shapes the build and the Pokemon used in the calculation for JSON, after mega evolution.
 */
export const toPokemonJson = (
    build: Build,
    real: PokemonReal,
): PokemonJson => ({
    pokemonId: real.pokemonId,
    types: real.types,
    natureId: build.natureId,
    sp: build.sp,
    abilityId: real.abilityId === NO_ABILITY_ID ? null : real.abilityId,
    itemId: real.itemId ?? null,
    realStats: real.realStats,
})

/**
 * ja: 最小・最大ダメージと、最大 HP に対する割合を 1 行にします。
 * en: Formats the damage range and its ratios to the max HP in one line.
 */
export const formatDamageRange = (
    { minDamage, maxDamage, minDamageRatio, maxDamageRatio }: DamageRange,
    language: Language,
): string =>
    `${minDamage} - ${maxDamage} (${formatPercent(minDamageRatio, language)} - ${formatPercent(maxDamageRatio, language)})`

/** 2 匹の攻撃のうちの 1 匹の結果。pokemonId は計算に使ったポケモン（メガシンカ後） */
export interface AttackLine {
    readonly pokemonId: PokemonId
    readonly moveId: MoveId
    readonly damage: DamageRange
}

const FIRST_ATTACK_ORDER = 1

/**
 * ja: 2 匹の攻撃の結果を、1 匹ずつのダメージ、合計、倒せる確率、前提の順に並べます。末尾に改行は付けません。
 * en: Lays out each attack, the total, the knock out chance and the premises of a combined attack. No trailing newline.
 */
export const formatCombinedAttack = (
    attacks: readonly AttackLine[],
    {
        total,
        knockOutProbability,
        premises,
    }: Pick<CombinedAttackResult, "total" | "knockOutProbability" | "premises">,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    return [
        ...attacks.map(({ pokemonId, moveId, damage }, index) =>
            output.attackDamage(
                index + FIRST_ATTACK_ORDER,
                displayNameOf("pokemon", pokemonId, language),
                displayNameOf("move", moveId, language),
                formatDamageRange(damage, language),
            ),
        ),
        output.totalDamage(formatDamageRange(total, language)),
        output.combinedKnockOut(formatPercent(knockOutProbability, language)),
        ...premises.map((premise) => output.combinedAttackPremises[premise]),
    ].join("\n")
}

const NO_EFFECT = 0

/**
 * ja: 確定数を 1 行にします。相性が 0 で倒せない技は効果なしと出します。
 * en: Formats the knock out line, or no effect for an immune move that can't knock out.
 */
const formatOutcome = (
    knockOut: KnockOut,
    typeEffectiveness: number | undefined,
    language: Language,
): string =>
    // 倒せないだけでは相性で無効なのか威力が足りないのかを区別できない。
    // 無効でも定数ダメージで倒せることはあるので、そのときは確定数を隠さない
    typeEffectiveness === NO_EFFECT && cannotKnockOut(knockOut)
        ? messagesOf(language).output.noEffect
        : formatKnockOut(knockOut, language)

/**
 * ja: 乱数・最小最大と割合・確定数を 3 行に並べます。相性が 0 の技は確定数の代わりに効果なしと出します。末尾に改行は付けません。
 * en: Lays out the rolls, the range and the knock out, or no effect for an immune move. No trailing newline.
 */
export const formatDamage = (
    rolls: readonly number[],
    summary: DamageSummary,
    knockOut: KnockOut,
    language: Language,
    typeEffectiveness?: number,
): string =>
    [
        rolls.join(" "),
        formatDamageRange(summary, language),
        formatOutcome(knockOut, typeEffectiveness, language),
    ].join("\n")

/** 急所ランクを上げていないときの合計。これより大きいランクに + を付ける */
const BASE_CRITICAL_STAGE = 0

const formatCriticalStage = (stage: number, language: Language): string =>
    messagesOf(language).output.criticalStage(
        `${stage > BASE_CRITICAL_STAGE ? "+" : ""}${stage}`,
    )

/**
 * ja: 構成から導いた急所率を 1 行にします。確定急所と急所無効は、その要因を添えます。
 * en: Formats the critical hit chance from the build, with the cause of an always or never critical hit.
 */
export const formatCriticalHit = (
    hit: CriticalHit,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    switch (hit.kind) {
        case "chance":
            return output.criticalHit(
                `${hit.chance.criticals}/${hit.chance.outOf}`,
                formatCriticalStage(hit.stage, language),
            )
        case "always":
            return output.criticalHit(
                output.criticalHitAlways,
                hit.cause === "stage"
                    ? formatCriticalStage(hit.stage, language)
                    : displayNameOf("ability", hit.abilityId, language),
            )
        case "never":
            return output.criticalHit(
                output.criticalHitNever,
                hit.cause === "fixed-damage"
                    ? output.fixedDamage
                    : displayNameOf("ability", hit.abilityId, language),
            )
    }
}

/** 使用の回数を数え始める値。 */
const FIRST_USE = 1

const residualSourceName = (
    change: ResidualHpChange,
    language: Language,
): string => {
    if ("abilityId" in change)
        return displayNameOf("ability", change.abilityId, language)
    if ("itemId" in change)
        return displayNameOf("item", change.itemId, language)
    return messagesOf(language).output.residualEffects[change.effectId]
}

const formatHpChanges = (
    changes: readonly ResidualHpChange[],
    language: Language,
): string => {
    const { output } = messagesOf(language)
    return changes.length === 0
        ? output.none
        : changes
              .map(
                  (change) =>
                      `${residualSourceName(change, language)} ${change.hpChange > 0 ? "+" : ""}${change.hpChange}`,
              )
              .join(output.hpChangeSeparator)
}

/**
 * ja: 撃破判定に入れた定数ダメージを、受ける時点ごとに 1 行ずつ並べます。同じ並びが続く回は 1 行にまとめます。末尾に改行は付けません。
 * en: Lays out the residual damage by when it is taken, merging repeated uses. No trailing newline.
 */
export const formatResidualDamage = (
    { beforeFirstUse, betweenUses }: ResidualDamage,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    const lines = [
        output.residualBeforeFirstUse(
            formatHpChanges(beforeFirstUse, language),
        ),
    ]
    const texts = betweenUses.map((changes) =>
        formatHpChanges(changes, language),
    )
    let first = FIRST_USE
    for (const [index, text] of texts.entries()) {
        const use = index + FIRST_USE
        // 最後の要素はそれより後の使用のあいだにも続く
        if (use === texts.length) {
            lines.push(output.residualAfterUseAndLater(first, text))
            break
        }
        if (texts[index + 1] === text) continue
        lines.push(output.residualAfterUses(first, use, text))
        first = use + 1
    }
    return lines.join("\n")
}

const STAT_LABELS: Readonly<Record<keyof StatPoints, string>> = {
    h: "H",
    a: "A",
    b: "B",
    c: "C",
    d: "D",
    s: "S",
}

/**
 * ja: 耐久調整の結果を、説明の行と HP の小さい順の組の行に並べます。HP と防御の和が最小の組に印を付けます。末尾に改行は付けません。
 * en: Lays out the survival stat points under a header, marking the pairs with the smallest sum. No trailing newline.
 */
export const formatSurvivalStatPoints = (
    uses: number,
    { defenseStatKey, statPoints }: SurvivalStatPoints,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    const label = STAT_LABELS[defenseStatKey]
    const header = output.survivalStatPointsHeader(uses, label)
    if (statPoints.length === 0) return [header, output.none].join("\n")
    const sumOf = (sp: StatPoints) => sp.h + sp[defenseStatKey]
    const smallestSum = Math.min(...statPoints.map(sumOf))
    return [
        header,
        ...statPoints.map((sp) => {
            const sum = sumOf(sp)
            const mark = sum === smallestSum ? output.smallestSumMark : ""
            return `H ${sp.h} + ${label} ${sp[defenseStatKey]} = ${sum}${mark}`
        }),
    ].join("\n")
}

/**
 * ja: 火力調整の結果を 1 行にします。
 * en: Formats the knock out stat points in one line.
 */
export const formatKnockOutStatPoints = (
    uses: number,
    { attackStatKey, statPoints }: KnockOutStatPoints,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    return output.knockOutStatPoints(
        uses,
        STAT_LABELS[attackStatKey],
        statPoints === undefined
            ? output.none
            : String(statPoints[attackStatKey]),
    )
}

/** 技のデータに優先度が無い技の優先度。これより大きければ + を付ける */
const NORMAL_PRIORITY = 0

const formatPriority = (priority: number): string =>
    priority > NORMAL_PRIORITY ? `+${priority}` : String(priority)

/**
 * ja: 優先度・素早さと、攻撃側が防御側より先に動く確率を 3 行にします。末尾に改行は付けません。
 * en: Lays out both priorities, both Speed stats and the chance that the attacker moves before the defender. No trailing newline.
 */
export const formatTurnOrder = (
    {
        attackerPriority,
        defenderPriority,
        attackerSpeed,
        defenderSpeed,
        attackerMovingBeforeDefenderProbability,
    }: TurnOrder,
    language: Language,
): string => {
    const { output } = messagesOf(language)
    return [
        output.priority(
            formatPriority(attackerPriority),
            formatPriority(defenderPriority),
        ),
        output.speed(attackerSpeed, defenderSpeed),
        output.attackerMovesFirst(
            formatPercent(attackerMovingBeforeDefenderProbability, language),
        ),
    ].join("\n")
}

/** 一括計算の並びの要素。index はファイルの配列の 0 始まりの位置、pokemonId は計算に使ったポケモン（メガシンカ後） */
export interface BatchMember {
    readonly index: number
    readonly pokemonId: PokemonId
}

/** 一括計算の 1 つの組み合わせの結果。--json は相性と確定数を JSON の形にして出す */
export interface BatchResult {
    readonly attacker: BatchMember
    readonly defender: BatchMember
    readonly moveId: MoveId
    /** 変化技は相性を持たないので undefined。--json では null にする */
    readonly typeEffectiveness: number | undefined
    readonly summary: DamageSummary
    readonly knockOut: KnockOut
}

/**
 * ja: 一括計算の結果を、攻撃側と防御側の位置が同じ行ごとに見出しを付けて並べます。組のあいだは空行 1 つで、末尾に改行は付けません。
 * en: Lays out the batch results under a heading per attacker and defender, with a blank line between. No trailing newline.
 */
export const formatBatch = (
    results: readonly BatchResult[],
    language: Language,
): string => {
    const lines: string[] = []
    let previous: BatchResult | undefined
    for (const result of results) {
        // 同じポケモンを育成違いで並べられるので、ポケモンの ID でなく位置で組を分ける
        const startsGroup =
            previous === undefined ||
            previous.attacker.index !== result.attacker.index ||
            previous.defender.index !== result.defender.index
        if (startsGroup) {
            if (previous !== undefined) lines.push("")
            lines.push(
                `attackers[${result.attacker.index}] ${displayNameOf("pokemon", result.attacker.pokemonId, language)} → defenders[${result.defender.index}] ${displayNameOf("pokemon", result.defender.pokemonId, language)}`,
            )
        }
        lines.push(
            `${displayNameOf("move", result.moveId, language)}: ${formatDamageRange(result.summary, language)} ${formatOutcome(result.knockOut, result.typeEffectiveness, language)}`,
        )
        previous = result
    }
    return lines.join("\n")
}

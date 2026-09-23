/** ダメージ乱数配列に必要な最小要素数 */
const MINIMUM_ROLL_COUNT = 1

/**
 * ダメージ乱数配列に許容する最大要素数。
 * 256 ** 100（発数の上限）までなら場合の数を Number に変換しても Infinity にならない。
 */
const MAXIMUM_ROLL_COUNT = 256

/** 1 回の攻撃で発生するダメージの最小値 */
const MINIMUM_ROLL_DAMAGE = 0

/** 撃破判定に使用できる HP の最小値 */
const MINIMUM_HP = 1

/** 撃破判定に使用できる HP の最大値 */
const MAXIMUM_HP = 999

/** 撃破確率を計算できる最小発数 */
const MINIMUM_HIT_COUNT = 1

/** 撃破確率を計算できる最大発数 */
const MAXIMUM_HIT_COUNT = 100

/** ダメージ乱数配列の要素数と各ダメージ値を検証する。 */
const validateRolls = (rolls: readonly number[]) => {
    if (rolls.length < MINIMUM_ROLL_COUNT || rolls.length > MAXIMUM_ROLL_COUNT)
        throw new Error(`Invalid rolls length: ${rolls.length}`)
    for (const roll of rolls) {
        if (!Number.isInteger(roll) || roll < MINIMUM_ROLL_DAMAGE)
            throw new Error(`Invalid roll: ${roll}`)
    }
}

/** HP が撃破判定で扱える整数の範囲内か検証する。 */
const validateHp = (hp: number) => {
    if (!Number.isInteger(hp) || hp < MINIMUM_HP || hp > MAXIMUM_HP)
        throw new Error(`Invalid hp: ${hp}`)
}

/** 畳み込みの初期値。まだ 1 発も加えていない状態の合計ダメージ */
const NO_DAMAGE = 0

/** 分布を作るのに必要な、発ごとの乱数配列の最小個数 */
const MINIMUM_HIT_ROLLS_COUNT = 1

/** 分布に必要な最小の要素数 */
const MINIMUM_OUTCOME_COUNT = 1

/** 1 件の合計ダメージが持つ組み合わせ数の最小値 */
const MINIMUM_COMBINATION_COUNT = 1n

/** 2 進数の基数。場合の数のビット数を数えるのに使う */
const BINARY_RADIX = 2

/** double に変換できる場合の数のビット数の上限 */
const MAXIMUM_CONVERTIBLE_BITS = 1023

export interface DamageOutcome {
    damage: number
    count: bigint
}

/**
 * 1 回の技で与える合計ダメージの分布。発ごとに独立した乱数を畳み込んだもので、
 * count の合計は 16 ** 発数 になる。
 */
export interface DamageDistribution {
    /** 合計ダメージの小さい順。同じ合計は 1 件にまとめる */
    outcomes: readonly DamageOutcome[]
    /** すべての組み合わせ数。outcomes の count の合計 */
    total: bigint
}

/**
 * 1 回目の攻撃だけダメージが変わる繰り返し。
 * がんじょう・ばけのかわのように、最初の 1 回だけ防御側の効果が掛かる場合を表す
 */
export interface RepeatedDamage {
    /** 1 回目の攻撃の分布。 */
    readonly first: DamageDistribution
    /** 2 回目以降のすべての攻撃に使う分布。 */
    readonly rest: DamageDistribution
}

/**
 * 撃破判定に渡す、1 回の使用を発ごとに分けたダメージと防御側の状態。
 * みがわりや本体が最初に受ける発のように、使用の途中で受け方が変わる効果は、使用ごとの合計の分布では表せないので発ごとに持つ
 */
export interface KnockOutDamage {
    /** 1 回の使用の発ごとの分布。1 発以上 10 発以下。みがわりも本体も同じダメージを受ける */
    readonly hits: readonly DamageDistribution[]
    /**
     * 本体が最初に受ける発に、hits の代わりに使う分布。がんじょう・ばけのかわの生存効果を表す。
     * hits と同じ並びで、みがわりがあるときは発ごとの組み合わせ数の合計を hits と揃える。省略時は hits
     */
    readonly firstBodyHits?: readonly DamageDistribution[]
    /** みがわりの残り HP。1 以上 999 以下の整数。みがわりが壊れるまで本体は減らない。省略時はみがわりが無い */
    readonly substituteHp?: number
    /** 1 回目の使用では本体の HP が 1 より減らない。こらえるを表す */
    readonly endured?: boolean
}

/**
 * 発ごとの乱数から、合計ダメージごとの組み合わせ数を畳み込む。
 * 16 ** 発数 通りを列挙せず、合計ダメージごとにまとめながら 1 発ずつ進める。
 */
export const toDamageDistribution = (
    hitRolls: readonly (readonly number[])[],
): DamageDistribution => {
    if (hitRolls.length < MINIMUM_HIT_ROLLS_COUNT)
        throw new Error(`Invalid hit rolls length: ${hitRolls.length}`)
    let combinations = new Map<number, bigint>([[NO_DAMAGE, 1n]])
    let total = 1n
    for (const rolls of hitRolls) {
        validateRolls(rolls)
        const next = new Map<number, bigint>()
        for (const [damage, count] of combinations) {
            for (const roll of rolls) {
                const sum = damage + roll
                next.set(sum, (next.get(sum) ?? 0n) + count)
            }
        }
        combinations = next
        total *= BigInt(rolls.length)
    }
    return {
        outcomes: [...combinations]
            .sort(([a], [b]) => a - b)
            .map(([damage, count]) => ({ damage, count })),
        total,
    }
}

export interface DamageSummary {
    minDamage: number
    maxDamage: number
    // 割合は丸めない（% への変換は表示側の責務）
    minDamageRatio: number
    maxDamageRatio: number
    minRemainingHp: number
    maxRemainingHp: number
}

/**
 * ダメージ乱数配列からダメージ、最大 HP に対する割合、攻撃後の残り HP の範囲を求める。
 */
export const calculateDamageSummary = (
    rolls: readonly number[],
    maxHp: number,
): DamageSummary => {
    validateRolls(rolls)
    if (!Number.isInteger(maxHp) || maxHp < MINIMUM_HP || maxHp > MAXIMUM_HP)
        throw new Error(`Invalid maxHp: ${maxHp}`)
    const minDamage = Math.min(...rolls)
    const maxDamage = Math.max(...rolls)
    return {
        minDamage,
        maxDamage,
        minDamageRatio: minDamage / maxHp,
        maxDamageRatio: maxDamage / maxHp,
        minRemainingHp: Math.max(maxHp - maxDamage, 0),
        maxRemainingHp: Math.max(maxHp - minDamage, 0),
    }
}

export interface KnockOut {
    /** 確定数。最小乱数だけを引いても倒しきれる発数 */
    guaranteedHits: number
    /** 乱数 n 発の n。最大乱数を引き続ければ倒せる最小の発数 */
    possibleHits: number
    /** possibleHits 発で倒せる確率。0 は上限まで倒せないことを指す */
    possibleHitsProbability: number
}

/** 1 回目の攻撃ぶんの発数。 */
const FIRST_HIT_COUNT = 1

/** 1 回の使用の発数の上限。技の最大発数（ネズミざんの 10 発）に合わせ、撃破判定の計算量を抑える */
const MAXIMUM_HITS_PER_USE = 10

/** みがわりが無いことを表す残り HP。 */
const NO_SUBSTITUTE_HP = 0

/** 撃破判定に使えるみがわりの残り HP の最小値。 */
const MINIMUM_SUBSTITUTE_HP = 1

/** こらえるで本体に残る HP。 */
const ENDURED_REMAINING_HP = 1

/** 分布の要素数、ダメージ、組み合わせ数、合計を検証する。 */
const validateDistribution = ({ outcomes, total }: DamageDistribution) => {
    if (outcomes.length < MINIMUM_OUTCOME_COUNT)
        throw new Error(`Invalid outcomes length: ${outcomes.length}`)
    let sum = 0n
    for (const { damage, count } of outcomes) {
        if (!Number.isInteger(damage) || damage < MINIMUM_ROLL_DAMAGE)
            throw new Error(`Invalid damage: ${damage}`)
        if (count < MINIMUM_COMBINATION_COUNT)
            throw new Error(`Invalid count: ${count}`)
        sum += count
    }
    if (sum !== total) throw new Error(`Invalid total: ${total}`)
}

/** 乱数配列と分布のどちらの入力も、検証済みの分布に揃える。 */
const resolveDistribution = (
    damage: readonly number[] | DamageDistribution,
): DamageDistribution => {
    if ("outcomes" in damage) {
        validateDistribution(damage)
        return damage
    }
    return toDamageDistribution([damage])
}

/** みがわりの残り HP が撃破判定で扱える整数の範囲内か検証する。 */
export const validateSubstituteHp = (substituteHp: number) => {
    if (
        !Number.isInteger(substituteHp) ||
        substituteHp < MINIMUM_SUBSTITUTE_HP ||
        substituteHp > MAXIMUM_HP
    )
        throw new Error(`Invalid substituteHp: ${substituteHp}`)
}

/** 撃破判定で進める 1 発。 */
interface KnockOutHit {
    readonly hit: DamageDistribution
    /** 本体が最初に受ける発なら、hit の代わりに使う分布。 */
    readonly firstBodyHit: DamageDistribution
}

/** 撃破判定の入力を、1 回の使用の発ごとに揃えて検証したもの。 */
interface ResolvedKnockOutDamage {
    readonly hits: readonly KnockOutHit[]
    /** みがわりが無ければ NO_SUBSTITUTE_HP */
    readonly substituteHp: number
    readonly endured: boolean
}

/** 発ごとの入力を検証し、発と本体への最初の発の分布を組にする。 */
const resolveKnockOutHits = ({
    hits,
    firstBodyHits = hits,
    substituteHp,
}: KnockOutDamage): KnockOutHit[] => {
    if (
        hits.length < MINIMUM_HIT_ROLLS_COUNT ||
        hits.length > MAXIMUM_HITS_PER_USE
    )
        throw new Error(`Invalid hits length: ${hits.length}`)
    if (firstBodyHits.length !== hits.length)
        throw new Error(`Invalid firstBodyHits length: ${firstBodyHits.length}`)
    // map は配列の穴を飛ばして検証をすり抜けるので、穴も undefined として検証に通す
    return Array.from(hits, (hit, index) => {
        const firstBodyHit = firstBodyHits[index] ?? hit
        validateDistribution(hit)
        validateDistribution(firstBodyHit)
        if (substituteHp !== undefined && firstBodyHit.total !== hit.total)
            throw new Error(
                `Invalid firstBodyHits total: ${firstBodyHit.total}`,
            )
        return { hit, firstBodyHit }
    })
}

/**
 * 乱数配列・分布・1 回目だけ違う繰り返し・発ごとのどの入力も、検証済みの発ごとの形に揃える。
 * 使用ごとの分布は、1 回の使用を 1 発として進める
 */
const resolveKnockOutDamage = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
): ResolvedKnockOutDamage => {
    if ("hits" in damage) {
        if (damage.substituteHp !== undefined)
            validateSubstituteHp(damage.substituteHp)
        return {
            hits: resolveKnockOutHits(damage),
            substituteHp: damage.substituteHp ?? NO_SUBSTITUTE_HP,
            endured: damage.endured === true,
        }
    }
    if ("first" in damage) {
        validateDistribution(damage.first)
        validateDistribution(damage.rest)
        return {
            hits: [{ hit: damage.rest, firstBodyHit: damage.first }],
            substituteHp: NO_SUBSTITUTE_HP,
            endured: false,
        }
    }
    const distribution = resolveDistribution(damage)
    return {
        hits: [{ hit: distribution, firstBodyHit: distribution }],
        substituteHp: NO_SUBSTITUTE_HP,
        endured: false,
    }
}

/** 場合の数の比を割合にする。 */
const probabilityOf = (favorable: bigint, total: bigint): number => {
    const divisor = Number(total)
    if (Number.isFinite(divisor)) return Number(favorable) / divisor
    // 分母が double の範囲を超えると Number() が Infinity になり、そのまま割ると NaN になる。
    // 分子と分母から同じビット数だけ落として、比を保ったまま範囲に収める
    const excessBits = BigInt(
        total.toString(BINARY_RADIX).length - MAXIMUM_CONVERTIBLE_BITS,
    )
    return Number(favorable >> excessBits) / Number(total >> excessBits)
}

/**
 * 撃破判定の途中の、状態ごとの組み合わせ数。
 * みがわりが残っている間は本体が減らないので、状態はみがわりの残り HP と本体の合計ダメージの積ではなく和で足りる。
 * 合計ダメージが HP に届いた状態を吸収状態にすることで、本体の状態数を HP + 1 に抑える
 */
interface KnockOutCounts {
    /** みがわりの残り HP ごとの組み合わせ数。0 番は使わない */
    readonly substitute: readonly bigint[]
    /** 本体がまだ 1 発も受けていない組み合わせ数。 */
    readonly fresh: bigint
    /** 本体が受けた合計ダメージごとの組み合わせ数。HP 番が倒れた状態 */
    readonly body: readonly bigint[]
    /** すべての組み合わせ数。 */
    readonly total: bigint
}

/** 1 発も受けていない状態。みがわりがあれば本体より先にみがわりが受ける */
const initialCounts = (
    { substituteHp }: ResolvedKnockOutDamage,
    hp: number,
): KnockOutCounts => {
    const substitute = Array.from({ length: substituteHp + 1 }, () => 0n)
    if (substituteHp !== NO_SUBSTITUTE_HP) substitute[substituteHp] = 1n
    return {
        substitute,
        fresh: substituteHp === NO_SUBSTITUTE_HP ? 1n : 0n,
        body: Array.from({ length: hp + 1 }, () => 0n),
        total: 1n,
    }
}

/** 1 発ぶん状態を進める。bodyLimit は本体が受けた合計ダメージの上限 */
const advanceHit = (
    counts: KnockOutCounts,
    { hit, firstBodyHit }: KnockOutHit,
    hp: number,
    bodyLimit: number,
): KnockOutCounts => {
    const substitute = counts.substitute.map(() => 0n)
    let fresh = 0n
    for (
        let remaining = MINIMUM_SUBSTITUTE_HP;
        remaining < counts.substitute.length;
        remaining++
    ) {
        const count = counts.substitute[remaining] ?? 0n
        if (count === 0n) continue
        for (const outcome of hit.outcomes) {
            // 壊れた発の余りは本体に及ばない
            if (outcome.damage >= remaining) {
                fresh += count * outcome.count
                continue
            }
            const nextRemaining = remaining - outcome.damage
            substitute[nextRemaining] =
                (substitute[nextRemaining] ?? 0n) + count * outcome.count
        }
    }
    const body = Array.from({ length: hp + 1 }, () => 0n)
    if (counts.fresh !== 0n) {
        for (const outcome of firstBodyHit.outcomes) {
            const nextSum = Math.min(outcome.damage, bodyLimit)
            body[nextSum] = (body[nextSum] ?? 0n) + counts.fresh * outcome.count
        }
    }
    for (let sum = 0; sum <= hp; sum++) {
        const count = counts.body[sum] ?? 0n
        if (count === 0n) continue
        for (const outcome of hit.outcomes) {
            const nextSum = Math.min(sum + outcome.damage, bodyLimit)
            body[nextSum] = (body[nextSum] ?? 0n) + count * outcome.count
        }
    }
    return {
        substitute,
        fresh,
        body,
        // みがわりが無ければ、fresh に組み合わせが残るのは 1 回目の使用の 1 発目だけで、そのときはすべてが fresh にある。
        // RepeatedDamage の first は rest と合計が違ってよいので使った分布の合計を掛ける。みがわりがあれば合計が同じことを検証してある
        total:
            counts.total *
            (counts.fresh === 0n ? hit.total : firstBodyHit.total),
    }
}

/** 1 回の使用ぶん、発を順に進める。 */
const advanceUse = (
    counts: KnockOutCounts,
    damage: ResolvedKnockOutDamage,
    hp: number,
    isFirstUse: boolean,
): KnockOutCounts => {
    const bodyLimit =
        damage.endured && isFirstUse ? hp - ENDURED_REMAINING_HP : hp
    return damage.hits.reduce(
        (current, hit) => advanceHit(current, hit, hp, bodyLimit),
        counts,
    )
}

/** 指定した回数まで使用を重ねた状態を数える。 */
const countKnockOuts = (
    damage: ResolvedKnockOutDamage,
    hp: number,
    hits: number,
): KnockOutCounts => {
    let counts = initialCounts(damage, hp)
    for (let used = FIRST_HIT_COUNT; used <= hits; used++)
        counts = advanceUse(counts, damage, hp, used === FIRST_HIT_COUNT)
    return counts
}

/**
 * 指定した回数の使用までに HP を削り切る確率を求める。
 * 場合の数は bigint で数え、最後の割り算でのみ number に変換する。
 */
const knockOutProbabilityOf = (
    damage: ResolvedKnockOutDamage,
    hp: number,
    hits: number,
): number => {
    const { body, total } = countKnockOuts(damage, hp, hits)
    return probabilityOf(body[hp] ?? 0n, total)
}

/**
 * 使用を 1 回ずつ重ね、倒せる組み合わせが初めて出た回数を乱数 n 発、すべての組み合わせで倒せた回数を確定数にする。
 * どちらも上限の回数までに届かなければ上限にする
 */
const knockOutHitsOf = (
    damage: ResolvedKnockOutDamage,
    hp: number,
): Pick<KnockOut, "guaranteedHits" | "possibleHits"> => {
    let counts = initialCounts(damage, hp)
    let possibleHits = MAXIMUM_HIT_COUNT
    for (let hits = FIRST_HIT_COUNT; hits <= MAXIMUM_HIT_COUNT; hits++) {
        counts = advanceUse(counts, damage, hp, hits === FIRST_HIT_COUNT)
        const knockedOut = counts.body[hp] ?? 0n
        if (knockedOut !== 0n) possibleHits = Math.min(possibleHits, hits)
        if (knockedOut === counts.total)
            return { guaranteedHits: hits, possibleHits }
    }
    return { guaranteedHits: MAXIMUM_HIT_COUNT, possibleHits }
}

/**
 * ダメージ乱数配列と現在 HP から、確定数、乱数 n 発、その撃破確率を求める。
 */
export const calculateKnockOut = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
): KnockOut => {
    const resolved = resolveKnockOutDamage(damage)
    validateHp(hp)
    const { guaranteedHits, possibleHits } = knockOutHitsOf(resolved, hp)
    return {
        guaranteedHits,
        possibleHits,
        possibleHitsProbability: knockOutProbabilityOf(
            resolved,
            hp,
            possibleHits,
        ),
    }
}

/** 指定した回数の使用以内に倒せる確率。hits は使用の回数で、KnockOutDamage の hits（1 回の使用の中の発）とは別 */
export const calculateKnockOutProbability = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
    hits: number,
): number => {
    const resolved = resolveKnockOutDamage(damage)
    validateHp(hp)
    if (
        !Number.isInteger(hits) ||
        hits < MINIMUM_HIT_COUNT ||
        hits > MAXIMUM_HIT_COUNT
    )
        throw new Error(`Invalid hits: ${hits}`)
    return knockOutProbabilityOf(resolved, hp, hits)
}

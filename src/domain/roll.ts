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

/**
 * 1 回目と 2 回目以降のダメージを繰り返して HP を削り切るために必要な発数を求める。
 * ダメージが 0 の場合は hp / 0 が Infinity となり、最大発数で頭打ちになる。
 */
const requiredHitCount = (first: number, rest: number, hp: number): number =>
    first >= hp
        ? FIRST_HIT_COUNT
        : Math.min(
              FIRST_HIT_COUNT + Math.ceil((hp - first) / rest),
              MAXIMUM_HIT_COUNT,
          )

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

/** 乱数配列・分布・1 回目だけ違う繰り返しのどの入力も、検証済みの繰り返しに揃える。 */
const resolveRepeatedDamage = (
    damage: readonly number[] | DamageDistribution | RepeatedDamage,
): RepeatedDamage => {
    if ("first" in damage) {
        validateDistribution(damage.first)
        validateDistribution(damage.rest)
        return damage
    }
    const distribution = resolveDistribution(damage)
    return { first: distribution, rest: distribution }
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
 * 分布に従って、指定発数以内に HP を削り切る確率を求める。
 *
 * 合計ダメージが HP に届いた状態を吸収状態にすることで、状態数を HP + 1 に抑える。
 * 場合の数は bigint で数え、最後の割り算でのみ number に変換する。
 */
const knockOutProbabilityOf = (
    { first, rest }: RepeatedDamage,
    hp: number,
    hits: number,
): number => {
    let combinations = Array.from({ length: hp + 1 }, () => 0n)
    combinations[0] = 1n
    for (let hit = 0; hit < hits; hit++) {
        const distribution = hit === 0 ? first : rest
        const next = Array.from({ length: hp + 1 }, () => 0n)
        for (let sum = 0; sum <= hp; sum++) {
            const count = combinations[sum] ?? 0n
            if (count === 0n) continue
            for (const outcome of distribution.outcomes) {
                const nextSum = Math.min(sum + outcome.damage, hp)
                next[nextSum] = (next[nextSum] ?? 0n) + count * outcome.count
            }
        }
        combinations = next
    }
    return probabilityOf(
        combinations[hp] ?? 0n,
        first.total * rest.total ** BigInt(hits - FIRST_HIT_COUNT),
    )
}

/**
 * ダメージ乱数配列と現在 HP から、確定数、乱数 n 発、その撃破確率を求める。
 */
export const calculateKnockOut = (
    damage: readonly number[] | DamageDistribution | RepeatedDamage,
    hp: number,
): KnockOut => {
    const repeated = resolveRepeatedDamage(damage)
    validateHp(hp)
    const firstDamages = repeated.first.outcomes.map(
        (outcome) => outcome.damage,
    )
    const restDamages = repeated.rest.outcomes.map((outcome) => outcome.damage)
    const possibleHits = requiredHitCount(
        Math.max(...firstDamages),
        Math.max(...restDamages),
        hp,
    )
    return {
        guaranteedHits: requiredHitCount(
            Math.min(...firstDamages),
            Math.min(...restDamages),
            hp,
        ),
        possibleHits,
        possibleHitsProbability: knockOutProbabilityOf(
            repeated,
            hp,
            possibleHits,
        ),
    }
}

/** 指定した発数以内に倒せる確率 */
export const calculateKnockOutProbability = (
    damage: readonly number[] | DamageDistribution | RepeatedDamage,
    hp: number,
    hits: number,
): number => {
    const repeated = resolveRepeatedDamage(damage)
    validateHp(hp)
    if (
        !Number.isInteger(hits) ||
        hits < MINIMUM_HIT_COUNT ||
        hits > MAXIMUM_HIT_COUNT
    )
        throw new Error(`Invalid hits: ${hits}`)
    return knockOutProbabilityOf(repeated, hp, hits)
}

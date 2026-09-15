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

/**
 * 指定ダメージを繰り返して HP を削り切るために必要な発数を求める。
 * ダメージが 0 の場合は hp / 0 が Infinity となり、最大発数で頭打ちになる。
 */
const requiredHitCount = (damage: number, hp: number): number =>
    Math.min(Math.ceil(hp / damage), MAXIMUM_HIT_COUNT)

/**
 * 各乱数が等確率で発生するとして、指定発数以内に HP を削り切る確率を求める。
 *
 * 合計ダメージが HP に届いた状態を吸収状態にすることで、状態数を HP + 1 に抑える。
 * 場合の数は bigint で数え、最後の割り算でのみ number に変換する。
 */
const knockOutProbabilityOf = (
    rolls: readonly number[],
    hp: number,
    hits: number,
): number => {
    let combinations = Array.from({ length: hp + 1 }, () => 0n)
    combinations[0] = 1n
    for (let hit = 0; hit < hits; hit++) {
        const next = Array.from({ length: hp + 1 }, () => 0n)
        for (let sum = 0; sum <= hp; sum++) {
            const count = combinations[sum] ?? 0n
            if (count === 0n) continue
            for (const roll of rolls) {
                const nextSum = Math.min(sum + roll, hp)
                next[nextSum] = (next[nextSum] ?? 0n) + count
            }
        }
        combinations = next
    }
    return (
        Number(combinations[hp] ?? 0n) /
        Number(BigInt(rolls.length) ** BigInt(hits))
    )
}

/**
 * ダメージ乱数配列と現在 HP から、確定数、乱数 n 発、その撃破確率を求める。
 */
export const calculateKnockOut = (
    rolls: readonly number[],
    hp: number,
): KnockOut => {
    validateRolls(rolls)
    validateHp(hp)
    const possibleHits = requiredHitCount(Math.max(...rolls), hp)
    return {
        guaranteedHits: requiredHitCount(Math.min(...rolls), hp),
        possibleHits,
        possibleHitsProbability: knockOutProbabilityOf(rolls, hp, possibleHits),
    }
}

/** 指定した発数以内に倒せる確率 */
export const calculateKnockOutProbability = (
    rolls: readonly number[],
    hp: number,
    hits: number,
): number => {
    validateRolls(rolls)
    validateHp(hp)
    if (
        !Number.isInteger(hits) ||
        hits < MINIMUM_HIT_COUNT ||
        hits > MAXIMUM_HIT_COUNT
    )
        throw new Error(`Invalid hits: ${hits}`)
    return knockOutProbabilityOf(rolls, hp, hits)
}

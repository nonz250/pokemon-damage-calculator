const MINIMUM_ROLL_COUNT = 1
// 256 ** 100（発数の上限）までなら場合の数の Number 変換が Infinity にならない
const MAXIMUM_ROLL_COUNT = 256
const MINIMUM_ROLL_DAMAGE = 0
const MINIMUM_HP = 1
const MAXIMUM_HP = 999
const MINIMUM_HIT_COUNT = 1
const MAXIMUM_HIT_COUNT = 100

const validateRolls = (rolls: readonly number[]) => {
    if (rolls.length < MINIMUM_ROLL_COUNT || rolls.length > MAXIMUM_ROLL_COUNT)
        throw new Error(`Invalid rolls length: ${rolls.length}`)
    for (const roll of rolls) {
        if (!Number.isInteger(roll) || roll < MINIMUM_ROLL_DAMAGE)
            throw new Error(`Invalid roll: ${roll}`)
    }
}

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

// ダメージ 0 は hp / 0 = Infinity になり上限で頭打ちになる。hp は 1 以上なので
// 0 / 0 の NaN は起きない
const requiredHitCount = (damage: number, hp: number): number =>
    Math.min(Math.ceil(hp / damage), MAXIMUM_HIT_COUNT)

// 合計が hp に届いた時点で残りの乱数に依らず倒せているため、hp を吸収状態にして
// 状態数を hp + 1 に抑える。全列挙 16^n と違い発数に対して線形で済む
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
    // 場合の数は 16^100 = 2^400 まで増えて double の整数精度を超える。bigint で
    // 数えて最後に 1 回だけ割ることで、確定の発数がちょうど 1 になる
    return (
        Number(combinations[hp] ?? 0n) /
        Number(BigInt(rolls.length) ** BigInt(hits))
    )
}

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

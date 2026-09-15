const MINIMUM_ROLL_COUNT = 1
const MINIMUM_MAX_HP = 1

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
    if (rolls.length < MINIMUM_ROLL_COUNT)
        throw new Error(`Invalid rolls length: ${rolls.length}`)
    if (!Number.isInteger(maxHp) || maxHp < MINIMUM_MAX_HP)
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

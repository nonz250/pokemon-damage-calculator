export const POKEMON_CHAMPIONS_LEVEL = 50

const LEVEL_MULTIPLIER = 2
const LEVEL_DIVISOR = 5
const LEVEL_FACTOR_ADDEND = 2
export const LEVEL_FACTOR = Math.floor(
    (POKEMON_CHAMPIONS_LEVEL * LEVEL_MULTIPLIER) / LEVEL_DIVISOR +
        LEVEL_FACTOR_ADDEND,
)
export const BASE_DAMAGE_DIVISOR = 50

export type BattleFormat = "singles" | "doubles"

/** 五捨五超入する。小数部が 0.5 を超えるときのみ切り上げ、0.5 ちょうど以下は切り捨てる。 */
export const roundHalfDown = (x: number) => {
    const floor = Math.floor(x)
    return x - floor > 0.5 ? floor + 1 : floor
}

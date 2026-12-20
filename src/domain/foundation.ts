export const POKEMON_CHAMPIONS_LEVEL = 50

/** ダメージ式で威力・攻撃・防御の積に掛ける、レベルから決まる係数。 */
export const LEVEL_FACTOR = Math.floor((POKEMON_CHAMPIONS_LEVEL * 2) / 5 + 2)

/** ダメージ式で、威力・攻撃・防御から出した値を割る数。 */
export const BASE_DAMAGE_DIVISOR = 50

export type BattleFormat = "singles" | "doubles"

/** 五捨五超入する。小数部が 0.5 を超えるときのみ切り上げ、0.5 ちょうど以下は切り捨てる。 */
export const roundHalfDown = (x: number) => {
    const floor = Math.floor(x)
    return x - floor > 0.5 ? floor + 1 : floor
}

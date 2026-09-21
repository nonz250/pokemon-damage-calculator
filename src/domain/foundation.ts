export const POKEMON_CHAMPIONS_LEVEL = 50

export type BattleFormat = "singles" | "doubles"

/** 五捨五超入する。小数部が 0.5 を超えるときのみ切り上げ、0.5 ちょうど以下は切り捨てる。 */
export const roundHalfDown = (x: number) => {
    const floor = Math.floor(x)
    return x - floor > 0.5 ? floor + 1 : floor
}

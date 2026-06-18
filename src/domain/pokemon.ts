type H = number

/**
 * 最大HP: 種族値+能力ポイント+75
 * @param baseStat
 * @param sp
 */
export const calculateRealHP = (baseStat: H, sp: H) => {
    return baseStat + sp + 75
}

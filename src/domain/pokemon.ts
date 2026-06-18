type H = number

/**
 * 最大HP: 種族値+能力ポイント+75
 * @see https://wiki.pokemonwiki.com/wiki/%E3%82%B9%E3%83%86%E3%83%BC%E3%82%BF%E3%82%B9#Pok%C3%A9mon_Champions
 * @param baseStat
 * @param sp
 */
export const calculateRealHP = (baseStat: H, sp: H) => {
    return baseStat + sp + 75
}

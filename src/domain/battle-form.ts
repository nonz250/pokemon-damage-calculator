import type { PokemonId } from "@/domain/pokemon"

const battleStartFormIds: ReadonlyMap<PokemonId, PokemonId> = new Map<
    PokemonId,
    PokemonId
>([
    ["Blade-Aegislash", "Aegislash-Shield-Forme"],
    // 手持ちに戻ったあとはマイティフォルムで場に出るが、ふくろだたきの威力はナイーブフォルムの種族値で決まる
    ["Hero-Form-Palafin", "Palafin-Zero-Form"],
    ["Morpeko-Hangry-Mode", "Morpeko"],
    ["Sunny-Castform", "Castform"],
    ["Rainy-Castform", "Castform"],
    ["Snowy-Castform", "Castform"],
])

export const getBattleStartFormId = (pokemonId: PokemonId): PokemonId =>
    battleStartFormIds.get(pokemonId) ?? pokemonId

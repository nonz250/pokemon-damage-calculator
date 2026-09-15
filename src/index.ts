export { type AbilityId, getAbility, isAbilityId } from "@/domain/ability"
export type { BattlePokemon, Ranks } from "@/domain/combat-context"
export {
    type CalculateDamageInput,
    calculateDamage,
    type DefenderTransientState,
} from "@/domain/damage"
export {
    type BattleFormat,
    POKEMON_CHAMPIONS_LEVEL,
} from "@/domain/foundation"
export { getItem, type ItemId } from "@/domain/item"
export { getMega, type Mega, megaPokemon } from "@/domain/mega"
export { getMoves, type Move, type MoveId } from "@/domain/move"
export {
    getNatureModifiers,
    isNatureId,
    type NatureId,
} from "@/domain/nature"
export {
    type Build,
    createBuild,
    isPokemonId,
    type PokemonId,
    type PokemonReal,
    pokemon,
    type StatPoints,
    type StatsValues,
    validateStatPoints,
} from "@/domain/pokemon"
export {
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutProbability,
    type DamageSummary,
    type KnockOut,
} from "@/domain/roll"
export type { ScreenState } from "@/domain/screen"
export {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"
export { getTerrain, type TerrainId } from "@/domain/terrain"
export { getType, type TypeId } from "@/domain/type"
export { getWeather, type WeatherId } from "@/domain/weather"

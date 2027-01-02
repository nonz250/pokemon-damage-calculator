export { type AbilityId, getAbility, isAbilityId } from "@/domain/ability"
export { getAttackForm } from "@/domain/attack-form"
export {
    CATALOG_KINDS,
    type CatalogEntry,
    type CatalogKind,
    getCatalog,
} from "@/domain/catalog"
export type { BattlePokemon, Ranks } from "@/domain/combat-context"
export {
    type CombinedAttack,
    type CombinedAttackInput,
    type CombinedAttackPremise,
    type CombinedAttackResult,
    calculateCombinedAttack,
    type DamageRange,
} from "@/domain/combined-attack"
export type { CriticalChance, CriticalHit } from "@/domain/critical"
export {
    type CalculateDamageInput,
    calculateConfusionSelfDamage,
    calculateCriticalHit,
    calculateDamage,
    calculateDamageDistribution,
    calculateDamageFactors,
    calculateKnockOutDamage,
    calculateResidualDamage,
    calculateTypeEffectiveness,
    type DamageFactors,
    type DamageFormulaFactors,
    type DamageHitFactors,
    type DefenderTransientState,
} from "@/domain/damage"
export { type DamagePremise, getDamagePremise } from "@/domain/damage-premise"
export { DATA_VERSION, type DataVersion } from "@/domain/data-version"
export { calculateDefensiveTypeMultiplier } from "@/domain/defensive-type-multiplier"
export {
    type BattleFormat,
    POKEMON_CHAMPIONS_LEVEL,
} from "@/domain/foundation"
export { GENDERS, type Gender } from "@/domain/gender"
export { getItem, type ItemId, isItemId } from "@/domain/item"
export { getLearnset } from "@/domain/learnset"
export { getMega, type Mega, megaPokemon } from "@/domain/mega"
export {
    assumesRepeatedFirstUseDamage,
    getMoves,
    hasChanceToDoublePower,
    isMoveId,
    type Move,
    type MoveId,
} from "@/domain/move"
export {
    getNatureModifiers,
    isNatureId,
    type NatureId,
} from "@/domain/nature"
export {
    type AttackForm,
    type Build,
    type BuildInput,
    createBuild,
    getPokemonAbilities,
    isPokemonId,
    MAXIMUM_STAT_POINT,
    MAXIMUM_TOTAL_STAT_POINTS,
    type PokemonId,
    type PokemonReal,
    pokemon,
    STAT_KEYS,
    type StatPoints,
    type StatsValues,
    validateStatPoints,
} from "@/domain/pokemon"
export type {
    ResidualDamage,
    ResidualDamageInput,
    ResidualEffectId,
    ResidualHpChange,
} from "@/domain/residual"
export {
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutProbability,
    type DamageDistribution,
    type DamageOutcome,
    type DamageSummary,
    type FirstUseDamage,
    type HpChangeSchedule,
    type KnockOut,
    type KnockOutDamage,
    type KnockOutItem,
    type RepeatedDamage,
    type SingleUseDamage,
    type UseHits,
} from "@/domain/roll"
export type { ScreenState } from "@/domain/screen"
export {
    calculateKnockOutStatPoints,
    calculateSurvivalStatPoints,
    type KnockOutStatPoints,
    type SurvivalStatPoints,
} from "@/domain/stat-point-search"
export {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"
export { getTerrain, isTerrainId, type TerrainId } from "@/domain/terrain"
export { calculateTurnOrder, type TurnOrder } from "@/domain/turn-order"
export {
    getType,
    isTypeId,
    type MoveTypeId,
    TYPELESS,
    type TypeId,
} from "@/domain/type"
export { getWeather, isWeatherId, type WeatherId } from "@/domain/weather"

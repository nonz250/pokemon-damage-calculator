import weathersJson from "@/data/weathers.json"
import type { StatKey } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

const WEATHER_WEAKEN = 0.5
const WEATHER_STRENGTHEN = 1.5

export type WeatherId = keyof typeof weathersJson

export const isWeatherId = (value: string): value is WeatherId =>
    Object.hasOwn(weathersJson, value)

type Weather = {
    name: { ja: string; en: string }
    /** 天候に対応するタイプ。ウェザーボールがこのタイプになる。 */
    typeId: TypeId
    moveDamage: Partial<Record<TypeId, number>>
    statBoost: Partial<Record<TypeId, Partial<Record<StatKey, number>>>>
}

type Weathers = Record<string, Weather>

export const getWeather = (weatherId: WeatherId) => {
    const weathers = weathersJson as unknown as Weathers
    // Object.prototype 由来のキー("constructor" など)を天候として拾わないため
    return isWeatherId(weatherId) ? weathers[weatherId] : undefined
}

export const getWeatherTypeId = (weatherId: WeatherId): TypeId | undefined =>
    getWeather(weatherId)?.typeId

export const getWeatherWeaken = (weatherId: WeatherId, moveTypeId: TypeId) => {
    const weather = getWeather(weatherId)
    if (weather === undefined) return 1.0
    const modifier = weather.moveDamage[moveTypeId] ?? 1.0
    return modifier === WEATHER_WEAKEN ? WEATHER_WEAKEN : 1.0
}

export const getWeatherStrengthen = (
    weatherId: WeatherId,
    moveTypeId: TypeId,
) => {
    const weather = getWeather(weatherId)
    if (weather === undefined) return 1.0
    const modifier = weather.moveDamage[moveTypeId] ?? 1.0
    return modifier === WEATHER_STRENGTHEN ? WEATHER_STRENGTHEN : 1.0
}

export const getWeatherDefenseBoost = (
    weatherId: WeatherId,
    defenderTypeIds: readonly TypeId[],
    moveCategory: string,
    defense: number,
) => {
    const weather = getWeather(weatherId)
    if (weather === undefined) return defense
    const key: StatKey = moveCategory === "physical" ? "b" : "d"
    return defenderTypeIds.reduce((def, typeId) => {
        const statBoost = weather.statBoost[typeId]
        if (statBoost === undefined) return def
        const boost = statBoost[key]
        if (boost === undefined) return def
        return Math.floor(def * boost)
    }, defense)
}

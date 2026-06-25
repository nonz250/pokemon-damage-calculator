import weathersJson from "@/data/weathers.json"
import type { StatKey } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

const WEATHER_WEAKEN = 0.5
const WEATHER_STRENGTHEN = 1.5

export type WeatherId = string

type Weather = {
    moveDamage: Record<TypeId, number>
    statBoost: Record<TypeId, Partial<Record<StatKey, number>>>
}

type Weathers = Record<string, Weather>

export const getWeather = (weatherId: WeatherId) => {
    const weathers: Weathers = weathersJson
    const weather = weathers[weatherId]
    if (weather === undefined) return null
    return weather
}

export const getWeatherWeaken = (weatherId: WeatherId, moveTypeId: TypeId) => {
    const weather = getWeather(weatherId)
    if (weather === null) return 1.0
    const modifier = weather.moveDamage[moveTypeId] ?? 1.0
    return modifier === WEATHER_WEAKEN ? WEATHER_WEAKEN : 1.0
}

export const getWeatherStrengthen = (
    weatherId: WeatherId,
    moveTypeId: TypeId,
) => {
    const weather = getWeather(weatherId)
    if (weather === null) return 1.0
    const modifier = weather.moveDamage[moveTypeId] ?? 1.0
    return modifier === WEATHER_STRENGTHEN ? WEATHER_STRENGTHEN : 1.0
}

export const getWeatherDefenseBoost = (
    weatherId: WeatherId,
    defenderTypeId: TypeId,
    moveCategory: string,
    defense: number,
) => {
    const weather = getWeather(weatherId)
    if (weather === null) return defense
    const statBoost = weather.statBoost[defenderTypeId]
    if (statBoost === undefined) return defense
    const key: StatKey = moveCategory === "physical" ? "b" : "d"
    const boost = statBoost[key]
    if (boost === undefined) return defense
    return Math.floor(defense * boost)
}

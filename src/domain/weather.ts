import weathersJson from "@/data/weathers.json"
import type { Stat } from "@/domain/pokemon"
import type { TypeId } from "@/domain/type"

export type WeatherId = string

type Weather = {
    moveDamage: Record<TypeId, number>
    statBoost: Record<TypeId, Record<Stat, number>>
}

type Weathers = Record<string, Weather>

export const getWeather = (weatherId: WeatherId) => {
    const weathers: Weathers = weathersJson
    const weather = weathers[weatherId]
    if (weather === undefined) return null
    return weather
}

export const getWeatherMoveDamage = (
    weatherId: WeatherId,
    moveTypeId: TypeId,
) => {
    const weather = getWeather(weatherId)
    if (weather === null) return 1.0
    return weather.moveDamage[moveTypeId] ?? 1.0
}

export const getWeatherStatBoost = (
    weatherId: WeatherId,
    pokemonTypeId: TypeId,
) => {
    const weather = getWeather(weatherId)
    if (weather === null) return null
    return weather.statBoost[pokemonTypeId] ?? null
}

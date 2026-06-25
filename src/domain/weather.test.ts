import { describe, expect, it } from "vitest"
import {
    getWeather,
    getWeatherMoveDamage,
    getWeatherStatBoost,
} from "@/domain/weather"

describe("getWeather", () => {
    it("晴れの天候データが取得できること", () => {
        expect(getWeather("Sunny")).toStrictEqual({
            moveDamage: { Fire: 1.5, Water: 0.5 },
            statBoost: {},
        })
    })

    it("存在しない天候はnullを返すこと", () => {
        expect(getWeather("Unknown")).toBe(null)
    })
})

describe("getWeatherMoveDamage", () => {
    it("晴れでほのお技は1.5倍", () => {
        expect(getWeatherMoveDamage("Sunny", "Fire")).toBe(1.5)
    })

    it("晴れでみず技は0.5倍", () => {
        expect(getWeatherMoveDamage("Sunny", "Water")).toBe(0.5)
    })

    it("晴れで影響のないタイプは1.0倍", () => {
        expect(getWeatherMoveDamage("Sunny", "Normal")).toBe(1.0)
    })

    it("雨でみず技は1.5倍", () => {
        expect(getWeatherMoveDamage("Rain", "Water")).toBe(1.5)
    })

    it("雨でほのお技は0.5倍", () => {
        expect(getWeatherMoveDamage("Rain", "Fire")).toBe(0.5)
    })

    it("砂嵐では技ダメージ補正なし", () => {
        expect(getWeatherMoveDamage("Sandstorm", "Fire")).toBe(1.0)
    })
})

describe("getWeatherStatBoost", () => {
    it("砂嵐でいわタイプのとくぼうが1.5倍", () => {
        expect(getWeatherStatBoost("Sandstorm", "Rock")).toStrictEqual({
            d: 1.5,
        })
    })

    it("雪でこおりタイプのぼうぎょが1.5倍", () => {
        expect(getWeatherStatBoost("Snow", "Ice")).toStrictEqual({ b: 1.5 })
    })

    it("砂嵐で影響のないタイプはnullを返すこと", () => {
        expect(getWeatherStatBoost("Sandstorm", "Fire")).toBe(null)
    })

    it("晴れではステータス補正なし", () => {
        expect(getWeatherStatBoost("Sunny", "Fire")).toBe(null)
    })
})

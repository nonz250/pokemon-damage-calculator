import { describe, expect, it } from "vitest"
import { uncheckedId } from "@/domain/test-helper"
import {
    getWeather,
    getWeatherDefenseBoost,
    getWeatherStrengthen,
    getWeatherTypeId,
    getWeatherWeaken,
} from "@/domain/weather"

describe("getWeather", () => {
    it("晴れの天候データが取得できること", () => {
        expect(getWeather("Sunny")).toStrictEqual({
            name: { ja: "にほんばれ", en: "Sunny" },
            typeId: "Fire",
            moveDamage: { Fire: 1.5, Water: 0.5 },
            statBoost: {},
        })
    })

    it("存在しない天候はundefinedを返すこと", () => {
        expect(getWeather(uncheckedId("Unknown"))).toBe(undefined)
    })
})

describe("getWeatherTypeId", () => {
    it("晴れはほのおタイプ", () => {
        expect(getWeatherTypeId("Sunny")).toBe("Fire")
    })

    it("雨はみずタイプ", () => {
        expect(getWeatherTypeId("Rain")).toBe("Water")
    })

    it("砂嵐はいわタイプ", () => {
        expect(getWeatherTypeId("Sandstorm")).toBe("Rock")
    })

    it("雪はこおりタイプ", () => {
        expect(getWeatherTypeId("Snow")).toBe("Ice")
    })

    it("存在しない天候はundefinedを返すこと", () => {
        expect(getWeatherTypeId(uncheckedId("Unknown"))).toBe(undefined)
    })
})

describe("getWeatherTypeId", () => {
    it("晴れはほのおタイプ", () => {
        expect(getWeatherTypeId("Sunny")).toBe("Fire")
    })

    it("雨はみずタイプ", () => {
        expect(getWeatherTypeId("Rain")).toBe("Water")
    })

    it("砂嵐はいわタイプ", () => {
        expect(getWeatherTypeId("Sandstorm")).toBe("Rock")
    })

    it("雪はこおりタイプ", () => {
        expect(getWeatherTypeId("Snow")).toBe("Ice")
    })

    it("存在しない天候はundefinedを返すこと", () => {
        expect(getWeatherTypeId("Unknown")).toBe(undefined)
    })
})

describe("getWeatherWeaken", () => {
    it("晴れでみず技は0.5倍", () => {
        expect(getWeatherWeaken("Sunny", "Water")).toBe(0.5)
    })

    it("雨でほのお技は0.5倍", () => {
        expect(getWeatherWeaken("Rain", "Fire")).toBe(0.5)
    })

    it("晴れでほのお技は弱化しない", () => {
        expect(getWeatherWeaken("Sunny", "Fire")).toBe(1.0)
    })

    it("晴れで影響のないタイプは1.0倍", () => {
        expect(getWeatherWeaken("Sunny", "Normal")).toBe(1.0)
    })

    it("砂嵐では弱化なし", () => {
        expect(getWeatherWeaken("Sandstorm", "Fire")).toBe(1.0)
    })
})

describe("getWeatherStrengthen", () => {
    it("晴れでほのお技は1.5倍", () => {
        expect(getWeatherStrengthen("Sunny", "Fire")).toBe(1.5)
    })

    it("雨でみず技は1.5倍", () => {
        expect(getWeatherStrengthen("Rain", "Water")).toBe(1.5)
    })

    it("晴れでみず技は強化しない", () => {
        expect(getWeatherStrengthen("Sunny", "Water")).toBe(1.0)
    })

    it("晴れで影響のないタイプは1.0倍", () => {
        expect(getWeatherStrengthen("Sunny", "Normal")).toBe(1.0)
    })

    it("砂嵐では強化なし", () => {
        expect(getWeatherStrengthen("Sandstorm", "Fire")).toBe(1.0)
    })
})

describe("getWeatherDefenseBoost", () => {
    it("砂嵐でいわタイプのとくぼうが1.5倍", () => {
        expect(
            getWeatherDefenseBoost("Sandstorm", ["Rock"], "special", 100),
        ).toBe(150)
    })

    it("雪でこおりタイプのぼうぎょが1.5倍", () => {
        expect(getWeatherDefenseBoost("Snow", ["Ice"], "physical", 100)).toBe(
            150,
        )
    })

    it("砂嵐でいわタイプでも物理技には補正なし", () => {
        expect(
            getWeatherDefenseBoost("Sandstorm", ["Rock"], "physical", 100),
        ).toBe(100)
    })

    it("砂嵐で影響のないタイプは補正なし", () => {
        expect(
            getWeatherDefenseBoost("Sandstorm", ["Fire"], "special", 100),
        ).toBe(100)
    })

    it("晴れではステータス補正なし", () => {
        expect(getWeatherDefenseBoost("Sunny", ["Fire"], "physical", 100)).toBe(
            100,
        )
    })

    it("複合タイプで該当するタイプがあれば補正される", () => {
        expect(
            getWeatherDefenseBoost(
                "Sandstorm",
                ["Rock", "Ground"],
                "special",
                100,
            ),
        ).toBe(150)
    })
})

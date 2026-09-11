import { describe, expect, it } from "vitest"
import itemsJson from "@/data/items.json"
import pokemonsJson from "@/data/pokemons.json"
import regulationsJson from "@/data/regulations.json"
import {
    getCurrentRegulationId,
    getRegulation,
    REGULATION_IDS,
    type Regulations,
} from "@/domain/regulation"

describe("getRegulation", () => {
    it("登録されているレギュレーションが取得できること", () => {
        expect(getRegulation("M-C")).toStrictEqual({
            name: { ja: "レギュレーションMC", en: "Regulation MC" },
            period: {
                start: "2026-09-09T11:00:00+09:00",
                end: "2026-12-02T10:59:00+09:00",
            },
            previousId: "M-B",
            added: {
                pokemons: ["Farfetchd", "Sirfetchd"],
                items: ["Leek", "Air-Balloon"],
            },
            selection: {
                singles: { partySize: 6, pickCount: 3 },
                doubles: { partySize: 6, pickCount: 4 },
            },
        })
    })

    it("存在しないレギュレーションはundefinedを返すこと", () => {
        expect(getRegulation("Unknown")).toBe(undefined)
    })

    it("プロトタイプ由来のキーはundefinedを返すこと", () => {
        expect(getRegulation("__proto__")).toBe(undefined)
    })
})

describe("getCurrentRegulationId", () => {
    it("期間内の日時はそのレギュレーションを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-10-01T12:00:00+09:00")),
        ).toBe("M-C")
    })

    it("開始日時ちょうどはそのレギュレーションを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-09-09T11:00:00+09:00")),
        ).toBe("M-C")
    })

    it("終了日時ちょうどはそのレギュレーションを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-12-02T10:59:00+09:00")),
        ).toBe("M-C")
    })

    it("終了日時の1分後はundefinedを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-12-02T11:00:00+09:00")),
        ).toBe(undefined)
    })

    it("前のレギュレーションの期間内の日時は前のレギュレーションを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-07-01T12:00:00+09:00")),
        ).toBe("M-B")
    })

    it("前のレギュレーションの終了日時の1分後はundefinedを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-09-05T11:00:00+09:00")),
        ).toBe(undefined)
    })

    it("レギュレーションが切り替わる間の日時はundefinedを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2026-09-07T12:00:00+09:00")),
        ).toBe(undefined)
    })

    it("どの期間にも入らない日時はundefinedを返すこと", () => {
        expect(
            getCurrentRegulationId(new Date("2020-01-01T00:00:00+09:00")),
        ).toBe(undefined)
    })
})

describe("regulations.json のデータ整合性", () => {
    const regulations: Regulations = regulationsJson
    const pokemonIds = Object.keys(pokemonsJson)
    const itemIds = Object.keys(itemsJson)

    it("追加されるポケモンのIDがpokemons.jsonに存在すること", () => {
        const invalid = Object.values(regulations).flatMap((regulation) =>
            regulation.added.pokemons.filter((id) => !pokemonIds.includes(id)),
        )
        expect(invalid).toStrictEqual([])
    })

    it("追加されるもちもののIDがitems.jsonに存在すること", () => {
        const invalid = Object.values(regulations).flatMap((regulation) =>
            regulation.added.items.filter((id) => !itemIds.includes(id)),
        )
        expect(invalid).toStrictEqual([])
    })

    it("前のレギュレーションのIDがregulations.jsonに存在すること", () => {
        const invalid = Object.values(regulations)
            .map((regulation) => regulation.previousId)
            .filter((id) => id !== undefined && !REGULATION_IDS.includes(id))
        expect(invalid).toStrictEqual([])
    })

    it("期間の開始と終了が日時として解釈できること", () => {
        const invalid = Object.entries(regulations)
            .filter(([, regulation]) =>
                [regulation.period.start, regulation.period.end].some((value) =>
                    Number.isNaN(Date.parse(value)),
                ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("開始日時が終了日時より前であること", () => {
        const invalid = Object.entries(regulations)
            .filter(
                ([, regulation]) =>
                    Date.parse(regulation.period.start) >=
                    Date.parse(regulation.period.end),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("前のレギュレーションの終了日時より後に始まること", () => {
        const invalid = Object.entries(regulations)
            .filter(([, regulation]) => {
                const previousId = regulation.previousId
                if (previousId === undefined) return false
                const previous = getRegulation(previousId)
                if (previous === undefined) return false
                return (
                    Date.parse(regulation.period.start) <=
                    Date.parse(previous.period.end)
                )
            })
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })
})

import { describe, expect, it } from "vitest"
import itemsJson from "@/data/items.json"
import pokemonsJson from "@/data/pokemons.json"
import regulationsJson from "@/data/regulations.json"
import {
    getCurrentRegulationId,
    getRegulation,
    isItemUsable,
    isPokemonUsable,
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

describe("isPokemonUsable", () => {
    it("そのレギュレーションで追加されたポケモンは使えること", () => {
        expect(isPokemonUsable("M-C", "Sirfetchd")).toBe(true)
    })

    it("前のレギュレーションで追加されたポケモンも使えること", () => {
        expect(isPokemonUsable("M-C", "Metagross")).toBe(true)
    })

    it("後のレギュレーションで追加されたポケモンは使えないこと", () => {
        expect(isPokemonUsable("M-B", "Sirfetchd")).toBe(false)
    })

    it("前のレギュレーションを持たないレギュレーションでも自身の追加分が使えること", () => {
        expect(isPokemonUsable("M-B", "Metagross")).toBe(true)
    })

    it("登録されていないポケモンは使えないこと", () => {
        expect(isPokemonUsable("M-C", "Unknown")).toBe(false)
    })

    it("未知のレギュレーションIDは使えないと返すこと", () => {
        expect(isPokemonUsable("Unknown", "Sirfetchd")).toBe(false)
    })

    it("プロトタイプ由来のレギュレーションIDは使えないと返すこと", () => {
        expect(isPokemonUsable("constructor", "Sirfetchd")).toBe(false)
    })
})

describe("isItemUsable", () => {
    it("そのレギュレーションで追加されたもちものは使えること", () => {
        expect(isItemUsable("M-C", "Leek")).toBe(true)
    })

    it("前のレギュレーションで追加されたもちものも使えること", () => {
        expect(isItemUsable("M-C", "Expert-Belt")).toBe(true)
    })

    it("後のレギュレーションで追加されたもちものは使えないこと", () => {
        expect(isItemUsable("M-B", "Air-Balloon")).toBe(false)
    })

    it("登録されていないもちものは使えないこと", () => {
        expect(isItemUsable("M-C", "Unknown")).toBe(false)
    })

    it("未知のレギュレーションIDは使えないと返すこと", () => {
        expect(isItemUsable("Unknown", "Leek")).toBe(false)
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

    it("すべてのレギュレーションで鎖をたどりきれること", () => {
        // 循環や前のレギュレーションの欠落があると判定自体が例外になる
        for (const id of REGULATION_IDS) {
            expect(isPokemonUsable(id, "Unknown")).toBe(false)
        }
    })
})

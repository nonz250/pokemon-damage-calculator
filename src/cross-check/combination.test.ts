import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { getMega } from "@/domain/mega"
import { getMoves, type MoveId } from "@/domain/move"
import {
    getPokemonAbilities,
    MAXIMUM_TOTAL_STAT_POINTS,
} from "@/domain/pokemon"
import {
    type CommonEntries,
    crossCheckMovesOf,
    generateCombinations,
} from "./combination"
import { createRandom } from "./random"

const SEED = 20261213
const COMBINATION_COUNT = 200

const common: CommonEntries = {
    pokemonIds: ["Garchomp", "Dragonite", "Mega-Charizard-Y", "Dragapult"],
    moveIds: new Set<MoveId>([
        "Earthquake",
        "Outrage",
        "Scale-Shot",
        "Endure",
        "Flamethrower",
        "Dragon-Darts",
    ]),
    abilityIds: new Set<AbilityId>([
        "Rough-Skin",
        "Multiscale",
        "Inner-Focus",
        "Drought",
        "Blaze",
        "Infiltrator",
    ]),
    itemIds: ["Life-Orb", "Charizardite-Y", "Choice-Scarf"],
    natureIds: ["Adamant", "Modest"],
}

const generate = (entries: CommonEntries = common) =>
    generateCombinations(entries, createRandom(SEED), COMBINATION_COUNT)

describe("crossCheckMovesOf", () => {
    it("共通の技のうち、変化技と回数が決まらない連続技を除いて返すこと", () => {
        // スケイルショットは 2〜5 回、こらえるは変化技
        expect([...crossCheckMovesOf("Garchomp", common)].sort()).toStrictEqual(
            ["Earthquake", "Flamethrower", "Outrage"],
        )
    })

    it("回数が決まった連続技は残すこと", () => {
        expect(crossCheckMovesOf("Dragapult", common)).toContain("Dragon-Darts")
    })

    it("回数に幅があっても、省略時の回数を持つ連続技は残すこと", () => {
        expect(
            crossCheckMovesOf("Weavile", {
                ...common,
                moveIds: new Set<MoveId>(["Triple-Axel"]),
            }),
        ).toStrictEqual(["Triple-Axel"])
    })

    it("共通の技が無ければ空にすること", () => {
        expect(
            crossCheckMovesOf("Garchomp", { ...common, moveIds: new Set() }),
        ).toStrictEqual([])
    })
})

describe("generateCombinations", () => {
    it("同じ seed からは同じ組み合わせを返すこと", () => {
        expect(generate()).toStrictEqual(generate())
    })

    it("指定した件数を返すこと", () => {
        expect(generate()).toHaveLength(COMBINATION_COUNT)
    })

    it("0 件なら空にすること", () => {
        expect(
            generateCombinations(common, createRandom(SEED), 0),
        ).toStrictEqual([])
    })

    it.each([-1, 1.5])("件数が %d なら例外にすること", (count) => {
        expect(() =>
            generateCombinations(common, createRandom(SEED), count),
        ).toThrow(`Invalid count: ${count}`)
    })

    it("攻撃できる姿が無ければ例外にすること", () => {
        expect(() => generate({ ...common, moveIds: new Set() })).toThrow(
            "Invalid common entries: no attacker",
        )
    })

    it("技は攻撃側が使える突き合わせの技から選ぶこと", () => {
        for (const { attacker, moveId } of generate()) {
            const formId =
                attacker.itemId === "Charizardite-Y"
                    ? "Mega-Charizard-Y"
                    : attacker.pokemonId
            expect(crossCheckMovesOf(formId, common)).toContain(moveId)
            expect(getMoves(moveId)?.category).not.toBe("status")
        }
    })

    it("メガシンカ後の姿はメガシンカ前の種にメガストーンを持たせて作ること", () => {
        const builds = generate().flatMap(({ attacker, defender }) => [
            attacker,
            defender,
        ])
        const charizards = builds.filter(
            ({ pokemonId }) => pokemonId === "Charizard",
        )
        expect(charizards.length).toBeGreaterThan(0)
        for (const build of charizards)
            expect(build.itemId).toBe("Charizardite-Y")
    })

    it("メガシンカ後の姿でないポケモンにはメガストーンを持たせないこと", () => {
        for (const { attacker, defender } of generate())
            for (const build of [attacker, defender])
                if (build.pokemonId !== "Charizard" && build.itemId)
                    expect(getMega(build.itemId)).toBeUndefined()
    })

    it("持ち物なしと持ち物ありの両方を選ぶこと", () => {
        const builds = generate().flatMap(({ attacker, defender }) => [
            attacker,
            defender,
        ])
        expect(builds.some(({ itemId }) => itemId === undefined)).toBe(true)
        expect(builds.some(({ itemId }) => itemId === "Life-Orb")).toBe(true)
    })

    it("特性はそのポケモンが持てる共通の特性から選ぶこと", () => {
        for (const { attacker, defender } of generate())
            for (const build of [attacker, defender]) {
                expect(getPokemonAbilities(build.pokemonId)).toContain(
                    build.abilityId,
                )
                expect(common.abilityIds.has(build.abilityId)).toBe(true)
            }
    })

    it("共通の特性を持たないポケモンは選ばないこと", () => {
        const withoutRoughSkin = new Set(common.abilityIds)
        withoutRoughSkin.delete("Rough-Skin")
        const combinations = generate({
            ...common,
            abilityIds: withoutRoughSkin,
        })
        for (const { attacker, defender } of combinations) {
            expect(attacker.pokemonId).not.toBe("Garchomp")
            expect(defender.pokemonId).not.toBe("Garchomp")
        }
    })

    it("メガストーンが共通でなければメガシンカ後の姿を選ばないこと", () => {
        const combinations = generate({
            ...common,
            itemIds: ["Life-Orb"],
        })
        for (const { attacker, defender } of combinations) {
            expect(attacker.pokemonId).not.toBe("Charizard")
            expect(defender.pokemonId).not.toBe("Charizard")
        }
    })

    it("能力ポイントは合計 66 以下にすること", () => {
        for (const { attacker, defender } of generate())
            for (const { sp } of [attacker, defender])
                expect(
                    sp.h + sp.a + sp.b + sp.c + sp.d + sp.s,
                ).toBeLessThanOrEqual(MAXIMUM_TOTAL_STAT_POINTS)
    })
})

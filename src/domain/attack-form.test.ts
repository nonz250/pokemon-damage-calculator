import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import { getAttackForm } from "@/domain/attack-form"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const modestAegislash = (
    pokemonId: PokemonId,
    abilityId: AbilityId = "Stance-Change",
) =>
    pokemon({
        pokemonId,
        sp: { h: 32, a: 0, b: 2, c: 32, d: 0, s: 0 },
        natureId: "Modest",
        abilityId,
    }) as PokemonReal

describe("getAttackForm", () => {
    const shield = modestAegislash("Aegislash-Shield-Forme")

    it.each([
        "Shadow-Ball",
        "Shadow-Claw",
    ] as const)("シールドフォルムが攻撃技の %s を使うと、同じ性格と能力ポイントのブレードフォルムを返すこと", (moveId) => {
        expect(getAttackForm(shield, moveId)).toStrictEqual({
            pokemonId: "Blade-Aegislash",
            realStats: { h: 167, a: 144, b: 72, c: 211, d: 70, s: 80 },
        })
    })

    it("変化技のキングシールドではundefinedを返すこと", () => {
        expect(getAttackForm(shield, "Kings-Shield")).toBeUndefined()
    })

    it("バトルスイッチでない特性ではundefinedを返すこと", () => {
        expect(
            getAttackForm(
                modestAegislash("Aegislash-Shield-Forme", "Levitate"),
                "Shadow-Ball",
            ),
        ).toBeUndefined()
    })

    it("はじめからブレードフォルムならundefinedを返すこと", () => {
        expect(
            getAttackForm(modestAegislash("Blade-Aegislash"), "Shadow-Ball"),
        ).toBeUndefined()
    })

    it("ギルガルドでないポケモンがバトルスイッチを持ってもundefinedを返すこと", () => {
        expect(
            getAttackForm(modestAegislash("Gengar"), "Shadow-Ball"),
        ).toBeUndefined()
    })

    it("未登録の技ではundefinedを返すこと", () => {
        expect(getAttackForm(shield, uncheckedId("Unknown"))).toBeUndefined()
    })
})

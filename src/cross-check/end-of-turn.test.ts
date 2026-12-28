import { describe, expect, it } from "vitest"
import { getMoves, type MoveId } from "@/domain/move"
import { type EndOfTurnEntities, hasEndOfTurnEffect } from "./end-of-turn"

const entitiesOf = (
    moveId: MoveId,
    overrides: Partial<Omit<EndOfTurnEntities, "moveId" | "move">> = {},
): EndOfTurnEntities => {
    const move = getMoves(moveId)
    if (move === undefined) throw new Error(`Invalid moveId: ${moveId}`)
    return {
        attackerAbilityId: "Intimidate",
        defenderAbilityId: "Intimidate",
        moveId,
        move,
        ...overrides,
    }
}

describe("hasEndOfTurnEffect", () => {
    it("持ち物も技もターン終わりの効果を起こさなければ false にすること", () => {
        expect(hasEndOfTurnEffect(entitiesOf("Earthquake"))).toBe(false)
    })

    describe("たべのこし", () => {
        it("防御側がたべのこしを持てば true にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Earthquake", { defenderItemId: "Leftovers" }),
                ),
            ).toBe(true)
        })

        it("はたきおとすで落とされるなら false にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Knock-Off", { defenderItemId: "Leftovers" }),
                ),
            ).toBe(false)
        })

        it("はたきおとすでも防御側がねんちゃくなら true にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Knock-Off", {
                        defenderItemId: "Leftovers",
                        defenderAbilityId: "Sticky-Hold",
                    }),
                ),
            ).toBe(true)
        })

        it("サイコノイズで回復を封じられるなら false にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Psychic-Noise", {
                        defenderItemId: "Leftovers",
                    }),
                ),
            ).toBe(false)
        })

        it.each([
            ["攻撃側のちからずく", { attackerAbilityId: "Sheer-Force" }],
            ["防御側のりんぷん", { defenderAbilityId: "Shield-Dust" }],
            ["防御側のアロマベール", { defenderAbilityId: "Aroma-Veil" }],
        ])("サイコノイズでも%sで封じられないなら true にすること", (_, abilities) => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Psychic-Noise", {
                        defenderItemId: "Leftovers",
                        ...abilities,
                    }),
                ),
            ).toBe(true)
        })
    })

    describe("バインド技", () => {
        it.each<MoveId>([
            "Bind",
            "Fire-Spin",
            "Infestation",
            "Magma-Storm",
            "Sand-Tomb",
            "Thunder-Cage",
            "Whirlpool",
            "Wrap",
        ])("%s は true にすること", (moveId) => {
            expect(hasEndOfTurnEffect(entitiesOf(moveId))).toBe(true)
        })

        it("防御側がマジックガードなら false にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Fire-Spin", {
                        defenderAbilityId: "Magic-Guard",
                    }),
                ),
            ).toBe(false)
        })
    })

    describe("たねまき", () => {
        it("防御側がたねまきで技が 2 回当たるなら true にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Dual-Wingbeat", {
                        defenderAbilityId: "Seed-Sower",
                    }),
                ),
            ).toBe(true)
        })

        it("攻撃側がおやこあいなら 1 回当たる技でも true にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Earthquake", {
                        attackerAbilityId: "Parental-Bond",
                        defenderAbilityId: "Seed-Sower",
                    }),
                ),
            ).toBe(true)
        })

        it("1 回だけ当たる技なら false にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Earthquake", {
                        defenderAbilityId: "Seed-Sower",
                    }),
                ),
            ).toBe(false)
        })

        it.each<[string, MoveId, boolean]>([
            ["3 回", "Triple-Axel", true],
            ["1 回", "Population-Bomb", false],
        ])("回数を省くと%sになる技（%s）は %s にすること", (_, moveId, expected) => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf(moveId, { defenderAbilityId: "Seed-Sower" }),
                ),
            ).toBe(expected)
        })

        it("防御側がふうせんで浮いていれば false にすること", () => {
            expect(
                hasEndOfTurnEffect(
                    entitiesOf("Dual-Wingbeat", {
                        defenderAbilityId: "Seed-Sower",
                        defenderItemId: "Air-Balloon",
                    }),
                ),
            ).toBe(false)
        })
    })

    it("しおづけは ai-rotom が状態を立てないので false にすること", () => {
        expect(hasEndOfTurnEffect(entitiesOf("Salt-Cure"))).toBe(false)
    })
})

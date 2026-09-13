import { describe, expect, it } from "vitest"
import {
    rankMultiplier,
    resolveCombatContext,
    resolveCurrentHp,
    resolveSpeed,
    sumRaisedRanks,
} from "@/domain/combat-context"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const espathra = (): PokemonReal =>
    pokemon({
        pokemonId: "Espathra",
        sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
        natureId: "Timid",
        abilityId: "Speed-Boost",
    }) as PokemonReal

const move = getMoves("Electro-Ball") as Move

describe("combat context resolution", () => {
    it("現在 HP、素早さ、上昇ランクを一度に解決する", () => {
        const ctx = resolveCombatContext({
            move,
            attacker: {
                ...espathra(),
                currentHp: 50,
                status: "paralysis",
                ranks: { a: 2, c: -1, s: 1 },
            },
            defender: espathra(),
        })

        expect(ctx.attacker).toMatchObject({
            currentHp: 50,
            speed: 108,
            raisedRankTotal: 3,
        })
        expect(ctx.defender.currentHp).toBe(espathra().realStats.h)
    })

    it.each([
        ["範囲を下回る", { a: -7 }],
        ["範囲を上回る", { b: 7 }],
        ["整数でない", { c: 0.5 }],
        ["有限数でない", { s: Number.NaN }],
    ])("%s能力ランクを拒否する", (_case, ranks) => {
        expect(() =>
            resolveCombatContext({
                move,
                attacker: { ...espathra(), ranks },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerRanks")
    })

    it("未知の状態異常と不正な現在 HP を拒否する", () => {
        expect(() =>
            resolveCombatContext({
                move,
                attacker: { ...espathra(), status: uncheckedId("unknown") },
                defender: espathra(),
            }),
        ).toThrow("Invalid attackerStatus: unknown")
        expect(() =>
            resolveCombatContext({
                move,
                attacker: { ...espathra(), currentHp: 0 },
                defender: espathra(),
            }),
        ).toThrow("Invalid currentHp: 0")
    })

    it("入力から独立した、ネストした値まで凍結されたスナップショットを返す", () => {
        const inputMove = structuredClone(move)
        const attacker = espathra()
        const ranks = { s: 1 }
        const ctx = resolveCombatContext({
            move: inputMove,
            attacker: { ...attacker, ranks },
            defender: espathra(),
        })

        ranks.s = 6
        attacker.realStats.a = 1
        attacker.types[0] = "Fire"
        inputMove.power = 1

        expect(ctx.attacker.ranks?.s).toBe(1)
        expect(ctx.attacker.realStats.a).not.toBe(1)
        expect(ctx.attacker.types[0]).not.toBe("Fire")
        expect(ctx.move.power).not.toBe(1)
        expect(Object.isFrozen(ctx)).toBe(true)
        expect(Object.isFrozen(ctx.attacker.realStats)).toBe(true)
        expect(Object.isFrozen(ctx.move)).toBe(true)
    })

    it("循環参照を含む追加データも安全に凍結する", () => {
        const input = {
            move,
            attacker: espathra(),
            defender: espathra(),
        }
        const cyclic = input as typeof input & { self?: typeof input }
        cyclic.self = cyclic

        const ctx = resolveCombatContext(cyclic)
        expect(Object.isFrozen(ctx)).toBe(true)
        expect(
            Object.isFrozen((ctx as typeof ctx & { self: object }).self),
        ).toBe(true)
    })
})

describe("combat context primitives", () => {
    it("正負の能力ランクから補正値を解決する", () => {
        expect(rankMultiplier(-6)).toBe(0.25)
        expect(rankMultiplier(-2)).toBe(0.5)
        expect(rankMultiplier(-1)).toBeCloseTo(2 / 3)
        expect(rankMultiplier(0)).toBe(1)
        expect(rankMultiplier(1)).toBe(1.5)
        expect(rankMultiplier(2)).toBe(2)
        expect(rankMultiplier(6)).toBe(4)
    })

    it("現在 HP を検証して解決する", () => {
        expect(resolveCurrentHp(202)).toBe(202)
        expect(resolveCurrentHp(202, 202)).toBe(202)
        expect(resolveCurrentHp(202, 1)).toBe(1)
        expect(() => resolveCurrentHp(202, 0)).toThrow("Invalid currentHp: 0")
        expect(() => resolveCurrentHp(202, 203)).toThrow(
            "Invalid currentHp: 203",
        )
        expect(() => resolveCurrentHp(202, 1.5)).toThrow(
            "Invalid currentHp: 1.5",
        )
        expect(() => resolveCurrentHp(202, Number.NaN)).toThrow(
            "Invalid currentHp: NaN",
        )
    })

    it("ランクと状態異常を反映して素早さを解決する", () => {
        expect(resolveSpeed(156)).toBe(156)
        expect(resolveSpeed(156, 1)).toBe(234)
        expect(resolveSpeed(156, -6)).toBe(39)
        expect(resolveSpeed(156, 0, "paralysis")).toBe(78)
        expect(resolveSpeed(156, -6, "paralysis")).toBe(19)
        expect(resolveSpeed(87, 1, "paralysis")).toBe(65)
        expect(resolveSpeed(156, 0, "burn")).toBe(156)
    })

    it("上昇している能力ランクだけを合計する", () => {
        expect(sumRaisedRanks()).toBe(0)
        expect(sumRaisedRanks({})).toBe(0)
        expect(sumRaisedRanks({ a: 1, b: 1, c: 1, d: 1, s: 1 })).toBe(5)
        expect(sumRaisedRanks({ a: 2, b: -1, s: 1 })).toBe(3)
    })
})

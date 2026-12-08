import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import type { BattlePokemon } from "@/domain/combat-context"
import { resolveCombatContext } from "@/domain/combat-context"
import {
    criticalRate,
    getCriticalChance,
    getCriticalRate,
    resolveCriticalHit,
} from "@/domain/critical"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"

const build = (
    pokemonId: PokemonId,
    abilityId: AbilityId,
    itemId?: ItemId,
): PokemonReal =>
    pokemon({
        pokemonId,
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Serious",
        abilityId,
        ...(itemId !== undefined && { itemId }),
    }) as PokemonReal

const rateOf = (
    moveId: MoveId,
    attacker: BattlePokemon,
    defender: BattlePokemon,
    criticalStage?: number,
) =>
    getCriticalRate(
        resolveCombatContext({
            moveId,
            attacker,
            defender,
        }),
        criticalStage,
    )

const chanceOf = (
    moveId: MoveId,
    attacker: BattlePokemon,
    defender: BattlePokemon,
    criticalStage?: number,
) =>
    getCriticalChance(
        resolveCombatContext({
            moveId,
            attacker,
            defender,
        }),
        criticalStage,
    )

const espathra = build("Espathra", "Speed-Boost")

describe("criticalRate", () => {
    it("急所ランク0は1/24であること", () => {
        expect(criticalRate(0)).toBe(1 / 24)
    })

    it("急所ランク1は1/8であること", () => {
        expect(criticalRate(1)).toBe(1 / 8)
    })

    it("急所ランク2は1/2であること", () => {
        expect(criticalRate(2)).toBe(1 / 2)
    })

    it("急所ランク3は必ず急所になること", () => {
        expect(criticalRate(3)).toBe(1)
    })

    it("急所ランク4も必ず急所になること", () => {
        expect(criticalRate(4)).toBe(1)
    })

    it("負の急所ランクは0として扱われること", () => {
        expect(criticalRate(-1)).toBe(1 / 24)
    })
})

describe("getCriticalRate", () => {
    it("加算要素が無いときは1/24であること", () => {
        expect(rateOf("Lumina-Crash", espathra, espathra)).toBe(1 / 24)
    })

    it("サイコカッターは急所ランクを1上げること", () => {
        expect(rateOf("Psycho-Cut", espathra, espathra)).toBe(1 / 8)
    })

    it("きょううんは急所ランクを1上げること", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Super-Luck"), espathra),
        ).toBe(1 / 8)
    })

    it("ピントレンズは急所ランクを1上げること", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Espathra", "Speed-Boost", "Scope-Lens"),
                espathra,
            ),
        ).toBe(1 / 8)
    })

    it("ぶきようはピントレンズの急所ランク上昇を消すこと", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Espathra", "Klutz", "Scope-Lens"),
                espathra,
            ),
        ).toBe(1 / 24)
    })

    it("技ととくせいの急所ランクは加算されること", () => {
        expect(
            rateOf("Psycho-Cut", build("Espathra", "Super-Luck"), espathra),
        ).toBe(1 / 2)
    })

    it("技ととくせいともちもので確定急所になること", () => {
        expect(
            rateOf(
                "Psycho-Cut",
                build("Espathra", "Super-Luck", "Scope-Lens"),
                espathra,
            ),
        ).toBe(1)
    })

    it("入力の急所ランクが加算されること", () => {
        expect(rateOf("Lumina-Crash", espathra, espathra, 2)).toBe(1 / 2)
    })

    it("やまあらしは加算要素が無くても確定急所であること", () => {
        expect(rateOf("Storm-Throw", espathra, espathra)).toBe(1)
    })

    it("ながねぎはネギガナイトが持つと急所ランクを2上げること", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Sirfetchd", "Speed-Boost", "Leek"),
                espathra,
            ),
        ).toBe(1 / 2)
    })

    it("ながねぎはカモネギが持つと急所ランクを2上げること", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Farfetchd", "Speed-Boost", "Leek"),
                espathra,
            ),
        ).toBe(1 / 2)
    })

    it("ながねぎは持ち主以外では急所ランクを上げないこと", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Espathra", "Speed-Boost", "Leek"),
                espathra,
            ),
        ).toBe(1 / 24)
    })

    it("シェルアーマーには急所が当たらないこと", () => {
        expect(
            rateOf("Lumina-Crash", espathra, build("Espathra", "Shell-Armor")),
        ).toBe(0)
    })

    it("カブトアーマーには急所が当たらないこと", () => {
        expect(
            rateOf("Lumina-Crash", espathra, build("Espathra", "Battle-Armor")),
        ).toBe(0)
    })

    it("シェルアーマーには確定急所技も当たらないこと", () => {
        expect(
            rateOf("Storm-Throw", espathra, build("Espathra", "Shell-Armor")),
        ).toBe(0)
    })

    it("ひとでなしはどく状態の相手に必ず急所になること", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...espathra,
                status: "poison",
            }),
        ).toBe(1)
    })

    it("ひとでなしはもうどく状態の相手にも必ず急所になること", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...espathra,
                status: "badly-poisoned",
            }),
        ).toBe(1)
    })

    it("ひとでなしでも状態異常が無ければ急所ランクが変わらないこと", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), espathra),
        ).toBe(1 / 24)
    })

    it("ひとでなしでもどく以外の状態異常では急所ランクが変わらないこと", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...espathra,
                status: "burn",
            }),
        ).toBe(1 / 24)
    })

    it("ひとでなしでもシェルアーマーの相手には急所が当たらないこと", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...build("Espathra", "Shell-Armor"),
                status: "poison",
            }),
        ).toBe(0)
    })

    it("ひとでなしでもカブトアーマーの相手には急所が当たらないこと", () => {
        expect(
            rateOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...build("Espathra", "Battle-Armor"),
                status: "poison",
            }),
        ).toBe(0)
    })

    it("ひとでなしを持たない攻撃側では確定急所にならないこと", () => {
        expect(
            rateOf("Lumina-Crash", espathra, { ...espathra, status: "poison" }),
        ).toBe(1 / 24)
    })

    it("ひとでなしは入力の急所ランクと関係なく確定急所になること", () => {
        expect(
            rateOf(
                "Lumina-Crash",
                build("Espathra", "Merciless"),
                { ...espathra, status: "poison" },
                2,
            ),
        ).toBe(1)
    })

    it("固定ダメージの技の急所率は0であること", () => {
        expect(rateOf("Seismic-Toss", espathra, espathra)).toBe(0)
    })
})

describe("getCriticalChance", () => {
    it("加算要素が無いときは24通りのうち1通りであること", () => {
        expect(chanceOf("Lumina-Crash", espathra, espathra)).toStrictEqual({
            criticals: 1,
            outOf: 24,
        })
    })

    it("技の急所ランク1は8通りのうち1通りであること", () => {
        expect(chanceOf("Psycho-Cut", espathra, espathra)).toStrictEqual({
            criticals: 1,
            outOf: 8,
        })
    })

    it("入力の急所ランク2は2通りのうち1通りであること", () => {
        expect(chanceOf("Lumina-Crash", espathra, espathra, 2)).toStrictEqual({
            criticals: 1,
            outOf: 2,
        })
    })

    it("必ず急所に当たる技は1通りのうち1通りであること", () => {
        expect(chanceOf("Storm-Throw", espathra, espathra)).toStrictEqual({
            criticals: 1,
            outOf: 1,
        })
    })

    it("シェルアーマーには急所が当たらないこと", () => {
        expect(
            chanceOf(
                "Lumina-Crash",
                espathra,
                build("Espathra", "Shell-Armor"),
            ),
        ).toStrictEqual({ criticals: 0, outOf: 1 })
    })

    it("ひとでなしはどく状態の相手に必ず急所になること", () => {
        expect(
            chanceOf("Lumina-Crash", build("Espathra", "Merciless"), {
                ...espathra,
                status: "poison",
            }),
        ).toStrictEqual({ criticals: 1, outOf: 1 })
    })

    it("かたやぶりの攻撃はシェルアーマーにも急所が当たること", () => {
        expect(
            chanceOf(
                "Lumina-Crash",
                build("Espathra", "Mold-Breaker"),
                build("Espathra", "Shell-Armor"),
            ),
        ).toStrictEqual({ criticals: 1, outOf: 24 })
    })

    it("固定ダメージの技は急所に当たらないこと", () => {
        expect(chanceOf("Seismic-Toss", espathra, espathra)).toStrictEqual({
            criticals: 0,
            outOf: 1,
        })
    })

    it("固定ダメージの技は急所ランク3でも急所に当たらないこと", () => {
        expect(chanceOf("Seismic-Toss", espathra, espathra, 3)).toStrictEqual({
            criticals: 0,
            outOf: 1,
        })
    })

    it("ひとでなしでも固定ダメージの技は急所に当たらないこと", () => {
        expect(
            chanceOf("Seismic-Toss", build("Espathra", "Merciless"), {
                ...espathra,
                status: "poison",
            }),
        ).toStrictEqual({ criticals: 0, outOf: 1 })
    })
})

describe("resolveCriticalHit", () => {
    it("確定急所は指定が無くても急所になること", () => {
        expect(resolveCriticalHit(1, undefined)).toBe(true)
    })

    it("確定急所はfalseの指定があっても急所になること", () => {
        expect(resolveCriticalHit(1, false)).toBe(true)
    })

    it("急所無効は指定があっても非急所になること", () => {
        expect(resolveCriticalHit(0, true)).toBe(false)
    })

    it("確率が中間なら指定に従うこと", () => {
        expect(resolveCriticalHit(1 / 24, true)).toBe(true)
        expect(resolveCriticalHit(1 / 24, false)).toBe(false)
        expect(resolveCriticalHit(1 / 24, undefined)).toBe(false)
    })
})

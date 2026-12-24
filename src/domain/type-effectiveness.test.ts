import { describe, expect, it } from "vitest"
import type { AbilityId } from "@/domain/ability"
import {
    type BattlePokemon,
    type CombatContext,
    resolveCombatContext,
} from "@/domain/combat-context"
import type { ItemId } from "@/domain/item"
import type { MoveId } from "@/domain/move"
import { type PokemonId, type PokemonReal, pokemon } from "@/domain/pokemon"
import { NO_EFFECT } from "@/domain/type"
import { getFinalTypeEffectiveness } from "@/domain/type-effectiveness"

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

const NEUTRAL = 1
const RESISTED = 0.5
const SUPER_EFFECTIVE = 2
const ONE_HP = 1

const attacker = build("Espathra", "Speed-Boost")

const effectivenessOf = (moveId: MoveId, defender: BattlePokemon) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({
            moveId,
            attacker,
            defender,
        }),
    )

const effectivenessUnderGravity = (moveId: MoveId, defender: BattlePokemon) =>
    getFinalTypeEffectiveness(
        resolveCombatContext({ moveId, attacker, defender, gravity: true }),
    )

const effectivenessIn = (ctx: CombatContext) =>
    getFinalTypeEffectiveness(resolveCombatContext(ctx))

describe("getFinalTypeEffectiveness", () => {
    it("ふうせんによる無効を特性・技固有相性と同じ入口で解決すること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(0)
    })

    it("ふうせんはじめん以外の技の相性を変えないこと", () => {
        expect(
            effectivenessOf(
                "Energy-Ball",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(4)
    })

    it("特性による無効を持ち物がなくても解決すること", () => {
        expect(
            effectivenessOf("Earthquake", build("Rhyperior", "Levitate")),
        ).toBe(0)
    })
})

describe("getFinalTypeEffectiveness: じゅうりょく・ねをはる・でんじふゆう", () => {
    it("じゅうりょくならひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Corviknight", "Pressure"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならほのお・ひこうへのじしんもほのおの相性が残ること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Charizard", "Blaze"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならむし・ひこうへのじしんもむしの相性が残ること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Vivillon", "Speed-Boost"),
            ),
        ).toBe(0.5)
    })

    it("じゅうりょくならノーマル・ひこうへのじしんは等倍になること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Farfetchd", "Speed-Boost"),
            ),
        ).toBe(1)
    })

    it("ねをはるならひこう・はがねへのじしんもひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Corviknight", "Pressure"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("じゅうりょくならふゆうにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Rhyperior", "Levitate"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならうなぎのぼりにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Eelektross", "Eelevate"),
            ),
        ).toBe(2)
    })

    it("じゅうりょくならふうせんにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
            ),
        ).toBe(2)
    })

    it("でんじふゆうにはじしんが当たらないこと", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod"),
                magnetRisen: true,
            }),
        ).toBe(0)
    })

    it("じゅうりょくならでんじふゆうにもじしんが当たること", () => {
        expect(
            effectivenessUnderGravity("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod"),
                magnetRisen: true,
            }),
        ).toBe(2)
    })

    it("ねをはるならふうせんにもじしんが当たること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod", "Air-Balloon"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("じゅうりょくでもどしょくはじしんを無効にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Metagross", "Earth-Eater"),
            ),
        ).toBe(0)
    })

    it("じゅうりょくでもでんき技のひこうへの相性は変わらないこと", () => {
        expect(
            effectivenessUnderGravity(
                "Thunderbolt",
                build("Corviknight", "Pressure"),
            ),
        ).toBe(2)
    })
})

describe("getFinalTypeEffectiveness: くろいてっきゅう", () => {
    it("くろいてっきゅうだけで接地したひこう・はがねへのじしんは等倍になること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(1)
    })

    it("くろいてっきゅうだけで接地したむし・ひこうへのじしんも等倍になること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Vivillon", "Speed-Boost", "Iron-Ball"),
            ),
        ).toBe(1)
    })

    it("じゅうりょくならくろいてっきゅうを持つひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessUnderGravity(
                "Earthquake",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("ねをはるならくろいてっきゅうを持つひこう・はがねへのじしんはひこうの相性だけを等倍にすること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Corviknight", "Pressure", "Iron-Ball"),
                ingrained: true,
            }),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つふゆうにはじしんが相性表どおりに当たること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Rhyperior", "Levitate", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つでんじふゆうにはじしんが相性表どおりに当たること", () => {
        expect(
            effectivenessOf("Earthquake", {
                ...build("Rhyperior", "Lightning-Rod", "Iron-Ball"),
                magnetRisen: true,
            }),
        ).toBe(2)
    })

    it("ぶきようならくろいてっきゅうを持つひこうタイプにじしんが当たらないこと", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Klutz", "Iron-Ball"),
            ),
        ).toBe(0)
    })

    it("くろいてっきゅうを持つひこうタイプへのでんき技の相性は変わらないこと", () => {
        expect(
            effectivenessOf(
                "Thunderbolt",
                build("Corviknight", "Pressure", "Iron-Ball"),
            ),
        ).toBe(2)
    })

    it("くろいてっきゅうを持つひこうタイプでもどしょくはじしんを無効にすること", () => {
        expect(
            effectivenessOf(
                "Earthquake",
                build("Corviknight", "Earth-Eater", "Iron-Ball"),
            ),
        ).toBe(0)
    })
})

describe("getFinalTypeEffectiveness: 先制技を防ぐとくせい", () => {
    const armorTail = build("Farigiraf", "Armor-Tail")
    const queenlyMajesty = build("Tsareena", "Queenly-Majesty")
    const moldBreaker = build("Basculegion", "Mold-Breaker")
    const galeWings = build("Talonflame", "Gale-Wings")
    const rillaboom = build("Rillaboom", "Overgrow")

    it("テイルアーマーの相手に先制技は効かないこと", () => {
        expect(effectivenessOf("Aqua-Jet", armorTail)).toBe(NO_EFFECT)
    })

    it("じょおうのいげんの相手に先制技は効かないこと", () => {
        expect(effectivenessOf("Aqua-Jet", queenlyMajesty)).toBe(NO_EFFECT)
    })

    it("先制技を防がないとくせいのリキキリンには先制技が等倍で当たること", () => {
        expect(
            effectivenessOf("Aqua-Jet", build("Farigiraf", "Cud-Chew")),
        ).toBe(NEUTRAL)
    })

    it("テイルアーマーの相手にも優先度0の技は相性表どおりに当たること", () => {
        expect(effectivenessOf("Wave-Crash", armorTail)).toBe(NEUTRAL)
    })

    it("じょおうのいげんの相手にも優先度0の技は相性表どおりに当たること", () => {
        expect(effectivenessOf("Wave-Crash", queenlyMajesty)).toBe(RESISTED)
    })

    it("テイルアーマーの相手にも優先度がマイナスの技は相性表どおりに当たること", () => {
        expect(effectivenessOf("Dragon-Tail", armorTail)).toBe(NEUTRAL)
    })

    it("じょおうのいげんの相手にも優先度がマイナスの技は相性表どおりに当たること", () => {
        expect(effectivenessOf("Dragon-Tail", queenlyMajesty)).toBe(NEUTRAL)
    })

    it("かたやぶりの先制技はテイルアーマーの相手にも当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Aqua-Jet",
                attacker: moldBreaker,
                defender: armorTail,
            }),
        ).toBe(NEUTRAL)
    })

    it("かたやぶりの先制技はじょおうのいげんの相手にも当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Aqua-Jet",
                attacker: moldBreaker,
                defender: queenlyMajesty,
            }),
        ).toBe(RESISTED)
    })

    it("HPが満タンのはやてのつばさのひこう技はテイルアーマーの相手に効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Brave-Bird",
                attacker: galeWings,
                defender: armorTail,
            }),
        ).toBe(NO_EFFECT)
    })

    it("HPが最大より1少ないはやてのつばさのひこう技はテイルアーマーの相手にも当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Brave-Bird",
                attacker: {
                    ...galeWings,
                    currentHp: galeWings.realStats.h - ONE_HP,
                },
                defender: armorTail,
            }),
        ).toBe(NEUTRAL)
    })

    it("はやてのつばさでもひこう以外の技はテイルアーマーの相手に当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Flare-Blitz",
                attacker: galeWings,
                defender: armorTail,
            }),
        ).toBe(NEUTRAL)
    })

    it("グラスフィールドで接地したポケモンのグラススライダーはテイルアーマーの相手に効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Grassy-Glide",
                attacker: rillaboom,
                defender: armorTail,
                terrainId: "Grassy-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })

    it("フィールドが無ければグラススライダーはテイルアーマーの相手にも当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Grassy-Glide",
                attacker: rillaboom,
                defender: armorTail,
            }),
        ).toBe(NEUTRAL)
    })

    it("接地していないポケモンのグラススライダーはグラスフィールドでもテイルアーマーの相手に当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Grassy-Glide",
                attacker: build("Charizard", "Blaze"),
                defender: armorTail,
                terrainId: "Grassy-Terrain",
            }),
        ).toBe(NEUTRAL)
    })
})

describe("getFinalTypeEffectiveness: サイコフィールドの先制技", () => {
    const indeedee = build("Female-Indeedee", "Psychic-Surge")
    const levitate = build("Latias", "Levitate")
    const moldBreaker = build("Basculegion", "Mold-Breaker")

    it("サイコフィールドで接地した相手に先制技は効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: indeedee,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })

    it("フィールドが無ければ先制技は相性表どおりに当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: indeedee,
            }),
        ).toBe(SUPER_EFFECTIVE)
    })

    it("サイコフィールド以外のフィールドは先制技を防がないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: indeedee,
                terrainId: "Grassy-Terrain",
            }),
        ).toBe(SUPER_EFFECTIVE)
    })

    it("サイコフィールドで接地した相手にも優先度0の技は当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Wave-Crash",
                attacker: attacker,
                defender: indeedee,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NEUTRAL)
    })

    it("サイコフィールドで接地した相手にも優先度がマイナスの技は当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Dragon-Tail",
                attacker: attacker,
                defender: indeedee,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NEUTRAL)
    })

    it("サイコフィールドでもひこうタイプの相手には先制技が当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: build("Charizard", "Blaze"),
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NEUTRAL)
    })

    it("サイコフィールドでじゅうりょくならひこうタイプの相手にも先制技は効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: build("Charizard", "Blaze"),
                terrainId: "Psychic-Terrain",
                gravity: true,
            }),
        ).toBe(NO_EFFECT)
    })

    it("サイコフィールドでくろいてっきゅうを持つひこうタイプの相手に先制技は効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: build("Charizard", "Blaze", "Iron-Ball"),
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })

    it("サイコフィールドでもふゆうの相手には先制技が当たること", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: levitate,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(SUPER_EFFECTIVE)
    })

    it("サイコフィールドでじゅうりょくならふゆうの相手にも先制技は効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: levitate,
                terrainId: "Psychic-Terrain",
                gravity: true,
            }),
        ).toBe(NO_EFFECT)
    })

    it("サイコフィールドでくろいてっきゅうを持つふゆうの相手に先制技は効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Sucker-Punch",
                attacker: attacker,
                defender: build("Latias", "Levitate", "Iron-Ball"),
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })

    it("サイコフィールドでかたやぶりの先制技はふゆうの相手に効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Aqua-Jet",
                attacker: moldBreaker,
                defender: levitate,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })

    it("サイコフィールドでかたやぶりの先制技も接地した相手に効かないこと", () => {
        expect(
            effectivenessIn({
                moveId: "Aqua-Jet",
                attacker: moldBreaker,
                defender: indeedee,
                terrainId: "Psychic-Terrain",
            }),
        ).toBe(NO_EFFECT)
    })
})

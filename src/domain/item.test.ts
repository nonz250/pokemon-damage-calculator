import { describe, expect, it } from "vitest"
import { resolveCombatContext } from "@/domain/combat-context"
import {
    getAttackerItemAttackModifier,
    getAttackerItemCriticalStage,
    getAttackerItemDamageModifier,
    getAttackerItemPowerModifier,
    getItem,
    isImmuneByItem,
    isUngroundedByItem,
} from "@/domain/item"
import { getMoves, type Move } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const move = getMoves("Lumina-Crash") as Move
const physicalMove = getMoves("Psycho-Cut") as Move
const waterMove = getMoves("Wave-Crash") as Move
const freezeDry = getMoves("Freeze-Dry") as Move
const flyingPress = getMoves("Flying-Press") as Move
const groundMove = getMoves("Earthquake") as Move

const pikachu = pokemon({
    pokemonId: "Pikachu",
    sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 32 },
    natureId: "Jolly",
    abilityId: "Speed-Boost",
}) as PokemonReal

const main = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal

const targetEspathra = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}) as PokemonReal

const targetHippowdon = pokemon({
    pokemonId: "Hippowdon",
    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
    natureId: "Impish",
    abilityId: "Sand-Stream",
}) as PokemonReal

const targetBasculegion = pokemon({
    pokemonId: "Basculegion",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Swift-Swim",
}) as PokemonReal

const targetTyranitar = pokemon({
    pokemonId: "Tyranitar",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Sand-Stream",
}) as PokemonReal

const targetLevitateRhyperior = pokemon({
    pokemonId: "Rhyperior",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Levitate",
}) as PokemonReal

const targetBalloonRhyperior = pokemon({
    pokemonId: "Rhyperior",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Lightning-Rod",
    itemId: "Air-Balloon",
}) as PokemonReal

const sirfetchd = pokemon({
    pokemonId: "Sirfetchd",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Speed-Boost",
}) as PokemonReal

const farfetchd = pokemon({
    pokemonId: "Farfetchd",
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Serious",
    abilityId: "Speed-Boost",
}) as PokemonReal

describe("getItem", () => {
    it("登録されているもちものが取得できること", () => {
        expect(getItem("Expert-Belt")).toStrictEqual({
            name: { ja: "たつじんのおび", en: "Expert Belt" },
        })
    })

    it("存在しないもちものはundefinedを返すこと", () => {
        expect(getItem(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("ふうせんが取得できること", () => {
        expect(getItem("Air-Balloon")).toStrictEqual({
            name: { ja: "ふうせん", en: "Air Balloon" },
        })
    })
})

describe("getAttackerItemDamageModifier", () => {
    it("たつじんのおびは効果は抜群のとき1.2倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    move: waterMove,
                    attacker: main,
                    defender: targetHippowdon,
                }),
                2,
            ),
        ).toBe(4915 / 4096)
    })

    it("たつじんのおびは効果が抜群でないとき1.0倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
                0.5,
            ),
        ).toBe(1.0)
    })

    it("いのちのたまは常に1.3倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Life-Orb",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
                0.5,
            ),
        ).toBe(5324 / 4096)
    })

    it("itemIdがundefinedのときは1.0倍", () => {
        expect(
            getAttackerItemDamageModifier(
                undefined,
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
                0.5,
            ),
        ).toBe(1.0)
    })

    it("たつじんのおびは技固有の相性で抜群になった場合も1.2倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    move: freezeDry,
                    attacker: main,
                    defender: targetBasculegion,
                }),
                2,
            ),
        ).toBe(4915 / 4096)
    })

    it("たつじんのおびはフライングプレスの複合相性でも1.2倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    move: flyingPress,
                    attacker: main,
                    defender: targetTyranitar,
                }),
                2,
            ),
        ).toBe(4915 / 4096)
    })

    it("たつじんのおびはとくせいで無効化された相手には1.0倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    move: groundMove,
                    attacker: main,
                    defender: targetLevitateRhyperior,
                }),
                0,
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerItemAttackModifier", () => {
    it("でんきだまはピカチュウのとき2.0倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Light-Ball",
                resolveCombatContext({
                    move,
                    attacker: pikachu,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(2.0)
    })

    it("でんきだまはピカチュウ以外のとき1.0倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Light-Ball",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerItemPowerModifier", () => {
    it("ちからのハチマキは物理技で1.1倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Muscle-Band",
                resolveCombatContext({
                    move: physicalMove,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.1)
    })

    it("ちからのハチマキは特殊技で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Muscle-Band",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })
})

describe("getAttackerItemCriticalStage", () => {
    it("ピントレンズは急所ランクを1上げること", () => {
        expect(
            getAttackerItemCriticalStage(
                "Scope-Lens",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1)
    })

    it("ながねぎはネギガナイトが持つと急所ランクを2上げること", () => {
        expect(
            getAttackerItemCriticalStage(
                "Leek",
                resolveCombatContext({
                    move,
                    attacker: sirfetchd,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(2)
    })

    it("ながねぎはカモネギが持つと急所ランクを2上げること", () => {
        expect(
            getAttackerItemCriticalStage(
                "Leek",
                resolveCombatContext({
                    move,
                    attacker: farfetchd,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(2)
    })

    it("ながねぎは持ち主以外では急所ランクを上げないこと", () => {
        expect(
            getAttackerItemCriticalStage(
                "Leek",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(0)
    })

    it("急所ランクのフックを持たないもちものは0を返すこと", () => {
        expect(
            getAttackerItemCriticalStage(
                "Life-Orb",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(0)
    })

    it("itemIdがundefinedのときは0を返すこと", () => {
        expect(
            getAttackerItemCriticalStage(
                undefined,
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(0)
    })

    it("未登録のitemIdは0を返すこと", () => {
        expect(
            getAttackerItemCriticalStage(
                uncheckedId("Unknown"),
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(0)
    })
})

describe("isImmuneByItem", () => {
    it("ふうせんはじめん技に対して true を返すこと", () => {
        expect(
            isImmuneByItem(
                "Air-Balloon",
                resolveCombatContext({
                    move: groundMove,
                    attacker: main,
                    defender: targetBalloonRhyperior,
                }),
            ),
        ).toBe(true)
    })

    it("ふうせんはじめん以外の技に対して false を返すこと", () => {
        expect(
            isImmuneByItem(
                "Air-Balloon",
                resolveCombatContext({
                    move,
                    attacker: main,
                    defender: targetBalloonRhyperior,
                }),
            ),
        ).toBe(false)
    })

    it("無効化フックを持たないもちものは false を返すこと", () => {
        expect(
            isImmuneByItem(
                "Life-Orb",
                resolveCombatContext({
                    move: groundMove,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(false)
    })

    it("itemIdがundefinedのときは false を返すこと", () => {
        expect(
            isImmuneByItem(
                undefined,
                resolveCombatContext({
                    move: groundMove,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(false)
    })

    it("未登録のitemIdは false を返すこと", () => {
        expect(
            isImmuneByItem(
                uncheckedId("Unknown"),
                resolveCombatContext({
                    move: groundMove,
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(false)
    })
})

describe("isUngroundedByItem", () => {
    it("ふうせんは true を返すこと", () => {
        expect(isUngroundedByItem("Air-Balloon")).toBe(true)
    })

    it("接地フラグを持たないもちものは false を返すこと", () => {
        expect(isUngroundedByItem("Life-Orb")).toBe(false)
    })

    it("itemIdがundefinedのときは false を返すこと", () => {
        expect(isUngroundedByItem(undefined)).toBe(false)
    })

    it("未登録のitemIdは false を返すこと", () => {
        expect(isUngroundedByItem(uncheckedId("Unknown"))).toBe(false)
    })
})

import { describe, expect, it } from "vitest"
import typesJson from "@/data/types.json"
import { resolveCombatContext } from "@/domain/combat-context"
import {
    getAttackerItemAttackModifier,
    getAttackerItemCriticalStage,
    getAttackerItemDamageModifier,
    getAttackerItemPowerModifier,
    getDefenderItemDamageModifier,
    getItem,
    type ItemId,
    isImmuneByItem,
    isUngroundedByItem,
    RESIST_BERRY_ITEM_IDS,
    TYPE_BOOST_ITEM_IDS,
} from "@/domain/item"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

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

    it("ものしりメガネが取得できること", () => {
        expect(getItem("Wise-Glasses")).toStrictEqual({
            name: { ja: "ものしりメガネ", en: "Wise Glasses" },
        })
    })

    it("ノーマルジュエルが取得できること", () => {
        expect(getItem("Normal-Gem")).toStrictEqual({
            name: { ja: "ノーマルジュエル", en: "Normal Gem" },
        })
    })

    it("半減きのみが取得できること", () => {
        expect(getItem("Rindo-Berry")).toStrictEqual({
            name: { ja: "リンドのみ", en: "Rindo Berry" },
        })
    })

    it("ホズのみが取得できること", () => {
        expect(getItem("Chilan-Berry")).toStrictEqual({
            name: { ja: "ホズのみ", en: "Chilan Berry" },
        })
    })

    it("メトロノームが取得できること", () => {
        expect(getItem("Metronome")).toStrictEqual({
            name: { ja: "メトロノーム", en: "Metronome" },
        })
    })
})

describe("getAttackerItemDamageModifier", () => {
    it("たつじんのおびは効果は抜群のとき1.2倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Expert-Belt",
                resolveCombatContext({
                    moveId: "Wave-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Freeze-Dry",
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
                    moveId: "Flying-Press",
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
                    moveId: "Earthquake",
                    attacker: main,
                    defender: targetLevitateRhyperior,
                }),
                0,
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderItemDamageModifier", () => {
    const waterMoveCtx = resolveCombatContext({
        moveId: "Wave-Crash",
        attacker: main,
        defender: targetHippowdon,
    })

    it("イトケのみは効果が抜群のみず技で0.5倍", () => {
        expect(
            getDefenderItemDamageModifier("Passho-Berry", waterMoveCtx, 2, 0),
        ).toBe(2048 / 4096)
    })

    it("イトケのみは効果が抜群でないみず技で1.0倍", () => {
        expect(
            getDefenderItemDamageModifier("Passho-Berry", waterMoveCtx, 1, 0),
        ).toBe(1.0)
    })

    it("イトケのみはタイプが違う抜群の技で1.0倍", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Energy-Ball",
                    attacker: main,
                    defender: targetHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(1.0)
    })

    it("ホズのみは効果が抜群でないノーマル技で0.5倍", () => {
        expect(
            getDefenderItemDamageModifier(
                "Chilan-Berry",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: targetHippowdon,
                }),
                1,
                0,
            ),
        ).toBe(2048 / 4096)
    })

    it("ホズのみはノーマル以外の技で1.0倍", () => {
        expect(
            getDefenderItemDamageModifier("Chilan-Berry", waterMoveCtx, 2, 0),
        ).toBe(1.0)
    })

    it("イトケのみは2発目以降の効果が抜群のみず技で1.0倍", () => {
        expect(
            getDefenderItemDamageModifier("Passho-Berry", waterMoveCtx, 2, 1),
        ).toBe(1.0)
    })

    it("ホズのみは2発目以降のノーマル技で1.0倍", () => {
        expect(
            getDefenderItemDamageModifier(
                "Chilan-Berry",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: targetHippowdon,
                }),
                1,
                1,
            ),
        ).toBe(1.0)
    })

    it("ダメージ補正のフックを持たないもちものは1.0倍", () => {
        expect(
            getDefenderItemDamageModifier("Life-Orb", waterMoveCtx, 2, 0),
        ).toBe(1.0)
    })

    it("itemIdがundefinedのときは1.0倍", () => {
        expect(
            getDefenderItemDamageModifier(undefined, waterMoveCtx, 2, 0),
        ).toBe(1.0)
    })

    it("未登録のitemIdは1.0倍", () => {
        expect(
            getDefenderItemDamageModifier(
                uncheckedId("Unknown"),
                waterMoveCtx,
                2,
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Psycho-Cut",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(4505 / 4096)
    })

    it("ちからのハチマキは特殊技で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Muscle-Band",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("りゅうのキバはドラゴン技で1.2倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Dragon-Fang",
                resolveCombatContext({
                    moveId: "Dragon-Claw",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(4915 / 4096)
    })

    it("りゅうのキバはドラゴン以外の技で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Dragon-Fang",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("シルクのスカーフはノーマル技で1.2倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Silk-Scarf",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(4915 / 4096)
    })
    it("威力補正のフックを持たないもちものは1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Scope-Lens",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("ものしりメガネは特殊技で1.1倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Wise-Glasses",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(4505 / 4096)
    })

    it("ものしりメガネは物理技で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Wise-Glasses",
                resolveCombatContext({
                    moveId: "Psycho-Cut",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("ノーマルジュエルはノーマル技で1.3倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Normal-Gem",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(5325 / 4096)
    })

    it("ノーマルジュエルはノーマル以外の技で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier(
                "Normal-Gem",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("メトロノームは1回目で1.0倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 1,
            }),
        ).toBe(1.0)
    })

    it("メトロノームは2回目で1.2倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 2,
            }),
        ).toBe(4915 / 4096)
    })

    it("メトロノームは3回目で1.4倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 3,
            }),
        ).toBe(5734 / 4096)
    })

    it("メトロノームは4回目で1.6倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 4,
            }),
        ).toBe(6553 / 4096)
    })

    it("メトロノームは5回目で1.8倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 5,
            }),
        ).toBe(7372 / 4096)
    })

    it("メトロノームは6回目で2.0倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 6,
            }),
        ).toBe(8192 / 4096)
    })

    it("メトロノームは7回目でも2.0倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
                attackerConsecutiveUses: 7,
            }),
        ).toBe(8192 / 4096)
    })

    it("メトロノームは回数の指定が無いとき1.0倍", () => {
        expect(
            getAttackerItemPowerModifier("Metronome", {
                move,
                attacker: main,
                defender: targetEspathra,
            }),
        ).toBe(1.0)
    })
})

describe("getAttackerItemPowerModifier: メトロノーム", () => {
    const metronomeCtx = (attackerConsecutiveUses?: number) =>
        resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: main,
            defender: targetEspathra,
            attackerConsecutiveUses,
        })

    it.each([
        [1, 4096 / 4096],
        [2, 4915 / 4096],
        [3, 5734 / 4096],
        [4, 6553 / 4096],
        [5, 7372 / 4096],
        [6, 8192 / 4096],
        [7, 8192 / 4096],
    ])("メトロノームは%i回目で表の倍率になること", (uses, modifier) => {
        expect(
            getAttackerItemPowerModifier("Metronome", metronomeCtx(uses)),
        ).toBe(modifier)
    })

    it("メトロノームは回数の指定が無いとき1.0倍", () => {
        expect(getAttackerItemPowerModifier("Metronome", metronomeCtx())).toBe(
            1.0,
        )
    })
})

describe("getAttackerItemCriticalStage", () => {
    it("ピントレンズは急所ランクを1上げること", () => {
        expect(
            getAttackerItemCriticalStage(
                "Scope-Lens",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Earthquake",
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
                    moveId: "Lumina-Crash",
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
                    moveId: "Earthquake",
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
                    moveId: "Earthquake",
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
                    moveId: "Earthquake",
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

describe("タイプ強化のもちもののデータ整合性", () => {
    const typeIds = Object.keys(typesJson)
    const boostedTypesOf = (itemId: ItemId) =>
        typeIds.filter((typeId) => {
            const context = resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: main,
                defender: targetEspathra,
            })
            return (
                getAttackerItemPowerModifier(itemId, {
                    ...context,
                    move: { ...context.move, type: uncheckedId(typeId) },
                }) !== 1.0
            )
        })

    it("タイプ強化のもちものは1種類のタイプだけを強化すること", () => {
        expect(
            TYPE_BOOST_ITEM_IDS.filter(
                (itemId) => boostedTypesOf(itemId).length !== 1,
            ),
        ).toStrictEqual([])
    })

    it("タイプ強化のもちものは全タイプと1対1で対応すること", () => {
        expect(
            TYPE_BOOST_ITEM_IDS.flatMap(boostedTypesOf).sort(),
        ).toStrictEqual([...typeIds].sort())
    })
})

describe("半減きのみのデータ整合性", () => {
    const typeIds = Object.keys(typesJson)
    const resistedTypesOf = (itemId: ItemId) =>
        typeIds.filter((typeId) => {
            const context = resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker: main,
                defender: targetEspathra,
            })
            // 相性は引数で渡すので、どのタイプでも効果抜群として判定させる
            return (
                getDefenderItemDamageModifier(
                    itemId,
                    {
                        ...context,
                        move: { ...context.move, type: uncheckedId(typeId) },
                    },
                    2,
                    0,
                ) !== 1.0
            )
        })

    it("半減きのみは1種類のタイプだけを半減すること", () => {
        expect(
            RESIST_BERRY_ITEM_IDS.filter(
                (itemId) => resistedTypesOf(itemId).length !== 1,
            ),
        ).toStrictEqual([])
    })

    it("半減きのみはノーマル以外の全タイプと1対1で対応すること", () => {
        expect(
            RESIST_BERRY_ITEM_IDS.flatMap(resistedTypesOf).sort(),
        ).toStrictEqual(typeIds.filter((typeId) => typeId !== "Normal").sort())
    })

    it("半減きのみが半減するタイプは要件どおりであること", () => {
        expect(
            Object.fromEntries(
                RESIST_BERRY_ITEM_IDS.map((itemId) => [
                    itemId,
                    resistedTypesOf(itemId),
                ]),
            ),
        ).toStrictEqual({
            "Occa-Berry": ["Fire"],
            "Passho-Berry": ["Water"],
            "Wacan-Berry": ["Electric"],
            "Rindo-Berry": ["Grass"],
            "Yache-Berry": ["Ice"],
            "Chople-Berry": ["Fighting"],
            "Kebia-Berry": ["Poison"],
            "Shuca-Berry": ["Ground"],
            "Coba-Berry": ["Flying"],
            "Payapa-Berry": ["Psychic"],
            "Tanga-Berry": ["Bug"],
            "Charti-Berry": ["Rock"],
            "Kasib-Berry": ["Ghost"],
            "Haban-Berry": ["Dragon"],
            "Colbur-Berry": ["Dark"],
            "Babiri-Berry": ["Steel"],
            "Roseli-Berry": ["Fairy"],
        })
    })
})

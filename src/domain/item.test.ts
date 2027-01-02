import { describe, expect, it } from "vitest"
import itemsJson from "@/data/items.json"
import typesJson from "@/data/types.json"
import { resolveCombatContext } from "@/domain/combat-context"
import { FIRST_HIT_INDEX } from "@/domain/foundation"
import {
    curesStatusByItem,
    getAttackerItemAttackModifier,
    getAttackerItemCriticalStage,
    getAttackerItemDamageModifier,
    getAttackerItemFirstInPriorityChance,
    getAttackerItemPowerModifier,
    getAttackHpChangeByItem,
    getBindHpChangeByItem,
    getContactHpChangeByItem,
    getDefenderItemDamageModifier,
    getDefenderItemDefenseModifier,
    getDefenderKnockOutItem,
    getEndOfTurnHpChangeByItem,
    getItem,
    getSpeedModifierByItem,
    getSteadyConsecutiveUsesByItem,
    getTerrainBoostedRankKeyByItem,
    type ItemId,
    isGroundedByItem,
    isLostOnHitByItem,
    isLostOnSuperEffectiveHitByItem,
    isUngroundedByItem,
    RESIST_BERRY_ITEM_IDS,
    resolveEffectiveItemId,
    TYPE_BOOST_ITEM_IDS,
} from "@/domain/item"
import type { MoveId } from "@/domain/move"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"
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

const mainWithRipen = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Ripen",
}) as PokemonReal

const unnerveMain = pokemon({
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Unnerve",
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

const targetRipenHippowdon = pokemon({
    pokemonId: "Hippowdon",
    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
    natureId: "Impish",
    abilityId: "Ripen",
}) as PokemonReal

const targetUnnerveHippowdon = pokemon({
    pokemonId: "Hippowdon",
    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
    natureId: "Impish",
    abilityId: "Unnerve",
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
            flingPower: 10,
        })
    })

    it("存在しないもちものはundefinedを返すこと", () => {
        expect(getItem(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のもちものはundefinedを返すこと", () => {
        expect(getItem(uncheckedId("constructor"))).toBe(undefined)
    })

    it("ふうせんが取得できること", () => {
        expect(getItem("Air-Balloon")).toStrictEqual({
            name: { ja: "ふうせん", en: "Air Balloon" },
            flingPower: 10,
        })
    })

    it("ものしりメガネが取得できること", () => {
        expect(getItem("Wise-Glasses")).toStrictEqual({
            name: { ja: "ものしりメガネ", en: "Wise Glasses" },
            flingPower: 10,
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
            flingPower: 10,
        })
    })

    it("ホズのみが取得できること", () => {
        expect(getItem("Chilan-Berry")).toStrictEqual({
            name: { ja: "ホズのみ", en: "Chilan Berry" },
            flingPower: 10,
        })
    })

    it("メトロノームが取得できること", () => {
        expect(getItem("Metronome")).toStrictEqual({
            name: { ja: "メトロノーム", en: "Metronome" },
            flingPower: 30,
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
    const SUPER_EFFECTIVE = 2
    const NEUTRAL_EFFECTIVENESS = 1
    const NO_MODIFIER = 1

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

    it("じゅくせいはイトケのみのダメージ補正を0.25倍にすること", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: main,
                    defender: targetRipenHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(1024 / 4096)
    })

    it("じゅくせいはホズのみのダメージ補正も0.25倍にすること", () => {
        expect(
            getDefenderItemDamageModifier(
                "Chilan-Berry",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: main,
                    defender: targetRipenHippowdon,
                }),
                1,
                0,
            ),
        ).toBe(1024 / 4096)
    })

    it("じゅくせいでも2発目以降のイトケのみは1.0倍のままであること", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: main,
                    defender: targetRipenHippowdon,
                }),
                2,
                1,
            ),
        ).toBe(1.0)
    })

    it("じゅくせいでもタイプが違う抜群の技には乗らないこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Energy-Ball",
                    attacker: main,
                    defender: targetRipenHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(1.0)
    })

    it("じゅくせいは攻撃側が持っていても効果が2倍にならないこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: mainWithRipen,
                    defender: targetHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(2048 / 4096)
    })

    it("きんちょうかんは相手のイトケのみを発動させないこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: unnerveMain,
                    defender: targetHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(1.0)
    })

    it("きんちょうかんは相手のホズのみも発動させないこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Chilan-Berry",
                resolveCombatContext({
                    moveId: "Hyper-Voice",
                    attacker: unnerveMain,
                    defender: targetHippowdon,
                }),
                1,
                0,
            ),
        ).toBe(1.0)
    })

    it("きんちょうかんはじゅくせいより先に効くこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: unnerveMain,
                    defender: targetRipenHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(1.0)
    })

    it.each<[string, ItemId, MoveId, PokemonReal, number]>([
        [
            "効果抜群で受けるイトケのみ",
            "Passho-Berry",
            "Wave-Crash",
            targetHippowdon,
            SUPER_EFFECTIVE,
        ],
        [
            "じゅくせいの相手のイトケのみ",
            "Passho-Berry",
            "Wave-Crash",
            targetRipenHippowdon,
            SUPER_EFFECTIVE,
        ],
        [
            "ホズのみ",
            "Chilan-Berry",
            "Hyper-Voice",
            targetHippowdon,
            NEUTRAL_EFFECTIVENESS,
        ],
    ])("攻撃側の味方のきんちょうかんは%sを発動させないこと", (_name, itemId, moveId, defender, typeEffectiveness) => {
        expect(
            getDefenderItemDamageModifier(
                itemId,
                resolveCombatContext({
                    moveId,
                    attacker: main,
                    defender,
                    attackerHasUnnerveAlly: true,
                }),
                typeEffectiveness,
                FIRST_HIT_INDEX,
            ),
        ).toBe(NO_MODIFIER)
    })

    it("防御側のきんちょうかんは自分のイトケのみに効かないこと", () => {
        expect(
            getDefenderItemDamageModifier(
                "Passho-Berry",
                resolveCombatContext({
                    moveId: "Wave-Crash",
                    attacker: main,
                    defender: targetUnnerveHippowdon,
                }),
                2,
                0,
            ),
        ).toBe(2048 / 4096)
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

    it("こだわりハチマキは物理技で1.5倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Choice-Band",
                resolveCombatContext({
                    moveId: "Psycho-Cut",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(6144 / 4096)
    })

    it("こだわりハチマキは特殊技で1.0倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Choice-Band",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("こだわりメガネは特殊技で1.5倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Choice-Specs",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(6144 / 4096)
    })

    it("こだわりメガネは物理技で1.0倍", () => {
        expect(
            getAttackerItemAttackModifier(
                "Choice-Specs",
                resolveCombatContext({
                    moveId: "Psycho-Cut",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })
})

describe("getDefenderItemDefenseModifier", () => {
    it("とつげきチョッキは特殊技を受けるとき1.5倍", () => {
        expect(
            getDefenderItemDefenseModifier(
                "Assault-Vest",
                resolveCombatContext({
                    moveId: "Lumina-Crash",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(6144 / 4096)
    })

    it("とつげきチョッキは物理技を受けるとき1.0倍", () => {
        expect(
            getDefenderItemDefenseModifier(
                "Assault-Vest",
                resolveCombatContext({
                    moveId: "Psycho-Cut",
                    attacker: main,
                    defender: targetEspathra,
                }),
            ),
        ).toBe(1.0)
    })

    it("とつげきチョッキはぼうぎょで受けるサイコショックで1.0倍", () => {
        expect(
            getDefenderItemDefenseModifier(
                "Assault-Vest",
                resolveCombatContext({
                    moveId: "Psyshock",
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
})

describe("getAttackerItemDamageModifier: メトロノーム", () => {
    const NEUTRAL_EFFECTIVENESS = 1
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
            getAttackerItemDamageModifier(
                "Metronome",
                metronomeCtx(uses),
                NEUTRAL_EFFECTIVENESS,
            ),
        ).toBe(modifier)
    })

    it("メトロノームは回数の指定が無いとき1.0倍", () => {
        expect(
            getAttackerItemDamageModifier(
                "Metronome",
                metronomeCtx(),
                NEUTRAL_EFFECTIVENESS,
            ),
        ).toBe(1.0)
    })
})

describe("getSteadyConsecutiveUsesByItem", () => {
    it("メトロノームの補正は6回目から変わらないこと", () => {
        expect(getSteadyConsecutiveUsesByItem("Metronome")).toBe(6)
    })

    it("ほかの持ち物の補正は1回目から変わらないこと", () => {
        const steadyConsecutiveUses = (Object.keys(itemsJson) as ItemId[])
            .filter((itemId) => itemId !== "Metronome")
            .map(getSteadyConsecutiveUsesByItem)
        expect(new Set(steadyConsecutiveUses)).toStrictEqual(new Set([1]))
    })

    it("持ち物が無ければ1回目から変わらないこと", () => {
        expect(getSteadyConsecutiveUsesByItem(undefined)).toBe(1)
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

describe("getAttackerItemFirstInPriorityChance", () => {
    const ctx = resolveCombatContext({
        moveId: "Lumina-Crash",
        attacker: main,
        defender: targetEspathra,
    })

    it("せんせいのツメは1/5の確率を返すこと", () => {
        expect(
            getAttackerItemFirstInPriorityChance("Quick-Claw", ctx),
        ).toStrictEqual({ activations: 1, outOf: 5 })
    })

    it.each([
        "Life-Orb",
        undefined,
    ] as const)("同じ優先度の中で最初に行動するフックを持たないもちもの%sは確率を返さないこと", (itemId) => {
        expect(
            getAttackerItemFirstInPriorityChance(itemId, ctx),
        ).toBeUndefined()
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

    it("プロトタイプ由来のitemIdは false を返すこと", () => {
        expect(isUngroundedByItem(uncheckedId("constructor"))).toBe(false)
    })

    it("未登録のitemIdは false を返すこと", () => {
        expect(isUngroundedByItem(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("isGroundedByItem", () => {
    it("くろいてっきゅうは true を返すこと", () => {
        expect(isGroundedByItem("Iron-Ball")).toBe(true)
    })

    it("ふうせんは false を返すこと", () => {
        expect(isGroundedByItem("Air-Balloon")).toBe(false)
    })

    it("接地フラグを持たないもちものは false を返すこと", () => {
        expect(isGroundedByItem("Choice-Scarf")).toBe(false)
    })

    it("itemIdがundefinedのときは false を返すこと", () => {
        expect(isGroundedByItem(undefined)).toBe(false)
    })

    it("プロトタイプ由来のitemIdは false を返すこと", () => {
        expect(isGroundedByItem(uncheckedId("constructor"))).toBe(false)
    })

    it("未登録のitemIdは false を返すこと", () => {
        expect(isGroundedByItem(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("getSpeedModifierByItem", () => {
    it("こだわりスカーフは1.5倍を返すこと", () => {
        expect(getSpeedModifierByItem("Choice-Scarf")).toBe(1.5)
    })

    it("くろいてっきゅうは0.5倍を返すこと", () => {
        expect(getSpeedModifierByItem("Iron-Ball")).toBe(0.5)
    })

    it("素早さの倍率を持たないもちものは等倍を返すこと", () => {
        expect(getSpeedModifierByItem("Life-Orb")).toBe(1.0)
    })

    it("itemIdがundefinedのときは等倍を返すこと", () => {
        expect(getSpeedModifierByItem(undefined)).toBe(1.0)
    })

    it("プロトタイプ由来のitemIdは等倍を返すこと", () => {
        expect(getSpeedModifierByItem(uncheckedId("constructor"))).toBe(1.0)
    })

    it("未登録のitemIdは等倍を返すこと", () => {
        expect(getSpeedModifierByItem(uncheckedId("Unknown"))).toBe(1.0)
    })
})

describe("resolveEffectiveItemId", () => {
    it("ぶきようはもちものをundefinedにすること", () => {
        expect(resolveEffectiveItemId("Klutz", "Life-Orb")).toBe(undefined)
    })

    it("もちものの効果を無くさないとくせいはitemIdをそのまま返すこと", () => {
        expect(resolveEffectiveItemId("Speed-Boost", "Life-Orb")).toBe(
            "Life-Orb",
        )
    })

    it("ぶきようで持ち物を持たないときもundefinedのままであること", () => {
        expect(resolveEffectiveItemId("Klutz", undefined)).toBe(undefined)
    })

    it("abilityIdがundefinedのときはitemIdをそのまま返すこと", () => {
        expect(resolveEffectiveItemId(undefined, "Life-Orb")).toBe("Life-Orb")
    })

    it("ぶきようはメガストーンもundefinedにすること", () => {
        expect(resolveEffectiveItemId("Klutz", "Metagrossite")).toBe(undefined)
    })
})

describe("getTerrainBoostedRankKeyByItem", () => {
    it.each([
        ["Electric-Seed", "Electric-Terrain", "b"],
        ["Grassy-Seed", "Grassy-Terrain", "b"],
        ["Psychic-Seed", "Psychic-Terrain", "d"],
        ["Misty-Seed", "Misty-Terrain", "d"],
    ] as const)("%sは%sで%sを上げること", (itemId, terrainId, rankKey) => {
        expect(getTerrainBoostedRankKeyByItem(itemId, terrainId)).toBe(rankKey)
    })

    it("対応しないフィールドでは上げないこと", () => {
        expect(
            getTerrainBoostedRankKeyByItem("Electric-Seed", "Psychic-Terrain"),
        ).toBe(undefined)
    })

    it("フィールドが無ければ上げないこと", () => {
        expect(getTerrainBoostedRankKeyByItem("Electric-Seed", undefined)).toBe(
            undefined,
        )
    })

    it("フィールドで能力を上げないもちものはundefinedを返すこと", () => {
        expect(
            getTerrainBoostedRankKeyByItem("Life-Orb", "Electric-Terrain"),
        ).toBe(undefined)
    })

    it("itemIdがundefinedのときはundefinedを返すこと", () => {
        expect(
            getTerrainBoostedRankKeyByItem(undefined, "Electric-Terrain"),
        ).toBe(undefined)
    })
})

describe("getEndOfTurnHpChangeByItem", () => {
    it("たべのこしはターン終わりに最大HPの1/16回復すること", () => {
        expect(getEndOfTurnHpChangeByItem("Leftovers", 112)).toBe(7)
    })

    it("たべのこしの回復は切り捨てること", () => {
        expect(getEndOfTurnHpChangeByItem("Leftovers", 202)).toBe(12)
    })

    it("フックを持たないもちものは増減しないこと", () => {
        expect(getEndOfTurnHpChangeByItem("Life-Orb", 112)).toBe(0)
    })

    it("itemIdがundefinedのときは増減しないこと", () => {
        expect(getEndOfTurnHpChangeByItem(undefined, 112)).toBe(0)
    })

    it("未登録のitemIdは増減しないこと", () => {
        expect(getEndOfTurnHpChangeByItem(uncheckedId("Unknown"), 112)).toBe(0)
    })
})

describe("getBindHpChangeByItem", () => {
    it("しめつけバンドはバインドを相手の最大HPの1/6にすること", () => {
        expect(getBindHpChangeByItem("Binding-Band", 112)).toBe(-18)
    })

    it("しめつけバンドのバインドは切り捨てること", () => {
        expect(getBindHpChangeByItem("Binding-Band", 202)).toBe(-33)
    })

    it("フックを持たないもちものは置き換えないこと", () => {
        expect(getBindHpChangeByItem("Leftovers", 112)).toBe(undefined)
    })

    it("itemIdがundefinedのときは置き換えないこと", () => {
        expect(getBindHpChangeByItem(undefined, 112)).toBe(undefined)
    })

    it("未登録のitemIdは置き換えないこと", () => {
        expect(getBindHpChangeByItem(uncheckedId("Unknown"), 112)).toBe(
            undefined,
        )
    })
})

describe("getContactHpChangeByItem", () => {
    it("ゴツゴツメットは接触した相手を最大HPの1/6削ること", () => {
        expect(getContactHpChangeByItem("Rocky-Helmet", 112)).toBe(-18)
    })

    it("ゴツゴツメットの量は切り捨てること", () => {
        expect(getContactHpChangeByItem("Rocky-Helmet", 202)).toBe(-33)
    })

    it("フックを持たないもちものは増減しないこと", () => {
        expect(getContactHpChangeByItem("Leftovers", 112)).toBe(0)
    })

    it("itemIdがundefinedのときは増減しないこと", () => {
        expect(getContactHpChangeByItem(undefined, 112)).toBe(0)
    })

    it("未登録のitemIdは増減しないこと", () => {
        expect(getContactHpChangeByItem(uncheckedId("Unknown"), 112)).toBe(0)
    })
})

describe("getAttackHpChangeByItem", () => {
    it("いのちのたまは攻撃技を当てるたびに最大HPの1/10削られること", () => {
        expect(getAttackHpChangeByItem("Life-Orb", 112)).toBe(-11)
    })

    it("いのちのたまの反動は切り捨てること", () => {
        expect(getAttackHpChangeByItem("Life-Orb", 202)).toBe(-20)
    })

    it("フックを持たないもちものは増減しないこと", () => {
        expect(getAttackHpChangeByItem("Leftovers", 112)).toBe(0)
    })

    it("itemIdがundefinedのときは増減しないこと", () => {
        expect(getAttackHpChangeByItem(undefined, 112)).toBe(0)
    })

    it("未登録のitemIdは増減しないこと", () => {
        expect(getAttackHpChangeByItem(uncheckedId("Unknown"), 112)).toBe(0)
    })
})

describe("isLostOnHitByItem", () => {
    it("ふうせんは、技を受けると無くなること", () => {
        expect(isLostOnHitByItem("Air-Balloon")).toBe(true)
    })

    it.each<ItemId>([
        "Leftovers",
        "Occa-Berry",
    ])("%sはfalseを返すこと", (itemId) => {
        expect(isLostOnHitByItem(itemId)).toBe(false)
    })

    it("itemIdがundefinedのときはfalseを返すこと", () => {
        expect(isLostOnHitByItem(undefined)).toBe(false)
    })

    it("未登録のitemIdはfalseを返すこと", () => {
        expect(isLostOnHitByItem(uncheckedId("Unknown"))).toBe(false)
    })
})

describe("isLostOnSuperEffectiveHitByItem", () => {
    it.each<[string, ItemId | undefined, number, boolean]>([
        [
            "じゃくてんほけんは、2倍の技を受けると無くなる",
            "Weakness-Policy",
            2,
            true,
        ],
        [
            "じゃくてんほけんは、等倍の技では無くならない",
            "Weakness-Policy",
            1,
            false,
        ],
        [
            "じゃくてんほけんは、半減の技では無くならない",
            "Weakness-Policy",
            0.5,
            false,
        ],
        ["たべのこしは、2倍の技でも無くならない", "Leftovers", 2, false],
        ["持ち物が無いときは、2倍の技でもfalseを返す", undefined, 2, false],
    ])("%sこと", (_name, itemId, typeEffectiveness, expected) => {
        expect(isLostOnSuperEffectiveHitByItem(itemId, typeEffectiveness)).toBe(
            expected,
        )
    })
})

describe("curesStatusByItem", () => {
    it.each<[string, ItemId, readonly StatusCondition[]]>([
        ["ラムのみ", "Lum-Berry", STATUS_CONDITIONS],
        ["クラボのみ", "Cheri-Berry", ["paralysis"]],
        ["モモンのみ", "Pecha-Berry", ["poison", "badly-poisoned"]],
        ["チーゴのみ", "Rawst-Berry", ["burn"]],
        ["たべのこし", "Leftovers", []],
    ])("%sが治す状態異常は決まったものだけであること", (_name, itemId, cured) => {
        expect(
            STATUS_CONDITIONS.filter((status) =>
                curesStatusByItem(itemId, status),
            ),
        ).toStrictEqual(cured)
    })

    it("itemIdがundefinedのときはfalseを返すこと", () => {
        expect(curesStatusByItem(undefined, "burn")).toBe(false)
    })

    it("未登録のitemIdはfalseを返すこと", () => {
        expect(curesStatusByItem(uncheckedId("Unknown"), "burn")).toBe(false)
    })
})

describe("getDefenderKnockOutItem", () => {
    const knockOutItemOf = (
        itemId: ItemId | undefined,
        defender: PokemonReal = targetHippowdon,
        attacker: PokemonReal = main,
        attackerHasUnnerveAlly = false,
    ) =>
        getDefenderKnockOutItem(
            itemId,
            resolveCombatContext({
                moveId: "Lumina-Crash",
                attacker,
                defender,
                attackerHasUnnerveAlly,
            }),
        )
    const hippowdonWithMaxHp = (h: number): PokemonReal => ({
        ...targetHippowdon,
        realStats: { ...targetHippowdon.realStats, h },
    })

    it("きあいのタスキは満タンで耐える持ち物であること", () => {
        expect(knockOutItemOf("Focus-Sash")).toStrictEqual({
            kind: "survive-at-full-hp",
        })
    })

    it("きあいのハチマキは1/10で耐える持ち物であること", () => {
        expect(knockOutItemOf("Focus-Band")).toStrictEqual({
            kind: "survive-by-chance",
            survivals: 1,
            outOf: 10,
        })
    })

    it("オボンのみは最大HPの1/2以下で1/4回復すること", () => {
        expect(knockOutItemOf("Sitrus-Berry")).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 53,
        })
    })

    it("じゅくせいのオボンのみは切り捨てた回復量を2倍にすること", () => {
        expect(
            knockOutItemOf("Sitrus-Berry", targetRipenHippowdon),
        ).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 106,
        })
    })

    it("ほおぶくろのオボンのみは最大HPの1/3を足すこと", () => {
        expect(
            knockOutItemOf("Sitrus-Berry", {
                ...targetHippowdon,
                abilityId: "Cheek-Pouch",
            }),
        ).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 124,
        })
    })

    it("オレンのみは10回復すること", () => {
        expect(knockOutItemOf("Oran-Berry")).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 10,
        })
    })

    it("じゅくせいのオレンのみは2倍回復すること", () => {
        expect(
            knockOutItemOf("Oran-Berry", targetRipenHippowdon),
        ).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 20,
        })
    })

    it("ほおぶくろのオレンのみは最大HPの1/3を足すこと", () => {
        expect(
            knockOutItemOf("Oran-Berry", {
                ...targetHippowdon,
                abilityId: "Cheek-Pouch",
            }),
        ).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 107,
            hpRecovery: 81,
        })
    })

    it.each([
        "Sitrus-Berry",
        "Oran-Berry",
    ] as const)("攻撃側のきんちょうかんで%sを食べられないこと", (itemId) => {
        expect(knockOutItemOf(itemId, targetHippowdon, unnerveMain)).toBe(
            undefined,
        )
    })

    it.each<[string, ItemId, PokemonReal]>([
        ["オボンのみ", "Sitrus-Berry", targetHippowdon],
        ["オレンのみ", "Oran-Berry", targetHippowdon],
        ["じゅくせいの相手のオボンのみ", "Sitrus-Berry", targetRipenHippowdon],
        ["じゅくせいの相手のオレンのみ", "Oran-Berry", targetRipenHippowdon],
        [
            "ほおぶくろの相手のオボンのみ",
            "Sitrus-Berry",
            { ...targetHippowdon, abilityId: "Cheek-Pouch" },
        ],
    ])("攻撃側の味方のきんちょうかんで%sを食べられないこと", (_name, itemId, defender) => {
        expect(knockOutItemOf(itemId, defender, main, true)).toBeUndefined()
    })

    it("攻撃側の味方のきんちょうかんはきあいのタスキに効かないこと", () => {
        expect(
            knockOutItemOf("Focus-Sash", targetHippowdon, main, true),
        ).toStrictEqual({ kind: "survive-at-full-hp" })
    })

    it("防御側のきんちょうかんは自分のオボンのみに効かないこと", () => {
        expect(
            knockOutItemOf("Sitrus-Berry", targetUnnerveHippowdon),
        ).toStrictEqual(knockOutItemOf("Sitrus-Berry"))
    })

    it("かたやぶりの攻撃側でもじゅくせいが効くこと", () => {
        expect(
            knockOutItemOf("Sitrus-Berry", targetRipenHippowdon, {
                ...main,
                abilityId: "Mold-Breaker",
            }),
        ).toStrictEqual(knockOutItemOf("Sitrus-Berry", targetRipenHippowdon))
    })

    it("最大HPが1なら回復のきのみは効かないこと", () => {
        expect(knockOutItemOf("Oran-Berry", hippowdonWithMaxHp(1))).toBe(
            undefined,
        )
    })

    it("最大HPが3ならオボンのみは効かないこと", () => {
        expect(knockOutItemOf("Sitrus-Berry", hippowdonWithMaxHp(3))).toBe(
            undefined,
        )
    })

    it("最大HPが2でもオレンのみは効くこと", () => {
        expect(
            knockOutItemOf("Oran-Berry", hippowdonWithMaxHp(2)),
        ).toStrictEqual({
            kind: "heal-at-hp",
            triggerHp: 1,
            hpRecovery: 10,
        })
    })

    it("半減きのみは撃破判定のフックを持たないこと", () => {
        expect(knockOutItemOf("Rindo-Berry")).toBe(undefined)
    })

    it("フックを持たないもちものはundefinedを返すこと", () => {
        expect(knockOutItemOf("Leftovers")).toBe(undefined)
    })

    it("itemIdがundefinedのときはundefinedを返すこと", () => {
        expect(knockOutItemOf(undefined)).toBe(undefined)
    })

    it("未登録のitemIdはundefinedを返すこと", () => {
        expect(knockOutItemOf(uncheckedId("Unknown"))).toBe(undefined)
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

const TYPE_EFFECTIVENESSES = [0, 0.25, 0.5, 1, 2, 4]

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

    it("防御側のもちもののダメージ補正はどれも2発目には掛からないこと", () => {
        const context = resolveCombatContext({
            moveId: "Lumina-Crash",
            attacker: main,
            defender: targetEspathra,
        })
        expect(
            Object.keys(itemsJson).filter((itemId) =>
                typeIds.some((typeId) =>
                    // 相性を条件にした補正も拾うよう、相性の値をすべて振る
                    TYPE_EFFECTIVENESSES.some(
                        (typeEffectiveness) =>
                            getDefenderItemDamageModifier(
                                uncheckedId(itemId),
                                {
                                    ...context,
                                    move: {
                                        ...context.move,
                                        type: uncheckedId(typeId),
                                    },
                                },
                                typeEffectiveness,
                                1,
                            ) !== 1.0,
                    ),
                ),
            ),
        ).toStrictEqual([])
    })
})

// どうぐ 65 + きのみ 28 + メガストーン 85。公式の「使える持ち物」の M-D の一覧と同じ 178 件
const REGISTERED_ITEM_COUNT = 178

const MEGA_STONE_IDS = [
    "Kangaskhanite",
    "Charizardite-X",
    "Charizardite-Y",
    "Raichunite-X",
    "Raichunite-Y",
    "Lucarionite-Z",
    "Absolite-Z",
    "Garchompite-Z",
    "Meowsticite",
]

describe("items.json のデータ整合性", () => {
    it("登録件数がM-Dで使えるもちものの全件であること", () => {
        expect(Object.keys(itemsJson)).toHaveLength(REGISTERED_ITEM_COUNT)
    })

    it("日本語名と英語名が空でないこと", () => {
        const invalid = Object.entries(itemsJson)
            .filter(([, { name }]) => name.ja === "" || name.en === "")
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名が重複しないこと", () => {
        const names = Object.values(itemsJson).map(({ name }) => name.ja)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })

    it("英語名が重複しないこと", () => {
        const names = Object.values(itemsJson).map(({ name }) => name.en)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })

    it("規則から自明でないメガストーンのIDが規則どおりに作られていること", () => {
        const missing = MEGA_STONE_IDS.filter(
            (id) => !Object.hasOwn(itemsJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    const flingPowers = Object.entries(itemsJson).map(
        ([id, item]) =>
            [id, "flingPower" in item ? item.flingPower : undefined] as const,
    )

    it("なげつけるの威力を持たないのがノーマルジュエルだけであること", () => {
        const missing = flingPowers
            .filter(([, flingPower]) => flingPower === undefined)
            .map(([id]) => id)
        expect(missing).toStrictEqual(["Normal-Gem"])
    })

    it("なげつけるの威力ごとの件数が出典どおりであること", () => {
        const counts = flingPowers.reduce<Record<number, number>>(
            (counted, [, flingPower]) => {
                if (flingPower === undefined) return counted
                counted[flingPower] = (counted[flingPower] ?? 0) + 1
                return counted
            },
            {},
        )
        expect(counts).toStrictEqual({
            10: 54,
            30: 24,
            40: 1,
            50: 1,
            60: 5,
            70: 2,
            80: 88,
            100: 1,
            130: 1,
        })
    })
})

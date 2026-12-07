import { describe, expect, it } from "vitest"
import abilitiesJson from "@/data/abilities.json"
import itemsJson from "@/data/items.json"
import terrainsJson from "@/data/terrains.json"
import weathersJson from "@/data/weathers.json"
import { type AbilityId, getSpeedModifierByAbility } from "@/domain/ability"
import {
    resolveBattlePokemon,
    STATUS_CONDITIONS,
} from "@/domain/combat-context"
import { getSpeedModifierByItem, type ItemId } from "@/domain/item"
import { type PokemonReal, pokemon } from "@/domain/pokemon"
import { resolveSpeed } from "@/domain/speed"
import type { TerrainId } from "@/domain/terrain"
import type { WeatherId } from "@/domain/weather"

const csPikachu = (abilityId: AbilityId = "Speed-Boost") =>
    pokemon({
        pokemonId: "Pikachu",
        sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
        natureId: "Timid",
        abilityId,
    }) as PokemonReal

const hdHippowdon = (abilityId: AbilityId = "Sand-Stream") =>
    pokemon({
        pokemonId: "Hippowdon",
        sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
        natureId: "Impish",
        abilityId,
    }) as PokemonReal

const noField = { weatherId: undefined, terrainId: undefined, tailwind: false }

describe("resolveSpeed", () => {
    it("ランク補正が無ければ実数値をそのまま返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", csPikachu())
        expect(resolveSpeed(attacker, undefined, noField)).toBe(156)
    })

    it("能力ランクが上がっていれば補正した値を返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: 1 },
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(234)
    })

    it("能力ランクが下がっていれば補正した値を返すこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: -1 },
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(104)
    })

    it("まひなら半分に切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(78)
    })

    it("ランク補正のあとにまひの半減を掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            ranks: { s: 1 },
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(117)
    })

    it("あめのすいすいは2倍になること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Swift-Swim"),
        )
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
                tailwind: false,
            }),
        ).toBe(312)
    })

    it("あめのすいすいはランク補正のあとに2倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Swift-Swim"),
            ranks: { s: 1 },
        })
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
                tailwind: false,
            }),
        ).toBe(468)
    })

    it("あめのすいすいでもまひなら半分に切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Swift-Swim"),
            status: "paralysis",
        })
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
                tailwind: false,
            }),
        ).toBe(156)
    })

    it("まひしたはやあしは半減を無視して1.5倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Quick-Feet"),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(234)
    })

    it("まひ以外の状態異常のはやあしも1.5倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Quick-Feet"),
            status: "burn",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(234)
    })

    it("状態異常が無いはやあしは等倍のままであること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Quick-Feet"),
        )
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(156)
    })

    it("天候が無いすいすいは等倍のままであること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Swift-Swim"),
        )
        expect(resolveSpeed(attacker, "Swift-Swim", noField)).toBe(156)
    })

    it("1.5倍で端数が出る入力を五捨五超入で切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            status: "paralysis",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(100)
    })

    it("ランク補正で奇数になった値にも1.5倍の五捨五超入が効くこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            ranks: { s: -2 },
            status: "paralysis",
        })
        // 67 をランク補正で 33 に切り捨ててから 1.5 倍し、49.5 を切り捨てる
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(49)
    })

    it("こだわりスカーフは1.5倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(234)
    })

    it("くろいてっきゅうは半分になること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            itemId: "Iron-Ball",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(78)
    })

    it("ぶきようならこだわりスカーフの倍率が掛からないこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Klutz"),
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, "Klutz", noField)).toBe(156)
    })

    it("ぶきようならくろいてっきゅうの倍率が掛からないこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu("Klutz"),
            itemId: "Iron-Ball",
        })
        expect(resolveSpeed(attacker, "Klutz", noField)).toBe(156)
    })

    it("はやあしとこだわりスカーフの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            status: "burn",
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(151)
    })

    it("はやあしとくろいてっきゅうの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            ranks: { s: -2 },
            status: "burn",
            itemId: "Iron-Ball",
        })
        expect(resolveSpeed(attacker, "Quick-Feet", noField)).toBe(25)
    })

    it("ランク補正で切り捨てたあとにこだわりスカーフを掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            ranks: { s: -2 },
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(49)
    })

    it("まひの半減をこだわりスカーフの倍率と一緒に丸めないこと", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            ranks: { s: -2 },
            status: "paralysis",
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(24)
    })

    it("こだわりスカーフを掛けて丸めたあとにまひの半減を掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            status: "paralysis",
            itemId: "Choice-Scarf",
        })
        expect(resolveSpeed(attacker, undefined, noField)).toBe(50)
    })

    it("おいかぜは2倍になること", () => {
        const attacker = resolveBattlePokemon("attacker", csPikachu())
        expect(
            resolveSpeed(attacker, undefined, { ...noField, tailwind: true }),
        ).toBe(312)
    })

    it("おいかぜとこだわりスカーフの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            itemId: "Choice-Scarf",
        })
        expect(
            resolveSpeed(attacker, undefined, { ...noField, tailwind: true }),
        ).toBe(201)
    })

    it("おいかぜとくろいてっきゅうの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            itemId: "Iron-Ball",
        })
        expect(
            resolveSpeed(attacker, undefined, { ...noField, tailwind: true }),
        ).toBe(67)
    })

    it("おいかぜとはやあしの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon("Quick-Feet"),
            status: "burn",
        })
        expect(
            resolveSpeed(attacker, "Quick-Feet", {
                ...noField,
                tailwind: true,
            }),
        ).toBe(201)
    })

    it("おいかぜを掛けたあとにまひの半減を掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            status: "paralysis",
        })
        expect(
            resolveSpeed(attacker, undefined, { ...noField, tailwind: true }),
        ).toBe(67)
    })

    it("あめのすいすいとおいかぜはどちらも掛かること", () => {
        const attacker = resolveBattlePokemon(
            "attacker",
            csPikachu("Swift-Swim"),
        )
        expect(
            resolveSpeed(attacker, "Swift-Swim", {
                weatherId: "Rain",
                terrainId: undefined,
                tailwind: true,
            }),
        ).toBe(624)
    })

    it("スロースタートは半分になること", () => {
        const attacker = resolveBattlePokemon("attacker", csPikachu())
        expect(resolveSpeed(attacker, "Slow-Start", noField)).toBe(78)
    })

    it("解除されたスロースタートは等倍のままであること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...csPikachu(),
            slowStartEnded: true,
        })
        expect(resolveSpeed(attacker, "Slow-Start", noField)).toBe(156)
    })

    it("スロースタートで端数が出る入力を五捨五超入で切り捨てること", () => {
        const attacker = resolveBattlePokemon("attacker", hdHippowdon())
        expect(resolveSpeed(attacker, "Slow-Start", noField)).toBe(33)
    })

    it("スロースタートとこだわりスカーフの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            itemId: "Choice-Scarf",
        })
        // 67 × 0.5 × 1.5 = 50.25。半減を先に丸めると 33 × 1.5 = 49.5 で 49 になる
        expect(resolveSpeed(attacker, "Slow-Start", noField)).toBe(50)
    })

    it("スロースタートとくろいてっきゅうの倍率は掛け合わせてから丸めること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            itemId: "Iron-Ball",
        })
        // 67 × 0.5 × 0.5 = 16.75。半減を先に丸めると 33 × 0.5 = 16.5 で 16 になる
        expect(resolveSpeed(attacker, "Slow-Start", noField)).toBe(17)
    })

    it("ランク補正で切り捨てたあとにおいかぜを掛けること", () => {
        const attacker = resolveBattlePokemon("attacker", {
            ...hdHippowdon(),
            ranks: { s: -1 },
        })
        expect(
            resolveSpeed(attacker, undefined, { ...noField, tailwind: true }),
        ).toBe(88)
    })
})

/** 補正値を表す固定小数点数の基準値。 */
const MODIFIER_SCALE = 4096
/** 4096 基準で掛け合わせた素早さの補正値の下限。 */
const CHAIN_LOWER_LIMIT = 410

// resolveSpeed はとくせいともちものの倍率の積を一度だけ丸める。1 段ごとに四捨五入して下限を掛ける
// 4096 基準の連鎖と同じ値になるのは、積が 4096 基準で整数になり下限を下回らない間だけ
describe("素早さの倍率のデータ整合性", () => {
    const weatherIds = [
        undefined,
        ...(Object.keys(weathersJson) as WeatherId[]),
    ]
    const terrainIds = [
        undefined,
        ...(Object.keys(terrainsJson) as TerrainId[]),
    ]
    const statuses = [undefined, ...STATUS_CONDITIONS]
    const consumedItems = [false, true]
    const slowStartEndeds = [false, true]

    it("とくせいともちものの倍率の積は4096基準で整数になり下限を下回らないこと", () => {
        const abilityModifiers = new Set(
            (Object.keys(abilitiesJson) as AbilityId[]).flatMap((abilityId) =>
                weatherIds.flatMap((weatherId) =>
                    terrainIds.flatMap((terrainId) =>
                        statuses.flatMap((status) =>
                            consumedItems.flatMap((consumedItem) =>
                                slowStartEndeds.map((slowStartEnded) =>
                                    getSpeedModifierByAbility(abilityId, {
                                        weatherId,
                                        terrainId,
                                        status,
                                        consumedItem,
                                        slowStartEnded,
                                    }),
                                ),
                            ),
                        ),
                    ),
                ),
            ),
        )
        const itemModifiers = new Set(
            (Object.keys(itemsJson) as ItemId[]).map(getSpeedModifierByItem),
        )
        const chains = [...abilityModifiers].flatMap((ability) =>
            [...itemModifiers].map((item) => ability * item * MODIFIER_SCALE),
        )
        expect(
            chains.filter(
                (chain) =>
                    !Number.isInteger(chain) || chain < CHAIN_LOWER_LIMIT,
            ),
        ).toStrictEqual([])
    })
})

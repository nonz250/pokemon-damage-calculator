import { describe, expect, expectTypeOf, it } from "vitest"
import expeteds from "@/data/moves.json"
import typesJson from "@/data/types.json"
import { STATUS_CONDITIONS } from "@/domain/combat-context"
import {
    assumesRepeatedFirstUseDamage,
    type ChangedRank,
    COMBAT_SIDES,
    COMBAT_STAT_KEYS,
    type CombatStatKey,
    type CombatStatRef,
    FIXED_DAMAGE_IDS,
    getAttackStatRef,
    getDefenseStatKey,
    getMoveMatchup,
    getMoves,
    HIT_POWER_FORMULA_IDS,
    hasChanceToDoublePower,
    isMoveCategory,
    MOVE_FLAGS,
    MOVE_RANGES,
    type Move,
    type MoveCategory,
    type MoveFlag,
    type MoveId,
    type Moves,
    POWER_CONDITION_IDS,
    POWER_FORMULA_IDS,
    type PowerFormulaId,
    STATE_CHANGE_TIMINGS,
    STATUS_POWER_SIDES,
} from "@/domain/move"
import { isPokemonId } from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import { TYPELESS, type TypeId } from "@/domain/type"

const STATUS_MOVE_POWER = 0

describe("Move", () => {
    it("分類を物理・特殊・変化の union で表すこと", () => {
        expectTypeOf<Move["category"]>().toEqualTypeOf<MoveCategory>()
        expectTypeOf<MoveCategory>().toEqualTypeOf<
            "physical" | "special" | "status"
        >()
    })
})

describe("getMoves", () => {
    it("ルミナコリジョンのわざ情報が取得できること", () => {
        const id = "Lumina-Crash"
        const luminaCrash = getMoves(id)
        expect(luminaCrash?.type).toBe(expeteds[id].type)
        expect(luminaCrash?.category).toBe(expeteds[id].category)
        expect(luminaCrash?.power).toBe(expeteds[id].power)
    })

    it("わるあがきはタイプを持たない威力 50 の物理の接触技であること", () => {
        const struggle = getMoves("Struggle")
        expect(struggle?.name).toStrictEqual({
            ja: "わるあがき",
            en: "Struggle",
        })
        expect(struggle?.type).toBe(TYPELESS)
        expect(struggle?.category).toBe("physical")
        expect(struggle?.power).toBe(50)
        expect(struggle?.flags).toStrictEqual(["contact"])
    })

    it("せいちょうはチャンピオンズの仕様のくさタイプの変化技であること", () => {
        expect(getMoves("Growth")?.type).toBe("Grass")
        expect(getMoves("Growth")?.category).toBe("status")
    })

    it("ミルクのみはノーマルタイプの変化技であること", () => {
        const milkDrink = getMoves("Milk-Drink")
        expect(milkDrink?.name).toStrictEqual({
            ja: "ミルクのみ",
            en: "Milk Drink",
        })
        expect(milkDrink?.type).toBe("Normal")
        expect(milkDrink?.category).toBe("status")
        expect(milkDrink?.power).toBe(STATUS_MOVE_POWER)
    })

    it("ナイトヘッドは固定ダメージの種別が level であること", () => {
        expect(getMoves("Night-Shade")?.fixedDamage).toBe("level")
    })

    it("カウンターは受けたダメージの2倍の固定ダメージであること", () => {
        expect(getMoves("Counter")?.fixedDamage).toBe("double-damage-taken")
        expect(getMoves("Counter")?.power).toBe(0)
        expect(getMoves("Counter")?.flags).toStrictEqual(["contact"])
    })

    it("ミラーコートも受けたダメージの2倍の固定ダメージであること", () => {
        expect(getMoves("Mirror-Coat")?.fixedDamage).toBe("double-damage-taken")
        expect(getMoves("Mirror-Coat")?.category).toBe("special")
    })

    it("メタルバーストは受けたダメージの1.5倍の固定ダメージであること", () => {
        expect(getMoves("Metal-Burst")?.fixedDamage).toBe(
            "one-and-a-half-damage-taken",
        )
        expect(getMoves("Metal-Burst")?.type).toBe("Steel")
    })

    it("ほうふくも受けたダメージの1.5倍の固定ダメージであること", () => {
        expect(getMoves("Comeuppance")?.fixedDamage).toBe(
            "one-and-a-half-damage-taken",
        )
        expect(getMoves("Comeuppance")?.type).toBe("Dark")
    })

    it("なげつけるは持ち物で威力が決まること", () => {
        expect(getMoves("Fling")?.hitPowerFormula).toBe("held-item")
        expect(getMoves("Fling")?.power).toBe(0)
    })

    it("はきだすはたくわえた回数で威力が決まること", () => {
        expect(getMoves("Spit-Up")?.hitPowerFormula).toBe("stockpile-count")
        expect(getMoves("Spit-Up")?.category).toBe("special")
    })

    it("ふくろだたきは参加者のこうげき種族値で威力が決まること", () => {
        expect(getMoves("Beat-Up")?.hitPowerFormula).toBe("party-base-attack")
        expect(getMoves("Beat-Up")?.hits).toBeUndefined()
    })

    it("ルミナコリジョンは固定ダメージの種別を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.fixedDamage).toBeUndefined()
    })

    it("ハイパーボイスは音の技であること", () => {
        expect(getMoves("Hyper-Voice")?.flags).toStrictEqual(["sound"])
    })

    it("シャドーボールは弾の技であること", () => {
        expect(getMoves("Shadow-Ball")?.flags).toStrictEqual(["bullet"])
    })

    it("ルミナコリジョンはフラグを持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.flags).toBeUndefined()
    })

    it("じしんは全体技であること", () => {
        expect(getMoves("Earthquake")?.range).toBe("all-adjacent")
    })

    it.each([
        "Surf",
        "Teeter-Dance",
        "Corrosive-Gas",
    ] as const)("%s の対象範囲は使ったポケモンを含まないこと", (moveId) => {
        expect(getMoves(moveId)?.range).toBe("all-adjacent")
    })

    it.each([
        "Perish-Song",
        "Teatime",
        "Fairy-Lock",
    ] as const)("%s の対象範囲は使ったポケモンを含むこと", (moveId) => {
        expect(getMoves(moveId)?.range).toBe("all-pokemon")
    })

    it("ハイパーボイスは相手全体技であること", () => {
        expect(getMoves("Hyper-Voice")?.range).toBe("all-foes")
    })

    it("ルミナコリジョンは対象範囲を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.range).toBeUndefined()
    })

    it("フリーズドライはみずへの相性の上書きを持つこと", () => {
        expect(getMoves("Freeze-Dry")?.matchupOverrides).toStrictEqual({
            Water: 2,
        })
    })

    it("フライングプレスはひこうを相性判定に加えること", () => {
        expect(getMoves("Flying-Press")?.extraMatchupTypes).toStrictEqual([
            "Flying",
        ])
    })

    it("サイコカッターは急所ランクを1上げること", () => {
        expect(getMoves("Psycho-Cut")?.criticalStage).toBe(1)
    })

    it("やまあらしは確定急所の段階を持つこと", () => {
        expect(getMoves("Storm-Throw")?.criticalStage).toBe(3)
    })

    it("ルミナコリジョンは急所ランクを持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.criticalStage).toBeUndefined()
    })

    it("つららばりは2〜5回の連続技であること", () => {
        expect(getMoves("Icicle-Spear")?.hits).toStrictEqual({
            min: 2,
            max: 5,
        })
    })

    it("ダブルウイングは2回固定の連続技であること", () => {
        expect(getMoves("Dual-Wingbeat")?.hits).toStrictEqual({
            min: 2,
            max: 2,
        })
    })

    it("トリプルアクセルは1〜3回の連続技で、省略時は3回、1回ごとに威力が上がること", () => {
        expect(getMoves("Triple-Axel")?.hits).toStrictEqual({
            min: 1,
            max: 3,
            default: 3,
        })
        expect(getMoves("Triple-Axel")?.powerIncrement).toBe(20)
    })

    it("ネズミざんは1〜10回の連続技であること", () => {
        expect(getMoves("Population-Bomb")?.hits).toStrictEqual({
            min: 1,
            max: 10,
        })
    })

    it("ルミナコリジョンは連続技でないこと", () => {
        expect(getMoves("Lumina-Crash")?.hits).toBeUndefined()
        expect(getMoves("Lumina-Crash")?.powerIncrement).toBeUndefined()
    })

    it("からげんきは自分の状態異常で威力が2倍になること", () => {
        expect(getMoves("Facade")?.statusPower).toStrictEqual({
            side: "attacker",
            conditions: ["burn", "poison", "badly-poisoned", "paralysis"],
            modifier: 2,
        })
    })

    it("たたりめは相手の状態異常で威力が2倍になること", () => {
        expect(getMoves("Hex")?.statusPower).toStrictEqual({
            side: "defender",
            conditions: [
                "burn",
                "poison",
                "badly-poisoned",
                "paralysis",
                "sleep",
                "freeze",
            ],
            modifier: 2,
        })
    })

    it("ベノムショックは相手のどく・もうどくで威力が2倍になること", () => {
        expect(getMoves("Venoshock")?.statusPower).toStrictEqual({
            side: "defender",
            conditions: ["poison", "badly-poisoned"],
            modifier: 2,
        })
    })

    it("ルミナコリジョンは状態依存の威力を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.statusPower).toBeUndefined()
    })

    it("からげんきはやけどの半減を受けないこと", () => {
        expect(getMoves("Facade")?.ignoresBurn).toBe(true)
    })

    it("ドラゴンクローはやけどの半減を受けること", () => {
        expect(getMoves("Dragon-Claw")?.ignoresBurn).toBeUndefined()
    })

    it("フライングプレスは接触技であること", () => {
        expect(getMoves("Flying-Press")?.flags).toStrictEqual(["contact"])
    })

    it("ドラゴンクローは接触・切る技であること", () => {
        expect(getMoves("Dragon-Claw")?.flags).toStrictEqual([
            "contact",
            "slicing",
        ])
    })

    it("きょけんとつげきは接触技であること", () => {
        expect(getMoves("Glaive-Rush")?.flags).toStrictEqual(["contact"])
    })

    it("かえんほうしゃは接触技でないこと", () => {
        expect(getMoves("Flamethrower")?.flags).toBeUndefined()
    })

    it("のしかかりは接触技であること", () => {
        expect(getMoves("Body-Slam")?.flags).toStrictEqual(["contact"])
    })

    it("のしかかりはちいさくなる状態の相手に2倍になること", () => {
        expect(getMoves("Body-Slam")?.hitsMinimized).toBe(true)
    })

    it("フライングプレスもちいさくなる状態の相手に2倍になること", () => {
        expect(getMoves("Flying-Press")?.hitsMinimized).toBe(true)
    })

    it("ルミナコリジョンはちいさくなる状態の相手に2倍にならないこと", () => {
        expect(getMoves("Lumina-Crash")?.hitsMinimized).toBeUndefined()
    })

    it("アクロバットは持ち物が無いと技威力が2倍になること", () => {
        expect(getMoves("Acrobatics")?.conditionalPower).toStrictEqual({
            condition: "attacker-has-no-item",
            modifier: 2,
        })
        expect(getMoves("Acrobatics")?.flags).toStrictEqual(["contact"])
    })

    it("しっぺがえしは相手より後の攻撃で技威力が2倍になること", () => {
        expect(getMoves("Payback")?.conditionalPower).toStrictEqual({
            condition: "attacker-moves-after-defender",
            modifier: 2,
        })
        expect(getMoves("Payback")?.flags).toStrictEqual(["contact"])
    })

    it("ゆきなだれはこのターンの被弾で技威力が2倍になること", () => {
        expect(getMoves("Avalanche")?.conditionalPower).toStrictEqual({
            condition: "attacker-damaged-this-turn",
            modifier: 2,
        })
        expect(getMoves("Avalanche")?.flags).toStrictEqual(["contact"])
    })

    it("はたきおとすは相手の外せる持ち物で威力補正が1.5倍になること", () => {
        expect(getMoves("Knock-Off")?.conditionalPowerModifier).toStrictEqual({
            condition: "defender-has-removable-item",
            modifier: 1.5,
        })
        expect(getMoves("Knock-Off")?.flags).toStrictEqual(["contact"])
    })

    it("はたきおとすは技威力そのものを変えないこと", () => {
        expect(getMoves("Knock-Off")?.conditionalPower).toBeUndefined()
    })

    it("ソーラービームは日光を遮る天候で威力補正が半減すること", () => {
        expect(getMoves("Solar-Beam")?.conditionalPowerModifier).toStrictEqual({
            condition: "weather-blocks-sunlight",
            modifier: 0.5,
        })
    })

    it("ソーラーブレードも日光を遮る天候で威力補正が半減すること", () => {
        expect(getMoves("Solar-Blade")?.conditionalPowerModifier).toStrictEqual(
            {
                condition: "weather-blocks-sunlight",
                modifier: 0.5,
            },
        )
        expect(getMoves("Solar-Blade")?.flags).toStrictEqual([
            "contact",
            "slicing",
        ])
    })

    it("ソーラービームとソーラーブレードは技威力そのものを変えないこと", () => {
        expect(getMoves("Solar-Beam")?.conditionalPower).toBeUndefined()
        expect(getMoves("Solar-Blade")?.conditionalPower).toBeUndefined()
    })

    it("ワイドフォースはサイコフィールドで威力補正が1.5倍になること", () => {
        expect(
            getMoves("Expanding-Force")?.conditionalPowerModifier,
        ).toStrictEqual({
            condition: "attacker-on-psychic-terrain",
            modifier: 1.5,
        })
    })

    it("ワイドフォースはフィールドが無ければ単体技であること", () => {
        expect(getMoves("Expanding-Force")?.hitsAllFoesOnPsychicTerrain).toBe(
            true,
        )
        expect(getMoves("Expanding-Force")?.range).toBeUndefined()
    })

    it("ライジングボルトは相手がエレキフィールドにいると威力補正が2倍になること", () => {
        expect(
            getMoves("Rising-Voltage")?.conditionalPowerModifier,
        ).toStrictEqual({
            condition: "defender-on-electric-terrain",
            modifier: 2,
        })
    })

    it("だいちのはどうはフィールドでタイプが変わり技威力が2倍になること", () => {
        expect(getMoves("Terrain-Pulse")?.changesTypeByTerrain).toBe(true)
        expect(getMoves("Terrain-Pulse")?.conditionalPower).toStrictEqual({
            condition: "terrain-changes-move-type",
            modifier: 2,
        })
        expect(
            getMoves("Terrain-Pulse")?.conditionalPowerModifier,
        ).toBeUndefined()
    })

    it("ミストバーストはミストフィールドで威力補正が1.5倍になること", () => {
        expect(
            getMoves("Misty-Explosion")?.conditionalPowerModifier,
        ).toStrictEqual({
            condition: "attacker-on-misty-terrain",
            modifier: 1.5,
        })
        expect(getMoves("Misty-Explosion")?.range).toBe("all-adjacent")
    })

    it("Gのちからはじゅうりょくで威力補正が1.5倍になり、技威力は90のままであること", () => {
        const GRAV_APPLE_POWER = 90
        const GRAVITY_POWER_MODIFIER = 1.5
        expect(getMoves("Grav-Apple")?.power).toBe(GRAV_APPLE_POWER)
        expect(getMoves("Grav-Apple")?.conditionalPower).toBeUndefined()
        expect(getMoves("Grav-Apple")?.conditionalPowerModifier).toStrictEqual({
            condition: "gravity-active",
            modifier: GRAVITY_POWER_MODIFIER,
        })
    })

    it("グラススライダーはグラスフィールドの地面で優先度が1上がること", () => {
        expect(getMoves("Grassy-Glide")?.conditionalPriority).toStrictEqual({
            condition: "attacker-on-grassy-terrain",
            bonus: 1,
        })
    })

    it("アイアンローラーはフィールドが無いと失敗すること", () => {
        expect(getMoves("Steel-Roller")?.failsUnless).toBe("terrain-exists")
        expect(getMoves("Steel-Roller")?.power).toBe(130)
    })

    it("いびきは使用者がねむり状態でないと失敗すること", () => {
        expect(getMoves("Snore")?.failsUnless).toBe("attacker-asleep")
    })

    it("もえつきるは使用者が技のタイプを持たないと失敗すること", () => {
        expect(getMoves("Burn-Up")?.failsUnless).toBe("attacker-has-move-type")
        expect(getMoves("Burn-Up")?.type).toBe("Fire")
        expect(getMoves("Burn-Up")?.power).toBe(130)
    })

    it("でんこうそうげきも使用者が技のタイプを持たないと失敗すること", () => {
        expect(getMoves("Double-Shock")?.failsUnless).toBe(
            "attacker-has-move-type",
        )
        expect(getMoves("Double-Shock")?.type).toBe("Electric")
        expect(getMoves("Double-Shock")?.power).toBe(120)
    })

    it("ポルターガイストは相手が持ち物を持たないと失敗すること", () => {
        expect(getMoves("Poltergeist")?.failsUnless).toBe("defender-has-item")
        expect(getMoves("Poltergeist")?.power).toBe(110)
        expect(
            getMoves("Poltergeist")?.conditionalPowerModifier,
        ).toBeUndefined()
    })

    it("レイジングブルはケンタロスのすがたでタイプが変わること", () => {
        expect(getMoves("Raging-Bull")?.typeByPokemon).toStrictEqual({
            "Paldean-Tauros-Combat-Breed": "Fighting",
            "Paldean-Tauros-Blaze-Breed": "Fire",
            "Paldean-Tauros-Aqua-Breed": "Water",
        })
        expect(getMoves("Raging-Bull")?.type).toBe("Normal")
    })

    it("レイジングブルは壁を無視する接触技のままであること", () => {
        expect(getMoves("Raging-Bull")?.ignoresScreens).toBe(true)
        expect(getMoves("Raging-Bull")?.flags).toStrictEqual(["contact"])
        expect(getMoves("Raging-Bull")?.power).toBe(90)
    })

    it("オーラぐるまははらぺこもようであくタイプになること", () => {
        expect(getMoves("Aura-Wheel")?.typeByPokemon).toStrictEqual({
            "Morpeko-Hangry-Mode": "Dark",
        })
        expect(getMoves("Aura-Wheel")?.type).toBe("Electric")
        expect(getMoves("Aura-Wheel")?.power).toBe(110)
    })

    it("アクロバットは威力補正を持たないこと", () => {
        expect(getMoves("Acrobatics")?.conditionalPowerModifier).toBeUndefined()
    })

    it("ふんかは残り HP で技威力が決まること", () => {
        expect(getMoves("Eruption")?.powerFormula).toBe("remaining-hp-ratio")
    })

    it("しおふきも残り HP で技威力が決まること", () => {
        expect(getMoves("Water-Spout")?.powerFormula).toBe("remaining-hp-ratio")
    })

    it("きしかいせいは残り HP の段階で技威力が決まること", () => {
        expect(getMoves("Reversal")?.powerFormula).toBe("remaining-hp-tiers")
        expect(getMoves("Reversal")?.flags).toStrictEqual(["contact"])
    })

    it("じたばたも残り HP の段階で技威力が決まること", () => {
        expect(getMoves("Flail")?.powerFormula).toBe("remaining-hp-tiers")
        expect(getMoves("Flail")?.flags).toStrictEqual(["contact"])
    })

    it("ダメおしは相手がこのターン受けたダメージで技威力が2倍になること", () => {
        expect(getMoves("Assurance")?.conditionalPower).toStrictEqual({
            condition: "defender-damaged-this-turn",
            modifier: 2,
        })
        expect(getMoves("Assurance")?.flags).toStrictEqual(["contact"])
    })

    it("うっぷんばらしはこのターンの能力低下で技威力が2倍になること", () => {
        expect(getMoves("Lash-Out")?.conditionalPower).toStrictEqual({
            condition: "attacker-ranks-lowered-this-turn",
            modifier: 2,
        })
    })

    it("じだんだは前のターンの技の失敗で技威力が2倍になること", () => {
        expect(getMoves("Stomping-Tantrum")?.conditionalPower).toStrictEqual({
            condition: "attacker-move-failed-last-turn",
            modifier: 2,
        })
    })

    it("やけっぱちも前のターンの技の失敗で技威力が2倍になること", () => {
        expect(getMoves("Temper-Flare")?.conditionalPower).toStrictEqual({
            condition: "attacker-move-failed-last-turn",
            modifier: 2,
        })
        expect(getMoves("Temper-Flare")?.type).toBe("Fire")
    })

    it("りんしょうは他のポケモンが先に使うと技威力が2倍になること", () => {
        expect(getMoves("Round")?.conditionalPower).toStrictEqual({
            condition: "move-already-used-this-turn",
            modifier: 2,
        })
        expect(getMoves("Round")?.flags).toStrictEqual(["sound"])
    })

    it("ふんどのこぶしは被弾回数で技威力が上がること", () => {
        expect(getMoves("Rage-Fist")?.powerFormula).toBe("times-hit-total")
        expect(getMoves("Rage-Fist")?.power).toBe(50)
    })

    it("おはかまいりはひんし数で技威力が上がること", () => {
        expect(getMoves("Last-Respects")?.powerFormula).toBe(
            "fainted-allies-total",
        )
        expect(getMoves("Last-Respects")?.power).toBe(50)
    })

    it("はやてがえしは条件による威力変化を持たないこと", () => {
        expect(getMoves("Upper-Hand")?.conditionalPower).toBeUndefined()
        expect(getMoves("Upper-Hand")?.conditionalPowerModifier).toBeUndefined()
        expect(getMoves("Upper-Hand")?.powerFormula).toBeUndefined()
        expect(getMoves("Upper-Hand")?.power).toBe(65)
    })

    it("ルミナコリジョンは条件による威力変化を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.powerFormula).toBeUndefined()
        expect(getMoves("Lumina-Crash")?.conditionalPower).toBeUndefined()
        expect(
            getMoves("Lumina-Crash")?.conditionalPowerModifier,
        ).toBeUndefined()
    })

    it("ジャイロボールは接触・弾の技であること", () => {
        expect(getMoves("Gyro-Ball")?.flags).toStrictEqual([
            "contact",
            "bullet",
        ])
    })

    it("ジャイロボールは素早さの逆比で威力が決まること", () => {
        expect(getMoves("Gyro-Ball")?.powerFormula).toBe("inverse-speed-ratio")
    })

    it("エレキボールは弾の技で素早さ比の段階で威力が決まること", () => {
        expect(getMoves("Electro-Ball")?.flags).toStrictEqual(["bullet"])
        expect(getMoves("Electro-Ball")?.powerFormula).toBe("speed-ratio-tiers")
    })

    it("けたぐりは相手の体重の段階で威力が決まること", () => {
        expect(getMoves("Low-Kick")?.powerFormula).toBe("target-weight-tiers")
        expect(getMoves("Low-Kick")?.flags).toStrictEqual(["contact"])
    })

    it("くさむすびも相手の体重の段階で威力が決まること", () => {
        expect(getMoves("Grass-Knot")?.powerFormula).toBe("target-weight-tiers")
        expect(getMoves("Grass-Knot")?.flags).toStrictEqual(["contact"])
    })

    it("ヘビーボンバーは体重比の段階で威力が決まること", () => {
        expect(getMoves("Heavy-Slam")?.powerFormula).toBe("weight-ratio-tiers")
        expect(getMoves("Heavy-Slam")?.flags).toStrictEqual(["contact"])
    })

    it("ヘビーボンバーはちいさくなる状態の相手に2倍になること", () => {
        expect(getMoves("Heavy-Slam")?.hitsMinimized).toBe(true)
    })

    it("アシストパワーは素の威力20から能力ランクの合計で上がること", () => {
        expect(getMoves("Stored-Power")?.power).toBe(20)
        expect(getMoves("Stored-Power")?.powerFormula).toBe("raised-rank-total")
    })

    it("技データは読み込み時に凍結され、ネストした値まで書き換えられないこと", () => {
        const gyroBall = getMoves("Gyro-Ball") as Move
        const mutableGyroBall = gyroBall as unknown as {
            power: number
            flags?: MoveFlag[]
        }
        expect(() => {
            mutableGyroBall.power = 1
        }).toThrow(TypeError)
        expect(() => mutableGyroBall.flags?.push("sound")).toThrow(TypeError)
        expect(getMoves("Gyro-Ball")).toMatchObject({
            power: 0,
            flags: ["contact", "bullet"],
        })
    })

    it("かみくだくは接触・噛みの技であること", () => {
        expect(getMoves("Crunch")?.flags).toStrictEqual(["contact", "bite"])
    })

    it("かみくだくがちからずくの対象であること", () => {
        expect(getMoves("Crunch")?.sheerForceEligible).toBe(true)
    })

    it("はどうだんは弾・波動の技であること", () => {
        expect(getMoves("Aura-Sphere")?.flags).toStrictEqual([
            "bullet",
            "pulse",
        ])
    })

    it("ドレインパンチは接触・パンチの技であること", () => {
        expect(getMoves("Drain-Punch")?.flags).toStrictEqual([
            "contact",
            "punch",
        ])
    })

    it("サイコカッターは切る技であること", () => {
        expect(getMoves("Psycho-Cut")?.flags).toStrictEqual(["slicing"])
    })

    it("ウェーブタックルは接触・反動の技であること", () => {
        expect(getMoves("Wave-Crash")?.flags).toStrictEqual([
            "contact",
            "recoil",
        ])
    })

    it("ねこだましは接触技であること", () => {
        expect(getMoves("Fake-Out")?.flags).toStrictEqual(["contact"])
    })

    it("かえんほうしゃがちからずくの対象であること", () => {
        expect(getMoves("Flamethrower")?.sheerForceEligible).toBe(true)
    })

    it("ルミナコリジョンがちからずくの対象であること", () => {
        expect(getMoves("Lumina-Crash")?.sheerForceEligible).toBe(true)
    })

    it("ドラゴンクローがちからずくの対象でないこと", () => {
        expect(getMoves("Dragon-Claw")?.sheerForceEligible).toBeUndefined()
    })

    it("うたかたのアリアがちからずくの対象であること", () => {
        expect(getMoves("Sparkling-Aria")?.sheerForceEligible).toBe(true)
    })

    it("ぶきみなじゅもんがちからずくの対象であること", () => {
        expect(getMoves("Eerie-Spell")?.sheerForceEligible).toBe(true)
    })

    it("ウェザーボールは弾の技であること", () => {
        expect(getMoves("Weather-Ball")?.flags).toStrictEqual(["bullet"])
    })

    it("ウェザーボールは天候でタイプが変わること", () => {
        expect(getMoves("Weather-Ball")?.changesTypeByWeather).toBe(true)
    })

    it("ウェザーボールは天候で技威力が2倍になること", () => {
        expect(getMoves("Weather-Ball")?.conditionalPower).toStrictEqual({
            condition: "weather-changes-move-type",
            modifier: 2,
        })
    })

    it("シェルアームズはデータでは接触しない特殊技で、物理技と特殊技の強いほうで計算すること", () => {
        const move = getMoves("Shell-Side-Arm")
        expect(move?.category).toBe("special")
        expect(move?.flags).toBeUndefined()
        expect(move?.usesStrongerCategory).toBe(true)
    })

    it("ボディプレスは攻撃側のぼうぎょをこうげきに使うこと", () => {
        expect(getMoves("Body-Press")?.attackStat).toStrictEqual({
            side: "attacker",
            key: "b",
        })
    })

    it("イカサマは相手のこうげきをこうげきに使うこと", () => {
        expect(getMoves("Foul-Play")?.attackStat).toStrictEqual({
            side: "defender",
            key: "a",
        })
    })

    it("サイコショックは相手のぼうぎょをぼうぎょに使うこと", () => {
        expect(getMoves("Psyshock")?.defenseStat).toBe("b")
    })

    it("ルミナコリジョンは参照する能力値の宣言を持たないこと", () => {
        expect(getMoves("Lumina-Crash")?.attackStat).toBeUndefined()
        expect(getMoves("Lumina-Crash")?.defenseStat).toBeUndefined()
    })

    it("プロトタイプ由来の技はundefinedを返すこと", () => {
        expect(getMoves(uncheckedId("constructor"))).toBe(undefined)
    })

    it("じばく・だいばくはつ・ミストバーストは爆発する技であること", () => {
        expect(getMoves("Self-Destruct")?.flags).toStrictEqual(["explosive"])
        expect(getMoves("Explosion")?.flags).toStrictEqual(["explosive"])
        expect(getMoves("Misty-Explosion")?.flags).toStrictEqual(["explosive"])
    })
})

describe("getMoveMatchup", () => {
    it("フリーズドライはみずに2倍", () => {
        expect(getMoveMatchup(getMoves("Freeze-Dry") as Move, "Water")).toBe(2)
    })

    it("フリーズドライは上書きの無いタイプでは本来のこおり相性になる", () => {
        const freezeDry = getMoves("Freeze-Dry") as Move
        expect(getMoveMatchup(freezeDry, "Ground")).toBe(2)
        expect(getMoveMatchup(freezeDry, "Steel")).toBe(0.5)
    })

    it("フライングプレスはかくとうとひこうの相性を掛け合わせる", () => {
        const flyingPress = getMoves("Flying-Press") as Move
        expect(getMoveMatchup(flyingPress, "Rock")).toBe(1)
        expect(getMoveMatchup(flyingPress, "Grass")).toBe(2)
    })

    it("固有の相性を持たない技は技のタイプの相性そのもの", () => {
        expect(getMoveMatchup(getMoves("Lumina-Crash") as Move, "Steel")).toBe(
            0.5,
        )
    })

    it("0倍の上書きは0倍のまま扱われる", () => {
        const move: Move = {
            ...(getMoves("Lumina-Crash") as Move),
            matchupOverrides: { Normal: 0 },
        }
        expect(getMoveMatchup(move, "Normal")).toBe(0)
    })

    it("ぜったいれいどはこおりタイプに無効", () => {
        expect(getMoveMatchup(getMoves("Sheer-Cold") as Move, "Ice")).toBe(0)
    })

    it("ぜったいれいどは上書きの無いタイプでは本来のこおり相性になる", () => {
        expect(getMoveMatchup(getMoves("Sheer-Cold") as Move, "Dragon")).toBe(2)
    })

    it.each(
        Object.keys(typesJson) as TypeId[],
    )("タイプを持たない技は%sタイプに等倍で当たる", (defenderTypeId) => {
        const move: Move = {
            ...(getMoves("Body-Slam") as Move),
            type: TYPELESS,
        }
        expect(getMoveMatchup(move, defenderTypeId)).toBe(1)
    })

    it("タイプを持たない技にも技固有の相性の上書きは掛かる", () => {
        const move: Move = {
            ...(getMoves("Body-Slam") as Move),
            type: TYPELESS,
            matchupOverrides: { Ghost: 0 },
        }
        expect(getMoveMatchup(move, "Ghost")).toBe(0)
    })
})

// M-C 時点の情報源の技一覧の 510 件と、別の情報源の図鑑で M-D のポケモンだけが覚える 10 件と、
// どのポケモンも習得せずに使うわるあがきの 1 件と、
// M-C 時点の一覧に無く、別の情報源で収録を確かめたミルクのみの 1 件。
// 英語版の一覧にだけある技は、チャンピオンズでどのポケモンも習得しないため投入していない
const REGISTERED_MOVE_COUNT = 522
const MIN_ACCURACY = 1
const MAX_ACCURACY = 100
const ALWAYS_HIT_MOVE_IDS = [
    "Clear-Smog",
    "Shadow-Punch",
    "Smart-Strike",
    "Aerial-Ace",
    "Flower-Trick",
    "Kowtow-Cleave",
    "Aura-Sphere",
    // 命中判定をしないのは本家の仕様による
    "Struggle",
]
// 26 件すべてが固定ダメージか威力の式を持ち、実ダメージが出る
const POWERLESS_ATTACK_MOVE_IDS = [
    "Super-Fang",
    "Final-Gambit",
    "Electro-Ball",
    "Counter",
    "Endeavor",
    "Reversal",
    "Grass-Knot",
    "Low-Kick",
    "Flail",
    "Gyro-Ball",
    "Fissure",
    "Sheer-Cold",
    "Seismic-Toss",
    "Horn-Drill",
    "Night-Shade",
    "Fling",
    "Crush-Grip",
    "Spit-Up",
    "Guillotine",
    "Hard-Press",
    "Heat-Crash",
    "Beat-Up",
    "Heavy-Slam",
    "Comeuppance",
    "Mirror-Coat",
    "Metal-Burst",
]
const STATUS_MOVE_IDS_WITH_RANGE = [
    "Sweet-Scent",
    "String-Shot",
    "Teatime",
    "Fairy-Lock",
    "Corrosive-Gas",
    "Teeter-Dance",
    "Perish-Song",
    "Cotton-Spore",
]

const MIN_HIT_COUNT = 1
const RAISED_CRITICAL_STAGE = 1
const GUARANTEED_CRITICAL_STAGE = 3
// 確率つきの効果 74 件と、命中時に必ず相手へ起きる効果 57 件から、効果を別の項目で
// 表す 4 件と ちからずく の対象外 13 件を除き、対象に入れた 9 件（うち 7 件は推定）を足したもの。
// 対象外のメテオビームとエレクトロビームは、もとの 74 件と 57 件に入っていないので引かない。
// M-D で増えた技からは、追加効果で能力を下げるミストボールとラスターパージの 2 件を足した。
// 当てたときに自分の能力が上がるいっちょうあがりは、本家の仕様で判断して足した
const SHEER_FORCE_MOVE_COUNT = 126
const HIT_POWER_FORMULA_MOVE_IDS: readonly MoveId[] = [
    "Fling",
    "Spit-Up",
    "Beat-Up",
]
const SLICING_MOVE_IDS: readonly MoveId[] = [
    "Aqua-Cutter",
    "Air-Cutter",
    "Air-Slash",
    "Stone-Axe",
    "Slash",
    "Cross-Poison",
    "Psycho-Cut",
    "Razor-Shell",
    "X-Scissor",
    "Shadow-Claw",
    "Sacred-Sword",
    "Solar-Blade",
    "Night-Slash",
    "Aerial-Ace",
    "Kowtow-Cleave",
    "Dragon-Claw",
    "Population-Bomb",
    "Ceaseless-Edge",
    "Dire-Claw",
    "Crush-Claw",
    "Bitter-Blade",
    "Leaf-Blade",
]
// 与えたダメージの割合で自傷する反動技。すてみ の対象
const RECOIL_MOVE_IDS: readonly MoveId[] = [
    "Wave-Crash",
    "Wood-Hammer",
    "Double-Edge",
    "Light-of-Ruin",
    "Flare-Blitz",
    "Brave-Bird",
    "Volt-Tackle",
    "Head-Smash",
    "Wild-Charge",
]
// 外したときに最大 HP の 1/2 を受ける技。反動技ではないが すてみ の対象
const CRASH_MOVE_IDS: readonly MoveId[] = [
    "Axe-Kick",
    "Supercell-Slam",
    "High-Jump-Kick",
]
const GUARANTEED_CRITICAL_MOVE_IDS: readonly MoveId[] = [
    "Frost-Breath",
    "Flower-Trick",
    "Storm-Throw",
]
const MULTI_HIT_MOVE_IDS: readonly MoveId[] = [
    "Tail-Slap",
    "Scale-Shot",
    "Bullet-Seed",
    "Double-Hit",
    "Dual-Wingbeat",
    "Twin-Beam",
    "Icicle-Spear",
    "Triple-Axel",
    "Dragon-Darts",
    "Population-Bomb",
    "Bone-Rush",
    "Pin-Missile",
    "Water-Shuriken",
    "Rock-Blast",
]
const MINIMIZE_DOUBLED_MOVE_IDS: readonly MoveId[] = [
    "Supercell-Slam",
    "Dragon-Rush",
    "Body-Slam",
    "Heat-Crash",
    "Flying-Press",
    "Heavy-Slam",
]
const FIXED_DAMAGE_MOVE_IDS: readonly MoveId[] = [
    "Super-Fang",
    "Final-Gambit",
    "Counter",
    "Endeavor",
    "Fissure",
    "Sheer-Cold",
    "Seismic-Toss",
    "Horn-Drill",
    "Night-Shade",
    "Guillotine",
    "Comeuppance",
    "Mirror-Coat",
    "Metal-Burst",
]
const SCREEN_IGNORING_MOVE_IDS: readonly MoveId[] = [
    "Brick-Break",
    "Psychic-Fangs",
    "Raging-Bull",
]
const DEFENSE_RANK_IGNORING_MOVE_IDS: readonly MoveId[] = [
    "Darkest-Lariat",
    "Sacred-Sword",
]
const PROTECT_IGNORING_MOVE_IDS: readonly MoveId[] = [
    "Phantom-Force",
    "Feint",
    "Future-Sight",
]
const PARENTAL_BOND_IGNORING_MOVE_IDS: readonly MoveId[] = [
    "Dig",
    "Final-Gambit",
    "Electro-Shot",
    "Endeavor",
    "Sky-Attack",
    "Phantom-Force",
    "Self-Destruct",
    "Fissure",
    "Sheer-Cold",
    "Fly",
    "Solar-Beam",
    "Solar-Blade",
    "Explosion",
    "Dive",
    "Horn-Drill",
    "Bounce",
    "Fling",
    "Guillotine",
    "Beat-Up",
    "Future-Sight",
    "Meteor-Beam",
]
// 効果を壁の無視と道具の威力補正で表しているので、出典が「あり(確定)」でも
// ちからずくの対象としては持たない
const PRIMARY_EFFECT_MOVE_IDS: readonly MoveId[] = [
    "Brick-Break",
    "Psychic-Fangs",
    "Knock-Off",
    "Raging-Bull",
]
// バインド・着地・強制交代・とらわれの効果は、出典が「あり(確定)」でも ちからずく の
// 対象外なので持たない。個別に記載があるのは くらいつく・ともえなげ・
// ドラゴンテール で、残りは分類からの推定。
// くちばしキャノンのやけどと、クリアスモッグの能力ランクを戻す効果は、本家の仕様で対象外とする。
// メテオビームとエレクトロビームも、能力が上がるのが当てる前なので、本家の仕様で対象外とする
const SHEER_FORCE_EXCLUDED_MOVE_IDS: readonly MoveId[] = [
    "Whirlpool",
    "Smack-Down",
    "Jaw-Lock",
    "Bind",
    "Sand-Tomb",
    "Circle-Throw",
    "Snap-Trap",
    "Dragon-Tail",
    "Fire-Spin",
    "Wrap",
    "Infestation",
    "Beak-Blast",
    "Clear-Smog",
    "Meteor-Beam",
    "Electro-Shot",
]
// 効果が技の主目的だが、出典が ちからずく の対象としているので持つ。
// キラースピン・サイコノイズ・しおづけ は出典に記載が無く、対象のまま据え置く。
// かげぬい は とらわれ の技だが、出典が個別に対象としており、sheerForceEligible の
// 「とらわれは含めない」の例外として持つ
const PRIMARY_EFFECT_AS_SHEER_FORCE_MOVE_IDS: readonly MoveId[] = [
    "Spirit-Shackle",
    "Stone-Axe",
    "Mortal-Spin",
    "Psychic-Noise",
    "Salt-Cure",
    "Throat-Chop",
    "Ceaseless-Edge",
    "Syrup-Bomb",
]
// 自分の能力上昇も ちからずく の対象になるという出典の規則文からの推定で、技名の
// 記載は無い。出典が個別に否定したらここから外す。スケイルショットは出典が未確定、
// とどめばりは出典に記載が無いので入れない
const SELF_RANK_RAISING_MOVE_IDS: readonly MoveId[] = [
    "Aqua-Step",
    "Aura-Wheel",
    "Trailblaze",
    "Rapid-Spin",
    "Flame-Charge",
    "Psyshield-Bash",
    "Torch-Song",
]
// ゴールドラッシュはチャンピオンズの情報で確かめ、ほかの技は本家の仕様で判断した。どの技も実機では確かめていない
const RANK_CHANGING_MOVES: Readonly<
    Partial<Record<MoveId, readonly ChangedRank[]>>
> = {
    "Draco-Meteor": [{ side: "attacker", key: "c", stages: -2 }],
    Overheat: [{ side: "attacker", key: "c", stages: -2 }],
    "Leaf-Storm": [{ side: "attacker", key: "c", stages: -2 }],
    "Make-It-Rain": [{ side: "attacker", key: "c", stages: -2 }],
    "Torch-Song": [{ side: "attacker", key: "c", stages: 1 }],
    Superpower: [
        { side: "attacker", key: "a", stages: -1 },
        { side: "attacker", key: "b", stages: -1 },
    ],
    "Close-Combat": [
        { side: "attacker", key: "b", stages: -1 },
        { side: "attacker", key: "d", stages: -1 },
    ],
    "Armor-Cannon": [
        { side: "attacker", key: "b", stages: -1 },
        { side: "attacker", key: "d", stages: -1 },
    ],
    "Headlong-Rush": [
        { side: "attacker", key: "b", stages: -1 },
        { side: "attacker", key: "d", stages: -1 },
    ],
    "Clanging-Scales": [{ side: "attacker", key: "b", stages: -1 }],
    "Scale-Shot": [{ side: "attacker", key: "b", stages: -1 }],
    "Psyshield-Bash": [{ side: "attacker", key: "b", stages: 1 }],
    Lunge: [{ side: "defender", key: "a", stages: -1 }],
    "Trop-Kick": [{ side: "defender", key: "a", stages: -1 }],
    "Breaking-Swipe": [{ side: "defender", key: "a", stages: -1 }],
    "Chilling-Water": [{ side: "defender", key: "a", stages: -1 }],
    "Bitter-Malice": [{ side: "defender", key: "a", stages: -1 }],
    "Skitter-Smack": [{ side: "defender", key: "c", stages: -1 }],
    Snarl: [{ side: "defender", key: "c", stages: -1 }],
    "Mystical-Fire": [{ side: "defender", key: "c", stages: -1 }],
    "Struggle-Bug": [{ side: "defender", key: "c", stages: -1 }],
    "Spirit-Break": [{ side: "defender", key: "c", stages: -1 }],
    "Grav-Apple": [{ side: "defender", key: "b", stages: -1 }],
    "Fire-Lash": [{ side: "defender", key: "b", stages: -1 }],
    "Acid-Spray": [{ side: "defender", key: "d", stages: -2 }],
    "Apple-Acid": [{ side: "defender", key: "d", stages: -1 }],
    "Lumina-Crash": [{ side: "defender", key: "d", stages: -2 }],
}
const EXPLOSIVE_MOVE_IDS: readonly MoveId[] = [
    "Self-Destruct",
    "Explosion",
    "Misty-Explosion",
]

// 12 月 2 日のバトルバランス調整で上がった命中率。値は公式のお知らせによる
const DECEMBER_2_ADJUSTED_ACCURACIES: Readonly<
    Partial<Record<MoveId, number>>
> = {
    Screech: 100,
    "Rock-Slide": 95,
    "Steel-Wing": 100,
    "Metal-Sound": 100,
    "Frost-Breath": 100,
}

describe("moves.json のデータ整合性", () => {
    const moves = expeteds as unknown as Moves
    /** 基礎威力の式が技データの威力を入力に使うか。使う式の技は威力を 1 以上、使わない式の技は 0 にする */
    const usesMovePower = {
        "remaining-hp-ratio": true,
        "target-remaining-hp-ratio": false,
        "target-remaining-hp-ratio-120": false,
        "remaining-hp-tiers": false,
        "inverse-speed-ratio": false,
        "speed-ratio-tiers": false,
        "target-weight-tiers": false,
        "weight-ratio-tiers": false,
        "raised-rank-total": true,
        "times-hit-total": true,
        "fainted-allies-total": true,
    } satisfies Record<PowerFormulaId, boolean>

    it("対象範囲を持つ技は回数を持たないこと", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.range !== undefined && move.hits !== undefined,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("対象範囲の値は既知の範囲だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.range !== undefined &&
                    !MOVE_RANGES.includes(move.range),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("状態依存の威力の側は既定の2種類だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.statusPower !== undefined &&
                    !STATUS_POWER_SIDES.includes(move.statusPower.side),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("状態依存の威力の条件は既知の状態異常だけであること", () => {
        const knownConditions: readonly string[] = STATUS_CONDITIONS
        const invalid = Object.entries(moves)
            .filter(([, move]) =>
                (move.statusPower?.conditions ?? []).some(
                    (condition) => !knownConditions.includes(condition),
                ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("技のフラグは既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) =>
                (move.flags ?? []).some((flag) => !MOVE_FLAGS.includes(flag)),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("じゅうりょくで威力が変わる技はGのちからだけであること", () => {
        const boostedByGravity = Object.entries(moves)
            .filter(([, move]) =>
                [move.conditionalPower, move.conditionalPowerModifier].some(
                    (rule) => rule?.condition === "gravity-active",
                ),
            )
            .map(([id]) => id)
        expect(boostedByGravity).toStrictEqual(["Grav-Apple"])
    })

    it("確率で威力が2倍になる技はきまぐレーザーだけで、倍率が2倍であること", () => {
        const POWER_BEFORE_DOUBLING = 80
        const DOUBLE_POWER_MODIFIER = 2
        const doubledByChance = Object.entries(moves)
            .filter(([, move]) => hasChanceToDoublePower(move))
            .map(([id, { power, conditionalPowerModifier }]) => ({
                id,
                power,
                modifier: conditionalPowerModifier?.modifier,
            }))
        expect(doubledByChance).toStrictEqual([
            {
                id: "Fickle-Beam",
                power: POWER_BEFORE_DOUBLING,
                modifier: DOUBLE_POWER_MODIFIER,
            },
        ])
    })

    it("威力の条件は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) =>
                [move.conditionalPower, move.conditionalPowerModifier].some(
                    (rule) =>
                        rule !== undefined &&
                        !POWER_CONDITION_IDS.includes(rule.condition),
                ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("威力の式は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.powerFormula !== undefined &&
                    !POWER_FORMULA_IDS.includes(move.powerFormula),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("発ごとの威力の式は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.hitPowerFormula !== undefined &&
                    !HIT_POWER_FORMULA_IDS.includes(move.hitPowerFormula),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("固定ダメージの種別は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.fixedDamage !== undefined &&
                    !FIXED_DAMAGE_IDS.includes(move.fixedDamage),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it.each(
        POWER_FORMULA_IDS,
    )("威力式 %s を使う技が登録されていること", (formulaId) => {
        expect(
            Object.values(moves).some(
                (move) => move.powerFormula === formulaId,
            ),
        ).toBe(true)
    })

    it.each(
        HIT_POWER_FORMULA_IDS,
    )("発ごとの威力式 %s を使う技が登録されていること", (formulaId) => {
        expect(
            Object.values(moves).some(
                (move) => move.hitPowerFormula === formulaId,
            ),
        ).toBe(true)
    })

    it("技データの威力を使う式の技は威力が1以上であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.powerFormula !== undefined &&
                    usesMovePower[move.powerFormula] &&
                    move.power < 1,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("技データの威力を使わない式の技は威力が0であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.powerFormula !== undefined &&
                    !usesMovePower[move.powerFormula] &&
                    move.power !== 0,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("発ごとの威力の式を持つ技は威力が0であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.hitPowerFormula !== undefined && move.power !== 0,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("12 月 2 日の調整で命中率が上がった技が調整後の値であること", () => {
        const actual = Object.fromEntries(
            Object.keys(DECEMBER_2_ADJUSTED_ACCURACIES).map((id) => [
                id,
                moves[id as MoveId]?.accuracy,
            ]),
        )
        expect(actual).toStrictEqual(DECEMBER_2_ADJUSTED_ACCURACIES)
    })

    it("登録件数がM-Dで使える技の全件であること", () => {
        expect(Object.keys(moves)).toHaveLength(REGISTERED_MOVE_COUNT)
    })

    it("分類が物理・特殊・変化のいずれかであること", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) => !isMoveCategory(move.category))
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("威力が0以上の整数であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) => !Number.isInteger(move.power) || move.power < 0,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("命中率を持つ技は1〜100の整数であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.accuracy !== undefined &&
                    (!Number.isInteger(move.accuracy) ||
                        move.accuracy < MIN_ACCURACY ||
                        move.accuracy > MAX_ACCURACY),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("優先度を持つ技は0でない整数であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.priority !== undefined &&
                    (!Number.isInteger(move.priority) || move.priority === 0),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("条件で上がる優先度は0でない整数であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.conditionalPriority !== undefined &&
                    (!Number.isInteger(move.conditionalPriority.bonus) ||
                        move.conditionalPriority.bonus === 0),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名と英語名が空でないこと", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) => move.name.ja === "" || move.name.en === "")
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名が重複しないこと", () => {
        const names = Object.values(moves).map((move) => move.name.ja)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })

    it("習得せずに使える技がわるあがきだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.usableWithoutLearning !== undefined)
            .map(([id, move]) => [id, move.usableWithoutLearning])
        expect(actual).toStrictEqual([["Struggle", true]])
    })

    it("タイプを持たない技がわるあがきだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.type === TYPELESS)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Struggle"])
    })

    it("命中率を持たない攻撃技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.category !== "status" && move.accuracy === undefined,
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(ALWAYS_HIT_MOVE_IDS)
    })

    it("威力が0の攻撃技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) => move.category !== "status" && move.power === 0,
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(POWERLESS_ATTACK_MOVE_IDS)
    })

    it("対象範囲を持つ変化技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.category === "status" && move.range !== undefined,
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(STATUS_MOVE_IDS_WITH_RANGE)
    })

    it("使ったポケモンを対象に含む技がおちゃかい・フェアリーロック・ほろびのうただけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.range === "all-pokemon")
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Teatime", "Fairy-Lock", "Perish-Song"])
    })

    const idsWithFlag = (flag: MoveFlag) =>
        Object.entries(moves)
            .filter(([, move]) => move.flags?.includes(flag) === true)
            .map(([id]) => id)

    it("連続技の回数が1以上の整数で最小が最大以下であること", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) => {
                const hits = move.hits
                if (hits === undefined) return false
                return (
                    !Number.isInteger(hits.min) ||
                    !Number.isInteger(hits.max) ||
                    hits.min < MIN_HIT_COUNT ||
                    hits.min > hits.max
                )
            })
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("省略時の回数を持つ連続技はトリプルアクセルだけで、回数が範囲の中の整数であること", () => {
        const movesWithDefaultHits = Object.entries(moves).flatMap(
            ([id, { hits }]) =>
                hits?.default === undefined
                    ? []
                    : [{ id, ...hits, default: hits.default }],
        )
        expect(movesWithDefaultHits.map(({ id }) => id)).toStrictEqual([
            "Triple-Axel",
        ])
        for (const hits of movesWithDefaultHits) {
            expect(Number.isInteger(hits.default)).toBe(true)
            expect(hits.default).toBeGreaterThanOrEqual(hits.min)
            expect(hits.default).toBeLessThanOrEqual(hits.max)
        }
    })

    it("威力の式と固定ダメージを持つのが攻撃技だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.category === "status" &&
                    (move.powerFormula !== undefined ||
                        move.fixedDamage !== undefined),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("急所ランクが1か確定の段階だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.criticalStage !== undefined &&
                    move.criticalStage !== RAISED_CRITICAL_STAGE &&
                    move.criticalStage !== GUARANTEED_CRITICAL_STAGE,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("1回ごとの威力の増分を持つ技が連続技であること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.powerIncrement !== undefined &&
                    move.hits === undefined,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("ちからずくの対象が攻撃技だけで値がtrueであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.sheerForceEligible !== undefined &&
                    (move.category === "status" ||
                        move.sheerForceEligible !== true),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("発ごとの威力の式を持つ技が他の威力や発数の規則を持たないこと", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.hitPowerFormula !== undefined &&
                    (move.hits !== undefined ||
                        move.powerIncrement !== undefined ||
                        move.powerFormula !== undefined ||
                        move.conditionalPower !== undefined ||
                        move.fixedDamage !== undefined),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("攻撃技で威力が0なら威力の式か固定ダメージを持つこと", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.category !== "status" &&
                    move.power === 0 &&
                    move.powerFormula === undefined &&
                    move.hitPowerFormula === undefined &&
                    move.fixedDamage === undefined,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("切る技が出典どおりであること", () => {
        expect(idsWithFlag("slicing")).toStrictEqual(SLICING_MOVE_IDS)
    })

    it("反動技が出典どおりであること", () => {
        expect(idsWithFlag("recoil")).toStrictEqual(RECOIL_MOVE_IDS)
    })

    it("外したときに自傷する技が出典どおりであること", () => {
        expect(idsWithFlag("crash")).toStrictEqual(CRASH_MOVE_IDS)
    })

    it("爆発する技が出典どおりであること", () => {
        expect(idsWithFlag("explosive")).toStrictEqual(EXPLOSIVE_MOVE_IDS)
    })

    it("うっぷんばらしが接触技であること", () => {
        expect(getMoves("Lash-Out")?.flags).toStrictEqual(["contact"])
    })

    it("確定急所の技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) => move.criticalStage === GUARANTEED_CRITICAL_STAGE,
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(GUARANTEED_CRITICAL_MOVE_IDS)
    })

    it("連続技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.hits !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(MULTI_HIT_MOVE_IDS)
    })

    it("ちいさくなる状態の相手に2倍になる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.hitsMinimized === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(MINIMIZE_DOUBLED_MOVE_IDS)
    })

    it("固定ダメージを持つ技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.fixedDamage !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(FIXED_DAMAGE_MOVE_IDS)
    })

    it("発ごとの威力の式を持つ技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.hitPowerFormula !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(HIT_POWER_FORMULA_MOVE_IDS)
    })

    it("おやこあいが乗らない技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.ignoresParentalBond === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(PARENTAL_BOND_IGNORING_MOVE_IDS)
    })

    it("物理技と特殊技の強いほうで計算する技はシェルアームズだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.usesStrongerCategory === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Shell-Side-Arm"])
    })

    it("壁を無視する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.ignoresScreens === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(SCREEN_IGNORING_MOVE_IDS)
    })

    it("相手のぼうぎょランクを無視する技がせいなるつるぎとDDラリアットだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.ignoresDefenseRank === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(DEFENSE_RANK_IGNORING_MOVE_IDS)
    })

    it("まもるの効果を受けない攻撃技がゴーストダイブとフェイントとみらいよちだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.ignoresProtect === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(PROTECT_IGNORING_MOVE_IDS)
    })

    it("残り HP の段階で威力が決まる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.powerFormula === "remaining-hp-tiers")
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Reversal", "Flail"])
    })

    it("前のターンの技の失敗で2倍になる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.conditionalPower?.condition ===
                    "attacker-move-failed-last-turn",
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Stomping-Tantrum", "Temper-Flare"])
    })

    it("日光を遮る天候で半減する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.conditionalPowerModifier?.condition ===
                    "weather-blocks-sunlight",
            )
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Solar-Beam", "Solar-Blade"])
    })

    it("フィールドでタイプが変わる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.changesTypeByTerrain === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Terrain-Pulse"])
    })

    it("サイコフィールドで相手全体になる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.hitsAllFoesOnPsychicTerrain === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Expanding-Force"])
    })

    it("相手が2匹いると発を1匹ずつに分ける技がドラゴンアローだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.splitsHitsAmongFoes === true)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Dragon-Darts"])
    })

    it("条件を満たさないと失敗する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.failsUnless !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual([
            "Steel-Roller",
            "Snore",
            "Double-Shock",
            "Poltergeist",
            "Burn-Up",
        ])
    })

    it("条件で優先度が上がる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.conditionalPriority !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Grassy-Glide"])
    })

    it("失敗条件は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.failsUnless !== undefined &&
                    !POWER_CONDITION_IDS.includes(move.failsUnless),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("優先度の条件は既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.conditionalPriority !== undefined &&
                    !POWER_CONDITION_IDS.includes(
                        move.conditionalPriority.condition,
                    ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("使用者でタイプが変わる技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.typeByPokemon !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Aura-Wheel", "Raging-Bull"])
    })

    it("使用者ごとのタイプの対応が登録済みのポケモンだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(([, move]) =>
                Object.keys(move.typeByPokemon ?? {}).some(
                    (id) => !isPokemonId(id),
                ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("ちからずくの対象の攻撃技の件数が出典どおりであること", () => {
        const actual = Object.values(moves).filter(
            (move) => move.sheerForceEligible === true,
        )
        expect(actual).toHaveLength(SHEER_FORCE_MOVE_COUNT)
    })

    it("効果を別の項目で表す技がちからずくの対象でないこと", () => {
        const invalid = PRIMARY_EFFECT_MOVE_IDS.filter(
            (id) => moves[id]?.sheerForceEligible !== undefined,
        )
        expect(invalid).toStrictEqual([])
    })

    it("ちからずくの対象外の技が対象として登録されていないこと", () => {
        const invalid = SHEER_FORCE_EXCLUDED_MOVE_IDS.filter(
            (id) => moves[id]?.sheerForceEligible !== undefined,
        )
        expect(invalid).toStrictEqual([])
    })

    it("効果が技の主目的でも出典どおりちからずくの対象とすること", () => {
        const invalid = PRIMARY_EFFECT_AS_SHEER_FORCE_MOVE_IDS.filter(
            (id) => moves[id]?.sheerForceEligible !== true,
        )
        expect(invalid).toStrictEqual([])
    })

    it("推定でちからずくの対象とした技が対象として登録されていること", () => {
        const invalid = SELF_RANK_RAISING_MOVE_IDS.filter(
            (id) => moves[id]?.sheerForceEligible !== true,
        )
        expect(invalid).toStrictEqual([])
    })

    it("こうげきに使う能力値を宣言する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.attackStat !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Foul-Play", "Body-Press"])
    })

    it("力をためるときに自分の能力が上がる技がメテオビームとエレクトロビームだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.chargeRaisedStat !== undefined)
            .map(([id, move]) => [id, move.chargeRaisedStat])
        expect(actual).toStrictEqual([
            ["Electro-Shot", "c"],
            ["Meteor-Beam", "c"],
        ])
    })

    it("続けて使うと2回目が必ず失敗する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.failsWhenRepeated === true)
            .map(([id]) => id)
        const expected: readonly MoveId[] = [
            "Burn-Up",
            "Double-Shock",
            "Fling",
            "Spit-Up",
            "Steel-Roller",
            "Fake-Out",
            "First-Impression",
        ]
        expect(actual.toSorted()).toStrictEqual(expected.toSorted())
    })

    it("当てると自分のダメージを変える状態が無くなる技が出典どおりであること", () => {
        const actual = Object.fromEntries(
            Object.entries(moves)
                .filter(([, move]) => move.removesOnHit !== undefined)
                .map(([id, move]) => [id, move.removesOnHit]),
        )
        expect(actual).toStrictEqual({
            "Knock-Off": "defender-item",
            "Clear-Smog": "defender-ranks",
            "Ice-Spinner": "terrain",
        })
    })

    it("追加効果で必ず状態異常にする技と状態異常が出典どおりであること", () => {
        const actual = Object.fromEntries(
            Object.entries(moves)
                .filter(([, move]) => move.inflictedStatus !== undefined)
                .map(([id, move]) => [id, move.inflictedStatus]),
        )
        expect(actual).toStrictEqual({
            Nuzzle: "paralysis",
            "Zap-Cannon": "paralysis",
            "Mortal-Spin": "poison",
            Inferno: "burn",
        })
    })

    it("当てると必ずランクが変わる技と能力が出典どおりであること", () => {
        const actual = Object.fromEntries(
            Object.entries(moves)
                .filter(([, move]) => move.changedRanks !== undefined)
                .map(([id, move]) => [id, move.changedRanks]),
        )
        expect(actual).toStrictEqual(RANK_CHANGING_MOVES)
    })

    it("ランクが変わる能力は、側と能力値が既知のもので、空や重複や0段階が無いこと", () => {
        const invalid = Object.entries(moves)
            .filter(([, { changedRanks }]) => {
                if (changedRanks === undefined) return false
                const refs = new Set(
                    changedRanks.map(({ side, key }) => `${side}.${key}`),
                )
                return (
                    refs.size === 0 ||
                    refs.size !== changedRanks.length ||
                    changedRanks.some(
                        ({ side, key, stages }) =>
                            !COMBAT_SIDES.includes(side) ||
                            !COMBAT_STAT_KEYS.includes(key) ||
                            stages === 0,
                    )
                )
            })
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("能力ランクを変える技と状態を無くす技だけが、既知のタイミングを持つこと", () => {
        const invalid = Object.entries(moves)
            .filter(([, { changedRanks, removesOnHit, stateChangeTiming }]) =>
                changedRanks === undefined && removesOnHit === undefined
                    ? stateChangeTiming !== undefined
                    : stateChangeTiming === undefined ||
                      !STATE_CHANGE_TIMINGS.includes(stateChangeTiming),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("効果が最後の攻撃のあとに起きる技は、スケイルショットとはたきおとすだけであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.stateChangeTiming === "last-hit")
            .map(([id]) => id)
        expect(actual.toSorted()).toStrictEqual(["Knock-Off", "Scale-Shot"])
    })

    it("ぼうぎょに使う能力値を宣言する技が出典どおりであること", () => {
        const actual = Object.entries(moves)
            .filter(([, move]) => move.defenseStat !== undefined)
            .map(([id]) => id)
        expect(actual).toStrictEqual(["Psyshock"])
    })

    it("参照する能力値の側が既知の2種類だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.attackStat !== undefined &&
                    !COMBAT_SIDES.includes(move.attackStat.side),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("参照する能力値が既知のものだけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    (move.attackStat !== undefined &&
                        !COMBAT_STAT_KEYS.includes(move.attackStat.key)) ||
                    (move.defenseStat !== undefined &&
                        !COMBAT_STAT_KEYS.includes(move.defenseStat)),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("参照する能力値を宣言するのが攻撃技だけであること", () => {
        const invalid = Object.entries(moves)
            .filter(
                ([, move]) =>
                    move.category === "status" &&
                    (move.attackStat !== undefined ||
                        move.defenseStat !== undefined),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })
})

describe("getAttackStatRef / getDefenseStatKey", () => {
    it("分類が物理の技は攻撃側のこうげきとぼうぎょを使うこと", () => {
        const move = getMoves("Dragon-Claw") as Move
        expect(getAttackStatRef(move)).toStrictEqual({
            side: "attacker",
            key: "a",
        })
        expect(getDefenseStatKey(move)).toBe("b")
    })

    it("分類が特殊の技は攻撃側のとくこうととくぼうを使うこと", () => {
        const move = getMoves("Lumina-Crash") as Move
        expect(getAttackStatRef(move)).toStrictEqual({
            side: "attacker",
            key: "c",
        })
        expect(getDefenseStatKey(move)).toBe("d")
    })

    it("宣言のある技は宣言どおりの能力値を使うこと", () => {
        expect(getAttackStatRef(getMoves("Body-Press") as Move)).toStrictEqual({
            side: "attacker",
            key: "b",
        })
        expect(getAttackStatRef(getMoves("Foul-Play") as Move)).toStrictEqual({
            side: "defender",
            key: "a",
        })
        expect(getDefenseStatKey(getMoves("Psyshock") as Move)).toBe("b")
    })

    it("未知の側を宣言した技は拒否すること", () => {
        const move: Move = {
            ...(getMoves("Body-Press") as Move),
            attackStat: { side: uncheckedId("ally"), key: "b" },
        }
        expect(() => getAttackStatRef(move)).toThrow(
            "Invalid attackStat: ally.b",
        )
    })

    it("未知の能力値を宣言した技のこうげきは拒否すること", () => {
        const move: Move = {
            ...(getMoves("Body-Press") as Move),
            attackStat: {
                side: "attacker",
                key: uncheckedId<CombatStatKey>("h"),
            },
        }
        expect(() => getAttackStatRef(move)).toThrow(
            "Invalid attackStat: attacker.h",
        )
    })

    it("未知の能力値を宣言した技は拒否すること", () => {
        const move: Move = {
            ...(getMoves("Psyshock") as Move),
            defenseStat: uncheckedId<CombatStatKey>("h"),
        }
        expect(() => getDefenseStatKey(move)).toThrow("Invalid defenseStat: h")
    })
})

describe("assumesRepeatedFirstUseDamage", () => {
    it("登録済みの技のうち、使うたびにダメージが必ず変わる15個だけが当てはまること", () => {
        const actual = Object.keys(expeteds).filter((id) =>
            assumesRepeatedFirstUseDamage(getMoves(id as MoveId) as Move),
        )
        const expected: readonly MoveId[] = [
            "Super-Fang",
            "Endeavor",
            "Hard-Press",
            "Crush-Grip",
            "Draco-Meteor",
            "Overheat",
            "Leaf-Storm",
            "Make-It-Rain",
            "Superpower",
            "Torch-Song",
            "Grav-Apple",
            "Fire-Lash",
            "Apple-Acid",
            "Acid-Spray",
            "Lumina-Crash",
        ]
        expect(actual.toSorted()).toStrictEqual(expected.toSorted())
    })

    it.each<[string, MoveId]>([
        ["自分のぼうぎょととくぼうだけが下がるインファイト", "Close-Combat"],
        ["相手のこうげきだけが下がるとびかかる", "Lunge"],
        ["確率で相手のとくぼうが下がるシャドーボール", "Shadow-Ball"],
        ["確率で自分のとくこうが上がるチャージビーム", "Charge-Beam"],
        ["2 回目以降の上昇を確定数が数えているメテオビーム", "Meteor-Beam"],
        [
            "2 回目以降の上昇を確定数が数えているエレクトロビーム",
            "Electro-Shot",
        ],
        ["当たれば相手の残り HP をすべて減らすじわれ", "Fissure"],
        ["使うとひんしになるいのちがけ", "Final-Gambit"],
        ["自分の残り HP で威力が決まるふんか", "Eruption"],
    ])("%sは当てはまらないこと", (_name, moveId) => {
        expect(assumesRepeatedFirstUseDamage(getMoves(moveId) as Move)).toBe(
            false,
        )
    })

    it.each<[string, MoveId, CombatStatRef, boolean]>([
        [
            "ボディプレスで自分のぼうぎょが変わる",
            "Body-Press",
            { side: "attacker", key: "b" },
            true,
        ],
        [
            "ボディプレスで自分のこうげきが変わる",
            "Body-Press",
            { side: "attacker", key: "a" },
            false,
        ],
        [
            "イカサマで相手のこうげきが変わる",
            "Foul-Play",
            { side: "defender", key: "a" },
            true,
        ],
        [
            "イカサマで自分のこうげきが変わる",
            "Foul-Play",
            { side: "attacker", key: "a" },
            false,
        ],
        [
            "サイコショックで相手のぼうぎょが変わる",
            "Psyshock",
            { side: "defender", key: "b" },
            true,
        ],
        [
            "サイコショックで相手のとくぼうが変わる",
            "Psyshock",
            { side: "defender", key: "d" },
            false,
        ],
    ])("分類と違う能力値を使う技は、%sとき、使う能力値かどうかで決まること", (_name, moveId, changedRank, expected) => {
        const move: Move = {
            ...(getMoves(moveId) as Move),
            changedRanks: [{ ...changedRank, stages: -1 }],
        }
        expect(assumesRepeatedFirstUseDamage(move)).toBe(expected)
    })
})

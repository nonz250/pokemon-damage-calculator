import itemsJson from "@/data/items.json"
import {
    type AbilityId,
    doublesBerryEffectByAbility,
    getBerryHpRecoveryByAbility,
    negatesItemByAbility,
    negatesOpponentBerriesByAbility,
} from "@/domain/ability"
import type { Ranks, ResolvedCombatContext } from "@/domain/combat-context"
import { FIRST_HIT_INDEX } from "@/domain/foundation"
import { getDefenseStatKey, type Move } from "@/domain/move"
import type { PokemonId } from "@/domain/pokemon"
import type { KnockOutItem } from "@/domain/roll"
import {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"
import type { TerrainId } from "@/domain/terrain"
import type { FirstInPriorityChance } from "@/domain/turn-order"
import type { TypeId } from "@/domain/type"

export type ItemId = keyof typeof itemsJson

export const isItemId = (value: string): value is ItemId =>
    Object.hasOwn(itemsJson, value)

/** 持ち物ルールが受け取る、検証と既定値の補完を済ませた戦闘状態。 */
export type ItemContext = ResolvedCombatContext

type ModifierHook = (ctx: ItemContext) => number
type DamageModifierHook = (
    ctx: ItemContext,
    typeEffectiveness: number,
) => number
/** hitIndex は 1 回の技の中で何発目か。0 が 1 発目で、連続技やおやこあいの 2 発目以降で増える。 */
type DefenderDamageModifierHook = (
    ctx: ItemContext,
    typeEffectiveness: number,
    hitIndex: number,
) => number
type StageHook = (ctx: ItemContext) => number
type FirstInPriorityChanceHook = (
    ctx: ItemContext,
) => FirstInPriorityChance | undefined
type KnockOutItemHook = (ctx: ItemContext) => KnockOutItem | undefined

interface AttackerItemHooks {
    powerModifier?: ModifierHook
    attackModifier?: ModifierHook
    damageModifier?: DamageModifierHook
    criticalStage?: StageHook
    /** 同じ優先度の中で最初に行動する確率。 */
    firstInPriorityChance?: FirstInPriorityChanceHook
    /** powerModifier を掛けた技で無くなる。 */
    consumedByPowerModifier?: boolean
    /** 同じ技を続けて使う回数で変わる補正が、この回数から変わらなくなる。省略時は回数で変わらない */
    steadyConsecutiveUses?: number
}

interface DefenderItemHooks {
    defenseModifier?: ModifierHook
    /** 受けた発で無くなるもちもの（半減きのみ）の補正。撃破判定は無くなった後の発からこの補正を外すので、無くならないもちものの補正は置かない */
    damageModifier?: DefenderDamageModifierHook
    /** 撃破判定で数える効果。効かせられなければ undefined */
    knockOutItem?: KnockOutItemHook
}

interface ItemHooks {
    attacker?: AttackerItemHooks
    defender?: DefenderItemHooks
    /**
     * 地面にいない扱いになる。攻守どちらの側でも成り立つ性質なのでフックにしない。
     * じめん技が当たらないのは接地していない結果なので、接地判定に任せる
     */
    ungrounded?: boolean
    /** 防御側が持っていて技を受けると無くなる。半減きのみのように補正を掛けて無くなるもちものは damageModifier で表し、ここには書かない */
    lostOnHit?: boolean
    /** 防御側が持っていて効果抜群の技を受けると無くなる。無くなるときに上がる能力は計算に入れない */
    lostOnSuperEffectiveHit?: boolean
    /** 接地しない理由があっても地面にいる扱いになる。攻守どちらの側でも成り立つ性質なのでフックにしない */
    grounded?: boolean
    /** 素早さに掛ける倍率。攻守のどちらで持っても同じに効くので側のフックに分けない */
    speedModifier?: number
    /**
     * このフィールドで能力ランクを上げ、消費される。攻守どちらの側でも発動するのでフックにしない。
     * 持ち物が無くなることがアクロバットやかるわざに効くので、補正ではなく戦闘状態の解決で発動させる
     */
    terrainRankBoost?: {
        readonly terrainId: TerrainId
        readonly rankKey: keyof Ranks
    }
    /** ターン終わりの持ち主の HP の増減。正が回復。持ち主自身の HP に効くので側のフックに分けない */
    endOfTurnHpChange?: (maxHp: number) => number
    /** 持ち主がかけたバインドで、相手がターン終わりに受ける HP の増減を置き換える。相手の最大 HP から決まる */
    bindHpChange?: (boundMaxHp: number) => number
    /** 持ち主が攻撃技を当てるたびの持ち主の HP の増減。 */
    attackHpChange?: (maxHp: number) => number
    /** 持ち主に接触した相手の HP の増減。相手の最大 HP から決まる */
    contactHpChange?: (contactorMaxHp: number) => number
    /** 持ち主がなるとすぐに治し、消費される状態異常。 */
    curedStatuses?: readonly StatusCondition[]
}

/** たつじんのおびが効果抜群の技に掛けるダメージ補正。 */
const EXPERT_BELT_MODIFIER = 4915 / 4096
/** いのちのたまが技に掛けるダメージ補正。 */
const LIFE_ORB_MODIFIER = 5324 / 4096
/** でんきだまがピカチュウの攻撃・特攻に掛ける補正。 */
const LIGHT_BALL_MODIFIER = 2.0
/** ちからのハチマキが物理技に掛ける威力補正。 */
const CATEGORY_BOOST_ITEM_MODIFIER = 4505 / 4096
const NO_POWER_MODIFIER = 1.0
// ダメージ計算式の【1】威力補正の表の値。分数は 1.2 のような小数と一致しない
const TYPE_BOOST_ITEM_MODIFIER = 4915 / 4096
const NORMAL_GEM_MODIFIER = 5325 / 4096
const NO_DAMAGE_MODIFIER = 1.0
/** 半減きのみが受ける技に掛ける【7】ダメージ補正。 */
const RESIST_BERRY_MODIFIER = 2048 / 4096
/** じゅくせいが効いた半減きのみのダメージ補正。効果 2 倍は半減の重ねがけではなく受けるダメージ 1/4 */
const RIPENED_RESIST_BERRY_MODIFIER = 1024 / 4096
// ダメージ計算式の【7】ダメージ補正の表の値。添字が連続使用回数 - 1。表の範囲外（6 回目以降）は上限で頭打ち
const METRONOME_DAMAGE_MODIFIERS: readonly number[] = [
    4096 / 4096,
    4915 / 4096,
    5734 / 4096,
    6553 / 4096,
    7372 / 4096,
]
const METRONOME_MAX_DAMAGE_MODIFIER = 8192 / 4096
const METRONOME_STEADY_CONSECUTIVE_USES = METRONOME_DAMAGE_MODIFIERS.length + 1
const FIRST_CONSECUTIVE_USE = 1
/** ピントレンズが急所ランクに加える補正値。 */
const SCOPE_LENS_CRITICAL_STAGE = 1
/** ながねぎが対象ポケモンの急所ランクに加える補正値。 */
const LEEK_CRITICAL_STAGE = 2
/** ながねぎによる急所ランク補正の対象ポケモン。 */
const LEEK_HOLDERS: PokemonId[] = ["Farfetchd", "Sirfetchd"]
/** せんせいのツメが同じ優先度の中で最初に行動する確率。20% */
const QUICK_CLAW_CHANCE: FirstInPriorityChance = { activations: 1, outOf: 5 }
/** こだわりスカーフが素早さに掛ける倍率。 */
const CHOICE_SCARF_SPEED_MODIFIER = 6144 / 4096
/** こだわりハチマキ・こだわりメガネの攻撃補正。 */
const CHOICE_ITEM_ATTACK_MODIFIER = 6144 / 4096
/** とつげきチョッキの、とくぼうで受ける技への防御補正。 */
const ASSAULT_VEST_DEFENSE_MODIFIER = 6144 / 4096
/** くろいてっきゅうが素早さに掛ける倍率。 */
const IRON_BALL_SPEED_MODIFIER = 2048 / 4096
/** たべのこしがターン終わりに回復する最大 HP の割合の分母。 */
const LEFTOVERS_HEAL_DENOMINATOR = 16
/** しめつけバンドの持ち主がかけたバインドが削る最大 HP の割合の分母。 */
const BINDING_BAND_DENOMINATOR = 6
/** いのちのたまの持ち主が攻撃技を当てるたびに削られる最大 HP の割合の分母。 */
const LIFE_ORB_RECOIL_DENOMINATOR = 10
/** ゴツゴツメットが接触した相手を削る最大 HP の割合の分母。 */
const ROCKY_HELMET_DENOMINATOR = 6
/** きあいのハチマキが倒れる発を耐える通りの数。10% */
const FOCUS_BAND_SURVIVALS = 1
/** きあいのハチマキが耐える確率の分母。 */
const FOCUS_BAND_OUT_OF = 10
/** オボンのみ・オレンのみを食べる残り HP の、最大 HP に対する割合の分母。1/2 以下で食べる */
const HEALING_BERRY_TRIGGER_DENOMINATOR = 2
/** オボンのみが回復する最大 HP の割合の分母。 */
const SITRUS_BERRY_HEAL_DENOMINATOR = 4
/** オレンのみが回復する HP。 */
const ORAN_BERRY_HP_RECOVERY = 10
/** じゅくせいで回復のきのみの回復量に掛ける倍率。 */
const RIPENED_BERRY_HEAL_MULTIPLIER = 2

const typeBoostItemHooks = (typeId: TypeId): ItemHooks => ({
    attacker: {
        powerModifier: ({ move }) =>
            move.type === typeId ? TYPE_BOOST_ITEM_MODIFIER : 1.0,
    },
})

const categoryBoostItemHooks = (category: Move["category"]): ItemHooks => ({
    attacker: {
        powerModifier: ({ move }) =>
            move.category === category ? CATEGORY_BOOST_ITEM_MODIFIER : 1.0,
    },
})

const choiceItemHooks = (category: Move["category"]): ItemHooks => ({
    attacker: {
        attackModifier: ({ move }) =>
            move.category === category ? CHOICE_ITEM_ATTACK_MODIFIER : 1.0,
    },
})

/**
 * きのみの持ち主と相手のとくせいを反映した、半減きのみのダメージ補正を取得する。
 * 持ち主は防御側で、攻撃側の きんちょうかん で発動しなくなり、持ち主の じゅくせい で 1/4 になる。
 * どちらも素のとくせいを読む。かたやぶりは自分が技を出すときだけ相手のとくせいを無視するので、
 * 防御側のかたやぶりでは攻撃側の きんちょうかん は消えない。
 * 半減きのみの効き方を変える判定はこの関数に集める
 */
const resistBerryModifier = (ctx: ItemContext): number => {
    if (negatesOpponentBerriesByAbility(ctx.attacker.abilityId)) return 1.0
    return doublesBerryEffectByAbility(ctx.defender.abilityId)
        ? RIPENED_RESIST_BERRY_MODIFIER
        : RESIST_BERRY_MODIFIER
}

/**
 * 指定タイプの技を効果抜群で受けたときに半減するきのみのフックを生成する。
 * 1 発目で消費されるため、連続技やおやこあいの 2 発目以降には乗らない。
 */
const resistBerryHooks = (typeId: TypeId): ItemHooks => ({
    defender: {
        damageModifier: (ctx, typeEffectiveness, hitIndex) =>
            hitIndex === FIRST_HIT_INDEX &&
            ctx.move.type === typeId &&
            typeEffectiveness > 1.0
                ? resistBerryModifier(ctx)
                : 1.0,
    },
})

/**
 * きのみの持ち主と相手のとくせいを反映した、回復のきのみの撃破判定での効果を返す。
 * 攻撃側の きんちょうかん で食べられず、持ち主の じゅくせい で回復量が 2 倍、ほおぶくろ で最大 HP の 1/3 を足す。
 * どれも技を受けるときの効果ではないので素のとくせいを読む。
 * 最大 HP が小さく発動の HP か回復量が 0 になるなら、食べても何も変わらないので効かない持ち物にする
 */
const healingBerryItem = (
    ctx: ItemContext,
    berryHpRecovery: number,
): KnockOutItem | undefined => {
    if (negatesOpponentBerriesByAbility(ctx.attacker.abilityId))
        return undefined
    const maxHp = ctx.defender.realStats.h
    const triggerHp = Math.floor(maxHp / HEALING_BERRY_TRIGGER_DENOMINATOR)
    // じゅくせいは切り捨てた回復量を 2 倍にする
    const hpRecovery =
        (doublesBerryEffectByAbility(ctx.defender.abilityId)
            ? berryHpRecovery * RIPENED_BERRY_HEAL_MULTIPLIER
            : berryHpRecovery) +
        getBerryHpRecoveryByAbility(ctx.defender.abilityId, maxHp)
    if (triggerHp === 0 || hpRecovery === 0) return undefined
    return { kind: "heal-at-hp", triggerHp, hpRecovery }
}

/** もちものごとのダメージ計算フック。 */
const itemHooks = {
    "Expert-Belt": {
        attacker: {
            damageModifier: (_ctx, typeEffectiveness) =>
                typeEffectiveness > 1.0 ? EXPERT_BELT_MODIFIER : 1.0,
        },
    },
    "Life-Orb": {
        attacker: {
            damageModifier: () => LIFE_ORB_MODIFIER,
        },
        attackHpChange: (maxHp) =>
            -Math.floor(maxHp / LIFE_ORB_RECOIL_DENOMINATOR),
    },
    "Light-Ball": {
        attacker: {
            attackModifier: ({ attacker }) =>
                attacker.pokemonId === "Pikachu" ? LIGHT_BALL_MODIFIER : 1.0,
        },
    },
    "Muscle-Band": categoryBoostItemHooks("physical"),
    "Wise-Glasses": categoryBoostItemHooks("special"),
    "Scope-Lens": {
        attacker: {
            criticalStage: () => SCOPE_LENS_CRITICAL_STAGE,
        },
    },
    Leek: {
        attacker: {
            criticalStage: ({ attacker }) =>
                LEEK_HOLDERS.includes(attacker.pokemonId)
                    ? LEEK_CRITICAL_STAGE
                    : 0,
        },
    },
    "Quick-Claw": {
        attacker: {
            firstInPriorityChance: () => QUICK_CLAW_CHANCE,
        },
    },
    "Air-Balloon": {
        ungrounded: true,
        lostOnHit: true,
    },
    "Weakness-Policy": {
        lostOnSuperEffectiveHit: true,
    },
    "Iron-Ball": {
        grounded: true,
        speedModifier: IRON_BALL_SPEED_MODIFIER,
    },
    "Choice-Scarf": {
        speedModifier: CHOICE_SCARF_SPEED_MODIFIER,
    },
    "Choice-Band": choiceItemHooks("physical"),
    "Choice-Specs": choiceItemHooks("special"),
    "Assault-Vest": {
        defender: {
            defenseModifier: ({ move }) =>
                getDefenseStatKey(move) === "d"
                    ? ASSAULT_VEST_DEFENSE_MODIFIER
                    : 1.0,
        },
    },
    "Silver-Powder": typeBoostItemHooks("Bug"),
    "Metal-Coat": typeBoostItemHooks("Steel"),
    "Soft-Sand": typeBoostItemHooks("Ground"),
    "Hard-Stone": typeBoostItemHooks("Rock"),
    "Miracle-Seed": typeBoostItemHooks("Grass"),
    "Black-Glasses": typeBoostItemHooks("Dark"),
    "Black-Belt": typeBoostItemHooks("Fighting"),
    Magnet: typeBoostItemHooks("Electric"),
    "Mystic-Water": typeBoostItemHooks("Water"),
    "Sharp-Beak": typeBoostItemHooks("Flying"),
    "Poison-Barb": typeBoostItemHooks("Poison"),
    "Never-Melt-Ice": typeBoostItemHooks("Ice"),
    "Spell-Tag": typeBoostItemHooks("Ghost"),
    "Twisted-Spoon": typeBoostItemHooks("Psychic"),
    Charcoal: typeBoostItemHooks("Fire"),
    "Dragon-Fang": typeBoostItemHooks("Dragon"),
    "Silk-Scarf": typeBoostItemHooks("Normal"),
    "Fairy-Feather": typeBoostItemHooks("Fairy"),
    "Normal-Gem": {
        attacker: {
            powerModifier: ({ move }) =>
                move.type === "Normal" ? NORMAL_GEM_MODIFIER : 1.0,
            consumedByPowerModifier: true,
        },
    },
    "Occa-Berry": resistBerryHooks("Fire"),
    "Passho-Berry": resistBerryHooks("Water"),
    "Wacan-Berry": resistBerryHooks("Electric"),
    "Rindo-Berry": resistBerryHooks("Grass"),
    "Yache-Berry": resistBerryHooks("Ice"),
    "Chople-Berry": resistBerryHooks("Fighting"),
    "Kebia-Berry": resistBerryHooks("Poison"),
    "Shuca-Berry": resistBerryHooks("Ground"),
    "Coba-Berry": resistBerryHooks("Flying"),
    "Payapa-Berry": resistBerryHooks("Psychic"),
    "Tanga-Berry": resistBerryHooks("Bug"),
    "Charti-Berry": resistBerryHooks("Rock"),
    "Kasib-Berry": resistBerryHooks("Ghost"),
    "Haban-Berry": resistBerryHooks("Dragon"),
    "Colbur-Berry": resistBerryHooks("Dark"),
    "Babiri-Berry": resistBerryHooks("Steel"),
    "Roseli-Berry": resistBerryHooks("Fairy"),
    // ホズのみだけ効果抜群の条件が無い。ノーマルは効果抜群にならないため
    "Chilan-Berry": {
        defender: {
            damageModifier: (ctx, _typeEffectiveness, hitIndex) =>
                hitIndex === FIRST_HIT_INDEX && ctx.move.type === "Normal"
                    ? resistBerryModifier(ctx)
                    : 1.0,
        },
    },
    Metronome: {
        attacker: {
            damageModifier: ({ attackerConsecutiveUses }) =>
                METRONOME_DAMAGE_MODIFIERS[attackerConsecutiveUses - 1] ??
                METRONOME_MAX_DAMAGE_MODIFIER,
            steadyConsecutiveUses: METRONOME_STEADY_CONSECUTIVE_USES,
        },
    },
    "Electric-Seed": {
        terrainRankBoost: { terrainId: "Electric-Terrain", rankKey: "b" },
    },
    "Grassy-Seed": {
        terrainRankBoost: { terrainId: "Grassy-Terrain", rankKey: "b" },
    },
    "Psychic-Seed": {
        terrainRankBoost: { terrainId: "Psychic-Terrain", rankKey: "d" },
    },
    "Misty-Seed": {
        terrainRankBoost: { terrainId: "Misty-Terrain", rankKey: "d" },
    },
    "Lum-Berry": {
        curedStatuses: STATUS_CONDITIONS,
    },
    "Cheri-Berry": {
        curedStatuses: ["paralysis"],
    },
    "Pecha-Berry": {
        curedStatuses: ["poison", "badly-poisoned"],
    },
    "Rawst-Berry": {
        curedStatuses: ["burn"],
    },
    Leftovers: {
        endOfTurnHpChange: (maxHp) =>
            Math.floor(maxHp / LEFTOVERS_HEAL_DENOMINATOR),
    },
    "Binding-Band": {
        bindHpChange: (boundMaxHp) =>
            -Math.floor(boundMaxHp / BINDING_BAND_DENOMINATOR),
    },
    "Rocky-Helmet": {
        contactHpChange: (contactorMaxHp) =>
            -Math.floor(contactorMaxHp / ROCKY_HELMET_DENOMINATOR),
    },
    "Focus-Sash": {
        defender: {
            knockOutItem: () => ({ kind: "survive-at-full-hp" }),
        },
    },
    "Focus-Band": {
        defender: {
            knockOutItem: () => ({
                kind: "survive-by-chance",
                survivals: FOCUS_BAND_SURVIVALS,
                outOf: FOCUS_BAND_OUT_OF,
            }),
        },
    },
    "Sitrus-Berry": {
        defender: {
            knockOutItem: (ctx) =>
                healingBerryItem(
                    ctx,
                    Math.floor(
                        ctx.defender.realStats.h /
                            SITRUS_BERRY_HEAL_DENOMINATOR,
                    ),
                ),
        },
    },
    "Oran-Berry": {
        defender: {
            knockOutItem: (ctx) =>
                healingBerryItem(ctx, ORAN_BERRY_HP_RECOVERY),
        },
    },
} satisfies Partial<Record<ItemId, ItemHooks>>

const getItemHooks = (itemId: ItemId): ItemHooks | undefined =>
    isItemId(itemId)
        ? (itemHooks as Partial<Record<ItemId, ItemHooks>>)[itemId]
        : undefined

/** itemHooks の 18 件と対で保つ */
export const TYPE_BOOST_ITEM_IDS: readonly ItemId[] = [
    "Silver-Powder",
    "Metal-Coat",
    "Soft-Sand",
    "Hard-Stone",
    "Miracle-Seed",
    "Black-Glasses",
    "Black-Belt",
    "Magnet",
    "Mystic-Water",
    "Sharp-Beak",
    "Poison-Barb",
    "Never-Melt-Ice",
    "Spell-Tag",
    "Twisted-Spoon",
    "Charcoal",
    "Dragon-Fang",
    "Silk-Scarf",
    "Fairy-Feather",
]

/** itemHooks の半減きのみ 17 件と対で保つ */
export const RESIST_BERRY_ITEM_IDS: readonly ItemId[] = [
    "Occa-Berry",
    "Passho-Berry",
    "Wacan-Berry",
    "Rindo-Berry",
    "Yache-Berry",
    "Chople-Berry",
    "Kebia-Berry",
    "Shuca-Berry",
    "Coba-Berry",
    "Payapa-Berry",
    "Tanga-Berry",
    "Charti-Berry",
    "Kasib-Berry",
    "Haban-Berry",
    "Colbur-Berry",
    "Babiri-Berry",
    "Roseli-Berry",
]

interface Item {
    name: { ja: string; en: string }
    /** なげつけるで投げたときの威力。持たない持ち物は投げられない */
    flingPower?: number
}
type Items = Record<ItemId, Item>

/** もちもの ID に対応するもちものデータを取得する。 */
export const getItem = (itemId: ItemId): Item | undefined => {
    const items: Items = itemsJson
    // Object.prototype 由来のキー("constructor" など)をもちものとして拾わないため
    return isItemId(itemId) ? items[itemId] : undefined
}

/** 指定したもちものフックの補正値を取得し、該当しなければ等倍を返す。 */
const callModifier = (
    itemId: ItemId | undefined,
    pick: (hooks: ItemHooks) => ModifierHook | undefined,
    ctx: ItemContext,
): number => {
    if (itemId === undefined) return 1.0
    const hooks = getItemHooks(itemId)
    if (hooks === undefined) return 1.0
    return pick(hooks)?.(ctx) ?? 1.0
}

/** 攻撃側のもちものによる技威力の補正値を取得する。 */
export const getAttackerItemPowerModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.attacker?.powerModifier, ctx)

/** 攻撃側のもちものが、技威力を補正して無くなるか判定する。 */
export const isConsumedByPowerModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
): boolean => {
    if (itemId === undefined) return false
    return (
        getItemHooks(itemId)?.attacker?.consumedByPowerModifier === true &&
        getAttackerItemPowerModifier(itemId, ctx) !== NO_POWER_MODIFIER
    )
}

/** 攻撃側のもちものによる攻撃・特攻の補正値を取得する。 */
export const getAttackerItemAttackModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.attacker?.attackModifier, ctx)

/** 攻撃側のもちものの補正が変わらなくなる、同じ技の連続使用回数を取得する。回数で変わらなければ 1。 */
export const getSteadyConsecutiveUsesByItem = (
    itemId: ItemId | undefined,
): number => {
    if (itemId === undefined) return FIRST_CONSECUTIVE_USE
    return (
        getItemHooks(itemId)?.attacker?.steadyConsecutiveUses ??
        FIRST_CONSECUTIVE_USE
    )
}

/** 攻撃側のもちものによる最終ダメージの補正値を取得する。 */
export const getAttackerItemDamageModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
    typeEffectiveness: number,
) =>
    itemId === undefined
        ? 1.0
        : (getItemHooks(itemId)?.attacker?.damageModifier?.(
              ctx,
              typeEffectiveness,
          ) ?? 1.0)

/** 防御側のもちものによる防御・特防の補正値を取得する。 */
export const getDefenderItemDefenseModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
) => callModifier(itemId, (h) => h.defender?.defenseModifier, ctx)

/**
 * 防御側のもちものによる最終ダメージの補正値を取得する。
 * @param hitIndex 1 回の技の中で何発目か。0 が 1 発目。
 */
export const getDefenderItemDamageModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
    typeEffectiveness: number,
    hitIndex: number,
) =>
    itemId === undefined
        ? 1.0
        : (getItemHooks(itemId)?.defender?.damageModifier?.(
              ctx,
              typeEffectiveness,
              hitIndex,
          ) ?? 1.0)

/** 防御側のもちものが、受ける技のダメージを補正して無くなるか判定する。 */
export const isConsumedByDamageModifier = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
    typeEffectiveness: number,
): boolean =>
    getDefenderItemDamageModifier(
        itemId,
        ctx,
        typeEffectiveness,
        FIRST_HIT_INDEX,
    ) !== NO_DAMAGE_MODIFIER

/** 防御側のもちものの、撃破判定で数える効果を取得する。効かなければ undefined。 */
export const getDefenderKnockOutItem = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
): KnockOutItem | undefined => {
    if (itemId === undefined) return undefined
    return getItemHooks(itemId)?.defender?.knockOutItem?.(ctx)
}

/** 攻撃側のもちものによる急所ランク補正を取得する。 */
export const getAttackerItemCriticalStage = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
): number => {
    if (itemId === undefined) return 0
    return getItemHooks(itemId)?.attacker?.criticalStage?.(ctx) ?? 0
}

/** 攻撃側のもちものが同じ優先度の中で最初に行動する確率を取得する。効果が無ければ undefined。 */
export const getAttackerItemFirstInPriorityChance = (
    itemId: ItemId | undefined,
    ctx: ItemContext,
): FirstInPriorityChance | undefined => {
    if (itemId === undefined) return undefined
    return getItemHooks(itemId)?.attacker?.firstInPriorityChance?.(ctx)
}

export const isUngroundedByItem = (itemId: ItemId | undefined): boolean => {
    if (itemId === undefined) return false
    return getItemHooks(itemId)?.ungrounded === true
}

export const isLostOnHitByItem = (itemId: ItemId | undefined): boolean => {
    if (itemId === undefined) return false
    return getItemHooks(itemId)?.lostOnHit === true
}

export const isLostOnSuperEffectiveHitByItem = (
    itemId: ItemId | undefined,
    typeEffectiveness: number,
): boolean => {
    if (itemId === undefined) return false
    return (
        getItemHooks(itemId)?.lostOnSuperEffectiveHit === true &&
        typeEffectiveness > 1.0
    )
}

export const isGroundedByItem = (itemId: ItemId | undefined): boolean => {
    if (itemId === undefined) return false
    return getItemHooks(itemId)?.grounded === true
}

/** もちものによる素早さの倍率を取得する。 */
export const getSpeedModifierByItem = (itemId: ItemId | undefined): number => {
    if (itemId === undefined) return 1.0
    return getItemHooks(itemId)?.speedModifier ?? 1.0
}

/** このフィールドでもちものが上げる能力を取得する。上げなければ undefined。 */
export const getTerrainBoostedRankKeyByItem = (
    itemId: ItemId | undefined,
    terrainId: TerrainId | undefined,
): keyof Ranks | undefined => {
    if (itemId === undefined || terrainId === undefined) return undefined
    const boost = getItemHooks(itemId)?.terrainRankBoost
    return boost?.terrainId === terrainId ? boost.rankKey : undefined
}

/**
 * ぶきようで効果が消えたあとの、フックが働くもちものを取得する。
 * 「持っているか」だけを見る判定（アクロバット・ポルターガイスト）は itemId を読む
 */
export const resolveEffectiveItemId = (
    abilityId: AbilityId | undefined,
    itemId: ItemId | undefined,
): ItemId | undefined => (negatesItemByAbility(abilityId) ? undefined : itemId)

/** もちものによる、ターン終わりの持ち主の HP の増減を取得する。 */
export const getEndOfTurnHpChangeByItem = (
    itemId: ItemId | undefined,
    maxHp: number,
): number => {
    if (itemId === undefined) return 0
    return getItemHooks(itemId)?.endOfTurnHpChange?.(maxHp) ?? 0
}

/** もちものが置き換える、持ち主がかけたバインドで相手が受ける HP の増減を取得する。置き換えなければ undefined。 */
export const getBindHpChangeByItem = (
    itemId: ItemId | undefined,
    boundMaxHp: number,
): number | undefined => {
    if (itemId === undefined) return undefined
    return getItemHooks(itemId)?.bindHpChange?.(boundMaxHp)
}

/** もちものの持ち主が攻撃技を当てるたびの持ち主の HP の増減を取得する。 */
export const getAttackHpChangeByItem = (
    itemId: ItemId | undefined,
    maxHp: number,
): number => {
    if (itemId === undefined) return 0
    return getItemHooks(itemId)?.attackHpChange?.(maxHp) ?? 0
}

/** もちものの持ち主に接触した相手の HP の増減を取得する。 */
export const getContactHpChangeByItem = (
    itemId: ItemId | undefined,
    contactorMaxHp: number,
): number => {
    if (itemId === undefined) return 0
    return getItemHooks(itemId)?.contactHpChange?.(contactorMaxHp) ?? 0
}

export const curesStatusByItem = (
    itemId: ItemId | undefined,
    status: StatusCondition,
): boolean => {
    if (itemId === undefined) return false
    return getItemHooks(itemId)?.curedStatuses?.includes(status) === true
}

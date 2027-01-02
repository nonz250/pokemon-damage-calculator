import {
    type AbilityId,
    applyTerrainTypesByAbility,
    applyWeightHgByAbility,
    type ContactAbilityChange,
    getAttackerMoveTypeChange,
    getAttackerTypes,
    getAttackerWeatherOverride,
    getWeatherFormIdByAbility,
    ignoresAbilitiesByAbility,
    invertsRankChangesByAbility,
    negatesWeatherByAbility,
    removesContactByAbility,
} from "@/domain/ability"
import { getAttackForm } from "@/domain/attack-form"
import { BASE_DAMAGE_DIVISOR, LEVEL_FACTOR } from "@/domain/foundation"
import { type Gender, isGender } from "@/domain/gender"
import { isGrounded } from "@/domain/grounded"
import {
    getTerrainBoostedRankKeyByItem,
    type ItemId,
    resolveEffectiveItemId,
} from "@/domain/item"
import {
    type CombatSide,
    type CombatStatKey,
    getMoves,
    hasChanceToDoublePower,
    type Move,
    type MoveId,
    type MoveRange,
} from "@/domain/move"
import {
    getPokemonTypes,
    isPokemonId,
    type PokemonId,
    type PokemonReal,
    type StatsValues,
    type WeightHg,
} from "@/domain/pokemon"
import {
    isStatusCondition,
    type StatusCondition,
} from "@/domain/status-condition"
import { getTerrainTypeId, isTerrainId, type TerrainId } from "@/domain/terrain"
import type { TypeId } from "@/domain/type"
import { getWeatherTypeId, isWeatherId, type WeatherId } from "@/domain/weather"

export {
    STATUS_CONDITIONS,
    type StatusCondition,
} from "@/domain/status-condition"

export interface Ranks {
    readonly a?: number
    readonly b?: number
    readonly c?: number
    readonly d?: number
    readonly s?: number
}

/** 省略された能力を 0 で補った能力ランク。 */
export type ResolvedRanks = Required<Ranks>

/** 育成結果に、性別とダメージ計算時点のポケモン単体の状態を加えたもの。 */
export interface BattlePokemon extends PokemonReal {
    /** 省略時は最大 HP。 */
    readonly currentHp?: number | undefined
    readonly status?: StatusCondition | undefined
    /** 省略した能力は 0。フィールドを受け取る計算は、対応するフィールドにいる持ち主のシードを計算の中で発動させるので、シードで変わる分を含めない。こんらんの自傷はフィールドを受け取らないので発動させない。メテオビームのように力をためるときに能力が上がる技は、計算の中で上げるので、ためる前のランクを渡す */
    readonly ranks?: Ranks | undefined
    /** 持っていた道具が無くなった状態。持ち物なしで登場した場合は該当しない */
    readonly consumedItem?: boolean | undefined
    /** 省略時は性別不明。 */
    readonly gender?: Gender | undefined
    /** ねをはる状態。ひこうタイプやふゆうなど接地しない理由があっても接地する */
    readonly ingrained?: boolean | undefined
    /** でんじふゆう状態。地面にいない扱いになるが、じゅうりょく・ねをはる・くろいてっきゅうがあれば接地する */
    readonly magnetRisen?: boolean | undefined
    /** スロースタートの 5 ターンが過ぎて、こうげきと素早さの半減が解除された状態。とくせいがスロースタートでなければ働かない */
    readonly slowStartEnded?: boolean | undefined
}

/** 状態を検証し、省略された値を既定値で補った計算時点のポケモン。 */
export interface ResolvedBattlePokemon extends BattlePokemon {
    readonly currentHp: number
    readonly ranks: ResolvedRanks
    readonly consumedItem: boolean
    /** ぶきようで効果が消えたあとの、フックが働くもちもの。持っているかどうかは itemId を読む */
    readonly effectiveItemId: ItemId | undefined
    readonly [resolvedBattlePokemonBrand]: true
}

/** 技と攻撃側・防御側を共有する戦闘ルールの入力。 */
export interface CombatContext {
    readonly moveId: MoveId
    readonly attacker: BattlePokemon
    readonly defender: BattlePokemon
    /** 防御側がこのターン交代で場に出てきた状態。 */
    readonly defenderSwitchedIn?: boolean
    /** 攻撃側が防御側より後に行動する状態。 */
    readonly attackerMovingAfterDefender?: boolean
    /** 攻撃側がこのターン場の全員の中で最後に行動する状態。相手の交代で最後になった場合も含み、場に 3 体以上いるときは自分が最後でなければ立てない */
    readonly attackerMovingLast?: boolean
    /** 攻撃側がこのターン相手の技でダメージを受けた状態。 */
    readonly attackerDamagedThisTurn?: boolean
    /** 防御側がこのターン既に技のダメージを受けた状態。 */
    readonly defenderDamagedThisTurn?: boolean
    /** 防御側のばけのかわが既に剥がれている状態。省略時は皮が残っている */
    readonly defenderDisguiseBroken?: boolean
    /** 攻撃側がこのターン能力を下げられた状態。 */
    readonly attackerRanksLoweredThisTurn?: boolean
    /** 攻撃側が前のターンに技を失敗した状態。動けなかった場合を含み、まもるで防がれた場合は含まない */
    readonly attackerMoveFailedLastTurn?: boolean
    /** この技をこのターン他のポケモンが先に使った状態。味方でも相手でも数える */
    readonly moveAlreadyUsedThisTurn?: boolean
    /** 確率で威力が 2 倍になる技の威力が、2 倍になった状態 */
    readonly powerDoubled?: boolean
    /** 攻撃側がじゅうでん状態。でんきにかえる でも技の じゅうでん でも同じ状態になるので、とくせいではなく状態で持つ */
    readonly attackerCharged?: boolean
    /** 攻撃側がほのお威力アップ状態。メガシンカでもらいびを失っても残るので、とくせいではなく状態で持つ */
    readonly attackerFireBoosted?: boolean
    /** 攻撃側のリベロ・へんげんじざいがこの登場で発動済みの状態。立てると技のタイプに変えないが、ぎたいのフィールドによる差し替えは止めない */
    readonly attackerLiberoOrProteanUsed?: boolean
    /** 攻撃側の味方にプラスかマイナスのとくせいのポケモンがいる状態。味方の判定はしないので入力で受け取る。 */
    readonly attackerHasPlusMinusAlly?: boolean
    /** 攻撃側の味方にはがねのせいしんのポケモンがいる状態。味方の判定はしないので入力で受け取る。 */
    readonly attackerHasSteelySpiritAlly?: boolean
    /** 攻撃側の味方にきんちょうかんのポケモンがいる状態。味方の判定はしないので入力で受け取る。 */
    readonly attackerHasUnnerveAlly?: boolean
    /** 攻撃側が同じ技を連続で使った回数。省略時は 1 回目。 */
    readonly attackerConsecutiveUses?: number | undefined
    /** 攻撃側がこの戦闘で攻撃技に当たった回数。ダメージが 0 でも数え、みがわりで防いだ分は数えない。省略時は 0 回 */
    readonly attackerTimesHit?: number | undefined
    /** 攻撃側の手持ちでひんしになった数。省略時は 0 */
    readonly attackerFaintedAllies?: number | undefined
    /** 攻撃側がこのターン受けたダメージ。カウンターなら物理技の分というように、その技が反応する分だけを渡す。省略時は 0 */
    readonly attackerDamageTakenThisTurn?: number | undefined
    /** ふくろだたきに参加する手持ち。使用者は状態異常でも参加するため必ず含む。ひんし・状態異常の手持ちを外すのは呼び出し側の責務。省略時は使用者だけ */
    readonly attackerParty?: readonly PokemonId[] | undefined
    /** 攻撃側がたくわえるを使った回数。省略時は 0 */
    readonly attackerStockpileCount?: number | undefined
    /** 攻守以外の場のポケモンが天候の効果を無くすとくせいを持つ状態。ダブルの味方や対象外の相手は判定しないので入力で受け取る。攻守のノーてんきは自分で判定する */
    readonly weatherEffectsNegated?: boolean
    /** 攻守以外の場のポケモンがフェアリーオーラを持つ状態。ダブルの味方や対象外の相手は判定しないので入力で受け取る。攻守のフェアリーオーラは自分で判定する */
    readonly fairyAuraOnField?: boolean
    readonly weatherId?: WeatherId | undefined
    readonly terrainId?: TerrainId | undefined
    /** 場がじゅうりょく状態。ひこうタイプやふゆうなど接地しない理由があっても、場の全員が接地する */
    readonly gravity?: boolean
    /** 攻撃側の場がおいかぜ状態。攻撃側の素早さが 2 倍になる */
    readonly attackerTailwind?: boolean
    /** 防御側の場がおいかぜ状態。防御側の素早さが 2 倍になる */
    readonly defenderTailwind?: boolean
}

/**
 * 入力を検証し、省略値と複数のルールで共有する実効技を一度だけ解決した戦闘状態。
 * 素早さのように一部のルールだけが使う派生値は、使う側で計算する。
 */
export interface ResolvedCombatContext extends CombatContext {
    /** マスターデータ上の、タイプ変換前の技。 */
    readonly baseMove: Move
    /** 物理と特殊の強いほうを使う技の分類、使用者のすがた・天候・フィールド・特性によるタイプ変換と、フィールドによる範囲の変化を反映した技。 */
    readonly move: Move
    readonly moveTypeChangedByWeather: boolean
    readonly moveTypeChangedByTerrain: boolean
    readonly moveTypeChangedByAbility: boolean
    readonly attackerConsecutiveUses: number
    readonly attackerTimesHit: number
    readonly attackerFaintedAllies: number
    readonly attackerDamageTakenThisTurn: number
    readonly attackerParty: readonly PokemonId[]
    readonly attackerStockpileCount: number
    /** とくせいを反映した攻撃側の戦闘中のおもさ。素のおもさは attacker.weightHg に残る */
    readonly attackerWeightHg: WeightHg
    /** とくせいを反映した防御側の戦闘中のおもさ。素のおもさは defender.weightHg に残る */
    readonly defenderWeightHg: WeightHg
    readonly attacker: ResolvedBattlePokemon
    readonly defender: ResolvedBattlePokemon
    /** この技から見える防御側のとくせい。かたやぶりなら undefined。場全体に効くとくせいは defender.abilityId で判定する */
    readonly effectiveDefenderAbilityId: AbilityId | undefined
    /** 技に使う天候。攻撃側がメガソーラーならノーてんきがいてもにほんばれで、ほかの攻撃では fieldWeatherId と同じになる。入力の weatherId と違うことがある */
    readonly weatherId?: WeatherId | undefined
    /** ノーてんきの打ち消しだけを反映した場の天候。メガソーラーは技を使うときだけ晴れとして扱うので反映しない */
    readonly fieldWeatherId: WeatherId | undefined
    readonly [resolvedCombatContextBrand]: true
}

/** 接地の判定が読む、ポケモン単体の状態。 */
export interface GroundedState
    extends Pick<
        BattlePokemon,
        "types" | "itemId" | "ingrained" | "magnetRisen"
    > {
    /** 特性なしなら undefined。 */
    readonly abilityId: AbilityId | undefined
}

/**
 * 相性の計算と、受ける倍率に関わる防御側のフックが読む値。
 * ResolvedCombatContext を求めないのは、受ける倍率だけの計算に戦闘状態の組み立てを強いないため
 */
export interface DefensiveContext
    extends Pick<
        ResolvedCombatContext,
        "move" | "effectiveDefenderAbilityId" | "gravity" | "fairyAuraOnField"
    > {
    readonly attacker: Pick<GroundedState, "abilityId">
    readonly defender: GroundedState &
        Pick<ResolvedBattlePokemon, "currentHp"> & {
            readonly realStats: Pick<StatsValues, "h">
        }
}

/**
 * 未解決の入力を戦闘ルールへ渡す誤りを型で防ぐ、公開しないブランド。
 * スプレッドで写すとブランドも写るため、上書きした値までは保証しない。状態を変えるときは解決関数に入力し直す。
 */
const resolvedBattlePokemonBrand: unique symbol = Symbol(
    "resolvedBattlePokemon",
)
const resolvedCombatContextBrand: unique symbol = Symbol(
    "resolvedCombatContext",
)

/** 戦闘中の現在 HP として有効な最小値。 */
const MINIMUM_CURRENT_HP = 1
/** 同じ技の連続使用回数として有効な最小値。1 回目が 1。 */
const MINIMUM_CONSECUTIVE_USES = 1
/** 戦闘中に数える回数として有効な最小値。 */
const MINIMUM_COUNT = 0
/** ふくろだたきの参加者の人数の最小値。 */
const MINIMUM_PARTY_SIZE = 1
/** ふくろだたきの参加者の人数の最大値。手持ちは 6 匹まで */
const MAXIMUM_PARTY_SIZE = 6
/** たくわえた回数の最小値。 */
const MINIMUM_STOCKPILE_COUNT = 0
/** たくわえた回数の最大値。 */
const MAXIMUM_STOCKPILE_COUNT = 3
/** 能力ランクとして有効な最小段階。 */
const MINIMUM_RANK = -6
/** 能力ランクとして有効な最大段階。 */
const MAXIMUM_RANK = 6
/** 能力ランクを省略したときの段階。 */
const DEFAULT_RANK = 0
/** フィールドで発動したもちものが能力ランクを上げる段階。 */
const TERRAIN_RANK_BOOST_STAGES = 1
/** 力をためる技で、ためるときに上がる段階。 */
const CHARGE_RANK_BOOST_STAGES = 1

/**
 * 能力ランクから補正値を取得する。
 * 正のランクは `(2 + rank) / 2`、負のランクは `2 / (2 + |rank|)` を返す。
 */
export const rankMultiplier = (rank: number): number => {
    if (rank >= 0) return (2 + rank) / 2
    return 2 / (2 + Math.abs(rank))
}

/**
 * 現在 HP の省略値を最大 HP で補い、有効範囲であることを検証する。
 * @throws 整数でない、または 1 から最大 HP の範囲外である場合。
 */
export const resolveCurrentHp = (maxHp: number, currentHp?: number): number => {
    if (currentHp === undefined) return maxHp
    if (
        !Number.isInteger(currentHp) ||
        currentHp < MINIMUM_CURRENT_HP ||
        currentHp > maxHp
    )
        throw new Error(`Invalid currentHp: ${currentHp}`)
    return currentHp
}

/**
 * 同じ技の連続使用回数の省略値を 1 回目で補い、有効範囲であることを検証する。
 * 上限は持たない。回数による補正の頭打ちは補正を掛ける側が決める。
 * @throws 整数でない、または 1 未満である場合。
 */
export const resolveConsecutiveUses = (consecutiveUses?: number): number => {
    if (consecutiveUses === undefined) return MINIMUM_CONSECUTIVE_USES
    if (
        !Number.isInteger(consecutiveUses) ||
        consecutiveUses < MINIMUM_CONSECUTIVE_USES
    )
        throw new Error(`Invalid consecutiveUses: ${consecutiveUses}`)
    return consecutiveUses
}

/**
 * 回数と量の入力の省略値を 0 で補い、有効範囲であることを検証する。
 * 上限は持たない。値による威力やダメージの頭打ちは使う側が持つ。
 * @throws 整数でない、または 0 未満である場合。
 */
const resolveCount = (
    field: "timesHit" | "faintedAllies" | "damageTakenThisTurn",
    count = MINIMUM_COUNT,
): number => {
    if (!Number.isInteger(count) || count < MINIMUM_COUNT)
        throw new Error(`Invalid ${field}: ${count}`)
    return count
}

/**
 * ふくろだたきの参加者を検証し、省略時は使用者だけにする。
 * 使用者は状態異常でも参加するため必ず含む。ひんし・状態異常の手持ちを外すのは呼び出し側の責務。
 * @throws 空である、6 匹を超える、未登録のポケモンを含む、または使用者を含まない場合。
 */
const resolveParty = (
    attackerPokemonId: PokemonId,
    party?: readonly PokemonId[],
): readonly PokemonId[] => {
    if (party === undefined) return [attackerPokemonId]
    if (party.length < MINIMUM_PARTY_SIZE || party.length > MAXIMUM_PARTY_SIZE)
        throw new Error(`Invalid party length: ${party.length}`)
    for (const pokemonId of party) {
        if (!isPokemonId(pokemonId))
            throw new Error(`Invalid party: ${pokemonId}`)
    }
    if (!party.includes(attackerPokemonId))
        throw new Error(`Invalid party: missing ${attackerPokemonId}`)
    return party
}

/**
 * たくわえた回数の省略値を 0 で補い、有効範囲であることを検証する。
 * @throws 整数でない、または 0 から 3 の範囲外である場合。
 */
const resolveStockpileCount = (
    stockpileCount = MINIMUM_STOCKPILE_COUNT,
): number => {
    if (
        !Number.isInteger(stockpileCount) ||
        stockpileCount < MINIMUM_STOCKPILE_COUNT ||
        stockpileCount > MAXIMUM_STOCKPILE_COUNT
    )
        throw new Error(`Invalid stockpileCount: ${stockpileCount}`)
    return stockpileCount
}

/**
 * 指定側の状態異常が既知の値であることを検証する。
 * @throws 未知の状態異常が指定された場合。
 */
const resolveStatus = (
    side: "attacker" | "defender" | "self",
    status?: StatusCondition,
): StatusCondition | undefined => {
    if (status !== undefined && !isStatusCondition(status))
        throw new Error(`Invalid ${side}Status: ${status}`)
    return status
}

/**
 * 指定側の性別が既知の値であることを検証する。
 * @throws 未知の性別が指定された場合。
 */
const resolveGender = (
    side: "attacker" | "defender" | "self",
    gender?: Gender,
): Gender | undefined => {
    if (gender !== undefined && !isGender(gender))
        throw new Error(`Invalid ${side}Gender: ${gender}`)
    return gender
}

/**
 * 持っていた道具が無くなったかを検証し、省略時は未消費にする。
 * @throws 道具が無くなった状態なのに もちもの を持っている場合。
 */
const resolveConsumedItem = (
    side: "attacker" | "defender" | "self",
    pokemon: BattlePokemon,
): boolean => {
    if (pokemon.consumedItem !== true) return false
    // かるわざは新しい道具を持つと解除されるので、両方が立つ状態はない
    if (pokemon.itemId !== undefined)
        throw new Error(
            `Invalid ${side}ConsumedItem: holding ${pokemon.itemId}`,
        )
    return true
}

/**
 * 指定側の能力ランクを 1 つ検証し、省略時は 0 で補う。
 * @throws 能力ランクが整数でない、または -6 から 6 の範囲外である場合。
 */
const resolveRank = (
    side: "attacker" | "defender" | "self",
    key: keyof Ranks,
    rank = DEFAULT_RANK,
): number => {
    if (!Number.isInteger(rank) || rank < MINIMUM_RANK || rank > MAXIMUM_RANK)
        throw new Error(`Invalid ${side}Ranks.${key}: ${rank}`)
    return rank
}

/** 指定側の能力ランクをすべて検証し、省略された能力を 0 で補う。 */
const resolveRanks = (
    side: "attacker" | "defender" | "self",
    ranks?: Ranks,
): ResolvedRanks => ({
    a: resolveRank(side, "a", ranks?.a),
    b: resolveRank(side, "b", ranks?.b),
    c: resolveRank(side, "c", ranks?.c),
    d: resolveRank(side, "d", ranks?.d),
    s: resolveRank(side, "s", ranks?.s),
})

/** ポケモン単体の現在状態を検証し、省略された値を既定値で補う。 */
export const resolveBattlePokemon = (
    side: "attacker" | "defender" | "self",
    pokemon: BattlePokemon,
): ResolvedBattlePokemon => ({
    ...pokemon,
    status: resolveStatus(side, pokemon.status),
    ranks: resolveRanks(side, pokemon.ranks),
    consumedItem: resolveConsumedItem(side, pokemon),
    currentHp: resolveCurrentHp(pokemon.realStats.h, pokemon.currentHp),
    gender: resolveGender(side, pokemon.gender),
    effectiveItemId: resolveEffectiveItemId(pokemon.abilityId, pokemon.itemId),
    [resolvedBattlePokemonBrand]: true,
})

/** もちものを失ったあとのポケモン。はじめから持っていなければ同じ参照を返す */
export const loseItem = (pokemon: BattlePokemon): BattlePokemon => {
    if (pokemon.itemId === undefined) return pokemon
    const { itemId: _lostItemId, ...withoutItem } = pokemon
    return { ...withoutItem, consumedItem: true }
}

/** ポケモン単体の状態を解決し、このフィールドで発動するもちものを持っていれば、発動して消費した状態に解決し直す。 */
export const resolveBattlePokemonWithTerrain = (
    side: "attacker" | "defender",
    pokemon: BattlePokemon,
    terrainId: TerrainId | undefined,
): ResolvedBattlePokemon => {
    const resolved = resolveBattlePokemon(side, pokemon)
    const rankKey = getTerrainBoostedRankKeyByItem(
        resolved.effectiveItemId,
        terrainId,
    )
    if (rankKey === undefined) return resolved
    const stages = invertsRankChangesByAbility(resolved.abilityId)
        ? -TERRAIN_RANK_BOOST_STAGES
        : TERRAIN_RANK_BOOST_STAGES
    const changedRank = resolved.ranks[rankKey] + stages
    if (changedRank < MINIMUM_RANK || changedRank > MAXIMUM_RANK)
        return resolved
    return resolveBattlePokemon(side, {
        ...loseItem(resolved),
        ranks: { ...resolved.ranks, [rankKey]: changedRank },
    })
}

/** 技が力をためるときに自分の能力を上げていれば、上がったあとの状態に解決し直す。上限と下限で止まる。 */
const applyChargeRankBoost = (
    attacker: ResolvedBattlePokemon,
    move: Move,
): ResolvedBattlePokemon => {
    const rankKey = move.chargeRaisedStat
    if (rankKey === undefined) return attacker
    const stages = invertsRankChangesByAbility(attacker.abilityId)
        ? -CHARGE_RANK_BOOST_STAGES
        : CHARGE_RANK_BOOST_STAGES
    const changedRank = Math.min(
        Math.max(attacker.ranks[rankKey] + stages, MINIMUM_RANK),
        MAXIMUM_RANK,
    )
    return resolveBattlePokemon("attacker", {
        ...attacker,
        ranks: { ...attacker.ranks, [rankKey]: changedRank },
    })
}

/** 解決済みの戦闘状態から、指定した側の能力ランクを stages 段階変えた状態を返す。上限と下限で止まり、変わらなければ同じ参照を返す。 */
export const changeRank = (
    ctx: ResolvedCombatContext,
    side: CombatSide,
    rankKey: keyof Ranks,
    stages: number,
): ResolvedCombatContext => {
    const pokemon = ctx[side]
    const changedRank = Math.min(
        Math.max(pokemon.ranks[rankKey] + stages, MINIMUM_RANK),
        MAXIMUM_RANK,
    )
    if (changedRank === pokemon.ranks[rankKey]) return ctx
    return {
        ...ctx,
        // 技の分類は両者のランクから導くが、技を使う時点で 1 回だけ決めるので、発ごとのランクの変化では決め直さない。ランクの変わる側だけを解決し直す
        [side]: resolveBattlePokemon(side, {
            ...pokemon,
            ranks: { ...pokemon.ranks, [rankKey]: changedRank },
        }),
    }
}

export const changeAttackerHp = (
    ctx: ResolvedCombatContext,
    currentHp: number,
): ResolvedCombatContext => ({
    ...ctx,
    attacker: resolveBattlePokemon("attacker", { ...ctx.attacker, currentHp }),
})

export const burnAttacker = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => ({
    ...ctx,
    attacker: resolveBattlePokemon("attacker", {
        ...ctx.attacker,
        status: "burn",
    }),
})

/**
 * 解決済みの戦闘状態から、接触で攻撃側のとくせいが変わった状態を返す。変わらなければ同じ参照を返す。
 * resolveCombatContext からやり直すと、スキン系のとくせいで変わった技のタイプまで戻り、2 発目がゴーストタイプに効かなくなる
 */
export const changeAbilitiesOnContact = (
    ctx: ResolvedCombatContext,
    change: ContactAbilityChange,
): ResolvedCombatContext => {
    const { attacker, defender } = ctx
    const attackerAbilityId = defender.abilityId
    if (attackerAbilityId === attacker.abilityId) return ctx
    const defenderAbilityId =
        change === "swap" ? attacker.abilityId : defender.abilityId
    return {
        ...ctx,
        attacker: resolveBattlePokemon("attacker", {
            ...attacker,
            abilityId: attackerAbilityId,
        }),
        defender: resolveBattlePokemon("defender", {
            ...defender,
            abilityId: defenderAbilityId,
        }),
        effectiveDefenderAbilityId: ignoresAbilitiesByAbility(attackerAbilityId)
            ? undefined
            : defenderAbilityId,
    }
}

export const consumeAttackerItem = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => ({
    ...ctx,
    attacker: resolveBattlePokemon("attacker", loseItem(ctx.attacker)),
})

/**
 * 場の天候が変わった状態を返す。天候の効果が消えているときや、もとから同じ天候のときは同じ参照を返す。
 * 技のタイプとてんきやの姿は技を使う時点で決まるので、天候の補正だけが変わるよう、resolveCombatContext からやり直さない
 */
export const changeWeather = (
    ctx: ResolvedCombatContext,
    newWeatherId: WeatherId,
): ResolvedCombatContext => {
    const weather = resolveWeather(ctx, newWeatherId)
    return weather.fieldWeatherId === ctx.fieldWeatherId
        ? ctx
        : { ...ctx, ...weather }
}

/**
 * フィールドが変わり、対応するシードが発動した状態を返す。もとから同じフィールドなら同じ参照を返す。
 * 技のタイプとぎたいのタイプは技を使う時点で決まるので、resolveCombatContext からやり直さない
 */
export const changeTerrain = (
    ctx: ResolvedCombatContext,
    terrainId: TerrainId | undefined,
): ResolvedCombatContext =>
    terrainId === ctx.terrainId
        ? ctx
        : {
              ...ctx,
              terrainId,
              attacker: resolveBattlePokemonWithTerrain(
                  "attacker",
                  ctx.attacker,
                  terrainId,
              ),
              defender: resolveBattlePokemonWithTerrain(
                  "defender",
                  ctx.defender,
                  terrainId,
              ),
          }

export const changeDefenderTypes = (
    ctx: ResolvedCombatContext,
    types: readonly TypeId[],
): ResolvedCombatContext => ({
    ...ctx,
    defender: resolveBattlePokemon("defender", { ...ctx.defender, types }),
})

export const changeDefenderStatus = (
    ctx: ResolvedCombatContext,
    status: StatusCondition | undefined,
): ResolvedCombatContext => ({
    ...ctx,
    defender: resolveBattlePokemon("defender", { ...ctx.defender, status }),
})

export const loseDefenderItem = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => ({
    ...ctx,
    defender: resolveBattlePokemon("defender", loseItem(ctx.defender)),
})

export const markDefenderDamaged = (
    ctx: ResolvedCombatContext,
): ResolvedCombatContext => ({ ...ctx, defenderDamagedThisTurn: true })

/** ワイドフォースがサイコフィールドで広がったあとの範囲。 */
const TERRAIN_WIDENED_RANGE: MoveRange = "all-foes"

// 分類を比べる値にはランクだけを反映する。とくせい・もちものの補正を入れると、こだわりハチマキやファーコートで分類が入れ替わってしまう
const rankedStatOf = (
    pokemon: ResolvedBattlePokemon,
    key: CombatStatKey,
): number =>
    Math.floor(pokemon.realStats[key] * rankMultiplier(pokemon.ranks[key]))

const categoryStrengthOf = (power: number, attack: number, defense: number) =>
    Math.floor(
        Math.floor((LEVEL_FACTOR * power * attack) / defense) /
            BASE_DAMAGE_DIVISOR,
    )

const resolveStrongerCategory = (
    baseMove: Move,
    attacker: ResolvedBattlePokemon,
    defender: ResolvedBattlePokemon,
): Move => {
    if (baseMove.usesStrongerCategory !== true) return baseMove
    const physical = categoryStrengthOf(
        baseMove.power,
        rankedStatOf(attacker, "a"),
        rankedStatOf(defender, "b"),
    )
    const special = categoryStrengthOf(
        baseMove.power,
        rankedStatOf(attacker, "c"),
        rankedStatOf(defender, "d"),
    )
    // 等しいと実機では分類がランダムに決まるが、計算を 1 通りにするためデータの分類のままにする
    if (physical <= special) return baseMove
    return {
        ...baseMove,
        category: "physical",
        flags: [...(baseMove.flags ?? []), "contact"],
    }
}

/** 分類、使用者のすがた、天候・フィールド、次に攻撃側特性の順で技の実効分類・タイプ・旗・範囲を解決する。 */
const resolveEffectiveMove = (
    ctx: CombatContext,
    baseMove: Move,
    attacker: ResolvedBattlePokemon,
    defender: ResolvedBattlePokemon,
) => {
    const categoryMove = resolveStrongerCategory(baseMove, attacker, defender)
    // Object.prototype 由来のキー("constructor" など)を使用者として拾わないため
    const formTypeId =
        baseMove.typeByPokemon !== undefined &&
        Object.hasOwn(baseMove.typeByPokemon, ctx.attacker.pokemonId)
            ? baseMove.typeByPokemon[ctx.attacker.pokemonId]
            : undefined
    const formMove =
        formTypeId === undefined
            ? categoryMove
            : { ...categoryMove, type: formTypeId }
    const weatherTypeId =
        baseMove.changesTypeByWeather === true && ctx.weatherId !== undefined
            ? getWeatherTypeId(ctx.weatherId)
            : undefined
    const moveTypeChangedByWeather = weatherTypeId !== undefined
    const weatherMove = moveTypeChangedByWeather
        ? { ...formMove, type: weatherTypeId }
        : formMove
    const terrainTypeId =
        baseMove.changesTypeByTerrain === true &&
        ctx.terrainId !== undefined &&
        isGrounded(ctx.attacker, ctx.attacker.abilityId, ctx.gravity === true)
            ? getTerrainTypeId(ctx.terrainId)
            : undefined
    const moveTypeChangedByTerrain = terrainTypeId !== undefined
    const terrainMove = moveTypeChangedByTerrain
        ? { ...weatherMove, type: terrainTypeId }
        : weatherMove
    // 使用者のすがた・天候・フィールドでノーマル以外になった技にはスキン系特性を適用しない。
    // ウェザーボールとだいちのはどうは、天候やフィールドが無くてノーマルタイプのままでも、とくせいではタイプを変えない
    const abilityChange =
        baseMove.changesTypeByWeather === true ||
        baseMove.changesTypeByTerrain === true
            ? undefined
            : getAttackerMoveTypeChange(ctx.attacker.abilityId, terrainMove)
    const moveTypeChangedByAbility = abilityChange !== undefined
    const typedMove = moveTypeChangedByAbility
        ? { ...terrainMove, type: abilityChange.typeId }
        : terrainMove
    const flags = typedMove.flags
    // 接触を読むフックはすべてこの実効技を見るので、ここで外すと もふもふ・はどうのぼうご に一括で効く
    const reachMove =
        removesContactByAbility(ctx.attacker.abilityId) &&
        flags?.includes("contact")
            ? {
                  ...typedMove,
                  flags: flags.filter((flag) => flag !== "contact"),
              }
            : typedMove
    const move =
        reachMove.hitsAllFoesOnPsychicTerrain === true &&
        ctx.terrainId === "Psychic-Terrain" &&
        isGrounded(ctx.attacker, ctx.attacker.abilityId, ctx.gravity === true)
            ? { ...reachMove, range: TERRAIN_WIDENED_RANGE }
            : reachMove
    return {
        move,
        moveTypeChangedByWeather,
        moveTypeChangedByTerrain,
        moveTypeChangedByAbility,
    }
}

const resolveWeatherFormTypes = (
    pokemon: ResolvedBattlePokemon,
    fieldWeatherId: WeatherId | undefined,
): readonly TypeId[] => {
    const formId = getWeatherFormIdByAbility(
        pokemon.abilityId,
        pokemon.pokemonId,
        fieldWeatherId,
    )
    if (formId === undefined) return pokemon.types
    return getPokemonTypes(formId) ?? pokemon.types
}

const resolveWeather = (
    ctx: CombatContext,
    newWeatherId: WeatherId | undefined,
): Pick<ResolvedCombatContext, "weatherId" | "fieldWeatherId"> => {
    // 場全体に効くとくせいなので、かたやぶりの effectiveDefenderAbilityId ではなく防御側の素のとくせいを読む
    const weatherNegated =
        ctx.weatherEffectsNegated === true ||
        negatesWeatherByAbility(ctx.attacker.abilityId) ||
        negatesWeatherByAbility(ctx.defender.abilityId)
    const fieldWeatherId = weatherNegated ? undefined : newWeatherId
    return {
        weatherId:
            getAttackerWeatherOverride(ctx.attacker.abilityId) ??
            fieldWeatherId,
        fieldWeatherId,
    }
}

/**
 * 戦闘コンテキストと各ポケモンの現在状態を検証し、省略された値を既定値で補う。
 * 入力は複製も凍結もしない。計算中に共有するマスターデータ（技・種族）は読み込み時に凍結している。
 */
export const resolveCombatContext = (
    ctx: CombatContext,
): ResolvedCombatContext => {
    const baseMove = getMoves(ctx.moveId)
    if (baseMove === undefined) throw new Error(`Invalid moveId: ${ctx.moveId}`)
    if (ctx.weatherId !== undefined && !isWeatherId(ctx.weatherId))
        throw new Error(`Invalid weatherId: ${ctx.weatherId}`)
    if (ctx.terrainId !== undefined && !isTerrainId(ctx.terrainId))
        throw new Error(`Invalid terrainId: ${ctx.terrainId}`)
    if (ctx.powerDoubled === true && !hasChanceToDoublePower(baseMove))
        throw new Error("Invalid isPowerDoubled: no chance to double")

    const { weatherId, fieldWeatherId } = resolveWeather(ctx, ctx.weatherId)
    const weatherContext = { ...ctx, weatherId }

    const attackForm = getAttackForm(ctx.attacker, ctx.moveId)
    const attacker = applyChargeRankBoost(
        resolveBattlePokemonWithTerrain(
            "attacker",
            // pokemonId まで変えると、ふくろだたきの参加者に書いた元の姿が使用者と認められなくなる
            attackForm === undefined
                ? ctx.attacker
                : { ...ctx.attacker, realStats: attackForm.realStats },
            ctx.terrainId,
        ),
        baseMove,
    )
    const defender = resolveBattlePokemonWithTerrain(
        "defender",
        ctx.defender,
        ctx.terrainId,
    )
    const {
        move,
        moveTypeChangedByWeather,
        moveTypeChangedByTerrain,
        moveTypeChangedByAbility,
    } = resolveEffectiveMove(weatherContext, baseMove, attacker, defender)
    const attackerTypes = getAttackerTypes(attacker.abilityId, {
        move,
        types: attacker.types,
        liberoOrProteanUsed: ctx.attackerLiberoOrProteanUsed === true,
    })
    const effectiveDefenderAbilityId = ignoresAbilitiesByAbility(
        attacker.abilityId,
    )
        ? undefined
        : defender.abilityId

    return {
        ...weatherContext,
        fieldWeatherId,
        baseMove,
        move,
        moveTypeChangedByWeather,
        moveTypeChangedByTerrain,
        moveTypeChangedByAbility,
        attackerConsecutiveUses: resolveConsecutiveUses(
            ctx.attackerConsecutiveUses,
        ),
        attackerTimesHit: resolveCount("timesHit", ctx.attackerTimesHit),
        attackerFaintedAllies: resolveCount(
            "faintedAllies",
            ctx.attackerFaintedAllies,
        ),
        attackerDamageTakenThisTurn: resolveCount(
            "damageTakenThisTurn",
            ctx.attackerDamageTakenThisTurn,
        ),
        attackerParty: resolveParty(ctx.attacker.pokemonId, ctx.attackerParty),
        attackerStockpileCount: resolveStockpileCount(
            ctx.attackerStockpileCount,
        ),
        attackerWeightHg: applyWeightHgByAbility(
            attacker.abilityId,
            attacker.weightHg,
        ),
        defenderWeightHg: applyWeightHgByAbility(
            effectiveDefenderAbilityId,
            defender.weightHg,
        ),
        // メガソーラーは場の天候を変えないので、姿は weatherId ではなく fieldWeatherId で決める
        attacker: {
            ...attacker,
            types: applyTerrainTypesByAbility(
                attacker.abilityId,
                attackerTypes ??
                    resolveWeatherFormTypes(attacker, fieldWeatherId),
                ctx.terrainId,
            ),
        },
        defender: {
            ...defender,
            // ぎたいとてんきやは技を受ける前にタイプが変わっているので、かたやぶりの技でも元のタイプに戻らない
            types: applyTerrainTypesByAbility(
                defender.abilityId,
                resolveWeatherFormTypes(defender, fieldWeatherId),
                ctx.terrainId,
            ),
        },
        effectiveDefenderAbilityId,
        [resolvedCombatContextBrand]: true,
    }
}

/** 防御側の単一タイプに対する相性を書き換えるための入力。 */
export interface TypeMatchupContext {
    move: Move
    defenderTypeId: TypeId
    matchup: number
}

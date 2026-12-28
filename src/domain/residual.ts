import {
    type AbilityId,
    blocksIndirectDamageByAbility,
    curesStatusAtEndOfTurnByAbility,
    getContactHpChangeByAbility,
    getStatusHpChangeByAbility,
    getWeatherHpChangeByAbility,
    ignoresSandstormByAbility,
    removesAddedEffectsByAbility,
    removesContactByAbility,
} from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { isGrounded } from "@/domain/grounded"
import {
    getAttackHpChangeByItem,
    getBindHpChangeByItem,
    getContactHpChangeByItem,
    getEndOfTurnHpChangeByItem,
    type ItemId,
} from "@/domain/item"
import type { StatusCondition } from "@/domain/status-condition"
import { GRASSY_TERRAIN_ID } from "@/domain/terrain"
import { getTypeMatchup, type TypeId } from "@/domain/type"

/**
 * 撃破判定に定数ダメージを入れるときの入力。
 * 天候・フィールド・状態異常・もちもの・とくせいによるものは計算の入力から判定するので、ここには新しく要るものだけを持つ
 */
export interface ResidualDamageInput {
    /** 防御側がステルスロックのある場に出てくる。1 回目の使用の前に受けるので、撃破判定の HP には場に出る前の HP を渡す。すでに場にいる防御側には渡さない。メガシンカ後の姿の防御側は、メガシンカしてから引っ込めて出し直す場面としてその姿で受ける。場に出てからメガシンカする防御側は、メガシンカ前の姿で受けたあとの HP を撃破判定の HP に渡し、これを渡さない */
    readonly stealthRock?: boolean
    /** 防御側が出てくる場のまきびしの層の数。0 以上 3 以下の整数で、省略時は 0。1 回目の使用の前に受けるので、撃破判定の HP には場に出る前の HP を渡す。すでに場にいる防御側には渡さない。メガシンカ後の姿の防御側は、メガシンカしてから引っ込めて出し直す場面としてその姿で受ける。場に出てからメガシンカする防御側は、メガシンカ前の姿で受けたあとの HP を撃破判定の HP に渡し、これを渡さない */
    readonly spikesLayers?: number
    /** もうどくの防御側が、1 回目の使用のあとのターン終わりに何ターン目のダメージを受けるか。1 以上 15 以下の整数で、もうどくのときだけ渡す。省略時は 1 */
    readonly toxicTurns?: number
    /** 防御側が攻撃側にバインド状態にされている。 */
    readonly bound?: boolean
    /** バインドのダメージを受ける残りのターン数。1 以上 5 以下の整数で、bound と一緒に渡す。省略時は 4 で、1 回目の使用のターンにバインドが始まるとみなす。すでに続いているバインドは残りのターン数を渡す */
    readonly boundTurns?: number
    /** 防御側が毎ターン攻撃側に攻撃技を当てる。攻撃側より先に動くかは isAttackerMovingAfterDefender で決まる。まもる（defenderState.protected）を指定するとどのターンも、こらえる・交代で出てきたターンは 1 ターン目だけ数えない */
    readonly defenderAttacks?: boolean
    /** defenderAttacks の攻撃技が接触技。defenderAttacks と一緒に渡す */
    readonly defenderContacts?: boolean
}

/** とくせい・もちもの以外の、定数ダメージの出どころ。 */
export type ResidualEffectId =
    | "stealth-rock"
    | "spikes"
    | "sandstorm"
    | "grassy-terrain"
    | "poison"
    | "badly-poisoned"
    | "burn"
    | "bind"

/** 撃破判定に入れる HP の増減 1 つと、その出どころ。とくせい・もちものが量を決めたものは、そのとくせい・もちものを出どころにする */
export type ResidualHpChange =
    | { readonly abilityId: AbilityId; readonly hpChange: number }
    | { readonly itemId: ItemId; readonly hpChange: number }
    | { readonly effectId: ResidualEffectId; readonly hpChange: number }

/** 撃破判定に入れる定数ダメージを、受ける順に並べたもの。hpChange は正が回復、負がダメージ */
export interface ResidualDamage {
    /** 1 回目の使用の前に受ける増減。 */
    readonly beforeFirstUse: readonly ResidualHpChange[]
    /** n 番目は n 回目の使用のあと、n + 1 回目の使用の前に受ける増減。最後の要素はそれより後の使用のあいだにも続く */
    readonly betweenUses: readonly (readonly ResidualHpChange[])[]
}

/** ターンを数え始める値。1 回目の使用のあとのターン終わりが 1 ターン目 */
const FIRST_TURN = 1
/** ステルスロックのタイプ。削る割合にこのタイプの相性を掛ける */
const STEALTH_ROCK_TYPE: TypeId = "Rock"
/** ステルスロックが削る最大 HP の割合の分母。相性を掛ける前 */
const STEALTH_ROCK_DENOMINATOR = 8
/** 層の数を添字にした、まきびしが削る最大 HP の割合の分母。0 層はまきびしが無い */
const SPIKES_DENOMINATORS = [undefined, 8, 6, 4] as const
/** まきびしの層の数の最小値。 */
const MINIMUM_SPIKES_LAYERS = 0
/** まきびしの層の数の最大値。 */
const MAXIMUM_SPIKES_LAYERS = SPIKES_DENOMINATORS.length - 1
/** すなあらしが削る最大 HP の割合の分母。 */
const SANDSTORM_DENOMINATOR = 16
/** すなあらしのダメージを受けないタイプ。 */
const SANDSTORM_IMMUNE_TYPES: readonly TypeId[] = ["Rock", "Ground", "Steel"]
/** グラスフィールドがターン終わりに回復する最大 HP の割合の分母。 */
const GRASSY_TERRAIN_HEAL_DENOMINATOR = 16
/** どくが削る最大 HP の割合の分母。 */
const POISON_DENOMINATOR = 8
/** もうどくが経過ターン 1 つぶんに削る最大 HP の割合の分母。切り捨ててから経過ターン数を掛ける */
const BADLY_POISONED_DENOMINATOR = 16
/** もうどくの経過ターン数の最小値。 */
const MINIMUM_TOXIC_TURNS = 1
/**
 * もうどくの経過ターン数の最大値。ダメージは 15/16 で増えなくなる。
 * 1 ターン目から数えてここまでが、使用のあいだの増減が変わりうる最も長い期間なので、betweenUses はこの数だけ並べる
 */
const MAXIMUM_TOXIC_TURNS = 15
/** やけどが削る最大 HP の割合の分母。 */
const BURN_DENOMINATOR = 16
/** バインドが削る最大 HP の割合の分母。 */
const BIND_DENOMINATOR = 8
/** バインドのダメージを受ける残りのターン数の最小値。 */
const MINIMUM_BOUND_TURNS = 1
/** バインドのダメージを受ける残りのターン数の最大値。バインドは 4〜5 ターン続く */
const MAXIMUM_BOUND_TURNS = 5
/** バインドのダメージを受ける残りのターン数の既定値。1 回目の使用のターンにバインドが始まるとみなし、4 か 5 かの決まり方が分からないので、少ないほうにして定数ダメージを多く数えない */
const DEFAULT_BOUND_TURNS = 4

/**
 * まきびしの層の数を検証し、省略時は 0 にする。
 * @throws 整数でない、または 0 から 3 の範囲外である場合。
 */
const resolveSpikesLayers = (spikesLayers = MINIMUM_SPIKES_LAYERS): number => {
    if (
        !Number.isInteger(spikesLayers) ||
        spikesLayers < MINIMUM_SPIKES_LAYERS ||
        spikesLayers > MAXIMUM_SPIKES_LAYERS
    )
        throw new Error(`Invalid spikesLayers: ${spikesLayers}`)
    return spikesLayers
}

/**
 * もうどくの経過ターン数を検証し、省略時は 1 ターン目にする。
 * @throws もうどくでないのに経過ターン数がある、または整数でないか 1 から 15 の範囲外である場合。
 */
const resolveToxicTurns = (
    status: StatusCondition | undefined,
    toxicTurns?: number,
): number => {
    if (toxicTurns === undefined) return MINIMUM_TOXIC_TURNS
    if (status !== "badly-poisoned")
        throw new Error("Invalid toxicTurns: not badly poisoned")
    if (
        !Number.isInteger(toxicTurns) ||
        toxicTurns < MINIMUM_TOXIC_TURNS ||
        toxicTurns > MAXIMUM_TOXIC_TURNS
    )
        throw new Error(`Invalid toxicTurns: ${toxicTurns}`)
    return toxicTurns
}

/**
 * バインドのダメージを受ける残りのターン数を検証し、省略時は 4 にする。バインド状態でなければ undefined を返す。
 * @throws バインド状態でないのに残りのターン数がある、または整数でないか 1 から 5 の範囲外である場合。
 */
const resolveBoundTurns = (
    bound: boolean | undefined,
    boundTurns?: number,
): number | undefined => {
    if (bound !== true) {
        if (boundTurns !== undefined)
            throw new Error("Invalid boundTurns: not bound")
        return undefined
    }
    const turns = boundTurns === undefined ? DEFAULT_BOUND_TURNS : boundTurns
    if (
        !Number.isInteger(turns) ||
        turns < MINIMUM_BOUND_TURNS ||
        turns > MAXIMUM_BOUND_TURNS
    )
        throw new Error(`Invalid boundTurns: ${turns}`)
    return turns
}

/** もちものによる増減を、もちものを出どころにして並べる。持っていなければ無い */
const itemChanges = (
    itemId: ItemId | undefined,
    hpChangeOf: (itemId: ItemId) => number,
): ResidualHpChange[] =>
    itemId === undefined ? [] : [{ itemId, hpChange: hpChangeOf(itemId) }]

/**
 * 撃破判定に入れる定数ダメージを、防御側が受ける順に並べる。
 * どれも技を受けるときの効果ではないので、とくせいは攻守とも素のとくせい（かたやぶりは技を出すときだけ効く）を、天候はメガソーラーの晴れを除いた場の天候を読む
 * @param entryTypes 場に出たときの防御側のタイプ。ぎたいとてんきやは設置技を受けたあとに発動するので、どちらも反映しない。メガシンカ後の姿の防御側は、その姿で場に出てくるものとする
 * @param defenderAttacksOn 防御側が 1 ターン目と 2 ターン目以降に攻撃するか
 * @throws 入力がオブジェクトでないか、範囲の外であるか、防御側の状態と合わない場合。
 */
export const resolveResidualDamage = (
    ctx: ResolvedCombatContext,
    input: ResidualDamageInput,
    entryTypes: readonly TypeId[],
    defenderAttacksOn: {
        readonly firstTurn: boolean
        readonly laterTurns: boolean
    },
): ResidualDamage => {
    if (typeof input !== "object" || input === null)
        throw new Error(`Invalid residualDamage: ${input}`)
    const { attacker, defender } = ctx
    const spikesLayers = resolveSpikesLayers(input.spikesLayers)
    const toxicTurns = resolveToxicTurns(defender.status, input.toxicTurns)
    const boundTurns = resolveBoundTurns(input.bound, input.boundTurns)
    if (input.defenderContacts === true && input.defenderAttacks !== true)
        throw new Error("Invalid defenderContacts: no attack")

    const maxHp = defender.realStats.h
    const grounded = isGrounded(
        defender,
        defender.abilityId,
        ctx.gravity === true,
    )
    const blocksDamage = blocksIndirectDamageByAbility(defender.abilityId)
    // 増減の無い効果は数えない。マジックガードは技以外のダメージを受けないが、回復は受ける
    const counted = (
        changes: readonly ResidualHpChange[],
    ): ResidualHpChange[] =>
        changes.filter(
            ({ hpChange }) => hpChange > 0 || (hpChange < 0 && !blocksDamage),
        )

    const stealthRockEffectiveness = entryTypes.reduce(
        (effectiveness, typeId) =>
            effectiveness * getTypeMatchup(STEALTH_ROCK_TYPE, typeId),
        1.0,
    )
    const groundedOnEntry = isGrounded(
        { ...defender, types: entryTypes },
        defender.abilityId,
        ctx.gravity === true,
    )
    const spikesDenominator = SPIKES_DENOMINATORS[spikesLayers]
    const entry = counted([
        {
            effectId: "stealth-rock",
            hpChange:
                input.stealthRock === true
                    ? -Math.floor(
                          (maxHp * stealthRockEffectiveness) /
                              STEALTH_ROCK_DENOMINATOR,
                      )
                    : 0,
        },
        {
            effectId: "spikes",
            hpChange:
                spikesDenominator !== undefined && groundedOnEntry
                    ? -Math.floor(maxHp / spikesDenominator)
                    : 0,
        },
    ])

    const weatherId = ctx.fieldWeatherId
    const takesSandstorm =
        weatherId === "Sandstorm" &&
        !defender.types.some((typeId) =>
            SANDSTORM_IMMUNE_TYPES.includes(typeId),
        ) &&
        !ignoresSandstormByAbility(defender.abilityId)
    const weatherChanges: ResidualHpChange[] =
        weatherId === undefined
            ? []
            : [
                  {
                      effectId: "sandstorm",
                      hpChange: takesSandstorm
                          ? -Math.floor(maxHp / SANDSTORM_DENOMINATOR)
                          : 0,
                  },
                  {
                      abilityId: defender.abilityId,
                      hpChange: getWeatherHpChangeByAbility(
                          defender.abilityId,
                          weatherId,
                          maxHp,
                      ),
                  },
              ]
    const statusChanges = (turn: number): ResidualHpChange[] => {
        const { status, abilityId } = defender
        if (status === undefined) return []
        if (curesStatusAtEndOfTurnByAbility(abilityId, weatherId)) return []
        const replaced = getStatusHpChangeByAbility(abilityId, status, maxHp)
        if (replaced !== undefined) return [{ abilityId, hpChange: replaced }]
        if (status === "poison")
            return [
                {
                    effectId: "poison",
                    hpChange: -Math.floor(maxHp / POISON_DENOMINATOR),
                },
            ]
        if (status === "badly-poisoned")
            return [
                {
                    effectId: "badly-poisoned",
                    hpChange:
                        -Math.floor(maxHp / BADLY_POISONED_DENOMINATOR) *
                        Math.min(
                            toxicTurns + turn - FIRST_TURN,
                            MAXIMUM_TOXIC_TURNS,
                        ),
                },
            ]
        if (status === "burn")
            return [
                {
                    effectId: "burn",
                    hpChange: -Math.floor(maxHp / BURN_DENOMINATOR),
                },
            ]
        return []
    }
    const bindChanges = (turn: number): ResidualHpChange[] => {
        if (boundTurns === undefined || turn > boundTurns) return []
        const bindingItemId = attacker.effectiveItemId
        const replaced = getBindHpChangeByItem(bindingItemId, maxHp)
        return bindingItemId !== undefined && replaced !== undefined
            ? [{ itemId: bindingItemId, hpChange: replaced }]
            : [
                  {
                      effectId: "bind",
                      hpChange: -Math.floor(maxHp / BIND_DENOMINATOR),
                  },
              ]
    }
    // 受ける順で倒れるかが変わるので、ゲームの処理の順（天候 → グラスフィールド → たべのこし → 状態異常 → バインド）に並べる
    const endOfTurn = (turn: number): ResidualHpChange[] =>
        counted([
            ...weatherChanges,
            {
                effectId: "grassy-terrain",
                hpChange:
                    ctx.terrainId === GRASSY_TERRAIN_ID && grounded
                        ? Math.floor(maxHp / GRASSY_TERRAIN_HEAL_DENOMINATOR)
                        : 0,
            },
            ...itemChanges(defender.effectiveItemId, (itemId) =>
                getEndOfTurnHpChangeByItem(itemId, maxHp),
            ),
            ...statusChanges(turn),
            ...bindChanges(turn),
        ])

    const contacts =
        input.defenderContacts === true &&
        !removesContactByAbility(defender.abilityId)
    const action =
        input.defenderAttacks === true
            ? counted([
                  ...(contacts
                      ? [
                            {
                                abilityId: attacker.abilityId,
                                hpChange: getContactHpChangeByAbility(
                                    attacker.abilityId,
                                    maxHp,
                                ),
                            },
                            ...itemChanges(attacker.effectiveItemId, (itemId) =>
                                getContactHpChangeByItem(itemId, maxHp),
                            ),
                        ]
                      : []),
                  // 防御側の技は分からないので、ちからずくの防御側は追加効果のある技を使うものとして反動を数えない
                  ...(removesAddedEffectsByAbility(defender.abilityId)
                      ? []
                      : itemChanges(defender.effectiveItemId, (itemId) =>
                            getAttackHpChangeByItem(itemId, maxHp),
                        )),
              ])
            : []
    const firstTurnAction = defenderAttacksOn.firstTurn ? action : []
    const laterAction = defenderAttacksOn.laterTurns ? action : []
    const defenderMovesFirst = ctx.attackerMovingAfterDefender === true

    return {
        beforeFirstUse: defenderMovesFirst
            ? [...entry, ...firstTurnAction]
            : entry,
        betweenUses: Array.from({ length: MAXIMUM_TOXIC_TURNS }, (_, index) => {
            const turn = index + FIRST_TURN
            return defenderMovesFirst
                ? [...endOfTurn(turn), ...laterAction]
                : [
                      ...(turn === FIRST_TURN ? firstTurnAction : laterAction),
                      ...endOfTurn(turn),
                  ]
        }),
    }
}

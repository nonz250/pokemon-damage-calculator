import { type AbilityId, blocksIndirectDamageByAbility } from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { isGrounded } from "@/domain/grounded"
import type { ItemId } from "@/domain/item"
import { getTypeMatchup, type TypeId } from "@/domain/type"

/**
 * 撃破判定に定数ダメージを入れるときの入力。
 * 天候・フィールド・状態異常・もちもの・とくせいによるものは計算の入力から判定するので、ここには新しく要るものだけを持つ
 */
export interface ResidualDamageInput {
    /** 防御側がステルスロックのある場に出てくる。1 回目の使用の前に受けるので、撃破判定の HP には場に出る前の HP を渡す。すでに場にいる防御側には渡さない */
    readonly stealthRock?: boolean
    /** 防御側が出てくる場のまきびしの層の数。0 以上 3 以下の整数で、省略時は 0。1 回目の使用の前に受けるので、撃破判定の HP には場に出る前の HP を渡す。すでに場にいる防御側には渡さない */
    readonly spikesLayers?: number
}

/** とくせい・もちもの以外の、定数ダメージの出どころ。 */
export type ResidualEffectId = "stealth-rock" | "spikes"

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
 * 撃破判定に入れる定数ダメージを、防御側が受ける順に並べる。
 * どれも技を受けるときの効果ではないので、とくせいは攻守とも素のとくせい（かたやぶりは技を出すときだけ効く）を読む
 * @param entryTypes 場に出たときの防御側のタイプ。ぎたいは設置技を受けたあとに発動するので、ぎたいを反映しない
 * @throws 入力がオブジェクトでないか、範囲の外である場合。
 */
export const resolveResidualDamage = (
    ctx: ResolvedCombatContext,
    input: ResidualDamageInput,
    entryTypes: readonly TypeId[],
): ResidualDamage => {
    if (typeof input !== "object" || input === null)
        throw new Error(`Invalid residualDamage: ${input}`)
    const { defender } = ctx
    const spikesLayers = resolveSpikesLayers(input.spikesLayers)

    const maxHp = defender.realStats.h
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
    return {
        beforeFirstUse: counted([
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
        ]),
        betweenUses: [],
    }
}

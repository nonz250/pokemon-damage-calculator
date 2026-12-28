import type { CombinationEntities } from "./outcome"

/** ai-rotom がターン終わりにダメージを与えるとして確定数に入れるバインド技 */
const TRAPPING_MOVE_IDS: ReadonlySet<string> = new Set([
    "Bind",
    "Fire-Spin",
    "Infestation",
    "Magma-Storm",
    "Sand-Tomb",
    "Thunder-Cage",
    "Whirlpool",
    "Wrap",
])

const HEAL_BLOCK_PREVENTING_DEFENDER_ABILITY_IDS: ReadonlySet<string> = new Set(
    ["Shield-Dust", "Aroma-Veil"],
)

const SINGLE_HIT = 1

export type EndOfTurnEntities = Pick<
    CombinationEntities,
    | "attackerAbilityId"
    | "defenderAbilityId"
    | "defenderItemId"
    | "moveId"
    | "move"
>

const blocksHealing = ({
    moveId,
    attackerAbilityId,
    defenderAbilityId,
}: EndOfTurnEntities): boolean =>
    moveId === "Psychic-Noise" &&
    attackerAbilityId !== "Sheer-Force" &&
    !HEAL_BLOCK_PREVENTING_DEFENDER_ABILITY_IDS.has(defenderAbilityId)

const recoversByLeftovers = (entities: EndOfTurnEntities): boolean => {
    if (entities.defenderItemId !== "Leftovers") return false
    const knocksItemOff =
        entities.moveId === "Knock-Off" &&
        entities.defenderAbilityId !== "Sticky-Hold"
    return !knocksItemOff && !blocksHealing(entities)
}

const takesTrappingDamage = ({
    moveId,
    defenderAbilityId,
}: EndOfTurnEntities): boolean =>
    TRAPPING_MOVE_IDS.has(moveId) && defenderAbilityId !== "Magic-Guard"

// ai-rotom はたねまきのグラスフィールドを 2 発目からのダメージの計算で立て、その場のまま確定数も出す。
// たねまきを持てるポケモンはひこうタイプでもふゆうでもないので、浮くかはふうせんだけで見る
const recoversBySeedSowerTerrain = ({
    move,
    attackerAbilityId,
    defenderAbilityId,
    defenderItemId,
}: EndOfTurnEntities): boolean =>
    defenderAbilityId === "Seed-Sower" &&
    defenderItemId !== "Air-Balloon" &&
    ((move.hits?.default ?? move.hits?.min ?? SINGLE_HIT) > SINGLE_HIT ||
        attackerAbilityId === "Parental-Bond")

/**
 * ja: ai-rotom がこの組み合わせの確定数にターン終わりの効果を入れるかを返します。ai-rotom の計算エンジンが確定数に入れる効果のうち、天候・フィールド・状態異常を渡さない検算の入力で起こるものだけを見ます。
 * en: Returns whether ai-rotom includes end-of-turn effects in the knock-out of the combination.
 */
export const hasEndOfTurnEffect = (entities: EndOfTurnEntities): boolean =>
    recoversByLeftovers(entities) ||
    takesTrappingDamage(entities) ||
    recoversBySeedSowerTerrain(entities)

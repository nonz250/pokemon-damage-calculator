import {
    type BattlePokemon,
    resolveCombatContext,
} from "@/domain/combat-context"
import {
    type CalculateDamageInput,
    calculateKnockOutDamage,
    toCombatContext,
} from "@/domain/damage"
import { getAttackStatRef, getDefenseStatKey, type Move } from "@/domain/move"
import { isNatureId } from "@/domain/nature"
import {
    type Build,
    MAXIMUM_STAT_POINT,
    MAXIMUM_TOTAL_STAT_POINTS,
    MINIMUM_STAT_POINT,
    pokemon,
    STAT_KEYS,
    type StatKey,
    type StatPoints,
} from "@/domain/pokemon"
import {
    isKnockOutGuaranteedWithin,
    isKnockOutPossibleWithin,
    MAXIMUM_HIT_COUNT,
    MINIMUM_HIT_COUNT,
} from "@/domain/roll"

export interface SurvivalStatPoints {
    /** HP と組にして探した、技を受ける防御の能力 */
    readonly defenseStatKey: keyof StatPoints
    /** 条件を満たし、HP と防御のどちらも減らせない配分。HP の小さい順。無ければ空 */
    readonly statPoints: readonly StatPoints[]
}

export interface KnockOutStatPoints {
    /** 探した、技で攻撃する攻撃側の能力 */
    readonly attackStatKey: keyof StatPoints
    /** 条件を満たし、探した能力が最小の配分。無ければ undefined */
    readonly statPoints: StatPoints | undefined
}

/**
 * 逆算の使用の回数を検証する。撃破判定は同じ回数を hits の名前で検証するので、
 * CalculateDamageInput.hits（1 回の使用の発数）と取り違えないよう uses の名前で先に見る
 */
const validateUses = (uses: number) => {
    if (
        !Number.isInteger(uses) ||
        uses < MINIMUM_HIT_COUNT ||
        uses > MAXIMUM_HIT_COUNT
    )
        throw new Error(`Invalid uses: ${uses}`)
}

/** 確定は組み合わせがあるか無いかだけで決まり、急所率の値が結果に効かないので、急所率で混ぜる指定は受けない */
const validateCriticalByChance = ({
    isCriticalByChance,
}: CalculateDamageInput) => {
    if (isCriticalByChance === true)
        throw new Error("Invalid isCriticalByChance: true")
}

/**
 * 探す側のポケモンの能力ポイントを入れ替える関数を返す。
 * 実数値からは性格と能力ポイントが決まらないので育成から作り直し、入力の実数値と合うことを先に確かめる。
 * 入力の pokemonId で作るので、メガシンカ後のポケモンは megaPokemon と同じ実数値になる
 */
const statPointsReplacerOf = (
    side: BattlePokemon,
    { sp, natureId }: Pick<Build, "sp" | "natureId">,
): ((candidate: StatPoints) => BattlePokemon) => {
    const statsOf = (candidate: StatPoints) => {
        const real = pokemon({
            pokemonId: side.pokemonId,
            sp: candidate,
            natureId,
            abilityId: side.abilityId,
        })
        if (real === undefined)
            throw new Error(
                isNatureId(natureId)
                    ? `Invalid pokemonId: ${side.pokemonId}`
                    : `Invalid natureId: ${natureId}`,
            )
        const { realStats, attackForm } = real
        return { realStats, ...(attackForm !== undefined && { attackForm }) }
    }
    const { realStats } = statsOf(sp)
    const mismatched = STAT_KEYS.find(
        (key) => realStats[key] !== side.realStats[key],
    )
    if (mismatched !== undefined)
        throw new Error(`Invalid build: realStats.${mismatched}`)
    return (candidate) => ({ ...side, ...statsOf(candidate) })
}

/** 入力の状態で決まる分類を反映した技。探す能力ポイントで分類が変わっても、探す能力は変えない */
const effectiveMoveOf = (input: CalculateDamageInput): Move =>
    resolveCombatContext(toCombatContext(input)).move

/** 探す能力に使える能力ポイントの合計。探さない能力の能力ポイントは入力のまま */
const budgetOf = (sp: StatPoints, searched: readonly StatKey[]): number =>
    STAT_KEYS.reduce(
        (budget, key) => (searched.includes(key) ? budget : budget - sp[key]),
        MAXIMUM_TOTAL_STAT_POINTS,
    )

/**
 * 防御側が技を uses 回の使用まで確定で耐える（倒される組み合わせが 1 つも無い）、HP と防御の能力ポイントの組を探す。
 * 防御は技を受ける能力で、シェルアームズは入力の状態で決まる分類で選ぶ。探さない能力ポイントと性格・とくせい・もちもの・状態は build と入力のまま。防御側は満タンから始める。
 * 返す組は、条件を満たし HP と防御のどちらも減らせないもの。多く振ると耐えなくなる入力があるので、その値ちょうどで耐えることを表す。
 * 小さいダメージの連続技・大きなみがわり・回復・きあいのハチマキが重なり、使用の回数が 100 に近いと、耐久調整は 1 分ほどかかる
 * @throws 使用の回数が 1 以上 100 以下の整数でない、急所率で混ぜる指定がある、防御側の現在の HP がある、build から作り直した実数値が防御側と合わない、技が未登録の場合。
 */
export const calculateSurvivalStatPoints = (
    input: CalculateDamageInput,
    build: Pick<Build, "sp" | "natureId">,
    uses: number,
): SurvivalStatPoints => {
    validateUses(uses)
    validateCriticalByChance(input)
    // HP の能力ポイントで最大 HP が変わるので、現在の HP の意味が候補ごとに変わる
    if (input.defender.currentHp !== undefined)
        throw new Error(
            `Invalid defenderCurrentHp: ${input.defender.currentHp}`,
        )
    const replace = statPointsReplacerOf(input.defender, build)
    const defenseStatKey = getDefenseStatKey(effectiveMoveOf(input))
    const budget = budgetOf(build.sp, ["h", defenseStatKey])
    const statPoints: StatPoints[] = []
    // より小さい HP で満たした組と防御が同じか多い組は、その組まで減らせるので調べない
    let defenseBound = Number.POSITIVE_INFINITY
    for (
        let h = MINIMUM_STAT_POINT;
        h <= Math.min(MAXIMUM_STAT_POINT, budget);
        h++
    ) {
        const maximumDefense = Math.min(MAXIMUM_STAT_POINT, budget - h)
        // 能力ポイントを増やすと耐えなくなる入力があるので、二分探索や打ち切りをせず 0 から順に調べる
        for (
            let x = MINIMUM_STAT_POINT;
            x <= maximumDefense && x < defenseBound;
            x++
        ) {
            const candidate: StatPoints = {
                ...build.sp,
                h,
                [defenseStatKey]: x,
            }
            const defender = replace(candidate)
            // 満タンから始めるので、撃破判定の HP は候補の最大 HP
            if (
                !isKnockOutPossibleWithin(
                    calculateKnockOutDamage({ ...input, defender }),
                    defender.realStats.h,
                    uses,
                )
            ) {
                statPoints.push(candidate)
                defenseBound = x
                break
            }
        }
    }
    return { defenseStatKey, statPoints }
}

/**
 * 攻撃側が技を uses 回の使用までに確定で倒す（すべての組み合わせで倒せる）、技で攻撃する能力の能力ポイントの最小値を探す。
 * 探さない能力ポイントと性格・とくせい・もちもの・状態は build と入力のまま。防御側は入力の現在の HP から倒す。
 * 攻撃側の能力で変わらない技（イカサマ・固定ダメージ）は 0 で満たすか無いかになる。
 * シェルアームズは入力の状態で決まる分類で探す能力を選ぶ。
 * 小さいダメージの連続技・大きなみがわり・回復・きあいのハチマキが重なり、使用の回数が 100 に近いと、10 秒近くかかる
 * @throws 使用の回数が 1 以上 100 以下の整数でない、急所率で混ぜる指定がある、build から作り直した実数値が攻撃側と合わない、技が未登録の場合。
 */
export const calculateKnockOutStatPoints = (
    input: CalculateDamageInput,
    build: Pick<Build, "sp" | "natureId">,
    uses: number,
): KnockOutStatPoints => {
    validateUses(uses)
    validateCriticalByChance(input)
    const replace = statPointsReplacerOf(input.attacker, build)
    // 防御側の能力で攻撃する技（イカサマ）も、同じキーの攻撃側の能力を探す。攻撃側のとくせいが実数値の高い能力を読むとダメージに効きうるので、調べずに 0 とは決めない
    const { key: attackStatKey } = getAttackStatRef(effectiveMoveOf(input))
    const budget = budgetOf(build.sp, [attackStatKey])
    const hp = input.defender.currentHp ?? input.defender.realStats.h
    for (
        let x = MINIMUM_STAT_POINT;
        x <= Math.min(MAXIMUM_STAT_POINT, budget);
        x++
    ) {
        const candidate: StatPoints = { ...build.sp, [attackStatKey]: x }
        const attacker = replace(candidate)
        if (
            isKnockOutGuaranteedWithin(
                calculateKnockOutDamage({ ...input, attacker }),
                hp,
                uses,
            )
        )
            return { attackStatKey, statPoints: candidate }
    }
    return { attackStatKey, statPoints: undefined }
}

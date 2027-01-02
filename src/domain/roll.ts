/** ダメージ乱数配列に必要な最小要素数 */
const MINIMUM_ROLL_COUNT = 1

/**
 * ダメージ乱数配列に許容する最大要素数。
 * 256 ** 100（発数の上限）までなら場合の数を Number に変換しても Infinity にならない。
 */
const MAXIMUM_ROLL_COUNT = 256

/** 1 回の攻撃で発生するダメージの最小値 */
const MINIMUM_ROLL_DAMAGE = 0

/** 撃破判定に使用できる HP の最小値 */
const MINIMUM_HP = 1

/** 撃破判定に使用できる HP の最大値 */
const MAXIMUM_HP = 999

/** 撃破確率を計算できる最小発数 */
export const MINIMUM_HIT_COUNT = 1

/** 撃破確率を計算できる最大発数 */
export const MAXIMUM_HIT_COUNT = 100

/** ダメージ乱数配列の要素数と各ダメージ値を検証する。 */
const validateRolls = (rolls: readonly number[]) => {
    if (rolls.length < MINIMUM_ROLL_COUNT || rolls.length > MAXIMUM_ROLL_COUNT)
        throw new Error(`Invalid rolls length: ${rolls.length}`)
    for (const roll of rolls) {
        if (!Number.isInteger(roll) || roll < MINIMUM_ROLL_DAMAGE)
            throw new Error(`Invalid roll: ${roll}`)
    }
}

/** HP が撃破判定で扱える整数の範囲内か検証する。 */
const validateHp = (hp: number) => {
    if (!Number.isInteger(hp) || hp < MINIMUM_HP || hp > MAXIMUM_HP)
        throw new Error(`Invalid hp: ${hp}`)
}

/** 最大 HP が扱える整数の範囲内か検証する。 */
const validateMaxHp = (maxHp: number) => {
    if (!Number.isInteger(maxHp) || maxHp < MINIMUM_HP || maxHp > MAXIMUM_HP)
        throw new Error(`Invalid maxHp: ${maxHp}`)
}

/** 使用の回数が撃破判定で扱える整数の範囲内か検証する。 */
const validateHitCount = (hits: number) => {
    if (
        !Number.isInteger(hits) ||
        hits < MINIMUM_HIT_COUNT ||
        hits > MAXIMUM_HIT_COUNT
    )
        throw new Error(`Invalid hits: ${hits}`)
}

/** 畳み込みの初期値。まだ 1 発も加えていない状態の合計ダメージ */
const NO_DAMAGE = 0

/** 分布を作るのに必要な、発ごとの乱数配列の最小個数 */
const MINIMUM_HIT_ROLLS_COUNT = 1

/** 分布に必要な最小の要素数 */
const MINIMUM_OUTCOME_COUNT = 1

/** 1 件の合計ダメージが持つ組み合わせ数の最小値 */
const MINIMUM_COMBINATION_COUNT = 1n

/** その乱数を引く組み合わせが無いことを表す重み。 */
const NO_WEIGHT = 0n

/** 重みを付けた分布を作るのに必要な、重みが正の乱数の組の最小個数 */
const MINIMUM_WEIGHTED_ROLLS_COUNT = 1

/** 2 進数の基数。場合の数のビット数を数えるのに使う */
const BINARY_RADIX = 2

/** double に変換できる場合の数のビット数の上限 */
const MAXIMUM_CONVERTIBLE_BITS = 1023

export interface DamageOutcome {
    damage: number
    count: bigint
}

/**
 * 1 回の技で与える合計ダメージの分布。発ごとに独立した乱数を畳み込んだもので、
 * count の合計は、乱数 16 個の発なら 16 ** 発数 になる。確率の違う乱数を組み合わせ数の重みで混ぜた発（toWeightedDamageDistribution）は、1 発の合計が乱数の個数と重みの積の和になる。
 */
export interface DamageDistribution {
    /** 合計ダメージの小さい順。同じ合計は 1 件にまとめる */
    outcomes: readonly DamageOutcome[]
    /** すべての組み合わせ数。outcomes の count の合計 */
    total: bigint
}

/**
 * 1 回目の攻撃だけダメージが変わる繰り返し。
 * ばけのかわのように、最初の 1 回だけ防御側の効果が掛かる場合を表す
 */
export interface RepeatedDamage {
    /** 1 回目の攻撃の分布。 */
    readonly first: DamageDistribution
    /** 2 回目以降のすべての攻撃に使う分布。 */
    readonly rest: DamageDistribution
}

/**
 * 撃破判定に渡す、1 回の使用を発ごとに分けたダメージと防御側の状態。
 * みがわりや本体が最初に受ける発のように、使用の途中で受け方が変わる効果は、使用ごとの合計の分布では表せないので発ごとに持つ
 */
export interface KnockOutDamage {
    /** 1 回の使用の発ごとの分布。1 発以上 10 発以下。みがわりと本体のどちらが受ける発にも使う。usesBySubstituteHits があれば、みがわりが 1 発でも受ける使用にはそちらを使う */
    readonly hits: readonly DamageDistribution[]
    /**
     * 本体が最初に受ける発に、hits の代わりに使う分布。ばけのかわの生存効果を表す。
     * hits と同じ並びで、みがわりがあるときは発ごとの組み合わせ数の合計を hits と揃える。省略時はほかの発と同じく、item の分布が残っていればそれ、無ければ hits
     */
    readonly firstBodyHits?: readonly DamageDistribution[]
    /**
     * 本体の HP が満タンで、本体がまだ 1 発も受けていないあいだの発に、hits の代わりに使う分布。マルチスケイルの半減を表す。
     * みがわりが受けるすべての発と、本体が最初に受ける 1 発に使う。1 発でも受けた本体が回復で満タンに戻っても使わない。
     * 並べ方と合計の決まりは firstBodyHits と同じ。本体が最初に受ける発では firstBodyHits を優先する。省略時は満タンでもほかの発と同じ分布を使う
     */
    readonly fullHpHits?: readonly DamageDistribution[]
    /** 本体が fullHpHits を使う発で、item の reduce-hit が残っているときに使う分布。使った発で持ち物は無くなる。hits と同じ並びで、発ごとの組み合わせ数の合計を hits と揃える。fullHpHits があり item が reduce-hit なら必須 */
    readonly fullHpItemHits?: readonly DamageDistribution[]
    /**
     * 1 回の使用の途中でみがわりが壊れるときに、みがわりが受けた発の数で変わる発ごとの分布。本体が受けた発だけを数えるじきゅうりょく、1 発目を本体が受けると 2 発目の威力が上がるおやこあいのダメおし、本体が受けた発で攻撃側の状態やとくせいが変わるとびだすハバネロ・ミイラ・さまようたましいを表す。
     * みがわりが受ける k 発目には、k 個目の要素の k 発目を使う。みがわりが k 発目で壊れたら、そのあとに本体が受ける発にも、同じ k 個目の要素の k + 1 発目からを使う。
     * k 個目の要素の k 発目より前は使わないので、みがわりが受ける発の分布は、その発より後にみがわりが何発受けるかでは変えられない。
     * hits と同じ数だけ並べ、発ごとの組み合わせ数の合計を、使わない発も含めて hits と揃える。みがわりが 1 発も受けない使用には hits などを使う。省略時は、みがわりが受けた発の数で変わらない
     */
    readonly usesBySubstituteHits?: readonly UseHits[]
    /** みがわりの残り HP。1 以上 999 以下の整数。みがわりが壊れるまで本体は技では減らないが、hpChanges の増減は受ける。省略時はみがわりが無い */
    readonly substituteHp?: number
    /** 1 回目の使用の発では本体の HP が 1 より減らない。hpChanges の増減には効かない。こらえるを表す */
    readonly endured?: boolean
    /** 防御側の最大 HP。回復の上限と、HP が満タンかの判定に使う。1 以上 999 以下の整数で、撃破判定の HP 以上。省略時は撃破判定の HP（満タン） */
    readonly maxHp?: number
    /** 本体の HP が満タンのときに受ける発では倒れず HP が 1 残る。がんじょうを表す */
    readonly survivesAtFullHp?: boolean
    /** 技以外で本体の HP が増減する効果。省略時は無い */
    readonly hpChanges?: HpChangeSchedule
    /** 撃破判定で数える防御側の持ち物。省略時は持ち物を数えない */
    readonly item?: KnockOutItem
    /** 1 回目の使用にだけ使う発ごとの分布。交代で出てきたターンのように、1 回目の使用だけダメージが変わる場合を表す。省略時は 1 回目も hits などを使う */
    readonly firstUse?: SingleUseDamage
    /**
     * 2 回目からの使用に順に使う発ごとの分布。n 番目は n + 1 回目の使用に使い、列より後の使用は hits などを使う。99 個まで。
     * 使うたびに能力ランクが上がる技や、続けて使うと倍率が上がるメトロノームのように、使用ごとにダメージが変わる場合を表す。省略時は 2 回目以降も hits などを使う
     */
    readonly laterUses?: readonly SingleUseDamage[]
}

/**
 * 1 回の使用の発ごとの分布。
 * どれも KnockOutDamage の同じ名前の分布の代わりに使い、並べ方の決まりも同じ
 */
export interface UseHits {
    readonly hits: readonly DamageDistribution[]
    /** KnockOutDamage に firstBodyHits があれば必須 */
    readonly firstBodyHits?: readonly DamageDistribution[]
    /** item が reduce-hit のときに、持ち物が残っている本体が受ける発の分布。item が reduce-hit なら必須 */
    readonly itemHits?: readonly DamageDistribution[]
    /** KnockOutDamage に fullHpHits があれば必須 */
    readonly fullHpHits?: readonly DamageDistribution[]
    /** KnockOutDamage に fullHpHits があり、item が reduce-hit なら必須 */
    readonly fullHpItemHits?: readonly DamageDistribution[]
}

/** 1 回の使用にだけ使う発ごとの分布。KnockOutDamage の firstUse と laterUses の要素に使う */
export interface SingleUseDamage extends UseHits {
    /** KnockOutDamage に usesBySubstituteHits があれば必須 */
    readonly usesBySubstituteHits?: readonly UseHits[]
}

/** SingleUseDamage の前の名前。公開済みなので、利用者のコードを壊さないよう別名で残す */
export type FirstUseDamage = SingleUseDamage

/**
 * 撃破判定で本体の HP を増減させる、技以外の効果。値は整数で、正は回復（最大 HP まで）、負はダメージ。
 * 乱数によらないので組み合わせ数は変えず、倒れた組み合わせは回復しない
 */
export interface HpChangeSchedule {
    /** 1 回目の使用の前に順に受ける増減。16 個まで */
    readonly beforeFirstUse: readonly number[]
    /** n 番目は n 回目の使用のあと、n + 1 回目の使用の前に順に受ける増減。列より後の使用のあいだは最後の要素を繰り返す。100 個まで、1 回ぶんは 16 個まで */
    readonly betweenUses: readonly (readonly number[])[]
}

/**
 * 撃破判定で数える防御側の持ち物。持ち物は 1 匹 1 つなので 1 つだけ渡す。
 * survive-at-full-hp は、本体の HP が満タンのときに受けて倒れる発を HP 1 で耐え、無くなる。きあいのタスキを表す。
 * survive-by-chance は、倒れる発を outOf 通りのうち survivals 通りで HP 1 で耐え、無くならない。きあいのハチマキを表す。
 * reduce-hit は、残っているあいだ本体が受ける発に hits の代わりに持ち物の hits を使い、使った発で無くなる。みがわりが受ける発と、firstBodyHits を渡したときの本体が最初に受ける発には使わない。本体が fullHpHits を使う発では、持ち物の hits の代わりに fullHpItemHits を使う。半減きのみを表す。
 * heal-at-hp は、倒れずに残り HP が triggerHp 以下になったその場（発のあと・技以外の増減 1 つずつのあと）で hpRecovery 回復し、無くなる。オボンのみ・オレンのみを表す。
 * 耐える持ち物は、こらえる・満タンで耐える下限でも倒れる発にだけ使い、技以外の増減には効かない
 */
export type KnockOutItem =
    | { readonly kind: "survive-at-full-hp" }
    | {
          readonly kind: "survive-by-chance"
          /** 耐える通りの数。0 以上 outOf 以下の整数 */
          readonly survivals: number
          /** 確率の分母。1 以上 100 以下の整数 */
          readonly outOf: number
      }
    | {
          readonly kind: "reduce-hit"
          /** 持ち物が残っている本体が受ける発の分布。hits と同じ並びで、発ごとの組み合わせ数の合計を hits と揃える */
          readonly hits: readonly DamageDistribution[]
      }
    | {
          readonly kind: "heal-at-hp"
          /** 回復する残り HP の上限。1 以上 999 以下の整数 */
          readonly triggerHp: number
          /** 回復量。1 以上 999 以下の整数で、最大 HP を超えては回復しない */
          readonly hpRecovery: number
      }

/**
 * 発ごとの乱数から、合計ダメージごとの組み合わせ数を畳み込む。
 * 16 ** 発数 通りを列挙せず、合計ダメージごとにまとめながら 1 発ずつ進める。
 */
export const toDamageDistribution = (
    hitRolls: readonly (readonly number[])[],
): DamageDistribution => {
    if (hitRolls.length < MINIMUM_HIT_ROLLS_COUNT)
        throw new Error(`Invalid hit rolls length: ${hitRolls.length}`)
    let combinations = new Map<number, bigint>([[NO_DAMAGE, 1n]])
    let total = 1n
    for (const rolls of hitRolls) {
        validateRolls(rolls)
        const next = new Map<number, bigint>()
        for (const [damage, count] of combinations) {
            for (const roll of rolls) {
                const sum = damage + roll
                next.set(sum, (next.get(sum) ?? 0n) + count)
            }
        }
        combinations = next
        total *= BigInt(rolls.length)
    }
    return {
        outcomes: [...combinations]
            .sort(([a], [b]) => a - b)
            .map(([damage, count]) => ({ damage, count })),
        total,
    }
}

/**
 * 乱数配列と組み合わせ数の重みの組から、1 発の分布を作る。組ごとの乱数の組み合わせ数に重みを掛けて、同じダメージどうし足す。
 * 急所に当たる乱数と当たらない乱数のように、同じ発で確率の違う乱数を混ぜるのに使う
 */
export const toWeightedDamageDistribution = (
    weightedRolls: readonly {
        readonly rolls: readonly number[]
        /** この乱数を引く組み合わせ数。0 以上の整数 */
        readonly weight: bigint
    }[],
): DamageDistribution => {
    for (const { weight } of weightedRolls)
        if (weight < NO_WEIGHT) throw new Error(`Invalid weight: ${weight}`)
    // 重みが 0 の組は、その乱数を引く組み合わせが無いので読まない
    const drawn = weightedRolls.filter(({ weight }) => weight !== NO_WEIGHT)
    if (drawn.length < MINIMUM_WEIGHTED_ROLLS_COUNT)
        throw new Error(`Invalid weighted rolls length: ${drawn.length}`)
    const combinations = new Map<number, bigint>()
    let total = 0n
    for (const { rolls, weight } of drawn) {
        const distribution = toDamageDistribution([rolls])
        for (const { damage, count } of distribution.outcomes)
            combinations.set(
                damage,
                (combinations.get(damage) ?? 0n) + count * weight,
            )
        total += distribution.total * weight
    }
    return {
        outcomes: [...combinations]
            .sort(([a], [b]) => a - b)
            .map(([damage, count]) => ({ damage, count })),
        total,
    }
}

export interface DamageSummary {
    minDamage: number
    maxDamage: number
    // 割合は丸めない（% への変換は表示側の責務）
    minDamageRatio: number
    maxDamageRatio: number
    minRemainingHp: number
    maxRemainingHp: number
}

/**
 * ダメージ乱数配列からダメージ、最大 HP に対する割合、攻撃後の残り HP の範囲を求める。
 */
export const calculateDamageSummary = (
    rolls: readonly number[],
    maxHp: number,
): DamageSummary => {
    validateRolls(rolls)
    validateMaxHp(maxHp)
    const minDamage = Math.min(...rolls)
    const maxDamage = Math.max(...rolls)
    return {
        minDamage,
        maxDamage,
        minDamageRatio: minDamage / maxHp,
        maxDamageRatio: maxDamage / maxHp,
        minRemainingHp: Math.max(maxHp - maxDamage, 0),
        maxRemainingHp: Math.max(maxHp - minDamage, 0),
    }
}

export interface KnockOut {
    /** 確定数。最小乱数だけを引いても倒しきれる発数 */
    guaranteedHits: number
    /** 乱数 n 発の n。最大乱数を引き続ければ倒せる最小の発数 */
    possibleHits: number
    /** possibleHits 発で倒せる確率。0 は上限まで倒せないか、確率が極めて小さく（2^-1022 未満）計算の途中で 0 に丸まったことを指す */
    possibleHitsProbability: number
}

/** 1 回目の攻撃ぶんの発数。 */
const FIRST_HIT_COUNT = 1
/** laterUses に並べられる使用の数。1 回目の使用を除いて、数える使用の上限まで */
const MAXIMUM_LATER_USES = MAXIMUM_HIT_COUNT - FIRST_HIT_COUNT

/** 1 回の使用の発数の上限。技の最大発数（ネズミざんの 10 発）に合わせ、撃破判定の計算量を抑える */
const MAXIMUM_HITS_PER_USE = 10

/** みがわりが無いことを表す残り HP。 */
const NO_SUBSTITUTE_HP = 0

/** 撃破判定に使えるみがわりの残り HP の最小値。 */
const MINIMUM_SUBSTITUTE_HP = 1

/** こらえる・がんじょう・耐える持ち物で倒れずに本体に残る HP。 */
export const SURVIVED_HP = 1

/** 本体が倒れた状態の残り HP。 */
export const KNOCKED_OUT_HP = 0

/** 使用の前やあいだに続けて受ける増減の数の上限。ターン終わりと防御側の行動の効果を合わせた数より多く取り、撃破判定の計算量を抑える */
const MAXIMUM_HP_CHANGE_COUNT = 16

/** 技以外の HP の増減が無いこと。 */
const NO_HP_CHANGES: HpChangeSchedule = { beforeFirstUse: [], betweenUses: [] }

/** 確率で耐える持ち物の分母の最小値。 */
const MINIMUM_OUT_OF = 1

/** 確率で耐える持ち物の分母の最大値。百分率で表せる確率まで受け、発のたびに増える組み合わせ数の桁を抑える */
const MAXIMUM_OUT_OF = 100

/** 確率で耐える持ち物が耐える通りの数の最小値。 */
const MINIMUM_SURVIVALS = 0

/** 分布の要素数、ダメージ、組み合わせ数、合計を検証する。 */
const validateDistribution = ({ outcomes, total }: DamageDistribution) => {
    if (outcomes.length < MINIMUM_OUTCOME_COUNT)
        throw new Error(`Invalid outcomes length: ${outcomes.length}`)
    let sum = 0n
    for (const { damage, count } of outcomes) {
        if (!Number.isInteger(damage) || damage < MINIMUM_ROLL_DAMAGE)
            throw new Error(`Invalid damage: ${damage}`)
        if (count < MINIMUM_COMBINATION_COUNT)
            throw new Error(`Invalid count: ${count}`)
        sum += count
    }
    if (sum !== total) throw new Error(`Invalid total: ${total}`)
}

/** 乱数配列と分布のどちらの入力も、検証済みの分布に揃える。 */
const resolveDistribution = (
    damage: readonly number[] | DamageDistribution,
): DamageDistribution => {
    if ("outcomes" in damage) {
        validateDistribution(damage)
        return damage
    }
    return toDamageDistribution([damage])
}

/** みがわりの残り HP が撃破判定で扱える整数の範囲内か検証する。 */
export const validateSubstituteHp = (substituteHp: number) => {
    if (
        !Number.isInteger(substituteHp) ||
        substituteHp < MINIMUM_SUBSTITUTE_HP ||
        substituteHp > MAXIMUM_HP
    )
        throw new Error(`Invalid substituteHp: ${substituteHp}`)
}

/** 技以外の HP の増減の数と値を検証する。 */
const validateHpChanges = ({
    beforeFirstUse,
    betweenUses,
}: HpChangeSchedule) => {
    if (!Array.isArray(betweenUses))
        throw new Error(`Invalid betweenUses: ${betweenUses}`)
    if (betweenUses.length > MAXIMUM_HIT_COUNT)
        throw new Error(`Invalid betweenUses length: ${betweenUses.length}`)
    for (const changes of [beforeFirstUse, ...betweenUses]) {
        // 配列の穴は undefined として取り出されるので、長さを読む前に入力の誤りとして弾く
        if (!Array.isArray(changes))
            throw new Error(`Invalid hpChanges: ${changes}`)
        if (changes.length > MAXIMUM_HP_CHANGE_COUNT)
            throw new Error(`Invalid hpChanges length: ${changes.length}`)
        for (const change of changes)
            if (!Number.isInteger(change))
                throw new Error(`Invalid hpChange: ${change}`)
    }
}

/** 持ち物の形・種類・数値と、持ち物の分布を検証する。分布の数と合計は発と並べて resolveKnockOutHits が見る */
const validateItem = (item: KnockOutItem) => {
    if (typeof item !== "object" || item === null)
        throw new Error(`Invalid item: ${item}`)
    const { kind } = item
    switch (kind) {
        case "survive-at-full-hp":
            return
        case "survive-by-chance":
            if (
                !Number.isInteger(item.outOf) ||
                item.outOf < MINIMUM_OUT_OF ||
                item.outOf > MAXIMUM_OUT_OF
            )
                throw new Error(`Invalid outOf: ${item.outOf}`)
            if (
                !Number.isInteger(item.survivals) ||
                item.survivals < MINIMUM_SURVIVALS ||
                item.survivals > item.outOf
            )
                throw new Error(`Invalid survivals: ${item.survivals}`)
            return
        case "reduce-hit":
            if (!Array.isArray(item.hits))
                throw new Error(`Invalid item hits: ${item.hits}`)
            // 発の数の上限より長い配列は、要素を検証する前に弾く。発の数との食い違いは resolveKnockOutHits が見る
            if (item.hits.length > MAXIMUM_HITS_PER_USE)
                throw new Error(`Invalid item hits length: ${item.hits.length}`)
            // 穴を補うと、使って無くなったのに軽くならない発になるので、穴も undefined として検証に通す
            for (const hit of item.hits) validateDistribution(hit)
            return
        case "heal-at-hp":
            if (
                !Number.isInteger(item.triggerHp) ||
                item.triggerHp < MINIMUM_HP ||
                item.triggerHp > MAXIMUM_HP
            )
                throw new Error(`Invalid triggerHp: ${item.triggerHp}`)
            if (
                !Number.isInteger(item.hpRecovery) ||
                item.hpRecovery < MINIMUM_HP ||
                item.hpRecovery > MAXIMUM_HP
            )
                throw new Error(`Invalid hpRecovery: ${item.hpRecovery}`)
            return
        default:
            throw new Error(`Invalid item kind: ${kind}`)
    }
}

/** 撃破判定で進める 1 発。 */
interface KnockOutHit {
    readonly hit: DamageDistribution
    /** 本体が最初に受ける発なら、hit の代わりに使う分布。 */
    readonly firstBodyHit?: DamageDistribution
    /** 無くなる持ち物が残っている本体が受ける発なら、hit の代わりに使う分布。 */
    readonly heldItemHit?: DamageDistribution
    /** 本体の HP が満タンで、本体がまだ 1 発も受けていなければ、hit の代わりに使う分布。 */
    readonly fullHpHit?: DamageDistribution
    /** 本体が fullHpHit を使う発で、無くなる持ち物が残っているときに使う分布。 */
    readonly fullHpHeldItemHit?: DamageDistribution
    /** n 番目は、この使用でこの発までにみがわりが n + 1 発受けたときに、この発の代わりに進める発。 */
    readonly bySubstituteHits?: readonly KnockOutHit[]
}

/** 撃破判定の入力を、1 回の使用の発ごとに揃えて検証したもの。 */
interface ResolvedKnockOutDamage {
    readonly hits: readonly KnockOutHit[]
    /** 1 回目の使用から順に並べた、使用ごとの発。列より後の使用は hits を使う */
    readonly useHits: readonly (readonly KnockOutHit[])[]
    /** みがわりが無ければ NO_SUBSTITUTE_HP */
    readonly substituteHp: number
    readonly endured: boolean
    readonly survivesAtFullHp: boolean
    readonly hpChanges: HpChangeSchedule
    readonly item: KnockOutItem | undefined
    /** 撃破判定を始めるときの本体の残り HP。 */
    readonly hp: number
    readonly maxHp: number
}

/** hits の代わりに使う分布の列が、hits と同じ数だけ並んでいるか検証する。 */
const validateReplacementHits = (
    name: string,
    replacements: readonly DamageDistribution[] | undefined,
    hits: readonly DamageDistribution[],
) => {
    if (!Array.isArray(replacements))
        throw new Error(`Invalid ${name}: ${replacements}`)
    if (replacements.length !== hits.length)
        throw new Error(`Invalid ${name} length: ${replacements.length}`)
}

/** 発ごとの入力を検証し、発と、本体が最初に受ける発・持ち物が残っている本体が受ける発・本体が満タンで 1 発も受けていないあいだの発の分布を組にする。 */
const resolveKnockOutHits = ({
    hits,
    firstBodyHits,
    fullHpHits,
    fullHpItemHits,
    substituteHp,
    item,
}: KnockOutDamage): KnockOutHit[] => {
    if (
        hits.length < MINIMUM_HIT_ROLLS_COUNT ||
        hits.length > MAXIMUM_HITS_PER_USE
    )
        throw new Error(`Invalid hits length: ${hits.length}`)
    if (firstBodyHits !== undefined && firstBodyHits.length !== hits.length)
        throw new Error(`Invalid firstBodyHits length: ${firstBodyHits.length}`)
    const heldItemHits = item?.kind === "reduce-hit" ? item.hits : undefined
    if (heldItemHits !== undefined && heldItemHits.length !== hits.length)
        throw new Error(`Invalid item hits length: ${heldItemHits.length}`)
    const usesFullHpItemHits =
        fullHpHits !== undefined && heldItemHits !== undefined
    if (fullHpHits !== undefined)
        validateReplacementHits("fullHpHits", fullHpHits, hits)
    if (usesFullHpItemHits)
        validateReplacementHits("fullHpItemHits", fullHpItemHits, hits)
    // map は配列の穴を飛ばして検証をすり抜けるので、穴も undefined として検証に通す
    return Array.from(hits, (hit, index) => {
        validateDistribution(hit)
        const firstBodyHit =
            firstBodyHits === undefined
                ? undefined
                : (firstBodyHits[index] ?? hit)
        if (firstBodyHit !== undefined) {
            validateDistribution(firstBodyHit)
            if (substituteHp !== undefined && firstBodyHit.total !== hit.total)
                throw new Error(
                    `Invalid firstBodyHits total: ${firstBodyHit.total}`,
                )
        }
        // 持ち物が残っている本体と、倒れた本体・持ち物が無くなった本体が同じ発に並ぶことがあるので、みがわりが無くても合計を揃える
        const heldItemHit = heldItemHits?.[index]
        if (heldItemHit !== undefined && heldItemHit.total !== hit.total)
            throw new Error(`Invalid item hits total: ${heldItemHit.total}`)
        const fullHpHit = fullHpHits?.[index]
        if (fullHpHits !== undefined) {
            // 穴を hit で補うと、その発だけ効果が黙って掛からなくなる
            if (fullHpHit === undefined)
                throw new Error(`Invalid fullHpHits[${index}]: undefined`)
            validateDistribution(fullHpHit)
            if (substituteHp !== undefined && fullHpHit.total !== hit.total)
                throw new Error(`Invalid fullHpHits total: ${fullHpHit.total}`)
        }
        const fullHpHeldItemHit = usesFullHpItemHits
            ? fullHpItemHits?.[index]
            : undefined
        if (usesFullHpItemHits) {
            if (fullHpHeldItemHit === undefined)
                throw new Error(`Invalid fullHpItemHits[${index}]: undefined`)
            validateDistribution(fullHpHeldItemHit)
            if (fullHpHeldItemHit.total !== hit.total)
                throw new Error(
                    `Invalid fullHpItemHits total: ${fullHpHeldItemHit.total}`,
                )
        }
        return {
            hit,
            ...(firstBodyHit !== undefined && { firstBodyHit }),
            ...(heldItemHit !== undefined && { heldItemHit }),
            ...(fullHpHit !== undefined && { fullHpHit }),
            ...(fullHpHeldItemHit !== undefined && { fullHpHeldItemHit }),
        }
    })
}

/** みがわりが受けた発の数で変わる分布を検証し、発ごとの組に加える。name は例外の文に使う入力の名前 */
const withHitsBySubstituteHits = (
    hits: readonly KnockOutHit[],
    uses: readonly UseHits[] | undefined,
    damage: KnockOutDamage,
    name: string,
): readonly KnockOutHit[] => {
    if (uses === undefined && damage.usesBySubstituteHits === undefined)
        return hits
    // 省くと、その使用でみがわりが受けた発まで黙って数えてしまう
    if (!Array.isArray(uses)) throw new Error(`Invalid ${name}: ${uses}`)
    if (uses.length !== hits.length)
        throw new Error(`Invalid ${name} length: ${uses.length}`)
    const resolved = Array.from(uses, (use: UseHits | undefined, index) => {
        const useName = `${name}[${index}]`
        if (typeof use !== "object" || use === null)
            throw new Error(`Invalid ${useName}: ${use}`)
        const useHits = resolveSingleUseHits(use, damage, useName)
        if (useHits.length !== hits.length)
            throw new Error(`Invalid ${useName} hits length: ${useHits.length}`)
        return useHits
    })
    return hits.map((knockOutHit, hitIndex) => ({
        ...knockOutHit,
        bySubstituteHits: resolved.map((useHits, index) => {
            const replacement = useHits[hitIndex]
            // 壊れ方の違う組み合わせを足し合わせるので、どの壊れ方でも組み合わせ数の合計を揃える
            if (replacement?.hit.total !== knockOutHit.hit.total)
                throw new Error(
                    `Invalid ${name}[${index}] hits total: ${replacement?.hit.total}`,
                )
            return replacement
        }),
    }))
}

/** 1 回の使用だけの発ごとの入力を、ほかの使用と同じみがわり・持ち物の決まりで検証して組にする。name は例外の文に使う入力の名前 */
const resolveSingleUseHits = (
    { hits, firstBodyHits, itemHits, fullHpHits, fullHpItemHits }: UseHits,
    damage: KnockOutDamage,
    name: string,
): KnockOutHit[] => {
    const { substituteHp, item } = damage
    if (!Array.isArray(hits)) throw new Error(`Invalid ${name} hits: ${hits}`)
    // 省くと、その使用でばけのかわ・マルチスケイル・半減きのみが黙って効かなくなる
    if (damage.firstBodyHits !== undefined && !Array.isArray(firstBodyHits))
        throw new Error(`Invalid ${name} firstBodyHits: ${firstBodyHits}`)
    if (damage.fullHpHits !== undefined && !Array.isArray(fullHpHits))
        throw new Error(`Invalid ${name} fullHpHits: ${fullHpHits}`)
    const firstUse = {
        hits,
        ...(firstBodyHits !== undefined && { firstBodyHits }),
        ...(fullHpHits !== undefined && { fullHpHits }),
        ...(fullHpItemHits !== undefined && { fullHpItemHits }),
        ...(substituteHp !== undefined && { substituteHp }),
    }
    if (item?.kind !== "reduce-hit") return resolveKnockOutHits(firstUse)
    if (!Array.isArray(itemHits))
        throw new Error(`Invalid ${name} itemHits: ${itemHits}`)
    if (fullHpHits !== undefined && !Array.isArray(fullHpItemHits))
        throw new Error(`Invalid ${name} fullHpItemHits: ${fullHpItemHits}`)
    const firstUseItem: KnockOutItem = { kind: "reduce-hit", hits: itemHits }
    validateItem(firstUseItem)
    return resolveKnockOutHits({ ...firstUse, item: firstUseItem })
}

/**
 * 使用ごとに違う発を、1 回目の使用から順に並べて検証する。
 * @throws laterUses が配列でないか、99 個を超えるか、オブジェクトでない要素を含む場合と、各使用の発がほかの使用と同じ決まりに合わない場合。
 */
const resolveEachUseHits = (
    damage: KnockOutDamage,
    hits: readonly KnockOutHit[],
): (readonly KnockOutHit[])[] => {
    const { firstUse, laterUses } = damage
    const resolveUse = (use: SingleUseDamage, name: string) =>
        withHitsBySubstituteHits(
            resolveSingleUseHits(use, damage, name),
            use.usesBySubstituteHits,
            damage,
            `${name} usesBySubstituteHits`,
        )
    const firstUseHits =
        firstUse === undefined ? hits : resolveUse(firstUse, "firstUse")
    if (laterUses === undefined) return [firstUseHits]
    if (!Array.isArray(laterUses))
        throw new Error(`Invalid laterUses: ${laterUses}`)
    if (laterUses.length > MAXIMUM_LATER_USES)
        throw new Error(`Invalid laterUses length: ${laterUses.length}`)
    return [
        firstUseHits,
        // map は配列の穴を飛ばすので、穴も undefined として検証に通す
        ...Array.from(laterUses, (use: SingleUseDamage | undefined, index) => {
            const name = `laterUses[${index}]`
            if (typeof use !== "object" || use === null)
                throw new Error(`Invalid ${name}: ${use}`)
            return resolveUse(use, name)
        }),
    ]
}

/** 使用ごとの分布を、1 回の使用を 1 発として検証済みの発に揃える。 */
const resolveUseHits = (
    damage: readonly number[] | DamageDistribution | RepeatedDamage,
): KnockOutHit[] => {
    if ("first" in damage) {
        validateDistribution(damage.first)
        validateDistribution(damage.rest)
        return [{ hit: damage.rest, firstBodyHit: damage.first }]
    }
    const distribution = resolveDistribution(damage)
    return [{ hit: distribution, firstBodyHit: distribution }]
}

/**
 * 乱数配列・分布・1 回目だけ違う繰り返し・発ごとのどの入力も、撃破判定を始める HP と合わせて検証済みの発ごとの形に揃える。
 * 使用ごとの分布は、1 回の使用を 1 発として進める
 */
const resolveKnockOutDamage = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
): ResolvedKnockOutDamage => {
    if (!("hits" in damage)) {
        const hits = resolveUseHits(damage)
        validateHp(hp)
        return {
            hits,
            useHits: [],
            substituteHp: NO_SUBSTITUTE_HP,
            endured: false,
            survivesAtFullHp: false,
            hpChanges: NO_HP_CHANGES,
            item: undefined,
            hp,
            maxHp: hp,
        }
    }
    if (damage.substituteHp !== undefined)
        validateSubstituteHp(damage.substituteHp)
    if (damage.item !== undefined) validateItem(damage.item)
    const hits = withHitsBySubstituteHits(
        resolveKnockOutHits(damage),
        damage.usesBySubstituteHits,
        damage,
        "usesBySubstituteHits",
    )
    const useHits = resolveEachUseHits(damage, hits)
    const hpChanges =
        damage.hpChanges === undefined ? NO_HP_CHANGES : damage.hpChanges
    validateHpChanges(hpChanges)
    if (damage.maxHp !== undefined) validateMaxHp(damage.maxHp)
    validateHp(hp)
    const maxHp = damage.maxHp ?? hp
    if (hp > maxHp) throw new Error(`Invalid hp: ${hp}`)
    return {
        hits,
        useHits,
        substituteHp: damage.substituteHp ?? NO_SUBSTITUTE_HP,
        endured: damage.endured === true,
        survivesAtFullHp: damage.survivesAtFullHp === true,
        hpChanges,
        item: damage.item,
        hp,
        maxHp,
    }
}

/** 場合の数の比を割合にする。 */
export const probabilityOf = (favorable: bigint, total: bigint): number => {
    const divisor = Number(total)
    if (Number.isFinite(divisor)) return Number(favorable) / divisor
    // 分母が double の範囲を超えると Number() が Infinity になり、そのまま割ると NaN になる。
    // 分子と分母から同じビット数だけ落として、比を保ったまま範囲に収める
    const excessBits = BigInt(
        total.toString(BINARY_RADIX).length - MAXIMUM_CONVERTIBLE_BITS,
    )
    return Number(favorable >> excessBits) / Number(total >> excessBits)
}

/** 本体の残り HP と、無くなる持ち物が残っているか。 */
interface BodyState {
    readonly hp: number
    readonly held: boolean
}

/**
 * 撃破判定の途中の、状態ごとの組み合わせ数。
 * みがわりが残っている間は本体が技を受けないので、状態はみがわりの残り HP と本体の残り HP の積ではなく和で足りる。
 * 技以外の増減は乱数によらないので、まだ技を受けていない本体の残り HP と持ち物は 1 つに決まり、みがわりの状態と fresh で共有する。
 * 残り HP が 0 の状態を吸収状態にすることで、本体の状態数を最大 HP + 1 に抑える。
 * 無くなる持ち物が残っているかは残り HP から決まらないので本体の状態を分ける。持ち物は 1 つなので 2 つに分ければ足りる
 */
interface KnockOutCounts {
    /** みがわりの残り HP ごとの組み合わせ数。0 番は使わない */
    readonly substitute: readonly bigint[]
    /** 本体がまだ 1 発も受けていない組み合わせ数。 */
    readonly fresh: bigint
    /** 本体がまだ 1 発も受けていない間の本体。 */
    readonly unhit: BodyState
    /** 無くなる持ち物が残っていない本体の、残り HP ごとの組み合わせ数。0 番が倒れた状態で、倒れた組み合わせは持ち物の有無によらずここに入れる */
    readonly body: readonly bigint[]
    /** 無くなる持ち物が残っている本体の、残り HP ごとの組み合わせ数。0 番は使わない。無くなる持ち物が無い入力では空 */
    readonly holding: readonly bigint[]
    /** すべての組み合わせ数。 */
    readonly total: bigint
}

/** 1 発も受けていない状態。みがわりがあれば本体より先にみがわりが受ける */
const initialCounts = ({
    substituteHp,
    hp,
    maxHp,
    item,
}: ResolvedKnockOutDamage): KnockOutCounts => {
    const substitute = Array.from({ length: substituteHp + 1 }, () => 0n)
    if (substituteHp !== NO_SUBSTITUTE_HP) substitute[substituteHp] = 1n
    // 確率で耐える持ち物は無くならないので、残っているかで本体を分けない
    const consumable = item !== undefined && item.kind !== "survive-by-chance"
    return {
        substitute,
        fresh: substituteHp === NO_SUBSTITUTE_HP ? 1n : 0n,
        // 回復のきのみを食べるのは発と増減のあとなので、発動の HP 以下から始めても持ったままにする
        unhit: { hp, held: consumable },
        body: Array.from({ length: maxHp + 1 }, () => 0n),
        holding: consumable ? Array.from({ length: maxHp + 1 }, () => 0n) : [],
        total: 1n,
    }
}

/** 回復のきのみが残っていて、倒れずに発動の HP 以下になった本体が食べたあとの残り HP。食べなければ undefined */
const eatenHpOf = (
    hp: number,
    held: boolean,
    { item, maxHp }: ResolvedKnockOutDamage,
): number | undefined =>
    held &&
    item?.kind === "heal-at-hp" &&
    hp !== KNOCKED_OUT_HP &&
    hp <= item.triggerHp
        ? Math.min(hp + item.hpRecovery, maxHp)
        : undefined

/** 技以外の HP の増減を順に受けたあとの本体。増減 1 つごとに回復のきのみを見る。倒れたら回復しない */
const bodyAfterChanges = (
    body: BodyState,
    changes: readonly number[],
    damage: ResolvedKnockOutDamage,
): BodyState =>
    changes.reduce((current, change) => {
        if (current.hp === KNOCKED_OUT_HP) return current
        const hp = Math.min(
            Math.max(current.hp + change, KNOCKED_OUT_HP),
            damage.maxHp,
        )
        const eatenHp = eatenHpOf(hp, current.held, damage)
        return eatenHp === undefined
            ? { hp, held: current.held }
            : { hp: eatenHp, held: false }
    }, body)

/** 技以外の HP の増減を受ける。まだ技を受けていない本体が倒れたら、みがわりと fresh の組み合わせも倒れた状態に移す */
const applyHpChanges = (
    counts: KnockOutCounts,
    changes: readonly number[],
    damage: ResolvedKnockOutDamage,
): KnockOutCounts => {
    if (changes.length === 0) return counts
    const body = counts.body.map(() => 0n)
    const holding = counts.holding.map(() => 0n)
    const place = (hp: number, held: boolean, combinations: bigint) => {
        // 倒れた組み合わせは持ち物の有無によらず body の 0 番に集める
        const target = held && hp !== KNOCKED_OUT_HP ? holding : body
        target[hp] = (target[hp] ?? 0n) + combinations
    }
    for (const [remaining, count] of counts.body.entries()) {
        if (count === 0n) continue
        const to = bodyAfterChanges(
            { hp: remaining, held: false },
            changes,
            damage,
        )
        place(to.hp, to.held, count)
    }
    for (const [remaining, count] of counts.holding.entries()) {
        if (count === 0n) continue
        const to = bodyAfterChanges(
            { hp: remaining, held: true },
            changes,
            damage,
        )
        place(to.hp, to.held, count)
    }
    const unhit = bodyAfterChanges(counts.unhit, changes, damage)
    if (unhit.hp !== KNOCKED_OUT_HP) return { ...counts, unhit, body, holding }
    body[KNOCKED_OUT_HP] = counts.substitute.reduce(
        (sum, count) => sum + count,
        (body[KNOCKED_OUT_HP] ?? 0n) + counts.fresh,
    )
    return {
        substitute: counts.substitute.map(() => 0n),
        fresh: 0n,
        unhit,
        body,
        holding,
        total: counts.total,
    }
}

/** 使用の前に受ける増減。2 回目以降は前の使用とのあいだのもので、列が尽きたら最後の要素を使う */
const hpChangesBefore = (
    { beforeFirstUse, betweenUses }: HpChangeSchedule,
    use: number,
): readonly number[] => {
    if (use === FIRST_HIT_COUNT) return beforeFirstUse
    const gap = Math.min(use - FIRST_HIT_COUNT, betweenUses.length)
    return betweenUses[gap - 1] ?? []
}

/** 本体が受ける発に使う分布と、使ったあとに無くなる持ち物が残っているか。 */
interface BodyHit {
    readonly distribution: DamageDistribution
    readonly keepsItem: boolean
}

/** 1 発でも受けた本体が受ける発の分布。無くなる持ち物が残っていれば、持ち物の分布を使って無くなる */
const bodyHitOf = (
    { hit, heldItemHit }: KnockOutHit,
    held: boolean,
): BodyHit =>
    held && heldItemHit !== undefined
        ? { distribution: heldItemHit, keepsItem: false }
        : { distribution: hit, keepsItem: held }

/** 本体が最初に受ける発の分布。firstBodyHits の分布を使う発には、持ち物の分布を使わない */
const freshBodyHitOf = (
    knockOutHit: KnockOutHit,
    { hp, held }: BodyState,
    maxHp: number,
): BodyHit => {
    const { firstBodyHit, fullHpHit, fullHpHeldItemHit } = knockOutHit
    if (firstBodyHit !== undefined)
        return { distribution: firstBodyHit, keepsItem: held }
    if (fullHpHit === undefined || hp !== maxHp)
        return bodyHitOf(knockOutHit, held)
    return held && fullHpHeldItemHit !== undefined
        ? { distribution: fullHpHeldItemHit, keepsItem: false }
        : { distribution: fullHpHit, keepsItem: held }
}

/**
 * 確率で耐える持ち物は倒れる遷移を outOf 通りに分けるので、ほかの遷移も outOf 倍して分母を揃える。
 * 持たない入力で 1 倍を掛けるとすべての撃破判定が遅くなるので、掛け算を通さない
 */
const scaleByChance = (
    combinations: bigint,
    item: KnockOutItem | undefined,
): bigint =>
    item?.kind === "survive-by-chance"
        ? combinations * BigInt(item.outOf)
        : combinations

/**
 * 本体が 1 発を受けたあとの残り HP と持ち物ごとに、組み合わせ数を place に渡す。body の held は、この発で使う持ち物を除いたもの。
 * 配列で返さないのは、乱数ごとに配列を作ると能力ポイントの逆算が遅くなるため
 */
const placeBodyAfterHit = (
    { hp, held }: BodyState,
    hitDamage: number,
    combinations: bigint,
    floor: number,
    damage: ResolvedKnockOutDamage,
    place: (hp: number, held: boolean, combinations: bigint) => void,
) => {
    const { item, maxHp } = damage
    const next = Math.max(hp - hitDamage, floor)
    if (next !== KNOCKED_OUT_HP) {
        const eatenHp = eatenHpOf(next, held, damage)
        if (eatenHp === undefined)
            place(next, held, scaleByChance(combinations, item))
        else place(eatenHp, false, scaleByChance(combinations, item))
        return
    }
    // 持ち物が耐えるのは、こらえる・満タンで耐える下限でも倒れる発だけ
    if (held && item?.kind === "survive-at-full-hp" && hp === maxHp)
        place(SURVIVED_HP, false, combinations)
    else if (item?.kind === "survive-by-chance") {
        const survivals = BigInt(item.survivals)
        place(SURVIVED_HP, held, combinations * survivals)
        place(
            KNOCKED_OUT_HP,
            held,
            combinations * (BigInt(item.outOf) - survivals),
        )
    } else place(KNOCKED_OUT_HP, held, combinations)
}

/** 1 発ぶん状態を進める。floorOf は残り HP ごとの、この発で倒れずに残る HP の下限 */
const advanceHit = (
    counts: KnockOutCounts,
    knockOutHit: KnockOutHit,
    floorOf: (remaining: number) => number,
    damage: ResolvedKnockOutDamage,
): KnockOutCounts => {
    const { hit } = knockOutHit
    const { maxHp } = damage
    const scaled = (combinations: bigint) =>
        scaleByChance(combinations, damage.item)
    const substituteHit =
        counts.unhit.hp === maxHp ? (knockOutHit.fullHpHit ?? hit) : hit
    const substitute = counts.substitute.map(() => 0n)
    let fresh = 0n
    for (
        let remaining = MINIMUM_SUBSTITUTE_HP;
        remaining < counts.substitute.length;
        remaining++
    ) {
        const count = counts.substitute[remaining] ?? 0n
        if (count === 0n) continue
        for (const outcome of substituteHit.outcomes) {
            // 壊れた発の余りは本体に及ばない
            if (outcome.damage >= remaining) {
                fresh += scaled(count * outcome.count)
                continue
            }
            const nextRemaining = remaining - outcome.damage
            substitute[nextRemaining] =
                (substitute[nextRemaining] ?? 0n) +
                scaled(count * outcome.count)
        }
    }
    const body = counts.body.map(() => 0n)
    const holding = counts.holding.map(() => 0n)
    const place = (hp: number, held: boolean, combinations: bigint) => {
        // 倒れた組み合わせは持ち物の有無によらず body の 0 番に集める
        const target = held && hp !== KNOCKED_OUT_HP ? holding : body
        target[hp] = (target[hp] ?? 0n) + combinations
    }
    const receive = (
        remaining: number,
        count: bigint,
        { distribution, keepsItem }: BodyHit,
    ) => {
        const floor = floorOf(remaining)
        for (const outcome of distribution.outcomes)
            placeBodyAfterHit(
                { hp: remaining, held: keepsItem },
                outcome.damage,
                count * outcome.count,
                floor,
                damage,
                place,
            )
    }
    const freshBodyHit = freshBodyHitOf(knockOutHit, counts.unhit, maxHp)
    if (counts.fresh !== 0n)
        receive(counts.unhit.hp, counts.fresh, freshBodyHit)
    // 下限で生き返らせないよう、倒れた組み合わせは下限を掛けずに倒れたまま移す
    place(
        KNOCKED_OUT_HP,
        false,
        scaled((counts.body[KNOCKED_OUT_HP] ?? 0n) * hit.total),
    )
    // 満タンに戻っていても fullHpHits は使わない。1 発でも受けた本体が回復したあとの半減は数えないと決めている
    const emptyHandedHit = bodyHitOf(knockOutHit, false)
    for (
        let remaining = KNOCKED_OUT_HP + 1;
        remaining < counts.body.length;
        remaining++
    ) {
        const count = counts.body[remaining] ?? 0n
        if (count === 0n) continue
        receive(remaining, count, emptyHandedHit)
    }
    const holdingHit = bodyHitOf(knockOutHit, true)
    for (
        let remaining = KNOCKED_OUT_HP + 1;
        remaining < counts.holding.length;
        remaining++
    ) {
        const count = counts.holding[remaining] ?? 0n
        if (count === 0n) continue
        receive(remaining, count, holdingHit)
    }
    return {
        substitute,
        fresh,
        unhit: counts.unhit,
        body,
        holding,
        // みがわりが無ければ、fresh に組み合わせが残るのは 1 回目の使用の 1 発目だけで、そのときはすべてが fresh にある。
        // みがわりが無い入力では、本体が最初に受ける発の合計が hits と違ってよいので、使った分布の合計を掛ける。みがわりがあれば合計が同じことを検証してある
        total: scaled(
            counts.total *
                (counts.fresh === 0n
                    ? hit.total
                    : freshBodyHit.distribution.total),
        ),
    }
}

const addCombinations = (
    a: readonly bigint[],
    b: readonly bigint[],
): bigint[] => a.map((count, index) => count + (b[index] ?? 0n))

/** 同じ発まで進めた組み合わせを足し合わせる。total と unhit はどちらも同じなので a のものを使う */
const mergeCounts = (a: KnockOutCounts, b: KnockOutCounts): KnockOutCounts => ({
    ...a,
    substitute: addCombinations(a.substitute, b.substitute),
    fresh: a.fresh + b.fresh,
    body: addCombinations(a.body, b.body),
    holding: addCombinations(a.holding, b.holding),
})

/**
 * みがわりが受けた発の数で変わる発を順に進める。
 * 本体がこの使用で何発受けたかは残り HP から決まらないので、みがわりが壊れた発ごとに組み合わせを分けて進め、最後に足し合わせる
 */
const advanceBySubstituteHits = (
    counts: KnockOutCounts,
    hits: readonly KnockOutHit[],
    advance: (counts: KnockOutCounts, hit: KnockOutHit) => KnockOutCounts,
): KnockOutCounts => {
    const noSubstitute = counts.substitute.map(() => 0n)
    let advanced = hits.reduce(advance, { ...counts, substitute: noSubstitute })
    let guarded: KnockOutCounts = {
        ...counts,
        fresh: 0n,
        body: counts.body.map(() => 0n),
        holding: counts.holding.map(() => 0n),
    }
    for (const index of hits.keys()) {
        const [hit, ...restHits] = hits
            .slice(index)
            .map((each) => each.bySubstituteHits?.[index] ?? each)
        if (hit === undefined) break
        const next = advance(guarded, hit)
        if (next.fresh !== 0n)
            advanced = mergeCounts(
                advanced,
                restHits.reduce(advance, { ...next, substitute: noSubstitute }),
            )
        guarded = { ...next, fresh: 0n }
    }
    return mergeCounts(advanced, guarded)
}

/** 1 回の使用ぶん、使用の前の HP の増減を受けてから発を順に進める。 */
const advanceUse = (
    counts: KnockOutCounts,
    damage: ResolvedKnockOutDamage,
    use: number,
): KnockOutCounts => {
    const enduring = damage.endured && use === FIRST_HIT_COUNT
    const floorOf = (remaining: number) =>
        enduring || (damage.survivesAtFullHp && remaining === damage.maxHp)
            ? SURVIVED_HP
            : KNOCKED_OUT_HP
    const hits = damage.useHits[use - FIRST_HIT_COUNT] ?? damage.hits
    const advance = (current: KnockOutCounts, hit: KnockOutHit) =>
        advanceHit(current, hit, floorOf, damage)
    const start = applyHpChanges(
        counts,
        hpChangesBefore(damage.hpChanges, use),
        damage,
    )
    const variesBySubstituteHits = hits.some(
        ({ bySubstituteHits }) => bySubstituteHits !== undefined,
    )
    return variesBySubstituteHits &&
        start.substitute.some((count) => count !== 0n)
        ? advanceBySubstituteHits(start, hits, advance)
        : hits.reduce(advance, start)
}

/** 指定した回数まで使用を重ねた状態を数える。 */
const countKnockOuts = (
    damage: ResolvedKnockOutDamage,
    hits: number,
): KnockOutCounts => {
    let counts = initialCounts(damage)
    for (let used = FIRST_HIT_COUNT; used <= hits; used++)
        counts = advanceUse(counts, damage, used)
    return counts
}

/**
 * 指定した回数の使用までに HP を削り切る確率を求める。
 * 場合の数は bigint で数え、最後の割り算でのみ number に変換する。
 */
const knockOutProbabilityOf = (
    damage: ResolvedKnockOutDamage,
    hits: number,
): number => {
    const { body, total } = countKnockOuts(damage, hits)
    return probabilityOf(body[KNOCKED_OUT_HP] ?? 0n, total)
}

/**
 * 使用を 1 回ずつ重ね、倒せる組み合わせが初めて出た回数を乱数 n 発、すべての組み合わせで倒せた回数を確定数にする。
 * どちらも上限の回数までに届かなければ上限にする
 */
const knockOutHitsOf = (
    damage: ResolvedKnockOutDamage,
): Pick<KnockOut, "guaranteedHits" | "possibleHits"> => {
    let counts = initialCounts(damage)
    let possibleHits = MAXIMUM_HIT_COUNT
    for (let hits = FIRST_HIT_COUNT; hits <= MAXIMUM_HIT_COUNT; hits++) {
        counts = advanceUse(counts, damage, hits)
        const knockedOut = counts.body[KNOCKED_OUT_HP] ?? 0n
        if (knockedOut !== 0n) possibleHits = Math.min(possibleHits, hits)
        if (knockedOut === counts.total)
            return { guaranteedHits: hits, possibleHits }
    }
    return { guaranteedHits: MAXIMUM_HIT_COUNT, possibleHits }
}

/**
 * 使用を 1 回ずつ重ね、reached を満たした使用で数えるのをやめる。指定した回数までに満たせば true。
 * 倒れた状態は吸収状態なので、倒せる組み合わせが出たこともすべて倒れたことも、それより後の使用で覆らない
 */
const reachesWithin = (
    damage: ResolvedKnockOutDamage,
    hits: number,
    reached: (counts: KnockOutCounts) => boolean,
): boolean => {
    let counts = initialCounts(damage)
    for (let used = FIRST_HIT_COUNT; used <= hits; used++) {
        counts = advanceUse(counts, damage, used)
        if (reached(counts)) return true
    }
    return false
}

/**
 * ダメージ乱数配列と現在 HP から、確定数、乱数 n 発、その撃破確率を求める。
 */
export const calculateKnockOut = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
): KnockOut => {
    const resolved = resolveKnockOutDamage(damage, hp)
    const { guaranteedHits, possibleHits } = knockOutHitsOf(resolved)
    return {
        guaranteedHits,
        possibleHits,
        possibleHitsProbability: knockOutProbabilityOf(resolved, possibleHits),
    }
}

/** 指定した回数の使用以内に倒せる確率。hits は使用の回数で、KnockOutDamage の hits（1 回の使用の中の発）とは別 */
export const calculateKnockOutProbability = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
    hits: number,
): number => {
    const resolved = resolveKnockOutDamage(damage, hp)
    validateHitCount(hits)
    return knockOutProbabilityOf(resolved, hits)
}

/**
 * 指定した回数の使用までに倒せる組み合わせが 1 つでもあるか。hits は使用の回数で、KnockOutDamage の hits（1 回の使用の中の発）とは別。
 * 確率に割ると極めて小さい値が 0 に丸まるので、組み合わせ数で見る
 */
export const isKnockOutPossibleWithin = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
    hits: number,
): boolean => {
    const resolved = resolveKnockOutDamage(damage, hp)
    validateHitCount(hits)
    return reachesWithin(
        resolved,
        hits,
        ({ body }) => (body[KNOCKED_OUT_HP] ?? 0n) !== 0n,
    )
}

/**
 * 指定した回数の使用までに、すべての組み合わせで倒せるか。hits は使用の回数で、KnockOutDamage の hits（1 回の使用の中の発）とは別。
 * 確率に割ると 1 に近い値が 1 に丸まるので、組み合わせ数で比べる
 */
export const isKnockOutGuaranteedWithin = (
    damage:
        | readonly number[]
        | DamageDistribution
        | RepeatedDamage
        | KnockOutDamage,
    hp: number,
    hits: number,
): boolean => {
    const resolved = resolveKnockOutDamage(damage, hp)
    validateHitCount(hits)
    return reachesWithin(
        resolved,
        hits,
        ({ body, total }) => (body[KNOCKED_OUT_HP] ?? 0n) === total,
    )
}

/** 1 回の使用のあとの、防御側の状態。 */
export interface StateAfterUse {
    /** この状態になる組み合わせ数。 */
    readonly count: bigint
    /** この状態になるときに、使用が与えたダメージの合計の最小値。firstBodyHits の発では、消費する HP ではなく hits のダメージで数える */
    readonly minDamage: number
    /** この状態になるときに、使用が与えたダメージの合計の最大値。数え方は minDamage と同じ */
    readonly maxDamage: number
    /** 本体の残り HP。0 なら倒れている */
    readonly hp: number
    /** 無くなる持ち物がこの使用で無くなったか。 */
    readonly itemConsumed: boolean
    /** みがわりの残り HP。みがわりが無いか壊れたあとは 0 */
    readonly substituteHp: number
    /** この使用でみがわりが受けた発の数。残りの発は本体が受けている */
    readonly substituteHits: number
}

/** 1 回の使用のあとの、起こりうるすべての状態。 */
export interface StatesAfterUse {
    readonly states: readonly StateAfterUse[]
    /** すべての組み合わせ数。states の count の合計 */
    readonly total: bigint
    /** 1 回の使用の発の数。 */
    readonly hitCount: number
}

/** この状態の本体かみがわりが受ける発。みがわりが受けた発の数で変わる発では、その数の発に差し替える */
const hitInState = (
    hit: KnockOutHit,
    { substituteHp, substituteHits }: StateAfterUse,
): KnockOutHit => {
    const hitsOnSubstitute =
        substituteHp === NO_SUBSTITUTE_HP ? substituteHits : substituteHits + 1
    return hit.bySubstituteHits?.[hitsOnSubstitute - 1] ?? hit
}

/** 受けた発のダメージの範囲を、使用の合計に足した状態。 */
const addDamageRange = (
    state: StateAfterUse,
    minDamage: number,
    maxDamage: number,
): StateAfterUse => ({
    ...state,
    minDamage: state.minDamage + minDamage,
    maxDamage: state.maxDamage + maxDamage,
})

const addDistributionRange = (
    state: StateAfterUse,
    { outcomes }: DamageDistribution,
): StateAfterUse => {
    const damages = outcomes.map(({ damage }) => damage)
    return addDamageRange(state, Math.min(...damages), Math.max(...damages))
}

const statesAfterSubstituteHit = (
    state: StateAfterUse,
    { hit, fullHpHit }: KnockOutHit,
    { item, maxHp }: ResolvedKnockOutDamage,
): StateAfterUse[] => {
    const { outcomes } = state.hp === maxHp ? (fullHpHit ?? hit) : hit
    return outcomes.map((outcome) => ({
        ...addDamageRange(state, outcome.damage, outcome.damage),
        count: scaleByChance(state.count * outcome.count, item),
        // 壊れた発の余りは本体に及ばない
        substituteHp: Math.max(
            state.substituteHp - outcome.damage,
            NO_SUBSTITUTE_HP,
        ),
        substituteHits: state.substituteHits + 1,
    }))
}

const statesAfterBodyHit = (
    state: StateAfterUse,
    hit: KnockOutHit,
    isFirstBodyHit: boolean,
    startsWithConsumable: boolean,
    damage: ResolvedKnockOutDamage,
): StateAfterUse[] => {
    const { maxHp } = damage
    const body = {
        hp: state.hp,
        held: startsWithConsumable && !state.itemConsumed,
    }
    const { distribution, keepsItem } = isFirstBodyHit
        ? freshBodyHitOf(hit, body, maxHp)
        : bodyHitOf(hit, body.held)
    const replacesDamage = isFirstBodyHit && hit.firstBodyHit !== undefined
    const floor =
        damage.endured || (damage.survivesAtFullHp && state.hp === maxHp)
            ? SURVIVED_HP
            : KNOCKED_OUT_HP
    const states: StateAfterUse[] = []
    for (const outcome of distribution.outcomes) {
        const damaged = replacesDamage
            ? addDistributionRange(state, hit.hit)
            : addDamageRange(state, outcome.damage, outcome.damage)
        placeBodyAfterHit(
            { hp: state.hp, held: keepsItem },
            outcome.damage,
            state.count * outcome.count,
            floor,
            damage,
            (hp, held, count) =>
                states.push({
                    ...damaged,
                    count,
                    hp,
                    itemConsumed: startsWithConsumable && !held,
                }),
        )
    }
    return states
}

/** 残り HP と持ち物などが同じ状態を 1 つにまとめる */
const mergeStates = (states: readonly StateAfterUse[]): StateAfterUse[] => {
    const merged = new Map<string, StateAfterUse>()
    for (const state of states) {
        const key = [
            state.hp,
            state.itemConsumed,
            state.substituteHp,
            state.substituteHits,
        ].join()
        const same = merged.get(key)
        merged.set(
            key,
            same === undefined
                ? state
                : {
                      ...state,
                      count: same.count + state.count,
                      minDamage: Math.min(same.minDamage, state.minDamage),
                      maxDamage: Math.max(same.maxDamage, state.maxDamage),
                  },
        )
    }
    return [...merged.values()]
}

/**
 * 1 回目の使用のあとの状態を、残り HP と持ち物などの組ごとに数える。
 * 撃破判定の KnockOutCounts を使わないのは、ダメージの最小と最大や、みがわりが受けた発の数を持たせると、能力ポイントの逆算が遅くなるため
 * @throws 撃破判定と同じ入力の誤りがある場合と、この関数では数えない hpChanges がある場合。
 */
export const countStatesAfterUse = (
    knockOutDamage: KnockOutDamage,
    hp: number,
): StatesAfterUse => {
    if (knockOutDamage.hpChanges !== undefined)
        throw new Error("Invalid hpChanges: not supported")
    const damage = resolveKnockOutDamage(knockOutDamage, hp)
    const startsWithConsumable = initialCounts(damage).unhit.held
    const [hits = damage.hits] = damage.useHits
    let states: readonly StateAfterUse[] = [
        {
            count: 1n,
            minDamage: NO_DAMAGE,
            maxDamage: NO_DAMAGE,
            hp,
            itemConsumed: false,
            substituteHp: damage.substituteHp,
            substituteHits: 0,
        },
    ]
    for (const [hitIndex, useHit] of hits.entries())
        states = mergeStates(
            states.flatMap((state) => {
                const hit = hitInState(useHit, state)
                // 倒れた組み合わせにも発のダメージを足すのは、技のダメージの範囲が、倒れたあとの発も含むため
                if (state.hp === KNOCKED_OUT_HP)
                    return {
                        ...addDistributionRange(state, hit.hit),
                        count: scaleByChance(
                            state.count * hit.hit.total,
                            damage.item,
                        ),
                    }
                return state.substituteHp === NO_SUBSTITUTE_HP
                    ? statesAfterBodyHit(
                          state,
                          hit,
                          hitIndex === state.substituteHits,
                          startsWithConsumable,
                          damage,
                      )
                    : statesAfterSubstituteHit(state, hit, damage)
            }),
        )
    return {
        states,
        total: states.reduce((sum, { count }) => sum + count, 0n),
        hitCount: hits.length,
    }
}

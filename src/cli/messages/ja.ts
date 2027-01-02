import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"
import type { Who } from "@/cli/result"
import { GENDERS, STATUS_CONDITIONS } from "@/index"

const languageChoices = LANGUAGES.join(" か ")
const LIST_SEPARATOR = "、"
/** 識別子を並べる区切り */
const ID_SEPARATOR = "・"
const STATUS_IDS = STATUS_CONDITIONS.join(ID_SEPARATOR)
const GENDER_IDS = GENDERS.join(ID_SEPARATOR)
const ABILITY_LEFT_OUT =
    "省くと持てる特性の 1 つ目で計算し、none を渡すと特性なしで計算する。"
const HELD_SEED =
    "持っているシードによる変化は含めずに書く。シードは対応するフィールドで発動する。"
const CHARGE_RAISED_RANK =
    "メテオビームとエレクトロビームは、力をためる前のランクを書く。ためるときに上がるとくこうは計算に入る。"
const HAZARD_SWITCH_IN =
    "交代で出る前の HP を --defender-current-hp で渡す。防御側がすでに場にいるなら、これは渡さない。メガストーンを持つ防御側は、メガシンカした姿で出てくる。出てきたあとにメガシンカするものは、設置技のダメージを引いた HP を --defender-current-hp で渡し、これは渡さない。"

const STAT_POINTS_SUBJECTS = {
    pokemon: "能力ポイント",
    attacker: "攻撃側の能力ポイント",
    defender: "防御側の能力ポイント",
} as const

const candidatesOf = (suggestions: readonly string[]): string =>
    suggestions.length === 0
        ? ""
        : `（候補: ${suggestions.join(LIST_SEPARATOR)}）`

/** 「攻撃側の」「attackers[0] の」のように、警告の主語を「の」まで付けて返す */
const whoOf = (who: Who): string => {
    if (who === "attacker") return "攻撃側の"
    if (who === "defender") return "防御側の"
    if ("attackOrder" in who) return `${who.attackOrder} 匹目の`
    return `${who.position} の`
}

export const ja: Messages = {
    help: {
        program:
            "ポケモンのダメージ計算機。ポケモン・技・特性・持ち物・性格・天候・フィールド・タイプの ID は、英語名や日本語名でも指定できる。大文字と小文字、空白、記号、ひらがなとカタカナの違いは無視する。",
        languageOption:
            "表示の言語。ja か en。省くと環境変数 PDC_LANG の値を使い、それも無ければ ja にする。",
        commands: {
            batch: "攻撃側の技を、防御側の全員に対して計算する。",
            calc: "技 1 回のダメージを計算する。",
            confusion: "混乱したポケモンが自分に与えるダメージを計算する。",
            search: "ID・英語名・日本語名から ID を探す。ID、表示の言語の名前、もう一方の言語の名前をタブ区切りで出す。",
            sp: "技を耐える、または技で倒すのに要る能力ポイントを求める。",
            stats: "育成したポケモンの実数値を出す。",
            type: "ポケモンが受ける倍率を、攻撃のタイプごとに出す。マルチスケイルや、もふもふの接触技の半減のように、攻撃のタイプ以外の条件で決まる特性の効果と、持ち物・天候・フィールド・攻撃側の特性の効果は含めない。",
        },
        arguments: {
            moveId: "技の ID。",
            secondMoveId:
                "2 匹目が使う技の ID。--attacker も 2 つ書くと、2 匹が書いた順に 1 回ずつ同じ防御側を攻撃したときのダメージと、倒せる確率を出す。攻撃側のオプションは、直前に書いた --attacker のポケモンに掛かる。",
            pokemonId: "ポケモンの ID。",
            kind: (kinds) => `${kinds.join(ID_SEPARATOR)} のどれか。`,
            query: "ID か名前の一部。表記の揺れは無視する。含むものが無ければ近い ID を出す。省くとその種類の ID をすべて出す。",
            typeId: "攻撃のタイプの ID。省くと 18 タイプすべての倍率を出す。",
        },
        optionGroups: {
            build: "育成のオプション:",
            field: "場のオプション:",
            move: "技のオプション:",
            battleState: "戦闘中の状態のオプション:",
            residualDamage: "定数ダメージのオプション:",
        },
        statPoints: (subject, presets, remainder) =>
            `${STAT_POINTS_SUBJECTS[subject]}。h,a,b,c,d,s の 6 つの値を 0,32,0,0,2,32 のように並べるか、a32,s32,d2 のように振る能力の文字と値だけを書き、書かなかった能力は 0 にする。プリセット ${presets.join(LIST_SEPARATOR)} も使える。プリセットの残りの ${remainder} は、AS+B2、HB+S2 のように + と振っていない能力の文字と値を添えると振り先を変えられる。`,
        damageInput: {
            attacker: "攻撃側のポケモンの ID。",
            attackerNature: "攻撃側の性格の ID。",
            attackerAbility: `攻撃側の特性の ID。${ABILITY_LEFT_OUT}`,
            attackerItem: "攻撃側の持ち物の ID。",
            defender: "防御側のポケモンの ID。",
            defenderNature: "防御側の性格の ID。",
            defenderAbility: `防御側の特性の ID。${ABILITY_LEFT_OUT}`,
            defenderItem: "防御側の持ち物の ID。",
            weather: "天候の ID。",
            weatherNegated: "場のほかのポケモンが天候の効果を消している。",
            terrain: "フィールドの ID。",
            gravity: "場がじゅうりょくの状態。",
            trickRoom:
                "場がトリックルームの状態。pdc calc が --defender-move で出す行動順だけが変わり、ダメージは変わらない。",
            attackerTailwind:
                "攻撃側の場がおいかぜの状態。攻撃側の素早さを 2 倍にする。",
            defenderTailwind:
                "防御側の場がおいかぜの状態。防御側の素早さを 2 倍にする。",
            battleFormat: "バトルの形式。singles か doubles。",
            loneTarget: "技の範囲にいるのが防御側だけ。",
            reflect: "防御側の場にリフレクターがある。",
            lightScreen: "防御側の場にひかりのかべがある。",
            auroraVeil: "防御側の場にオーロラベールがある。",
            friendGuarded: "防御側の味方にフレンドガードのポケモンがいる。",
            helpingHand: "攻撃側がてだすけを受けている。",
            plusMinusAlly: "攻撃側の味方にプラスかマイナスのポケモンがいる。",
            steelySpiritAlly:
                "攻撃側の味方にはがねのせいしんのポケモンがいる。",
            unnerveAlly: "攻撃側の味方にきんちょうかんのポケモンがいる。",
            fairyAuraOnField:
                "場のほかのポケモンがフェアリーオーラを持っている。",
            critical: "技が急所に当たる。",
            criticalStage: "上乗せする急所ランク。",
            attackerStatus: `攻撃側の状態異常の ID。${STATUS_IDS} のどれか。`,
            defenderStatus: `防御側の状態異常の ID。${STATUS_IDS} のどれか。`,
            attackerRanks: `攻撃側の能力ランク。${HELD_SEED}${CHARGE_RAISED_RANK}`,
            defenderRanks: `防御側の能力ランク。${HELD_SEED}`,
            attackerCurrentHp: "攻撃側の現在の HP。",
            defenderCurrentHp: "防御側の現在の HP。",
            attackerGender: `攻撃側の性別。${GENDER_IDS} のどれか。`,
            defenderGender: `防御側の性別。${GENDER_IDS} のどれか。`,
            attackerConsumedItem: "攻撃側が持っていた持ち物を失っている。",
            defenderConsumedItem: "防御側が持っていた持ち物を失っている。",
            attackerIngrained: "攻撃側がねをはるで根を張っている。",
            defenderIngrained: "防御側がねをはるで根を張っている。",
            attackerMagnetRisen: "攻撃側がでんじふゆうで浮いている。",
            defenderMagnetRisen: "防御側がでんじふゆうで浮いている。",
            attackerSlowStartEnded:
                "攻撃側のスロースタートが切れていて、攻撃と素早さが半分にならない。",
            defenderSlowStartEnded:
                "防御側のスロースタートが切れていて、素早さが半分にならない。",
            defenderSwitchedIn: "防御側がこのターンに交代で出てきた。",
            defenderMinimized: "防御側がちいさくなるを使っている。",
            defenderProtected: "防御側がまもっている。",
            defenderDefenseless: "防御側が直前にきょけんとつげきを使った。",
            defenderSubstitute:
                "防御側がみがわりの後ろにいる。みがわりを出したあとの HP を --defender-current-hp で渡す。省くと、防御側の HP は満タンとして計算する。",
            defenderSubstituteHp:
                "防御側のみがわりの残り HP。既定は防御側がいま出したみがわりの HP。しっぽきりやバトンタッチで受け継いだみがわりは、受け継いだときの HP を渡す。",
            defenderEndured: "防御側がこのターンにこらえるを使った。",
            residualDamage:
                "定数ダメージと回復を確定数に含める。対象は設置技・天候・フィールド・状態異常・バインド・持ち物・特性。下の定数ダメージのオプションを 1 つでも渡すと、これも有効になる。",
            stealthRock: `防御側がステルスロックの上に交代で出てきて、1 回目の使用の前にダメージを受ける。${HAZARD_SWITCH_IN}`,
            spikes: `防御側が交代で出てきたときのまきびしの層の数。0〜3 で、1 回目の使用の前にダメージを受ける。${HAZARD_SWITCH_IN}`,
            defenderToxicTurns:
                "1 回目の使用の終わりの時点で、防御側のもうどくが何ターン目か。1〜15 で、既定は 1。",
            defenderBound: "攻撃側が防御側をバインドしている。",
            defenderBoundTurns:
                "バインドのダメージが残るターン数。1〜5 で、既定は 4。これは 1 回目の使用で始まるバインドのターン数。続いているバインドは残りのターン数を渡す。",
            defenderAttacks:
                "防御側が毎ターン技で攻撃側を攻撃する。--attacker-moving-after-defender を渡すと防御側が先に動く。--defender-protected のターンと、--defender-endured か --defender-switched-in を渡したときの 1 ターン目は数えない。",
            defenderContacts:
                "防御側の技が接触技。--defender-attacks と一緒に渡す。",
            attackerMovingAfterDefender: "攻撃側が防御側より後に動く。",
            attackerMovingLast:
                "攻撃側がこのターンに場のポケモンの中で最後に動く。",
            attackerDamagedThisTurn:
                "攻撃側がこのターンに技のダメージを受けた。",
            defenderDamagedThisTurn:
                "防御側がこのターンにすでにダメージを受けた。",
            defenderDisguiseBroken: "防御側のばけのかわがすでに剥がれている。",
            attackerRanksLoweredThisTurn:
                "攻撃側がこのターンに能力を下げられた。",
            attackerMoveFailedLastTurn: "攻撃側の前のターンの技が失敗した。",
            moveAlreadyUsedThisTurn:
                "このターンにほかのポケモンがすでにこの技を使った。",
            attackerCharged:
                "攻撃側がじゅうでんの状態。特性のでんきにかえるか、技のじゅうでんでこの状態になる。",
            attackerFireBoosted:
                "攻撃側がもらいびでほのおの威力が上がっている。メガシンカのあとも続く。",
            attackerLiberoOrProteanUsed:
                "攻撃側が場に出てからリベロかへんげんじざいをすでに使った。タイプは育成したポケモンのままにする。",
            powerDoubled:
                "確率で威力が 2 倍になる技（きまぐレーザー）の威力を 2 倍にする。省くと 2 倍にならないものとして計算する。ほかの技には使えない。",
            hits: "連続技の当たる回数。トリプルアクセルは 1〜3 で、省くと 3。ダブルのドラゴンアローは 1 か 2 で、省くと 1。--lone-target を付けたときのドラゴンアローは 2 だけ。",
            consecutiveUses:
                "計算する使用が、同じ技を続けて使った何回目か。確定数はこの回数から数える。省くと 1。",
            timesHit: "攻撃側がこのバトルで攻撃を受けた回数。",
            faintedAllies: "攻撃側の陣営の倒れたポケモンの数。",
            damageTakenThisTurn: "攻撃側がこのターンに受けたダメージ。",
            party: "ふくろだたきに加わる手持ちのポケモンの ID。",
            stockpileCount: "攻撃側がたくわえるを使った回数。",
        },
        calc: {
            turns: "技を n 回使うまでに倒せる確率も出す。n は 1〜100。",
            criticalByChance:
                "各発が急所率どおりに急所に当たるとしたときの確定数も出す。急所率は技・特性・持ち物と --critical-stage から決まり、急所ランク 0 では 1/24。--critical とは一緒に使えない。",
            defenderMove:
                "防御側がこのターンに使う技。両方の優先度と素早さ、攻撃側が防御側より先に動く確率も出す。ダメージと確定数は変えない。--attacker-moving-after-defender・--defender-attacks・--defender-contacts は設定せず、--defender-switched-in・--defender-protected・--defender-endured との食い違いも確かめない。はやてのつばさは --attacker-current-hp と --defender-current-hp を読むので、--stealth-rock か --spikes を渡したときは交代で出る前の HP を読む。",
        },
        sp: {
            goal: "survive は、防御側が技を耐える H と B か D の能力ポイントを求める。knock-out は、攻撃側が技で倒すのに要る能力ポイントを求める。survive は防御側の HP が満タンの状態から計算するので、--defender-current-hp は受け付けない。",
            turns: "技を何回使われるまで耐えるか、または何回使うまでに倒すか。1〜100。",
        },
        batch: {
            attackers:
                '攻撃側の JSON ファイル。- を渡すと標準入力から読む。中身は育成したポケモンの配列で、要素は pokemonId と、省ける natureId・sp・abilityId・itemId・moves を持つ。値は pdc calc と同じ。sp は AS や a32,s32 のような短い書き方のほか、6 つの数の配列や、h・a・b・c・d・s をキーにしたオブジェクトでも書け、オブジェクトで省いた能力は 0 にする。moves は技の ID の配列で、省くと攻撃側が覚えるダメージを与える技をすべて、防御側ごとに強い順に計算する。abilityId を省くと持てる特性の 1 つ目で計算し、"none" を書くと特性なしで計算する。',
            defenders:
                "防御側の JSON ファイル。形は --attackers と同じ。moves は確かめるが使わないので、同じファイルを両方に渡せる。- を渡すと標準入力から読み、両方に - を渡すと 1 回だけ読んで両方に使う。",
        },
        pokemon: {
            nature: "性格の ID。",
            ability: `特性の ID。${ABILITY_LEFT_OUT}`,
            item: "持ち物の ID。ダメージが変わるのはメガストーンだけ。",
            ranks: "能力ランク。",
            currentHp: "現在の HP。",
        },
        type: {
            ability:
                "特性の ID。省くか none を渡すと、タイプの相性だけの倍率を出す。",
        },
        jsonWithWarnings: "結果・警告・エラーを JSON で出す。",
        json: "結果とエラーを JSON で出す。",
        titles: {
            "Usage:": "使い方:",
            "Arguments:": "引数:",
            "Options:": "オプション:",
            "Global Options:": "全体のオプション:",
            "Commands:": "コマンド:",
        },
        helpOption: "ヘルプを出す。",
        versionOption: "CLI とデータの版を出す。",
        helpCommand: "コマンドのヘルプを出す。",
        withDefaultValue: (description, value) =>
            `${description}(既定: ${value})`,
    },
    output: {
        none: "なし",
        percentUnder: (percent) => `${percent}% 未満`,
        percentOver: (percent) => `${percent}% 超`,
        guaranteedHits: (hits) => `確定 ${hits} 発`,
        guaranteedAndPossibleHits: (
            guaranteedHits,
            possibleHits,
            probability,
        ) =>
            `確定 ${guaranteedHits} 発 / 乱数 ${possibleHits} 発 (${probability})`,
        cannotKnockOut: "倒せない",
        noEffect: "効果なし",
        knockOutWithinTurns: (turns, probability) =>
            `${turns} 回の使用までに倒せる確率: ${probability}`,
        damagePremises: {
            "first-use-repeats":
                "前提: この技は使うたびにダメージが変わることがあるが、1 回目のダメージが 2 回目以降も続くものとして数える",
            "first-use-state-repeats":
                "前提: この攻撃は当てたあとに補正が変わり、2 回目からダメージが変わるが、1 回目のダメージが 2 回目以降も続くものとして数える",
            "later-uses-succeed":
                "前提: この技は続けて使うと 2 回目が失敗するが、2 回目以降も成功し、1 回目のダメージが続くものとして数える",
        },
        attackDamage: (order, pokemon, move, damage) =>
            `${order}. ${pokemon}の${move}: ${damage}`,
        totalDamage: (damage) => `合計: ${damage}`,
        combinedKnockOut: (probability) =>
            `2 匹の攻撃で倒せる確率: ${probability}`,
        combinedAttackPremises: {
            "added-effects-excluded":
                "前提: 1 匹目の技の確率で起きる追加効果と変化技の効果は、2 匹目の計算に入れない。必ず起きる追加効果にも、こごえるかぜで下がる素早さのように入れないものがある",
            "defender-reactions-excluded":
                "前提: 1 匹目の攻撃を受けた防御側の特性や持ち物による能力の変化と交代は、2 匹目の計算に入れない",
            "berry-before-item-removal":
                "前提: 1 匹目のはたきおとすで持ち物が無くなる前に、防御側が回復のきのみを食べるものとして数える",
            "protection-remains":
                "前提: 1 匹目の技でまもるが解けることは、2 匹目の計算に入れない",
        },
        criticalHit: (value, cause) => `急所率: ${value}（${cause}）`,
        criticalHitAlways: "必ず急所",
        criticalHitNever: "急所に当たらない",
        criticalStage: (stage) => `ランク ${stage}`,
        fixedDamage: "固定ダメージ",
        moveCategory: (category) => `分類: ${category}`,
        moveCategories: { physical: "物理", special: "特殊" },
        criticalByChanceKnockOut: (knockOut) =>
            `急所を含めた確定数: ${knockOut}`,
        criticalByChanceKnockOutWithinTurns: (turns, probability) =>
            `急所を含めた ${turns} 回の使用までに倒せる確率: ${probability}`,
        residualEffects: {
            "stealth-rock": "ステルスロック",
            spikes: "まきびし",
            sandstorm: "すなあらし",
            "grassy-terrain": "グラスフィールド",
            poison: "どく",
            "badly-poisoned": "もうどく",
            burn: "やけど",
            bind: "バインド",
        },
        hpChangeSeparator: "、",
        residualBeforeFirstUse: (changes) =>
            `1 回目の使用の前の定数ダメージ: ${changes}`,
        residualAfterUses: (firstUse, lastUse, changes) =>
            `${firstUse === lastUse ? firstUse : `${firstUse}〜${lastUse}`} 回目の使用のあとの定数ダメージ: ${changes}`,
        residualAfterUseAndLater: (firstUse, changes) =>
            `${firstUse} 回目以降の使用のあとの定数ダメージ: ${changes}`,
        survivalStatPointsHeader: (turns, defenseStat) =>
            `${turns} 回の使用まで確定で耐える H と ${defenseStat} の能力ポイント`,
        smallestSumMark: " (最小)",
        knockOutStatPoints: (turns, attackStat, statPoints) =>
            `${turns} 回の使用までに確定で倒す ${attackStat} の能力ポイント: ${statPoints}`,
        priority: (attacker, defender) =>
            `優先度: 攻撃側 ${attacker} / 防御側 ${defender}`,
        speed: (attacker, defender) =>
            `素早さ: 攻撃側 ${attacker} / 防御側 ${defender}`,
        attackerMovesFirst: (probability) =>
            `攻撃側が防御側より先に動く確率: ${probability}`,
        typeMultiplier: (type, multiplier) => `${type}: ${multiplier} 倍`,
        version: (cliVersion, gameVersion, regulation) =>
            `${cliVersion} (データ: ゲーム ${gameVersion}、レギュレーション ${regulation})`,
    },
    infos: {
        prefix: "情報: ",
        assumedDoubles:
            "--battle-format が指定されていないので、ダブルバトルとして計算した。",
        defaultAbility: (who, pokemon, ability, abilities) =>
            `${whoOf(who)}${pokemon}は特性が指定されていないので、1 つ目の特性の${ability}で計算した（持てる特性: ${abilities.join(LIST_SEPARATOR)}）。`,
        attackForm: (who, pokemon, ability, attackForm) =>
            `${whoOf(who)}${pokemon}は、${ability}で${attackForm}に変わって攻撃するものとして計算した。`,
        defaultHits: (who, pokemon, move, hits) =>
            `${whoOf(who)}${pokemon}の${move}は当たる回数が指定されていないので、${hits} 発とも当たる前提で計算した。`,
        powerDoubled: (who, pokemon, move) =>
            `${whoOf(who)}${pokemon}の${move}は、2 回目以降の使用も威力が 2 倍になる前提で計算した。`,
        powerDoubledOnce: (who, pokemon, move) =>
            `${whoOf(who)}${pokemon}の${move}は、威力が 2 倍になる前提で計算した。`,
        powerNotDoubled: (who, pokemon, move) =>
            `${whoOf(who)}${pokemon}の${move}は威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。`,
    },
    warnings: {
        prefix: "警告: ",
        notLearned: (who, pokemon, move) =>
            `${whoOf(who)}${pokemon}は ${move}を覚えない。`,
        unownedAbility: (who, pokemon, ability) =>
            `${whoOf(who)}${pokemon}は${ability}を特性に持てない。`,
    },
    errors: {
        invalidLanguageOption: (raw) =>
            `${LANGUAGE_OPTION} の値が正しくない: ${raw}（${languageChoices}）`,
        invalidLanguageEnv: (raw) =>
            `環境変数 ${LANGUAGE_ENV} の値が正しくない: ${raw}（${languageChoices}）`,
        catalogKinds: {
            pokemon: "ポケモン",
            move: "技",
            ability: "特性",
            item: "持ち物",
            nature: "性格",
            weather: "天候",
            terrain: "フィールド",
            type: "タイプ",
        },
        unknownId: (kind, raw, suggestions) =>
            `${kind}が見つからない: ${raw}${candidatesOf(suggestions)}`,
        choiceFields: {
            status: "状態異常",
            gender: "性別",
            battleFormat: "バトルの形式",
            goal: "目的",
            kind: "種類",
            spPreset: "能力ポイントのプリセット",
        },
        unknownChoice: (field, raw, choices) =>
            `${field}が見つからない: ${raw}（使える値: ${choices.join(LIST_SEPARATOR)}）`,
        invalid: (field, reason) => `${field} の値が正しくない: ${reason}`,
        unknownKey: (field) => `${field} は知らないキー`,
        missingKey: (field) => `${field} が無い`,
        attackPosition: (order) => `${order} 匹目の攻撃側`,
        tooManyAttackers: (attackers, maximum) =>
            `--attacker は ${maximum} つまで指定できる: ${attackers} つある`,
        attackerCountMismatch: (attackers, moves) =>
            `--attacker と技の数が合わない: --attacker は ${attackers} つ、技は ${moves} つある`,
        optionBeforeAttacker: (flag) =>
            `${flag} が最初の --attacker より前にある: --attacker を 2 つ書くときは、掛けるポケモンの --attacker のあとに書く`,
        singleAttackerOption: (flag) => `${flag} は 2 匹の攻撃と一緒に使えない`,
        combinedAttackInSingles:
            "2 匹の攻撃はダブルバトルでだけ計算できる: --battle-format を省くか doubles を渡す",
        usage: {
            prefix: "エラー: ",
            missingArgument: (name) =>
                `必須の引数 '${name}' が指定されていない`,
            optionArgumentMissing: (flags) =>
                `オプション '${flags}' の値が指定されていない`,
            requiredOptionMissing: (flags) =>
                `必須のオプション '${flags}' が指定されていない`,
            unknownOption: (flag, suggestions) =>
                `オプション '${flag}' が見つからない${candidatesOf(suggestions)}`,
            tooManyArguments: (command, expected, received, args) =>
                `${command === undefined ? "" : `'${command}' の`}引数が多すぎる: ${expected} 個のところ ${received} 個ある（${args.join(LIST_SEPARATOR)}）`,
            unknownCommand: (name, suggestions) =>
                `コマンド '${name}' が見つからない${candidatesOf(suggestions)}`,
        },
        libraryPhrases: {
            "no substitute": "みがわりが無い",
            "always critical": "必ず急所に当たる",
            "no chance to double": "確率で威力が 2 倍になる技ではない",
            "not badly poisoned": "もうどくではない",
            "not bound": "バインドされていない",
            "no attack": "攻撃しない",
        },
        missingFromList: (pokemon) => `${pokemon} が無い`,
        heldItem: (item) => `${item} を持っている`,
        reasons: {
            notString: "文字列ではない",
            notNumber: "数ではない",
            notSixNumbers: "6 個の数ではない",
            notStringArrayOrObject: "文字列・配列・オブジェクトのどれでもない",
            notObject: "オブジェクトではない",
            notArray: "配列ではない",
            empty: "空",
            duplicate: (name) => `${name} が重なっている`,
            noLearnset: (pokemon) => `${pokemon} の習得技のデータが無い`,
            noDamagingMoves: (pokemon) =>
                `${pokemon} はダメージを与える技を覚えない`,
            unreadableStdin: (message) => `標準入力: ${message}`,
            presetNotAlone: (preset) =>
                `プリセット ${preset} は単独で書くか、残りの振り先を ${preset}+<能力の文字><値> の形で添える`,
            noStatLetter: (word, letters) =>
                `${word}（能力の文字 ${letters.join(LIST_SEPARATOR)} のどれかに値を付けて a32 のように書く）`,
            remainderForm: (preset, written) =>
                `${preset}+${written}（${preset}+ のあとには能力の文字 1 つと値を書く）`,
            maxedStat: (preset, stat, points) =>
                `${preset} は ${stat} に ${points} 振っている`,
            remainderExceeded: (preset, stat, points, remainder) =>
                `${stat}${points} は ${preset} の残りの ${remainder} を超えている`,
        },
    },
}

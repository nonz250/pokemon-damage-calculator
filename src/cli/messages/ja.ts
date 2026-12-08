import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"
import type { Who } from "@/cli/result"

const languageChoices = LANGUAGES.join(" か ")
const LIST_SEPARATOR = "、"

const candidatesOf = (suggestions: readonly string[]): string =>
    suggestions.length === 0
        ? ""
        : `（候補: ${suggestions.join(LIST_SEPARATOR)}）`

/** 「攻撃側の」「attackers[0] の」のように、警告の主語を「の」まで付けて返す */
const whoOf = (who: Who): string => {
    if (who === "attacker") return "攻撃側の"
    if (who === "defender") return "防御側の"
    return `${who.position} の`
}

export const ja: Messages = {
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
        version: (cliVersion, gameVersion, regulation) =>
            `${cliVersion} (データ: ゲーム ${gameVersion}、レギュレーション ${regulation})`,
    },
    infos: {
        prefix: "情報: ",
        defaultAbility: (who, pokemon, ability, abilities) =>
            `${whoOf(who)}${pokemon}は特性が指定されていないので、1 つ目の特性の ${ability}で計算した（持てる特性: ${abilities.join(LIST_SEPARATOR)}）。`,
    },
    warnings: {
        prefix: "警告: ",
        notLearned: (who, pokemon, move) =>
            `${whoOf(who)}${pokemon}は ${move}を覚えない。`,
        unownedAbility: (who, pokemon, ability) =>
            `${whoOf(who)}${pokemon}は ${ability}を特性に持てない。`,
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
            presetNotAlone: (preset) => `プリセット ${preset} は単独で書く`,
            noStatLetter: (word, letters) =>
                `${word}（能力の文字 ${letters.join(LIST_SEPARATOR)} のどれかに値を付けて a32 のように書く）`,
        },
    },
}

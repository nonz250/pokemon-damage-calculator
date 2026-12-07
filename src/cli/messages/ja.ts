import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"

const languageChoices = LANGUAGES.join(" か ")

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
    errors: {
        invalidLanguageOption: (raw) =>
            `${LANGUAGE_OPTION} の値が正しくない: ${raw}（${languageChoices}）`,
        invalidLanguageEnv: (raw) =>
            `環境変数 ${LANGUAGE_ENV} の値が正しくない: ${raw}（${languageChoices}）`,
    },
}

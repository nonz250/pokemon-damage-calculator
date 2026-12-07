import type { ResidualEffectId } from "@/index"

/** CLI が人に向けて出す文の辞書。言語ごとに全項目を揃える */
export interface Messages {
    readonly output: {
        /** 該当するものが無いことを表す語 */
        readonly none: string
        readonly percentUnder: (percent: string) => string
        readonly percentOver: (percent: string) => string
        readonly guaranteedHits: (hits: number) => string
        readonly guaranteedAndPossibleHits: (
            guaranteedHits: number,
            possibleHits: number,
            probability: string,
        ) => string
        readonly cannotKnockOut: string
        readonly noEffect: string
        readonly knockOutWithinTurns: (
            turns: number,
            probability: string,
        ) => string
        readonly criticalByChanceKnockOut: (knockOut: string) => string
        readonly criticalByChanceKnockOutWithinTurns: (
            turns: number,
            probability: string,
        ) => string
        /** とくせい・もちもの以外の、定数ダメージの出どころの名前 */
        readonly residualEffects: Readonly<Record<ResidualEffectId, string>>
        /** 定数ダメージの出どころと HP の増減を並べる区切り */
        readonly hpChangeSeparator: string
        readonly residualBeforeFirstUse: (changes: string) => string
        readonly residualAfterUses: (
            firstUse: number,
            lastUse: number,
            changes: string,
        ) => string
        readonly residualAfterUseAndLater: (
            firstUse: number,
            changes: string,
        ) => string
        readonly survivalStatPointsHeader: (
            turns: number,
            defenseStat: string,
        ) => string
        readonly smallestSumMark: string
        readonly knockOutStatPoints: (
            turns: number,
            attackStat: string,
            statPoints: string,
        ) => string
        readonly priority: (attacker: string, defender: string) => string
        readonly speed: (attacker: number, defender: number) => string
        readonly attackerMovesFirst: (probability: string) => string
        readonly version: (
            cliVersion: string,
            gameVersion: string,
            regulation: string,
        ) => string
    }
    readonly errors: {
        readonly invalidLanguageOption: (raw: string) => string
        readonly invalidLanguageEnv: (raw: string) => string
    }
}

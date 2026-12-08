import type { ChoiceField } from "@/cli/input-error"
import type { Who } from "@/cli/result"
import type { CatalogKind, ResidualEffectId } from "@/index"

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
    readonly infos: {
        /** 情報の行の頭に付ける語 */
        readonly prefix: string
        /** abilities は持てる特性の表示の言語の名前で、ability はその 1 つ目 */
        readonly defaultAbility: (
            who: Who,
            pokemon: string,
            ability: string,
            abilities: readonly string[],
        ) => string
    }
    readonly warnings: {
        /** 警告の行の頭に付ける語 */
        readonly prefix: string
        readonly notLearned: (who: Who, pokemon: string, move: string) => string
        readonly unownedAbility: (
            who: Who,
            pokemon: string,
            ability: string,
        ) => string
    }
    readonly errors: {
        readonly invalidLanguageOption: (raw: string) => string
        readonly invalidLanguageEnv: (raw: string) => string
        /** 名前や ID で指す項目の種類の名前 */
        readonly catalogKinds: Readonly<Record<CatalogKind, string>>
        /** suggestions は近い順の、表示の言語の名前 */
        readonly unknownId: (
            kind: string,
            raw: string,
            suggestions: readonly string[],
        ) => string
        /** 決まった選択肢から選ぶ値の項目の名前 */
        readonly choiceFields: Readonly<Record<ChoiceField, string>>
        readonly unknownChoice: (
            field: string,
            raw: string,
            choices: readonly string[],
        ) => string
        /** field は sp.a や attackers[0].moves のような項目の識別子で、訳さない */
        readonly invalid: (field: string, reason: string) => string
        /** batch のファイルの知らないキー。field は invalid と同じ */
        readonly unknownKey: (field: string) => string
        /** batch のファイルの必須のキーが無い。field は invalid と同じ */
        readonly missingKey: (field: string) => string
        /** ライブラリの例外の Invalid <項目>: <値> の値に入る英語の句 */
        readonly libraryPhrases: Readonly<Partial<Record<string, string>>>
        /** ライブラリの例外の Invalid party: missing <ID> の値。pokemon は入力に戻る表示の言語の名前か ID */
        readonly missingFromList: (pokemon: string) => string
        /** ライブラリの例外の Invalid <side>ConsumedItem: holding <ID> の値。item は入力に戻る表示の言語の名前か ID */
        readonly heldItem: (item: string) => string
        /** commander の使い方の誤り。フラグ・引数・コマンドの名前は識別子のまま出す */
        readonly usage: {
            readonly prefix: string
            readonly missingArgument: (name: string) => string
            readonly optionArgumentMissing: (flags: string) => string
            readonly requiredOptionMissing: (flags: string) => string
            readonly unknownOption: (
                flag: string,
                suggestions: readonly string[],
            ) => string
            /** command はサブコマンドの名前で、プログラムの誤りでは undefined。args は受け取った引数で、分けられないときは 1 つにまとめた文 */
            readonly tooManyArguments: (
                command: string | undefined,
                expected: number,
                received: number,
                args: readonly string[],
            ) => string
            readonly unknownCommand: (
                name: string,
                suggestions: readonly string[],
            ) => string
        }
        readonly reasons: {
            readonly notString: string
            readonly notNumber: string
            readonly notSixNumbers: string
            readonly notStringArrayOrObject: string
            readonly notObject: string
            readonly notArray: string
            readonly empty: string
            readonly duplicate: (name: string) => string
            readonly noLearnset: (pokemon: string) => string
            readonly noDamagingMoves: (pokemon: string) => string
            /** message は Node か JSON パーサーの文で、訳さない */
            readonly unreadableStdin: (message: string) => string
            readonly presetNotAlone: (preset: string) => string
            readonly noStatLetter: (
                word: string,
                letters: readonly string[],
            ) => string
        }
    }
}

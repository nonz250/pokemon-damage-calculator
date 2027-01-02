import type { CalcOptions } from "@/cli/damage-input"
import type { ChoiceField } from "@/cli/input-error"
import type { Who } from "@/cli/result"
import type {
    CatalogKind,
    CombinedAttackPremise,
    DamagePremise,
    ResidualEffectId,
} from "@/index"

/** calc・sp・batch が共有する計算の入力のオプション。キーは commander の attributeName と同じ */
export type DamageInputOptionKey = Exclude<
    keyof CalcOptions,
    | "attackerSp"
    | "defenderSp"
    | "turns"
    | "criticalByChance"
    | "defenderMove"
    | "json"
>

/** 能力ポイントのオプションの持ち主。pokemon は stats・confusion の 1 匹 */
export type StatPointsSubject = "pokemon" | "attacker" | "defender"

/** commander がヘルプに出す固定の見出し */
export type CommanderTitle =
    | "Usage:"
    | "Arguments:"
    | "Options:"
    | "Global Options:"
    | "Commands:"

export type CommandName =
    | "batch"
    | "calc"
    | "confusion"
    | "search"
    | "sp"
    | "stats"
    | "type"

/** CLI が人に向けて出す文の辞書。言語ごとに全項目を揃える */
export interface Messages {
    /** --help に出す説明。オプション名・プレースホルダー・ID は訳さない */
    readonly help: {
        readonly program: string
        readonly languageOption: string
        readonly commands: Readonly<Record<CommandName, string>>
        readonly arguments: {
            readonly moveId: string
            readonly secondMoveId: string
            readonly pokemonId: string
            /** kinds は search で探せる種類の識別子 */
            readonly kind: (kinds: readonly string[]) => string
            readonly query: string
            readonly typeId: string
        }
        /** 計算の入力のオプションを分ける見出し */
        readonly optionGroups: {
            readonly build: string
            readonly field: string
            readonly move: string
            readonly battleState: string
            readonly residualDamage: string
        }
        /** presets はプリセットの名前と内訳、remainder はプリセットが 32 ずつ振ったあとの残り */
        readonly statPoints: (
            subject: StatPointsSubject,
            presets: readonly string[],
            remainder: number,
        ) => string
        readonly damageInput: Readonly<Record<DamageInputOptionKey, string>>
        readonly calc: {
            readonly turns: string
            readonly criticalByChance: string
            readonly defenderMove: string
        }
        readonly sp: {
            readonly goal: string
            readonly turns: string
        }
        readonly batch: {
            readonly attackers: string
            readonly defenders: string
        }
        /** stats・confusion の 1 匹のオプション */
        readonly pokemon: {
            readonly nature: string
            readonly ability: string
            readonly item: string
            readonly ranks: string
            readonly currentHp: string
        }
        readonly type: {
            readonly ability: string
        }
        /** 警告を出すコマンドの --json */
        readonly jsonWithWarnings: string
        /** 警告を出さないコマンドの --json */
        readonly json: string
        /** commander の固定の見出しを表示の言語にしたもの */
        readonly titles: Readonly<Record<CommanderTitle, string>>
        readonly helpOption: string
        readonly versionOption: string
        readonly helpCommand: string
        /** オプションの説明に既定値の注記を付ける。value は JSON の形の値 */
        readonly withDefaultValue: (
            description: string,
            value: string,
        ) => string
    }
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
        /** 確定数や能力ポイントの前提を示す行 */
        readonly damagePremises: Readonly<Record<DamagePremise, string>>
        /** 2 匹の攻撃のうちの 1 匹の行。order は 1 から数える攻撃の順番 */
        readonly attackDamage: (
            order: number,
            pokemon: string,
            move: string,
            damage: string,
        ) => string
        readonly totalDamage: (damage: string) => string
        readonly combinedKnockOut: (probability: string) => string
        readonly combinedAttackPremises: Readonly<
            Record<CombinedAttackPremise, string>
        >
        /** value は急所率の値、cause はその値になった要因 */
        readonly criticalHit: (value: string, cause: string) => string
        readonly criticalHitAlways: string
        readonly criticalHitNever: string
        /** stage は符号を付けた急所ランクの合計 */
        readonly criticalStage: (stage: string) => string
        readonly fixedDamage: string
        /** 物理と特殊の強いほうを使う技で、計算に使った分類の行 */
        readonly moveCategory: (category: string) => string
        readonly moveCategories: Readonly<
            Record<"physical" | "special", string>
        >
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
        /** multiplier は丸めて末尾の 0 を省いた倍率 */
        readonly typeMultiplier: (type: string, multiplier: string) => string
        readonly version: (
            cliVersion: string,
            gameVersion: string,
            regulation: string,
        ) => string
    }
    readonly infos: {
        /** 情報の行の頭に付ける語 */
        readonly prefix: string
        /** 2 匹の攻撃で、省いたバトルの形式をダブルバトルとして計算した */
        readonly assumedDoubles: string
        /** abilities は持てる特性の表示の言語の名前で、ability はその 1 つ目 */
        readonly defaultAbility: (
            who: Who,
            pokemon: string,
            ability: string,
            abilities: readonly string[],
        ) => string
        /** 特性で姿が変わって攻撃するものとして計算した。attackForm は攻撃するときの姿の名前 */
        readonly attackForm: (
            who: Who,
            pokemon: string,
            ability: string,
            attackForm: string,
        ) => string
        /** 当たる回数の省略を、データの省略時の回数で補って計算した。hits はその回数 */
        readonly defaultHits: (
            who: Who,
            pokemon: string,
            move: string,
            hits: number,
        ) => string
        readonly powerDoubled: (
            who: Who,
            pokemon: string,
            move: string,
        ) => string
        /** 1 回だけ使う計算で、威力を 2 倍にした */
        readonly powerDoubledOnce: (
            who: Who,
            pokemon: string,
            move: string,
        ) => string
        readonly powerNotDoubled: (
            who: Who,
            pokemon: string,
            move: string,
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
        /** 2 匹の攻撃で、攻撃側の誤りの文の前に付ける語。order は 1 から数える攻撃の順番 */
        readonly attackPosition: (order: number) => string
        readonly tooManyAttackers: (
            attackers: number,
            maximum: number,
        ) => string
        readonly attackerCountMismatch: (
            attackers: number,
            moves: number,
        ) => string
        readonly optionBeforeAttacker: (flag: string) => string
        readonly singleAttackerOption: (flag: string) => string
        readonly combinedAttackInSingles: string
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
            readonly remainderForm: (preset: string, written: string) => string
            readonly maxedStat: (
                preset: string,
                stat: string,
                points: number,
            ) => string
            readonly remainderExceeded: (
                preset: string,
                stat: string,
                points: string,
                remainder: number,
            ) => string
        }
    }
}

import { readFileSync } from "node:fs"
import type { Readable } from "node:stream"
import { text } from "node:stream/consumers"
import { Command } from "commander"
import {
    attackFormInfosOf,
    type BuildOptions,
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    defaultAbilityInfosOf,
    parseBuild,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import {
    addSituationOptions,
    type CalcOptions,
    defaultHitsInfosOf,
    learnsetWarningsOf,
    parseMoveId,
    parsePokemonReal,
    powerDoublingInfosOf,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import {
    type BatchMember,
    type BatchResult,
    formatBatch,
    toKnockOutJson,
} from "@/cli/format"
import { withHelp } from "@/cli/help"
import {
    type ErrorPosition,
    InputError,
    type InvalidReason,
    withPosition,
} from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CliInfo,
    type CliWarning,
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    formatNotices,
    withUsageErrors,
} from "@/cli/result"
import {
    calculateDamage,
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutDamage,
    calculateTypeEffectiveness,
    type DamageSummary,
    getLearnset,
    getMoves,
    type KnockOutDamage,
    type MoveId,
    type PokemonId,
    type PokemonReal,
} from "@/index"

/** batch が受けるオプション。育成は並びの要素で受け、calc だけのオプションは登録しないので、型でも受けない */
export interface BatchOptions
    extends Omit<
        CalcOptions,
        | "attacker"
        | "attackerNature"
        | "attackerSp"
        | "attackerAbility"
        | "attackerItem"
        | "defender"
        | "defenderNature"
        | "defenderSp"
        | "defenderAbility"
        | "defenderItem"
        | "turns"
        | "criticalByChance"
        | "defenderMove"
    > {
    attackers: string
    defenders: string
}

type Side = "attackers" | "defenders"

/** 要素に書けるキー。オブジェクトで持って in で見ると __proto__ や constructor も知っているキーになるので、配列の includes で見る */
const ELEMENT_KEYS: readonly string[] = [
    "pokemonId",
    "natureId",
    "sp",
    "abilityId",
    "itemId",
    "moves",
]
const CONTROL_CHARACTERS = /\p{Cc}/gu
const HEX_RADIX = 16
const UNICODE_ESCAPE_DIGITS = 4

/** 他人が書いたファイルの中身が端末の制御シーケンスとして働かないよう、制御文字を \u001b の形にする */
const escapeControlCharacters = (text: string): string =>
    text.replace(
        CONTROL_CHARACTERS,
        (character) =>
            `\\u${character.charCodeAt(0).toString(HEX_RADIX).padStart(UNICODE_ESCAPE_DIGITS, "0")}`,
    )

const invalid = (field: string, reason: InvalidReason): InputError =>
    new InputError({ kind: "invalid", field, reason })

const elementPosition = (side: Side, index: number): string =>
    `${side}[${index}]`

/** 標準入力から読むことを表すファイルの指定。 */
const STDIN_PATH = "-"

/** 標準入力をすべて読む。テストでは差し替える */
export type ReadStdin = () => string
/** - を渡さないときは読まないので、空の標準入力として扱う */
const NO_STDIN: ReadStdin = () => ""

/**
 * 標準入力を読み切って、runBatch に渡す読み手にする。
 * readFileSync(0) で同期に読まないのは、commander が import の時点で process.stdin を初期化して
 * パイプを非ブロッキングにするため。入力が遅れて届くと、空のパイプを読んで EAGAIN で失敗する
 */
export const readStdinFrom = async (stdin: Readable): Promise<ReadStdin> => {
    try {
        const stdinText = await text(stdin)
        return () => stdinText
    } catch (error) {
        // readJson が側と標準入力を付けた入力の誤りにするので、読み手が呼ばれたときに投げる
        return () => {
            throw error
        }
    }
}

const readsStdin = (options: BatchOptions): boolean =>
    options.attackers === STDIN_PATH || options.defenders === STDIN_PATH

/** 読めないファイルも壊れた JSON も渡した入力の誤りなので、SyntaxError のまま終了コード 3 にせず、InputError にする */
const readJson = (side: Side, path: string, readStdin: ReadStdin): unknown => {
    const fromStdin = path === STDIN_PATH
    try {
        return JSON.parse(fromStdin ? readStdin() : readFileSync(path, "utf8"))
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        // ファイルの誤りは開けなかったパスを含むが、JSON の誤りと標準入力の誤りは出どころを含まない
        throw invalid(
            side,
            fromStdin
                ? { kind: "unreadableStdin", message }
                : { kind: "unreadable", message },
        )
    }
}

const readList = (
    side: Side,
    path: string,
    readStdin: ReadStdin,
): readonly unknown[] => {
    const list = readJson(side, path, readStdin)
    if (!Array.isArray(list)) throw invalid(side, { kind: "notArray" })
    // 計算するものが無く、ファイルの取り違えか書きかけなので、0 件の出力を返さずに止める
    if (list.length === 0) throw invalid(side, { kind: "empty" })
    return list
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value)

const stringAt = (
    element: Record<string, unknown>,
    position: string,
    key: string,
): string | undefined => {
    if (!Object.hasOwn(element, key)) return undefined
    const value = element[key]
    if (typeof value !== "string")
        throw invalid(`${position}.${key}`, { kind: "notString" })
    return value
}

/** 能力ポイントのオブジェクトに書けるキー。--attacker-sp の並びと同じ順で文字列にする */
const STAT_POINT_KEYS: readonly string[] = ["h", "a", "b", "c", "d", "s"]
const OMITTED_STAT_POINT = 0

/**
 * ja: 能力ポイントを calc と同じ "h,a,b,c,d,s" の文字列にします。配列と、省いた能力を 0 にするオブジェクトも受けます。値の検証は parseBuild に任せます。
 * en: Turns the stat points into the "h,a,b,c,d,s" string of calc, also from an array or an object leaving out 0. parseBuild checks the values.
 */
const spAt = (
    element: Record<string, unknown>,
    position: string,
): string | undefined => {
    if (!Object.hasOwn(element, "sp")) return undefined
    const sp: unknown = element.sp
    if (typeof sp === "string") return sp
    if (Array.isArray(sp)) {
        // 数の並びのまま長さを見ないと、"h,a,b,c,d,s" に直した文字列の誤りとして出て、何が足りないのか分からない
        if (sp.length !== STAT_POINT_KEYS.length)
            throw invalid(`${position}.sp`, { kind: "notSixNumbers" })
        return sp
            .map((value: unknown, index) => {
                if (typeof value !== "number")
                    throw invalid(`${position}.sp[${index}]`, {
                        kind: "notNumber",
                    })
                return value
            })
            .join(",")
    }
    if (!isRecord(sp))
        throw invalid(`${position}.sp`, { kind: "notStringArrayOrObject" })
    const unknownKey = Object.keys(sp).find(
        (key) => !STAT_POINT_KEYS.includes(key),
    )
    if (unknownKey !== undefined)
        throw invalid(`${position}.sp.${unknownKey}`, { kind: "unknownKey" })
    return STAT_POINT_KEYS.map((key) => {
        if (!Object.hasOwn(sp, key)) return OMITTED_STAT_POINT
        const value = sp[key]
        if (typeof value !== "number")
            throw invalid(`${position}.sp.${key}`, { kind: "notNumber" })
        return value
    }).join(",")
}

const movesAt = (
    element: Record<string, unknown>,
    position: string,
): readonly string[] | undefined => {
    if (!Object.hasOwn(element, "moves")) return undefined
    const moves: unknown = element.moves
    if (!Array.isArray(moves))
        throw invalid(`${position}.moves`, { kind: "notArray" })
    // 空の並びは、技を省いた（全技の）要素と紛れる
    if (moves.length === 0)
        throw invalid(`${position}.moves`, { kind: "empty" })
    return moves.map((move: unknown, moveIndex) => {
        if (typeof move !== "string")
            throw invalid(`${position}.moves[${moveIndex}]`, {
                kind: "notString",
            })
        return move
    })
}

/** 同じ技が 2 つあると、同じ攻撃側・技・防御側の行が 2 つできて区別できない */
const moveIdsOf = (
    position: string,
    moves: readonly string[],
): readonly MoveId[] => {
    const moveIds: MoveId[] = []
    for (const move of moves) {
        const moveId = withPosition(position, () => parseMoveId(move))
        if (moveIds.includes(moveId))
            throw invalid(`${position}.moves`, {
                kind: "duplicateMove",
                moveId,
            })
        moveIds.push(moveId)
    }
    return moveIds
}

interface Member {
    readonly build: BuildOptions
    /** 計算に使うポケモン。メガストーンを持てばメガシンカ後で、要素に書いた pokemonId と違う */
    readonly real: PokemonReal
    readonly moves: readonly MoveId[] | undefined
    readonly infos: readonly CliInfo[]
    readonly warnings: readonly CliWarning[]
}

const parseMember = (side: Side, index: number, element: unknown): Member => {
    const position = elementPosition(side, index)
    if (!isRecord(element)) throw invalid(position, { kind: "notObject" })
    const unknownKey = Object.keys(element).find(
        (key) => !ELEMENT_KEYS.includes(key),
    )
    if (unknownKey !== undefined)
        throw invalid(`${position}.${unknownKey}`, { kind: "unknownKey" })
    const pokemonId = stringAt(element, position, "pokemonId")
    if (pokemonId === undefined)
        throw invalid(`${position}.pokemonId`, { kind: "missing" })
    const natureId = stringAt(element, position, "natureId")
    const sp = spAt(element, position)
    const abilityId = stringAt(element, position, "abilityId")
    const itemId = stringAt(element, position, "itemId")
    const moves = movesAt(element, position)
    const build: BuildOptions = {
        pokemonId,
        natureId: natureId ?? DEFAULT_NATURE_ID,
        sp: sp ?? DEFAULT_STAT_POINTS,
        abilityId,
        itemId,
    }
    const parsedBuild = withPosition(position, () => parseBuild(build))
    const real = withPosition(position, () => parsePokemonReal(build))
    return {
        build,
        real,
        moves: moves === undefined ? undefined : moveIdsOf(position, moves),
        infos: defaultAbilityInfosOf({ position }, build, real),
        warnings: unownedAbilityWarningsOf(
            { position },
            build,
            parsedBuild,
            real,
        ),
    }
}

/** 計算する技が無い攻撃側を 0 行にすると、その攻撃側が黙って出力から消える */
const damagingMovesOf = (
    position: string,
    pokemonId: PokemonId,
): readonly MoveId[] => {
    const learnset = getLearnset(pokemonId)
    if (learnset === undefined)
        throw invalid(position, { kind: "noLearnset", pokemonId })
    const moves = learnset.filter(
        (moveId) => getMoves(moveId)?.category !== "status",
    )
    if (moves.length === 0)
        throw invalid(position, { kind: "noDamagingMoves", pokemonId })
    return moves
}

interface Attacker {
    readonly build: BuildOptions
    readonly moves: readonly MoveId[]
    readonly infos: readonly CliInfo[]
    readonly warnings: readonly CliWarning[]
    /** 技を省いた要素。組ごとにダメージの大きい順に並べ替える */
    readonly sortsMoves: boolean
}

const parseAttacker = (
    options: BatchOptions,
    element: unknown,
    index: number,
): Attacker => {
    const { build, real, moves, infos, warnings } = parseMember(
        "attackers",
        index,
        element,
    )
    const position = elementPosition("attackers", index)
    if (moves !== undefined)
        return {
            build,
            moves,
            infos: [
                ...infos,
                ...attackFormInfosOf({ position }, real, moves),
                ...defaultHitsInfosOf(
                    { position },
                    real.pokemonId,
                    options,
                    moves,
                ),
                ...powerDoublingInfosOf(
                    { position },
                    real.pokemonId,
                    options,
                    moves,
                ),
            ],
            warnings: [
                ...warnings,
                ...moves.flatMap((moveId) =>
                    learnsetWarningsOf({ position }, real.pokemonId, moveId),
                ),
            ],
            sortsMoves: false,
        }
    const damagingMoves = damagingMovesOf(position, real.pokemonId)
    return {
        build,
        moves: damagingMoves,
        infos: [
            ...infos,
            ...attackFormInfosOf({ position }, real, damagingMoves),
            ...defaultHitsInfosOf(
                { position },
                real.pokemonId,
                options,
                damagingMoves,
            ),
            ...powerDoublingInfosOf(
                { position },
                real.pokemonId,
                options,
                damagingMoves,
            ),
        ],
        warnings,
        sortsMoves: true,
    }
}

/** 要素の育成を calc の育成のオプションの値に写し、共有のオプションと一緒に toCalculateDamageInput で読む */
const calcBuildOptionsOf = (
    attacker: BuildOptions,
    defender: BuildOptions,
) => ({
    attacker: attacker.pokemonId,
    attackerNature: attacker.natureId,
    attackerSp: attacker.sp,
    ...(attacker.abilityId !== undefined && {
        attackerAbility: attacker.abilityId,
    }),
    ...(attacker.itemId !== undefined && { attackerItem: attacker.itemId }),
    defender: defender.pokemonId,
    defenderNature: defender.natureId,
    defenderSp: defender.sp,
    ...(defender.abilityId !== undefined && {
        defenderAbility: defender.abilityId,
    }),
    ...(defender.itemId !== undefined && { defenderItem: defender.itemId }),
})

/** 検証の段で作り、撃破判定を回すまで持つ組み合わせ */
interface Combination {
    readonly position: ErrorPosition
    readonly attacker: BatchMember
    readonly defender: BatchMember
    readonly moveId: MoveId
    readonly typeEffectiveness: number | undefined
    readonly summary: DamageSummary
    readonly knockOutDamage: KnockOutDamage
    readonly remainingHp: number
}

const combinationsOf = (
    options: BatchOptions,
    attacker: Attacker,
    attackerIndex: number,
    defender: BuildOptions,
    defenderIndex: number,
): Combination[] => {
    const combinations = attacker.moves.map((moveId) => {
        const position: ErrorPosition = {
            attacker: elementPosition("attackers", attackerIndex),
            moveId,
            defender: elementPosition("defenders", defenderIndex),
        }
        return withPosition(position, (): Combination => {
            const input = toCalculateDamageInput(moveId, {
                ...options,
                ...calcBuildOptionsOf(attacker.build, defender),
            })
            // 割合は最大 HP に対して、確定数は残っている HP に対して出す（calc と同じ）
            const maxHp = input.defender.realStats.h
            return {
                position,
                attacker: {
                    index: attackerIndex,
                    pokemonId: input.attacker.pokemonId,
                },
                defender: {
                    index: defenderIndex,
                    pokemonId: input.defender.pokemonId,
                },
                moveId,
                typeEffectiveness: calculateTypeEffectiveness(input),
                summary: calculateDamageSummary(calculateDamage(input), maxHp),
                // みがわり・定数ダメージの入力の誤りもここで出し、撃破判定の前に検証を終える
                knockOutDamage: calculateKnockOutDamage(input),
                remainingHp: input.defender.currentHp ?? maxHp,
            }
        })
    })
    // 全技はこの組で強い技を探すためのものなので、防御側ごとに並べる。同じ値は習得技の並びのまま
    return attacker.sortsMoves
        ? [...combinations].sort(
              (a, b) => b.summary.maxDamage - a.summary.maxDamage,
          )
        : combinations
}

/**
 * ja: batch の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs batch. Never throws; returns the output and the exit code.
 */
export const runBatch = (
    options: BatchOptions,
    language: Language,
    readStdin: ReadStdin = NO_STDIN,
): CommandResult => {
    // 両方に - を渡したとき、2 回目の読み込みは空になるので 1 回だけ読んで使い回す
    let stdinText: string | undefined
    const readStdinOnce: ReadStdin = () => {
        stdinText ??= readStdin()
        return stdinText
    }
    try {
        const attackers = readList(
            "attackers",
            options.attackers,
            readStdinOnce,
        ).map((element, index) => parseAttacker(options, element, index))
        const defenderMembers = readList(
            "defenders",
            options.defenders,
            readStdinOnce,
        ).map((element, index) => parseMember("defenders", index, element))
        const defenders = defenderMembers.map(({ build }) => build)
        const combinations = attackers.flatMap((attacker, attackerIndex) =>
            defenders.flatMap((defender, defenderIndex) =>
                combinationsOf(
                    options,
                    attacker,
                    attackerIndex,
                    defender,
                    defenderIndex,
                ),
            ),
        )
        // 重い撃破判定は、すべての組み合わせの検証を終えてから回す
        const results = combinations.map(
            ({
                position,
                attacker,
                defender,
                moveId,
                typeEffectiveness,
                summary,
                knockOutDamage,
                remainingHp,
            }): BatchResult => ({
                attacker,
                defender,
                moveId,
                typeEffectiveness,
                summary,
                knockOut: withPosition(position, () =>
                    calculateKnockOut(knockOutDamage, remainingHp),
                ),
            }),
        )
        return {
            stdout:
                options.json === true
                    ? JSON.stringify(
                          results.map((result) => ({
                              ...result,
                              typeEffectiveness:
                                  result.typeEffectiveness ?? null,
                              knockOut: toKnockOutJson(result.knockOut),
                          })),
                      )
                    : formatBatch(results, language),
            stderr: formatNotices(
                [...attackers, ...defenderMembers].flatMap(
                    ({ infos }) => infos,
                ),
                [...attackers, ...defenderMembers].flatMap(
                    ({ warnings }) => warnings,
                ),
                options.json === true,
                language,
            ),
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(
            error,
            options.json === true,
            language,
            escapeControlCharacters,
        )
    }
}

export const createBatchCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    return withHelp(
        withUsageErrors(
            addSituationOptions(
                new Command("batch")
                    .description(help.commands.batch)
                    .requiredOption("--attackers <file>", help.batch.attackers)
                    .requiredOption("--defenders <file>", help.batch.defenders)
                    .option("--json", help.jsonWithWarnings),
                language,
            ).action(async (options: BatchOptions) => {
                // - を渡さないときに読みに行くと、端末では入力の終わりを待って止まる
                const result = runBatch(
                    options,
                    language,
                    readsStdin(options)
                        ? await readStdinFrom(process.stdin)
                        : NO_STDIN,
                )
                if (result.stdout !== "") console.log(result.stdout)
                if (result.stderr !== "") console.error(result.stderr)
                process.exitCode = result.exitCode
            }),
            language,
        ),
        language,
    )
}

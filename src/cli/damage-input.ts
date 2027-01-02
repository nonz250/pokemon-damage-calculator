import type { Command } from "commander"
import {
    type BuildOptions,
    choosesNoAbility,
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    NO_ABILITY_ID,
    parseBuild,
    statPointsDescription,
} from "@/cli/build"
import { resolveId, unknownIdError } from "@/cli/id"
import { InputError, invalidValueError } from "@/cli/input-error"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import type { CliInfo, CliWarning, Who } from "@/cli/result"
import {
    type BattleFormat,
    type BattlePokemon,
    type CalculateDamageInput,
    type DefenderTransientState,
    GENDERS,
    type Gender,
    getLearnset,
    getMoves,
    hasChanceToDoublePower,
    isMoveId,
    isPokemonId,
    isTerrainId,
    isWeatherId,
    type MoveId,
    megaPokemon,
    type PokemonId,
    type PokemonReal,
    pokemon,
    type Ranks,
    type ResidualDamageInput,
    type ScreenState,
    STATUS_CONDITIONS,
    type StatusCondition,
    type TerrainId,
    type WeatherId,
} from "@/index"

export interface CalcOptions {
    attacker: string
    attackerNature: string
    attackerSp: string
    attackerAbility?: string
    attackerItem?: string
    attackerStatus?: string
    attackerRanks?: string
    attackerCurrentHp?: string
    attackerGender?: string
    attackerConsumedItem?: boolean
    attackerIngrained?: boolean
    attackerMagnetRisen?: boolean
    attackerSlowStartEnded?: boolean
    defender: string
    defenderNature: string
    defenderSp: string
    defenderAbility?: string
    defenderItem?: string
    defenderStatus?: string
    defenderRanks?: string
    defenderCurrentHp?: string
    defenderGender?: string
    defenderConsumedItem?: boolean
    defenderIngrained?: boolean
    defenderMagnetRisen?: boolean
    defenderSlowStartEnded?: boolean
    weather?: string
    weatherNegated?: boolean
    terrain?: string
    gravity?: boolean
    trickRoom?: boolean
    attackerTailwind?: boolean
    defenderTailwind?: boolean
    battleFormat?: string
    loneTarget?: boolean
    reflect?: boolean
    lightScreen?: boolean
    auroraVeil?: boolean
    friendGuarded?: boolean
    helpingHand?: boolean
    plusMinusAlly?: boolean
    steelySpiritAlly?: boolean
    unnerveAlly?: boolean
    fairyAuraOnField?: boolean
    critical?: boolean
    criticalStage?: string
    criticalByChance?: boolean
    defenderSwitchedIn?: boolean
    defenderMinimized?: boolean
    defenderProtected?: boolean
    defenderDefenseless?: boolean
    defenderSubstitute?: boolean
    defenderSubstituteHp?: string
    defenderEndured?: boolean
    residualDamage?: boolean
    stealthRock?: boolean
    spikes?: string
    defenderToxicTurns?: string
    defenderBound?: boolean
    defenderBoundTurns?: string
    defenderAttacks?: boolean
    defenderContacts?: boolean
    attackerMovingAfterDefender?: boolean
    attackerMovingLast?: boolean
    attackerDamagedThisTurn?: boolean
    defenderDamagedThisTurn?: boolean
    defenderDisguiseBroken?: boolean
    attackerRanksLoweredThisTurn?: boolean
    attackerMoveFailedLastTurn?: boolean
    moveAlreadyUsedThisTurn?: boolean
    attackerCharged?: boolean
    attackerFireBoosted?: boolean
    attackerLiberoOrProteanUsed?: boolean
    powerDoubled?: boolean
    hits?: string
    consecutiveUses?: string
    timesHit?: string
    faintedAllies?: string
    damageTakenThisTurn?: string
    party?: string
    stockpileCount?: string
    turns?: string
    defenderMove?: string
    json?: boolean
}

/** attack は直前の --attacker の攻撃に、shared は 2 匹の攻撃に共通で掛ける。single-attacker は 2 匹の攻撃と一緒に使えない */
export type CalcOptionScope = "attack" | "shared" | "single-attacker"

export const CALC_OPTION_SCOPES: Readonly<
    Record<keyof CalcOptions, CalcOptionScope>
> = {
    attacker: "attack",
    attackerNature: "attack",
    attackerSp: "attack",
    attackerAbility: "attack",
    attackerItem: "attack",
    attackerStatus: "attack",
    attackerRanks: "attack",
    attackerCurrentHp: "attack",
    attackerGender: "attack",
    attackerConsumedItem: "attack",
    attackerIngrained: "attack",
    attackerMagnetRisen: "attack",
    attackerSlowStartEnded: "attack",
    defender: "shared",
    defenderNature: "shared",
    defenderSp: "shared",
    defenderAbility: "shared",
    defenderItem: "shared",
    defenderStatus: "shared",
    defenderRanks: "shared",
    defenderCurrentHp: "shared",
    defenderGender: "shared",
    defenderConsumedItem: "shared",
    defenderIngrained: "shared",
    defenderMagnetRisen: "shared",
    defenderSlowStartEnded: "shared",
    weather: "shared",
    weatherNegated: "shared",
    terrain: "shared",
    gravity: "shared",
    trickRoom: "shared",
    attackerTailwind: "shared",
    defenderTailwind: "shared",
    battleFormat: "shared",
    loneTarget: "attack",
    reflect: "shared",
    lightScreen: "shared",
    auroraVeil: "shared",
    friendGuarded: "shared",
    helpingHand: "attack",
    plusMinusAlly: "attack",
    steelySpiritAlly: "attack",
    unnerveAlly: "attack",
    fairyAuraOnField: "shared",
    critical: "attack",
    criticalStage: "attack",
    criticalByChance: "single-attacker",
    defenderSwitchedIn: "shared",
    defenderMinimized: "shared",
    defenderProtected: "shared",
    defenderDefenseless: "shared",
    defenderSubstitute: "shared",
    defenderSubstituteHp: "shared",
    defenderEndured: "shared",
    residualDamage: "single-attacker",
    stealthRock: "single-attacker",
    spikes: "single-attacker",
    defenderToxicTurns: "single-attacker",
    defenderBound: "single-attacker",
    defenderBoundTurns: "single-attacker",
    defenderAttacks: "single-attacker",
    defenderContacts: "single-attacker",
    attackerMovingAfterDefender: "attack",
    attackerMovingLast: "attack",
    attackerDamagedThisTurn: "attack",
    defenderDamagedThisTurn: "shared",
    defenderDisguiseBroken: "shared",
    attackerRanksLoweredThisTurn: "attack",
    attackerMoveFailedLastTurn: "attack",
    moveAlreadyUsedThisTurn: "attack",
    attackerCharged: "attack",
    attackerFireBoosted: "attack",
    attackerLiberoOrProteanUsed: "attack",
    powerDoubled: "attack",
    hits: "attack",
    consecutiveUses: "attack",
    timesHit: "attack",
    faintedAllies: "attack",
    damageTakenThisTurn: "attack",
    party: "attack",
    stockpileCount: "attack",
    turns: "single-attacker",
    defenderMove: "single-attacker",
    json: "shared",
}

/** 計算時点のポケモン単体の状態と性別のオプション。 */
export interface BattleStateOptions {
    status: string | undefined
    ranks: string | undefined
    currentHp: string | undefined
    gender: string | undefined
    consumedItem: boolean | undefined
    ingrained: boolean | undefined
    magnetRisen: boolean | undefined
    slowStartEnded: boolean | undefined
}

const RANK_COUNT = 5
// ドメインは技・とくせい・もちもの・入力の急所ランクを合計してから 0 未満を 0 に
// 丸める。負の値はサイコカッターの +1 を打ち消すだけで、誤りに気づけない。
// 能力ランクの範囲と現在 HP はドメインが検証するので、ここでは整数に直すだけにする
const MINIMUM_CRITICAL_STAGE = 0
const INTEGER_PATTERN = /^-?\d+$/
const BATTLE_FORMATS: readonly BattleFormat[] = ["singles", "doubles"]
// ドメインは使用の回数を hits の名前で検証するので、そのまま渡すと --hits（1 回の使用の発数）の誤りと
// 区別できない。範囲はドメインの使用の回数の上限に合わせて CLI で見る
const MINIMUM_TURNS = 1
const MAXIMUM_TURNS = 100

const parseInteger = (field: string, raw: string): number => {
    const text = raw.trim()
    if (!INTEGER_PATTERN.test(text)) throw invalidValueError(field, text)
    return Number(text)
}

/**
 * ja: カンマ区切りの 5 個の整数を能力ランクにします。値の範囲は見ません。
 * en: Parses five comma separated integers into ranks. Ignores ranges.
 */
export const parseRanks = (raw: string): Ranks => {
    const parts = raw.split(",")
    if (parts.length !== RANK_COUNT) throw invalidValueError("ranks", raw)
    return {
        a: parseInteger("ranks.a", parts[0] ?? ""),
        b: parseInteger("ranks.b", parts[1] ?? ""),
        c: parseInteger("ranks.c", parts[2] ?? ""),
        d: parseInteger("ranks.d", parts[3] ?? ""),
        s: parseInteger("ranks.s", parts[4] ?? ""),
    }
}

const parseParty = (raw: string): readonly PokemonId[] =>
    raw.split(",").map((part) => {
        const pokemonId = resolveId("pokemon", part.trim())
        if (!isPokemonId(pokemonId)) throw unknownIdError("pokemon", pokemonId)
        return pokemonId
    })

const parseCriticalStage = (raw: string): number => {
    const stage = parseInteger("criticalStage", raw)
    if (stage < MINIMUM_CRITICAL_STAGE)
        throw invalidValueError("criticalStage", String(stage))
    return stage
}

/**
 * ja: 技の使用の回数（--turns）を整数にします。1 から 100 の外は例外です。
 * en: Parses the uses of the move (--turns). Throws outside 1 to 100.
 */
export const parseTurns = (raw: string): number => {
    const turns = parseInteger("turns", raw)
    if (turns < MINIMUM_TURNS || turns > MAXIMUM_TURNS)
        throw invalidValueError("turns", String(turns))
    return turns
}

const parseStatus = (raw: string): StatusCondition => {
    const status = STATUS_CONDITIONS.find((id) => id === raw)
    if (status === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "status",
            raw,
            choices: STATUS_CONDITIONS,
        })
    return status
}

const parseGender = (raw: string): Gender => {
    const gender = GENDERS.find((id) => id === raw)
    if (gender === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "gender",
            raw,
            choices: GENDERS,
        })
    return gender
}

const parseBattleFormat = (raw: string): BattleFormat => {
    const format = BATTLE_FORMATS.find((id) => id === raw)
    if (format === undefined)
        throw new InputError({
            kind: "unknownChoice",
            field: "battleFormat",
            raw,
            choices: BATTLE_FORMATS,
        })
    return format
}

/**
 * ja: 表記揺れのある技の ID を解決して確かめます。未登録は例外です。
 * en: Resolves a loosely written move ID and checks it. Throws when it is not registered.
 */
export const parseMoveId = (raw: string): MoveId => {
    const moveId = resolveId("move", raw)
    if (!isMoveId(moveId)) throw unknownIdError("move", raw)
    return moveId
}

const parseWeatherId = (raw: string): WeatherId => {
    const weatherId = resolveId("weather", raw)
    if (!isWeatherId(weatherId)) throw unknownIdError("weather", raw)
    return weatherId
}

const parseTerrainId = (raw: string): TerrainId => {
    const terrainId = resolveId("terrain", raw)
    if (!isTerrainId(terrainId)) throw unknownIdError("terrain", raw)
    return terrainId
}

const toScreens = (options: CalcOptions): ScreenState | undefined => {
    const screens: ScreenState = {
        ...(options.reflect === true && { isReflect: true }),
        ...(options.lightScreen === true && { isLightScreen: true }),
        ...(options.auroraVeil === true && { isAuroraVeil: true }),
    }
    return Object.keys(screens).length === 0 ? undefined : screens
}

const toDefenderState = (
    options: CalcOptions,
): DefenderTransientState | undefined => {
    const state: DefenderTransientState = {
        ...(options.defenderMinimized === true && { minimized: true }),
        ...(options.defenderProtected === true && { protected: true }),
        ...(options.defenderDefenseless === true && { defenseless: true }),
        ...(options.defenderSubstitute === true && { substitute: true }),
        ...(options.defenderSubstituteHp !== undefined && {
            substituteHp: parseInteger(
                "substituteHp",
                options.defenderSubstituteHp,
            ),
        }),
        ...(options.defenderEndured === true && { endured: true }),
    }
    return Object.keys(state).length === 0 ? undefined : state
}

/** 定数ダメージのオプションを 1 つでも渡せば、--residual-damage が無くても定数ダメージを撃破判定に入れる */
const toResidualDamage = (
    options: CalcOptions,
): ResidualDamageInput | undefined => {
    const residualDamage: ResidualDamageInput = {
        ...(options.stealthRock === true && { stealthRock: true }),
        ...(options.spikes !== undefined && {
            spikesLayers: parseInteger("spikesLayers", options.spikes),
        }),
        ...(options.defenderToxicTurns !== undefined && {
            toxicTurns: parseInteger("toxicTurns", options.defenderToxicTurns),
        }),
        ...(options.defenderBound === true && { bound: true }),
        ...(options.defenderBoundTurns !== undefined && {
            boundTurns: parseInteger("boundTurns", options.defenderBoundTurns),
        }),
        ...(options.defenderAttacks === true && { defenderAttacks: true }),
        ...(options.defenderContacts === true && { defenderContacts: true }),
    }
    return options.residualDamage !== true &&
        Object.keys(residualDamage).length === 0
        ? undefined
        : residualDamage
}

/**
 * ja: 育成内容からポケモンを作ります。メガストーン持ちはメガシンカ後を返します。
 * en: Builds the Pokémon. Returns the mega form when holding its Mega Stone.
 */
export const parsePokemonReal = (options: BuildOptions): PokemonReal => {
    const build = parseBuild(options)
    // megaPokemon は もちもの無し・メガストーンでない・種が合わない のどれでも
    // undefined を返す。いずれもメガシンカしないので素の pokemon に倒す
    const real = megaPokemon(build) ?? pokemon(build)
    // ポケモンとせいかくの ID は parseBuild が先に確かめているため、ここには
    // 届かない。pokemon の戻り値の型に合わせて残す
    if (real === undefined) throw unknownIdError("pokemon", options.pokemonId)
    // 特性が消えた状態はメガシンカしても消えたまま。megaPokemon で上書きを止めると、API の Build の意味が変わる
    return choosesNoAbility(options)
        ? { ...real, abilityId: NO_ABILITY_ID }
        : real
}

/**
 * ja: ポケモンが覚えない技の警告を返します。習得技のデータが無いポケモンと、習得せずに使える技には出しません。
 * en: Warns when the Pokemon does not learn the move, unless its learnset is unknown or the move needs no learning.
 */
export const learnsetWarningsOf = (
    who: Who,
    pokemonId: PokemonId,
    moveId: MoveId,
): readonly CliWarning[] => {
    if (getMoves(moveId)?.usableWithoutLearning === true) return []
    const learnset = getLearnset(pokemonId)
    // 覚えない技も計算はできるので止めない。技の打ち間違いや取り違えに気づけるようにする
    if (learnset === undefined || learnset.includes(moveId)) return []
    return [{ kind: "notLearned", who, pokemonId, moveId }]
}

/**
 * ja: 当たる回数を省略し、技のデータにある省略時の回数で計算したことの情報を、技ごとに返します。
 * en: Tells, for each move, that the default hit count in its data was used for an omitted hit count.
 */
export const defaultHitsInfosOf = (
    who: Who,
    pokemonId: PokemonId,
    options: Pick<CalcOptions, "hits">,
    moveIds: readonly MoveId[],
): readonly CliInfo[] => {
    if (options.hits !== undefined) return []
    return moveIds.flatMap((moveId): readonly CliInfo[] => {
        const hits = getMoves(moveId)?.hits?.default
        return hits === undefined
            ? []
            : [{ kind: "defaultHits", who, pokemonId, moveId, hits }]
    })
}

/**
 * ja: 確率で威力が 2 倍になる技を、どちらの威力の前提で計算したかの情報を、技ごとに返します。doubledKind は、2 倍にしたときの情報の種類です。
 * en: Tells, for each move that may double its power by chance, which power the calculation assumed. doubledKind is the kind of info for doubled power.
 */
export const powerDoublingInfosOf = (
    who: Who,
    pokemonId: PokemonId,
    options: Pick<CalcOptions, "powerDoubled">,
    moveIds: readonly MoveId[],
    doubledKind: "powerDoubled" | "powerDoubledOnce" = "powerDoubled",
): readonly CliInfo[] =>
    moveIds.flatMap((moveId): readonly CliInfo[] => {
        const move = getMoves(moveId)
        if (move === undefined || !hasChanceToDoublePower(move)) return []
        const kind =
            options.powerDoubled === true ? doubledKind : "powerNotDoubled"
        return [{ kind, who, pokemonId, moveId }]
    })

/**
 * ja: 育成内容と計算時点の状態からポケモンを作ります。未指定はキーごと省きます。
 * en: Builds the Pokémon with its battle state. Omits unset keys.
 */
export const parseBattlePokemon = (
    build: BuildOptions,
    state: BattleStateOptions,
): BattlePokemon => ({
    ...parsePokemonReal(build),
    ...(state.status !== undefined && { status: parseStatus(state.status) }),
    ...(state.ranks !== undefined && { ranks: parseRanks(state.ranks) }),
    ...(state.currentHp !== undefined && {
        currentHp: parseInteger("currentHp", state.currentHp),
    }),
    ...(state.gender !== undefined && { gender: parseGender(state.gender) }),
    ...(state.consumedItem === true && { consumedItem: true }),
    ...(state.ingrained === true && { ingrained: true }),
    ...(state.magnetRisen === true && { magnetRisen: true }),
    ...(state.slowStartEnded === true && { slowStartEnded: true }),
})

/**
 * ja: 攻撃側の育成のオプションを取り出します。
 * en: Picks the attacker's build options.
 */
export const attackerBuildOptions = (options: CalcOptions): BuildOptions => ({
    pokemonId: options.attacker,
    natureId: options.attackerNature,
    sp: options.attackerSp,
    abilityId: options.attackerAbility,
    itemId: options.attackerItem,
})

/**
 * ja: 防御側の育成のオプションを取り出します。
 * en: Picks the defender's build options.
 */
export const defenderBuildOptions = (options: CalcOptions): BuildOptions => ({
    pokemonId: options.defender,
    natureId: options.defenderNature,
    sp: options.defenderSp,
    abilityId: options.defenderAbility,
    itemId: options.defenderItem,
})

/**
 * ja: コマンドラインの文字列をダメージ計算の入力にします。未指定はキーごと省きます。
 * en: Turns command line strings into the damage input. Omits unset keys.
 */
export const toCalculateDamageInput = (
    moveId: string,
    options: CalcOptions,
): CalculateDamageInput => {
    const screens = toScreens(options)
    const defenderState = toDefenderState(options)
    const residualDamage = toResidualDamage(options)
    return {
        moveId: parseMoveId(moveId),
        attacker: parseBattlePokemon(attackerBuildOptions(options), {
            status: options.attackerStatus,
            ranks: options.attackerRanks,
            currentHp: options.attackerCurrentHp,
            gender: options.attackerGender,
            consumedItem: options.attackerConsumedItem,
            ingrained: options.attackerIngrained,
            magnetRisen: options.attackerMagnetRisen,
            slowStartEnded: options.attackerSlowStartEnded,
        }),
        defender: parseBattlePokemon(defenderBuildOptions(options), {
            status: options.defenderStatus,
            ranks: options.defenderRanks,
            currentHp: options.defenderCurrentHp,
            gender: options.defenderGender,
            consumedItem: options.defenderConsumedItem,
            ingrained: options.defenderIngrained,
            magnetRisen: options.defenderMagnetRisen,
            slowStartEnded: options.defenderSlowStartEnded,
        }),
        ...(options.weather !== undefined && {
            weatherId: parseWeatherId(options.weather),
        }),
        ...(options.weatherNegated === true && { isWeatherNegated: true }),
        ...(options.terrain !== undefined && {
            terrainId: parseTerrainId(options.terrain),
        }),
        ...(options.gravity === true && { isGravity: true }),
        ...(options.trickRoom === true && { isTrickRoom: true }),
        ...(options.attackerTailwind === true && {
            isAttackerTailwind: true,
        }),
        ...(options.defenderTailwind === true && {
            isDefenderTailwind: true,
        }),
        ...(options.battleFormat !== undefined && {
            battleFormat: parseBattleFormat(options.battleFormat),
        }),
        ...(options.loneTarget === true && { isLoneTarget: true }),
        ...(screens !== undefined && { screens }),
        ...(options.friendGuarded === true && { isFriendGuarded: true }),
        ...(options.helpingHand === true && { isHelpingHand: true }),
        ...(options.plusMinusAlly === true && { hasPlusMinusAlly: true }),
        ...(options.steelySpiritAlly === true && {
            hasSteelySpiritAlly: true,
        }),
        ...(options.unnerveAlly === true && { hasUnnerveAlly: true }),
        ...(options.fairyAuraOnField === true && { isFairyAuraOnField: true }),
        ...(options.critical === true && { isCritical: true }),
        ...(options.criticalStage !== undefined && {
            criticalStage: parseCriticalStage(options.criticalStage),
        }),
        ...(options.defenderSwitchedIn === true && {
            isDefenderSwitchedIn: true,
        }),
        ...(defenderState !== undefined && { defenderState }),
        ...(options.attackerMovingAfterDefender === true && {
            isAttackerMovingAfterDefender: true,
        }),
        ...(options.attackerMovingLast === true && {
            isAttackerMovingLast: true,
        }),
        ...(options.attackerDamagedThisTurn === true && {
            isAttackerDamagedThisTurn: true,
        }),
        ...(options.defenderDamagedThisTurn === true && {
            isDefenderDamagedThisTurn: true,
        }),
        ...(options.defenderDisguiseBroken === true && {
            isDefenderDisguiseBroken: true,
        }),
        ...(options.attackerRanksLoweredThisTurn === true && {
            isAttackerRanksLoweredThisTurn: true,
        }),
        ...(options.attackerMoveFailedLastTurn === true && {
            isAttackerMoveFailedLastTurn: true,
        }),
        ...(options.moveAlreadyUsedThisTurn === true && {
            isMoveAlreadyUsedThisTurn: true,
        }),
        ...(options.powerDoubled === true && { isPowerDoubled: true }),
        ...(options.attackerCharged === true && { isAttackerCharged: true }),
        ...(options.attackerFireBoosted === true && {
            isAttackerFireBoosted: true,
        }),
        ...(options.attackerLiberoOrProteanUsed === true && {
            isAttackerLiberoOrProteanUsed: true,
        }),
        ...(options.hits !== undefined && {
            hits: parseInteger("hits", options.hits),
        }),
        ...(options.consecutiveUses !== undefined && {
            consecutiveUses: parseInteger(
                "consecutiveUses",
                options.consecutiveUses,
            ),
        }),
        ...(options.timesHit !== undefined && {
            timesHit: parseInteger("timesHit", options.timesHit),
        }),
        ...(options.faintedAllies !== undefined && {
            faintedAllies: parseInteger("faintedAllies", options.faintedAllies),
        }),
        ...(options.damageTakenThisTurn !== undefined && {
            damageTakenThisTurn: parseInteger(
                "damageTakenThisTurn",
                options.damageTakenThisTurn,
            ),
        }),
        ...(options.party !== undefined && {
            party: parseParty(options.party),
        }),
        ...(options.stockpileCount !== undefined && {
            stockpileCount: parseInteger(
                "stockpileCount",
                options.stockpileCount,
            ),
        }),
        ...(residualDamage !== undefined && { residualDamage }),
    }
}

/**
 * ja: 育成を除いた計算の入力のオプション（戦闘中の状態・場の状況・技の入力）を登録します。calc・sp・batch で共有します。
 * en: Registers the damage input options other than the builds. Shared by calc, sp and batch.
 */
export const addSituationOptions = (
    command: Command,
    language: Language,
): Command => {
    const { damageInput: options, optionGroups: groups } =
        messagesOf(language).help
    // 呼び出し側があとから足すオプションに、ここで決めた見出しを残さない
    const callerGroup = command.optionsGroup()
    return command
        .optionsGroup(groups.field)
        .option("--weather <weatherId>", options.weather)
        .option("--weather-negated", options.weatherNegated)
        .option("--terrain <terrainId>", options.terrain)
        .option("--gravity", options.gravity)
        .option("--trick-room", options.trickRoom)
        .option("--attacker-tailwind", options.attackerTailwind)
        .option("--defender-tailwind", options.defenderTailwind)
        .option("--battle-format <format>", options.battleFormat)
        .option("--lone-target", options.loneTarget)
        .option("--reflect", options.reflect)
        .option("--light-screen", options.lightScreen)
        .option("--aurora-veil", options.auroraVeil)
        .option("--friend-guarded", options.friendGuarded)
        .option("--helping-hand", options.helpingHand)
        .option("--plus-minus-ally", options.plusMinusAlly)
        .option("--steely-spirit-ally", options.steelySpiritAlly)
        .option("--unnerve-ally", options.unnerveAlly)
        .option("--fairy-aura-on-field", options.fairyAuraOnField)
        .optionsGroup(groups.move)
        .option("--critical", options.critical)
        .option("--critical-stage <n>", options.criticalStage)
        .optionsGroup(groups.battleState)
        .option("--attacker-status <statusId>", options.attackerStatus)
        .option("--defender-status <statusId>", options.defenderStatus)
        .option("--attacker-ranks <a,b,c,d,s>", options.attackerRanks)
        .option("--defender-ranks <a,b,c,d,s>", options.defenderRanks)
        .option("--attacker-current-hp <n>", options.attackerCurrentHp)
        .option("--defender-current-hp <n>", options.defenderCurrentHp)
        .option("--attacker-gender <gender>", options.attackerGender)
        .option("--defender-gender <gender>", options.defenderGender)
        .option("--attacker-consumed-item", options.attackerConsumedItem)
        .option("--defender-consumed-item", options.defenderConsumedItem)
        .option("--attacker-ingrained", options.attackerIngrained)
        .option("--defender-ingrained", options.defenderIngrained)
        .option("--attacker-magnet-risen", options.attackerMagnetRisen)
        .option("--defender-magnet-risen", options.defenderMagnetRisen)
        .option("--attacker-slow-start-ended", options.attackerSlowStartEnded)
        .option("--defender-slow-start-ended", options.defenderSlowStartEnded)
        .option("--defender-switched-in", options.defenderSwitchedIn)
        .option("--defender-minimized", options.defenderMinimized)
        .option("--defender-protected", options.defenderProtected)
        .option("--defender-defenseless", options.defenderDefenseless)
        .option("--defender-substitute", options.defenderSubstitute)
        .option("--defender-substitute-hp <n>", options.defenderSubstituteHp)
        .option("--defender-endured", options.defenderEndured)
        .optionsGroup(groups.residualDamage)
        .option("--residual-damage", options.residualDamage)
        .option("--stealth-rock", options.stealthRock)
        .option("--spikes <layers>", options.spikes)
        .option("--defender-toxic-turns <n>", options.defenderToxicTurns)
        .option("--defender-bound", options.defenderBound)
        .option("--defender-bound-turns <n>", options.defenderBoundTurns)
        .option("--defender-attacks", options.defenderAttacks)
        .option("--defender-contacts", options.defenderContacts)
        .optionsGroup(groups.battleState)
        .option(
            "--attacker-moving-after-defender",
            options.attackerMovingAfterDefender,
        )
        .option("--attacker-moving-last", options.attackerMovingLast)
        .option("--attacker-damaged-this-turn", options.attackerDamagedThisTurn)
        .option("--defender-damaged-this-turn", options.defenderDamagedThisTurn)
        .option("--defender-disguise-broken", options.defenderDisguiseBroken)
        .option(
            "--attacker-ranks-lowered-this-turn",
            options.attackerRanksLoweredThisTurn,
        )
        .option(
            "--attacker-move-failed-last-turn",
            options.attackerMoveFailedLastTurn,
        )
        .option(
            "--move-already-used-this-turn",
            options.moveAlreadyUsedThisTurn,
        )
        .option("--attacker-charged", options.attackerCharged)
        .option("--attacker-fire-boosted", options.attackerFireBoosted)
        .option(
            "--attacker-libero-or-protean-used",
            options.attackerLiberoOrProteanUsed,
        )
        .optionsGroup(groups.move)
        .option("--power-doubled", options.powerDoubled)
        .option("--hits <n>", options.hits)
        .option("--consecutive-uses <n>", options.consecutiveUses)
        .option("--times-hit <n>", options.timesHit)
        .option("--fainted-allies <n>", options.faintedAllies)
        .option("--damage-taken-this-turn <n>", options.damageTakenThisTurn)
        .option("--party <pokemonId,...>", options.party)
        .option("--stockpile-count <n>", options.stockpileCount)
        .optionsGroup(callerGroup)
}

/**
 * ja: 計算の入力になるオプション（toCalculateDamageInput が読むもの）を登録します。calc と sp で共有します。
 * en: Registers the options that toCalculateDamageInput reads. Shared by calc and sp.
 */
export const addDamageInputOptions = (
    command: Command,
    language: Language,
): Command => {
    const { damageInput: options, optionGroups: groups } =
        messagesOf(language).help
    const callerGroup = command.optionsGroup()
    return addSituationOptions(
        command
            .optionsGroup(groups.build)
            .requiredOption("--attacker <pokemonId>", options.attacker)
            .option(
                "--attacker-nature <natureId>",
                options.attackerNature,
                DEFAULT_NATURE_ID,
            )
            .option(
                "--attacker-sp <sp>",
                statPointsDescription("attacker", language),
                DEFAULT_STAT_POINTS,
            )
            .option("--attacker-ability <abilityId>", options.attackerAbility)
            .option("--attacker-item <itemId>", options.attackerItem)
            .requiredOption("--defender <pokemonId>", options.defender)
            .option(
                "--defender-nature <natureId>",
                options.defenderNature,
                DEFAULT_NATURE_ID,
            )
            .option(
                "--defender-sp <sp>",
                statPointsDescription("defender", language),
                DEFAULT_STAT_POINTS,
            )
            .option("--defender-ability <abilityId>", options.defenderAbility)
            .option("--defender-item <itemId>", options.defenderItem),
        language,
    ).optionsGroup(callerGroup)
}

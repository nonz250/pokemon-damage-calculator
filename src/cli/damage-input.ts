import { type BuildOptions, parseBuild } from "@/cli/build"
import {
    type BattleFormat,
    type BattlePokemon,
    type CalculateDamageInput,
    type DefenderTransientState,
    GENDERS,
    type Gender,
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
    weather?: string
    weatherNegated?: boolean
    terrain?: string
    gravity?: boolean
    battleFormat?: string
    loneTarget?: boolean
    reflect?: boolean
    lightScreen?: boolean
    auroraVeil?: boolean
    friendGuarded?: boolean
    helpingHand?: boolean
    plusMinusAlly?: boolean
    steelySpiritAlly?: boolean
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
    attackerLiberoOrProteanUsed?: boolean
    hits?: string
    consecutiveUses?: string
    timesHit?: string
    faintedAllies?: string
    damageTakenThisTurn?: string
    party?: string
    stockpileCount?: string
    turns?: string
    json?: boolean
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
    if (!INTEGER_PATTERN.test(text))
        throw new Error(`Invalid ${field}: ${text}`)
    return Number(text)
}

/**
 * ja: カンマ区切りの 5 個の整数を能力ランクにします。値の範囲は見ません。
 * en: Parses five comma separated integers into ranks. Ignores ranges.
 */
export const parseRanks = (raw: string): Ranks => {
    const parts = raw.split(",")
    if (parts.length !== RANK_COUNT) throw new Error(`Invalid ranks: ${raw}`)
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
        const pokemonId = part.trim()
        if (!isPokemonId(pokemonId))
            throw new Error(`Unknown pokemon: ${pokemonId}`)
        return pokemonId
    })

const parseCriticalStage = (raw: string): number => {
    const stage = parseInteger("criticalStage", raw)
    if (stage < MINIMUM_CRITICAL_STAGE)
        throw new Error(`Invalid criticalStage: ${stage}`)
    return stage
}

/**
 * ja: n 回の使用までに倒せる確率を出す回数を整数にします。1 から 100 の外は例外です。
 * en: Parses the uses for the knock out chance. Throws outside 1 to 100.
 */
export const parseTurns = (raw: string): number => {
    const turns = parseInteger("turns", raw)
    if (turns < MINIMUM_TURNS || turns > MAXIMUM_TURNS)
        throw new Error(`Invalid turns: ${turns}`)
    return turns
}

const parseStatus = (raw: string): StatusCondition => {
    const status = STATUS_CONDITIONS.find((id) => id === raw)
    if (status === undefined) throw new Error(`Unknown status: ${raw}`)
    return status
}

const parseGender = (raw: string): Gender => {
    const gender = GENDERS.find((id) => id === raw)
    if (gender === undefined) throw new Error(`Unknown gender: ${raw}`)
    return gender
}

const parseBattleFormat = (raw: string): BattleFormat => {
    const format = BATTLE_FORMATS.find((id) => id === raw)
    if (format === undefined) throw new Error(`Unknown battle format: ${raw}`)
    return format
}

const parseMoveId = (raw: string): MoveId => {
    if (!isMoveId(raw)) throw new Error(`Unknown move: ${raw}`)
    return raw
}

const parseWeatherId = (raw: string): WeatherId => {
    if (!isWeatherId(raw)) throw new Error(`Unknown weather: ${raw}`)
    return raw
}

const parseTerrainId = (raw: string): TerrainId => {
    if (!isTerrainId(raw)) throw new Error(`Unknown terrain: ${raw}`)
    return raw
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
    if (real === undefined)
        throw new Error(`Unknown pokemon: ${options.pokemonId}`)
    return real
}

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
        attacker: parseBattlePokemon(
            {
                pokemonId: options.attacker,
                natureId: options.attackerNature,
                sp: options.attackerSp,
                abilityId: options.attackerAbility,
                itemId: options.attackerItem,
            },
            {
                status: options.attackerStatus,
                ranks: options.attackerRanks,
                currentHp: options.attackerCurrentHp,
                gender: options.attackerGender,
                consumedItem: options.attackerConsumedItem,
                ingrained: options.attackerIngrained,
                magnetRisen: options.attackerMagnetRisen,
            },
        ),
        defender: parseBattlePokemon(
            {
                pokemonId: options.defender,
                natureId: options.defenderNature,
                sp: options.defenderSp,
                abilityId: options.defenderAbility,
                itemId: options.defenderItem,
            },
            {
                status: options.defenderStatus,
                ranks: options.defenderRanks,
                currentHp: options.defenderCurrentHp,
                gender: options.defenderGender,
                consumedItem: options.defenderConsumedItem,
                ingrained: options.defenderIngrained,
                magnetRisen: options.defenderMagnetRisen,
            },
        ),
        ...(options.weather !== undefined && {
            weatherId: parseWeatherId(options.weather),
        }),
        ...(options.weatherNegated === true && { isWeatherNegated: true }),
        ...(options.terrain !== undefined && {
            terrainId: parseTerrainId(options.terrain),
        }),
        ...(options.gravity === true && { isGravity: true }),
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
        ...(options.attackerCharged === true && { isAttackerCharged: true }),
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

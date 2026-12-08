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
import type { CliWarning, Who } from "@/cli/result"
import {
    type BattleFormat,
    type BattlePokemon,
    type CalculateDamageInput,
    type DefenderTransientState,
    GENDERS,
    type Gender,
    getLearnset,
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
const STATUS_IDS_HELP = STATUS_CONDITIONS.join(", ")
const GENDER_IDS_HELP = GENDERS.join(", ")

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
 * ja: ポケモンが覚えない技の警告を返します。習得技のデータが無いポケモンには出しません。
 * en: Warns when the Pokemon does not learn the move, unless its learnset is unknown.
 */
export const learnsetWarningsOf = (
    who: Who,
    pokemonId: PokemonId,
    moveId: MoveId,
): readonly CliWarning[] => {
    const learnset = getLearnset(pokemonId)
    // 覚えない技も計算はできるので止めない。技の打ち間違いや取り違えに気づけるようにする
    if (learnset === undefined || learnset.includes(moveId)) return []
    return [{ kind: "notLearned", who, pokemonId, moveId }]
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
export const addSituationOptions = (command: Command): Command => {
    // 呼び出し側があとから足すオプションに、ここで決めた見出しを残さない
    const callerGroup = command.optionsGroup()
    return command
        .optionsGroup("Field options:")
        .option("--weather <weatherId>", "Weather ID.")
        .option(
            "--weather-negated",
            "Another Pokemon on the field negates weather effects.",
        )
        .option("--terrain <terrainId>", "Terrain ID.")
        .option("--gravity", "Gravity is in effect on the field.")
        .option(
            "--trick-room",
            "Trick Room is in effect on the field. Only changes the turn order that pdc calc prints with --defender-move, not the damage.",
        )
        .option(
            "--attacker-tailwind",
            "Tailwind is in effect on the attacker side. Doubles the attacker's Speed.",
        )
        .option(
            "--defender-tailwind",
            "Tailwind is in effect on the defender side. Doubles the defender's Speed.",
        )
        .option("--battle-format <format>", "singles or doubles.")
        .option("--lone-target", "The defender is the only Pokemon in range.")
        .option("--reflect", "Reflect is up on the defender side.")
        .option("--light-screen", "Light Screen is up on the defender side.")
        .option("--aurora-veil", "Aurora Veil is up on the defender side.")
        .option("--friend-guarded", "The defender has a Friend Guard ally.")
        .option("--helping-hand", "The attacker received Helping Hand.")
        .option("--plus-minus-ally", "The attacker has a Plus or Minus ally.")
        .option(
            "--steely-spirit-ally",
            "The attacker has a Steely Spirit ally.",
        )
        .optionsGroup("Move options:")
        .option("--critical", "The move lands a critical hit.")
        .option("--critical-stage <n>", "Extra critical hit stage.")
        .optionsGroup("Battle state options:")
        .option(
            "--attacker-status <statusId>",
            `Attacker status ID (${STATUS_IDS_HELP}).`,
        )
        .option(
            "--defender-status <statusId>",
            `Defender status ID (${STATUS_IDS_HELP}).`,
        )
        .option(
            "--attacker-ranks <a,b,c,d,s>",
            "Attacker stat ranks. Leave out the change from a held seed; it activates on its terrain.",
        )
        .option(
            "--defender-ranks <a,b,c,d,s>",
            "Defender stat ranks. Leave out the change from a held seed; it activates on its terrain.",
        )
        .option("--attacker-current-hp <n>", "Attacker current HP.")
        .option("--defender-current-hp <n>", "Defender current HP.")
        .option(
            "--attacker-gender <gender>",
            `Attacker gender (${GENDER_IDS_HELP}).`,
        )
        .option(
            "--defender-gender <gender>",
            `Defender gender (${GENDER_IDS_HELP}).`,
        )
        .option(
            "--attacker-consumed-item",
            "The attacker lost the item it was holding.",
        )
        .option(
            "--defender-consumed-item",
            "The defender lost the item it was holding.",
        )
        .option("--attacker-ingrained", "The attacker is rooted with Ingrain.")
        .option("--defender-ingrained", "The defender is rooted with Ingrain.")
        .option(
            "--attacker-magnet-risen",
            "The attacker is levitating with Magnet Rise.",
        )
        .option(
            "--defender-magnet-risen",
            "The defender is levitating with Magnet Rise.",
        )
        .option(
            "--attacker-slow-start-ended",
            "The attacker's Slow Start has worn off, so its Attack and Speed are no longer halved.",
        )
        .option(
            "--defender-slow-start-ended",
            "The defender's Slow Start has worn off, so its Speed is no longer halved.",
        )
        .option("--defender-switched-in", "The defender switched in this turn.")
        .option("--defender-minimized", "The defender has used Minimize.")
        .option("--defender-protected", "The defender is protecting itself.")
        .option("--defender-defenseless", "The defender just used Glaive Rush.")
        .option(
            "--defender-substitute",
            "The defender is behind a substitute. Pass the HP left after making it with --defender-current-hp.",
        )
        .option(
            "--defender-substitute-hp <n>",
            "Remaining HP of the defender's substitute. Defaults to one the defender just made. For one passed by Shed Tail or Baton Pass, give the HP it had.",
        )
        .option("--defender-endured", "The defender used Endure this turn.")
        .optionsGroup("Residual damage options:")
        .option(
            "--residual-damage",
            "Count residual damage and healing in the knock out: hazards, weather, terrain, status, binding, items and abilities. Any residual option below turns this on.",
        )
        .option(
            "--stealth-rock",
            "The defender switches in onto Stealth Rock and takes it before the first use. Pass the HP before switching in with --defender-current-hp; leave this out if the defender is already out. A defender holding its Mega Stone switches in already mega evolved. For one that mega evolves after switching in, pass the HP left after the hazards with --defender-current-hp and leave this out.",
        )
        .option(
            "--spikes <layers>",
            "Layers of Spikes the defender switches in onto (0 to 3), taken before the first use. Pass the HP before switching in with --defender-current-hp; leave this out if the defender is already out. A defender holding its Mega Stone switches in already mega evolved. For one that mega evolves after switching in, pass the HP left after the hazards with --defender-current-hp and leave this out.",
        )
        .option(
            "--defender-toxic-turns <n>",
            "Turn of the defender's bad poison at the end of the first use (1 to 15). Defaults to 1.",
        )
        .option("--defender-bound", "The attacker has bound the defender.")
        .option(
            "--defender-bound-turns <n>",
            "Turns left for the binding damage (1 to 5). Defaults to 4, a bind that starts at the first use. Pass the turns left for an ongoing bind.",
        )
        .option(
            "--defender-attacks",
            "The defender hits the attacker with a move every turn. It moves first with --attacker-moving-after-defender. Not counted on any turn with --defender-protected, nor on the first turn with --defender-endured or --defender-switched-in.",
        )
        .option(
            "--defender-contacts",
            "The defender's move makes contact. Pass with --defender-attacks.",
        )
        .optionsGroup("Battle state options:")
        .option(
            "--attacker-moving-after-defender",
            "The attacker moves after the defender.",
        )
        .option(
            "--attacker-moving-last",
            "The attacker moves last among the Pokemon on the field this turn.",
        )
        .option(
            "--attacker-damaged-this-turn",
            "The attacker took move damage this turn.",
        )
        .option(
            "--defender-damaged-this-turn",
            "The defender already took damage this turn.",
        )
        .option(
            "--defender-disguise-broken",
            "The defender's Disguise is already broken.",
        )
        .option(
            "--attacker-ranks-lowered-this-turn",
            "The attacker had its stats lowered this turn.",
        )
        .option(
            "--attacker-move-failed-last-turn",
            "The attacker's move failed last turn.",
        )
        .option(
            "--move-already-used-this-turn",
            "Another Pokemon already used this move this turn.",
        )
        .option(
            "--attacker-charged",
            "The attacker is Charged (Electromorphosis or the move Charge).",
        )
        .option(
            "--attacker-fire-boosted",
            "The attacker is fire boosted by Flash Fire. It stays after Mega Evolution.",
        )
        .option(
            "--attacker-libero-or-protean-used",
            "The attacker already used Libero or Protean since it switched in. Types stay as built.",
        )
        .optionsGroup("Move options:")
        .option("--hits <n>", "Hit count of a multi hit move.")
        .option("--consecutive-uses <n>", "Times the move was used in a row.")
        .option("--times-hit <n>", "Times the attacker was hit this battle.")
        .option(
            "--fainted-allies <n>",
            "Fainted Pokemon on the attacker's side.",
        )
        .option(
            "--damage-taken-this-turn <n>",
            "Damage the attacker took this turn.",
        )
        .option(
            "--party <pokemonId,...>",
            "Party Pokemon IDs that join Beat Up.",
        )
        .option("--stockpile-count <n>", "Times the attacker used Stockpile.")
        .optionsGroup(callerGroup)
}

/**
 * ja: 計算の入力になるオプション（toCalculateDamageInput が読むもの）を登録します。calc と sp で共有します。
 * en: Registers the options that toCalculateDamageInput reads. Shared by calc and sp.
 */
export const addDamageInputOptions = (command: Command): Command => {
    const callerGroup = command.optionsGroup()
    return addSituationOptions(
        command
            .optionsGroup("Build options:")
            .requiredOption("--attacker <pokemonId>", "Attacker Pokemon ID.")
            .option(
                "--attacker-nature <natureId>",
                "Attacker nature ID.",
                DEFAULT_NATURE_ID,
            )
            .option(
                "--attacker-sp <sp>",
                statPointsDescription("Attacker stat points"),
                DEFAULT_STAT_POINTS,
            )
            .option(
                "--attacker-ability <abilityId>",
                "Attacker ability ID. Leaving it out uses the Pokemon's first ability, and none calculates without an ability.",
            )
            .option("--attacker-item <itemId>", "Attacker item ID.")
            .requiredOption("--defender <pokemonId>", "Defender Pokemon ID.")
            .option(
                "--defender-nature <natureId>",
                "Defender nature ID.",
                DEFAULT_NATURE_ID,
            )
            .option(
                "--defender-sp <sp>",
                statPointsDescription("Defender stat points"),
                DEFAULT_STAT_POINTS,
            )
            .option(
                "--defender-ability <abilityId>",
                "Defender ability ID. Leaving it out uses the Pokemon's first ability, and none calculates without an ability.",
            )
            .option("--defender-item <itemId>", "Defender item ID."),
    ).optionsGroup(callerGroup)
}

import {
    attackFormInfosOf,
    DEFAULT_NATURE_ID,
    DEFAULT_STAT_POINTS,
    defaultAbilityInfosOf,
    parseBuild,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import {
    attackerBuildOptions,
    CALC_OPTION_SCOPES,
    type CalcOptionScope,
    type CalcOptions,
    defaultHitsInfosOf,
    defenderBuildOptions,
    learnsetWarningsOf,
    powerDoublingInfosOf,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import { formatCombinedAttack, toPokemonJson } from "@/cli/format"
import { InputError, withPosition } from "@/cli/input-error"
import type { Language } from "@/cli/language"
import {
    type CliInfo,
    type CliWarning,
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    formatNotices,
} from "@/cli/result"
import {
    type CalculateDamageInput,
    type CombinedAttack,
    type CombinedAttackInput,
    calculateCombinedAttack,
    calculateDamage,
    getAttackForm,
    type MoveId,
} from "@/index"

/** コマンドラインに書かれたオプション。flag は --attacker-sp のような長い名前 */
export interface WrittenOption {
    readonly key: keyof CalcOptions
    readonly flag: string
    readonly value: string | true
}

const ATTACKER_COUNT = 2
const FIRST_ORDER = 1

const ATTACK_INPUT_KEYS: Readonly<Record<keyof CombinedAttack, true>> = {
    moveId: true,
    attacker: true,
    isLoneTarget: true,
    isHelpingHand: true,
    hasPlusMinusAlly: true,
    hasSteelySpiritAlly: true,
    hasUnnerveAlly: true,
    isCritical: true,
    criticalStage: true,
    isAttackerMovingAfterDefender: true,
    isAttackerMovingLast: true,
    isAttackerDamagedThisTurn: true,
    isAttackerRanksLoweredThisTurn: true,
    isAttackerMoveFailedLastTurn: true,
    isMoveAlreadyUsedThisTurn: true,
    isPowerDoubled: true,
    isAttackerCharged: true,
    isAttackerFireBoosted: true,
    isAttackerLiberoOrProteanUsed: true,
    hits: true,
    consecutiveUses: true,
    timesHit: true,
    faintedAllies: true,
    damageTakenThisTurn: true,
    party: true,
    stockpileCount: true,
}

const splitInput = ({
    battleFormat: _battleFormat,
    ...input
}: CalculateDamageInput) => {
    const entries = Object.entries(input)
    const isAttackInput = ([key]: [string, unknown]) =>
        Object.hasOwn(ATTACK_INPUT_KEYS, key)
    return {
        attack: Object.fromEntries(
            entries.filter(isAttackInput),
        ) as unknown as CombinedAttack,
        target: Object.fromEntries(
            entries.filter((entry) => !isAttackInput(entry)),
        ) as unknown as Omit<CombinedAttackInput, "attacks">,
    }
}

const isAttacker = ({ key }: WrittenOption): boolean => key === "attacker"

const findByScope = (
    written: readonly WrittenOption[],
    scope: CalcOptionScope,
): WrittenOption | undefined =>
    written.find(({ key }) => CALC_OPTION_SCOPES[key] === scope)

/** --attacker を書いた数を返す */
export const countAttackers = (written: readonly WrittenOption[]): number =>
    written.filter(isAttacker).length

const sharedOptionsOf = (options: CalcOptions) => ({
    attackerNature: DEFAULT_NATURE_ID,
    attackerSp: DEFAULT_STAT_POINTS,
    ...Object.fromEntries(
        Object.entries(options).filter(
            ([key]) =>
                CALC_OPTION_SCOPES[key as keyof CalcOptions] === "shared",
        ),
    ),
})

// 対戦形式を省いた入力のままでは、ダブルバトルでだけ正しい当たる回数が誤りになる
const checkInDoubles = (input: CalculateDamageInput): void => {
    calculateDamage({ ...input, battleFormat: "doubles" })
}

const TARGET_CHECK_MOVE: MoveId = "Earthquake"

// 攻撃側の誤りにだけ何匹目かを添えるため、防御側と場の誤りは、誤りの無い攻撃で計算して先に見つける
const checkTarget = (options: CalcOptions): void => {
    checkInDoubles(
        toCalculateDamageInput(TARGET_CHECK_MOVE, {
            ...sharedOptionsOf(options),
            attacker: options.defender,
        } as CalcOptions),
    )
}

const optionsOfAttacks = (
    options: CalcOptions,
    written: readonly WrittenOption[],
): readonly [CalcOptions, CalcOptions] => {
    const first = written.findIndex(isAttacker)
    const second = written.findLastIndex(isAttacker)
    const misplaced = findByScope(written.slice(0, first), "attack")
    if (misplaced !== undefined)
        throw new InputError({
            kind: "optionBeforeAttacker",
            flag: misplaced.flag,
        })
    const unsupported = findByScope(written, "single-attacker")
    if (unsupported !== undefined)
        throw new InputError({
            kind: "singleAttackerOption",
            flag: unsupported.flag,
        })
    const shared = sharedOptionsOf(options)
    const optionsOf = (segment: readonly WrittenOption[]): CalcOptions =>
        ({
            ...shared,
            ...Object.fromEntries(
                segment
                    .filter(({ key }) => CALC_OPTION_SCOPES[key] === "attack")
                    .map(({ key, value }) => [key, value]),
            ),
        }) as CalcOptions
    return [
        optionsOf(written.slice(first, second)),
        optionsOf(written.slice(second)),
    ]
}

const resolveAttack = (
    moveId: string,
    options: CalcOptions,
    attackOrder: number,
) => {
    const input = toCalculateDamageInput(moveId, options)
    // calculateCombinedAttack の例外からは何匹目の誤りかがわからないので、1 匹ずつ計算して先に見つける
    checkInDoubles(input)
    const who = { attackOrder }
    const buildOptions = attackerBuildOptions(options)
    const build = parseBuild(buildOptions)
    const { attacker } = input
    const infos: readonly CliInfo[] = [
        ...defaultAbilityInfosOf(who, buildOptions, attacker),
        ...attackFormInfosOf(who, attacker, [input.moveId]),
        ...defaultHitsInfosOf(who, attacker.pokemonId, options, [input.moveId]),
        ...powerDoublingInfosOf(
            who,
            attacker.pokemonId,
            options,
            [input.moveId],
            "powerDoubledOnce",
        ),
    ]
    const warnings: readonly CliWarning[] = [
        ...unownedAbilityWarningsOf(who, buildOptions, build, attacker),
        ...learnsetWarningsOf(who, attacker.pokemonId, input.moveId),
    ]
    const attackForm = getAttackForm(attacker, input.moveId)
    return { input, build, attackForm, infos, warnings }
}

/**
 * ja: 2 匹が順番に同じ相手を攻撃する calc の処理です。written はコマンドラインに書いた順のオプションです。例外は投げず、出力と終了コードにして返します。
 * en: Runs calc for two Pokemon attacking the same target in order. written holds the options as ordered on the command line. Never throws; returns the output and the exit code.
 */
export const runCombinedCalc = (
    moveIds: readonly string[],
    options: CalcOptions,
    written: readonly WrittenOption[],
    language: Language,
): CommandResult => {
    const json = options.json === true
    try {
        const attackers = countAttackers(written)
        if (attackers > ATTACKER_COUNT)
            throw new InputError({
                kind: "tooManyAttackers",
                attackers,
                maximum: ATTACKER_COUNT,
            })
        const [firstMoveId, secondMoveId] = moveIds
        if (
            attackers !== moveIds.length ||
            firstMoveId === undefined ||
            secondMoveId === undefined
        )
            throw new InputError({
                kind: "attackerCountMismatch",
                attackers,
                moves: moveIds.length,
            })
        const [firstOptions, secondOptions] = optionsOfAttacks(options, written)
        checkTarget(options)
        const first = withPosition({ attackOrder: FIRST_ORDER }, () =>
            resolveAttack(firstMoveId, firstOptions, FIRST_ORDER),
        )
        const second = withPosition({ attackOrder: attackers }, () =>
            resolveAttack(secondMoveId, secondOptions, attackers),
        )
        if (first.input.battleFormat === "singles")
            throw new InputError({ kind: "combinedAttackInSingles" })
        const { attack: firstAttack, target } = splitInput(first.input)
        const { attack: secondAttack } = splitInput(second.input)
        const result = calculateCombinedAttack({
            ...target,
            attacks: [firstAttack, secondAttack],
        })
        const [firstDamage, secondDamage] = result.attacks
        const { defender } = first.input
        const defenderOptions = defenderBuildOptions(options)
        const defenderBuild = parseBuild(defenderOptions)
        const attacks = [
            { ...first, damage: firstDamage },
            { ...second, damage: secondDamage },
        ]
        return {
            stdout: json
                ? JSON.stringify({
                      attacks: attacks.map(
                          ({ input, build, attackForm, damage }) => ({
                              attacker: toPokemonJson(build, input.attacker),
                              // attacker.realStats は指定した姿の値なので、これが無いと damage と食い違って見える
                              ...(attackForm !== undefined && { attackForm }),
                              moveId: input.moveId,
                              damage,
                          }),
                      ),
                      defender: toPokemonJson(defenderBuild, defender),
                      total: result.total,
                      knockOutProbability: result.knockOutProbability,
                      premises: result.premises,
                  })
                : formatCombinedAttack(
                      attacks.map(({ input, damage }) => ({
                          pokemonId: input.attacker.pokemonId,
                          moveId: input.moveId,
                          damage,
                      })),
                      result,
                      language,
                  ),
            stderr: formatNotices(
                [
                    ...(options.battleFormat === undefined
                        ? [{ kind: "assumedDoubles" } as const]
                        : []),
                    ...first.infos,
                    ...second.infos,
                    ...defaultAbilityInfosOf(
                        "defender",
                        defenderOptions,
                        defender,
                    ),
                ],
                [
                    ...first.warnings,
                    ...second.warnings,
                    ...unownedAbilityWarningsOf(
                        "defender",
                        defenderOptions,
                        defenderBuild,
                        defender,
                    ),
                ],
                json,
                language,
            ),
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, json, language)
    }
}

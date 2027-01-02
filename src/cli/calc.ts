import { Command } from "commander"
import {
    attackFormInfosOf,
    defaultAbilityInfosOf,
    parseBuild,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import {
    countAttackers,
    runCombinedCalc,
    type WrittenOption,
} from "@/cli/combined-calc"
import {
    addDamageInputOptions,
    attackerBuildOptions,
    type CalcOptions,
    defaultHitsInfosOf,
    defenderBuildOptions,
    learnsetWarningsOf,
    parseMoveId,
    parseTurns,
    powerDoublingInfosOf,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import {
    formatCriticalHit,
    formatDamage,
    formatKnockOut,
    formatPercent,
    formatResidualDamage,
    formatTurnOrder,
    toKnockOutJson,
    toPokemonJson,
} from "@/cli/format"
import { withHelp } from "@/cli/help"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    formatNotices,
    withUsageErrors,
} from "@/cli/result"
import {
    calculateCriticalHit,
    calculateDamage,
    calculateDamageFactors,
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutDamage,
    calculateKnockOutProbability,
    calculateResidualDamage,
    calculateTurnOrder,
    calculateTypeEffectiveness,
    getAttackForm,
    getDamagePremise,
    getMoves,
    type KnockOutDamage,
} from "@/index"

interface KnockOutWithinTurns {
    readonly turns: number
    readonly probability: number
}

const formatKnockOutWithinTurns = (
    { turns, probability }: KnockOutWithinTurns,
    language: Language,
): string =>
    messagesOf(language).output.knockOutWithinTurns(
        turns,
        formatPercent(probability, language),
    )

const formatCriticalByChanceKnockOutWithinTurns = (
    { turns, probability }: KnockOutWithinTurns,
    language: Language,
): string =>
    messagesOf(language).output.criticalByChanceKnockOutWithinTurns(
        turns,
        formatPercent(probability, language),
    )

/**
 * ja: calc の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs calc. Never throws; returns the output and the exit code.
 */
export const runCalc = (
    moveId: string,
    options: CalcOptions,
    language: Language,
): CommandResult => {
    try {
        const input = toCalculateDamageInput(moveId, options)
        const attackerBuild = parseBuild(attackerBuildOptions(options))
        const defenderBuild = parseBuild(defenderBuildOptions(options))
        const turns =
            options.turns === undefined ? undefined : parseTurns(options.turns)
        const defenderMoveId =
            options.defenderMove === undefined
                ? undefined
                : parseMoveId(options.defenderMove)
        const rolls = calculateDamage(input)
        const typeEffectiveness = calculateTypeEffectiveness(input)
        const maxHp = input.defender.realStats.h
        // 割合は最大 HP に対して、確定数は残っている HP に対して出す
        const remainingHp = input.defender.currentHp ?? maxHp
        // 確定数は、定数ダメージを指定しなければこの状態のまま撃ち続けたときの発数（5-2）。交代直後だけは 1 回目の使用に限り（4-9）、力をためる技の能力ランク（2-25）とメトロノームの倍率（4-7）は使用ごとに進める。
        // ダメージ計算は攻撃 1 回分で、ターン終わりの定数ダメージのほかにターンを進めるのは
        // 呼び出し側の責務。2 ターン目は残り HP などを指定して計算し直す
        const summary = calculateDamageSummary(rolls, maxHp)
        // 表示の最小・最大は合算した 16 通り、撃破判定は発ごとに独立した乱数の分布と
        // 防御側の生存系とくせい・持ち物・みがわり・こらえると、指定したときは定数ダメージから出す
        const knockOutsOf = (knockOutDamage: KnockOutDamage) => ({
            knockOut: calculateKnockOut(knockOutDamage, remainingHp),
            ...(turns !== undefined && {
                knockOutWithinTurns: {
                    turns,
                    probability: calculateKnockOutProbability(
                        knockOutDamage,
                        remainingHp,
                        turns,
                    ),
                },
            }),
        })
        const { knockOut, knockOutWithinTurns } = knockOutsOf(
            calculateKnockOutDamage(input),
        )
        // 確定数は急所を含めないのが前提なので、急所を含めた結果は置き換えずに足す
        const criticalByChance =
            options.criticalByChance === true
                ? knockOutsOf(
                      calculateKnockOutDamage({
                          ...input,
                          isCriticalByChance: true,
                      }),
                  )
                : undefined
        const damagePremise = getDamagePremise(input)
        // 分類がデータで決まっている技は、技を知っていれば分類がわかるので出さない
        const moveCategory =
            getMoves(input.moveId)?.usesStrongerCategory === true
                ? calculateDamageFactors(input)?.moveCategory
                : undefined
        const attackForm = getAttackForm(input.attacker, input.moveId)
        // 表示するのは構成から導いた急所率で、--critical での扱いではない
        const criticalHit = calculateCriticalHit(input)
        const residualDamage = calculateResidualDamage(input)
        const turnOrder =
            defenderMoveId === undefined
                ? undefined
                : calculateTurnOrder(input, defenderMoveId)
        return {
            stdout:
                options.json === true
                    ? JSON.stringify({
                          attacker: toPokemonJson(
                              attackerBuild,
                              input.attacker,
                          ),
                          defender: toPokemonJson(
                              defenderBuild,
                              input.defender,
                          ),
                          // attacker.realStats は指定した姿の値なので、これが無いと rolls と食い違って見える
                          ...(attackForm !== undefined && { attackForm }),
                          typeEffectiveness: typeEffectiveness ?? null,
                          rolls,
                          summary,
                          knockOut: toKnockOutJson(knockOut),
                          ...(knockOutWithinTurns !== undefined && {
                              knockOutWithinTurns,
                          }),
                          ...(damagePremise !== undefined && { damagePremise }),
                          ...(moveCategory !== undefined && { moveCategory }),
                          critical: criticalHit ?? null,
                          ...(criticalByChance !== undefined && {
                              criticalByChance: {
                                  ...criticalByChance,
                                  knockOut: toKnockOutJson(
                                      criticalByChance.knockOut,
                                  ),
                              },
                          }),
                          ...(residualDamage !== undefined && {
                              residualDamage,
                          }),
                          ...(turnOrder !== undefined && { turnOrder }),
                      })
                    : [
                          formatDamage(
                              rolls,
                              summary,
                              knockOut,
                              language,
                              typeEffectiveness,
                          ),
                          ...(knockOutWithinTurns === undefined
                              ? []
                              : [
                                    formatKnockOutWithinTurns(
                                        knockOutWithinTurns,
                                        language,
                                    ),
                                ]),
                          ...(damagePremise === undefined
                              ? []
                              : [
                                    messagesOf(language).output.damagePremises[
                                        damagePremise
                                    ],
                                ]),
                          ...(moveCategory === undefined
                              ? []
                              : [
                                    messagesOf(language).output.moveCategory(
                                        messagesOf(language).output
                                            .moveCategories[moveCategory],
                                    ),
                                ]),
                          // 急所を含めた結果の根拠として、その直前に置く
                          ...(criticalHit === undefined
                              ? []
                              : [formatCriticalHit(criticalHit, language)]),
                          ...(criticalByChance === undefined
                              ? []
                              : [
                                    messagesOf(
                                        language,
                                    ).output.criticalByChanceKnockOut(
                                        formatKnockOut(
                                            criticalByChance.knockOut,
                                            language,
                                        ),
                                    ),
                                    ...(criticalByChance.knockOutWithinTurns ===
                                    undefined
                                        ? []
                                        : [
                                              formatCriticalByChanceKnockOutWithinTurns(
                                                  criticalByChance.knockOutWithinTurns,
                                                  language,
                                              ),
                                          ]),
                                ]),
                          ...(residualDamage === undefined
                              ? []
                              : [
                                    formatResidualDamage(
                                        residualDamage,
                                        language,
                                    ),
                                ]),
                          ...(turnOrder === undefined
                              ? []
                              : [formatTurnOrder(turnOrder, language)]),
                      ].join("\n"),
            stderr: formatNotices(
                [
                    ...defaultAbilityInfosOf(
                        "attacker",
                        attackerBuildOptions(options),
                        input.attacker,
                    ),
                    ...attackFormInfosOf("attacker", input.attacker, [
                        input.moveId,
                    ]),
                    ...defaultHitsInfosOf(
                        "attacker",
                        input.attacker.pokemonId,
                        options,
                        [input.moveId],
                    ),
                    ...powerDoublingInfosOf(
                        "attacker",
                        input.attacker.pokemonId,
                        options,
                        [input.moveId],
                    ),
                    ...defaultAbilityInfosOf(
                        "defender",
                        defenderBuildOptions(options),
                        input.defender,
                    ),
                ],
                [
                    ...unownedAbilityWarningsOf(
                        "attacker",
                        attackerBuildOptions(options),
                        attackerBuild,
                        input.attacker,
                    ),
                    ...unownedAbilityWarningsOf(
                        "defender",
                        defenderBuildOptions(options),
                        defenderBuild,
                        input.defender,
                    ),
                    ...learnsetWarningsOf(
                        "attacker",
                        input.attacker.pokemonId,
                        input.moveId,
                    ),
                    ...(defenderMoveId === undefined
                        ? []
                        : learnsetWarningsOf(
                              "defender",
                              input.defender.pokemonId,
                              defenderMoveId,
                          )),
                ],
                options.json === true,
                language,
            ),
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true, language)
    }
}

const SINGLE_ATTACKER = 1

const recordWrittenOptions = (
    command: Command,
    written: WrittenOption[],
): Command => {
    for (const option of command.options)
        command.on(`option:${option.name()}`, (value: string | null) => {
            written.push({
                key: option.attributeName() as keyof CalcOptions,
                flag: option.long ?? option.flags,
                value: value ?? true,
            })
        })
    return command
}

export const createCalcCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    const written: WrittenOption[] = []
    const command = withHelp(
        withUsageErrors(
            addDamageInputOptions(
                new Command("calc")
                    .description(help.commands.calc)
                    .argument("<moveId>", help.arguments.moveId)
                    .argument("[moveId2]", help.arguments.secondMoveId)
                    .option("--turns <n>", help.calc.turns)
                    .option("--critical-by-chance", help.calc.criticalByChance)
                    .option("--defender-move <moveId>", help.calc.defenderMove)
                    .option("--json", help.jsonWithWarnings),
                language,
            ).action(
                (
                    moveId: string,
                    secondMoveId: string | undefined,
                    options: CalcOptions,
                ) => {
                    // 攻撃側が 1 匹なら、最初の --attacker より前に書いた攻撃側のオプションも受け取るので、書いた順を使わない
                    const result =
                        secondMoveId === undefined &&
                        countAttackers(written) === SINGLE_ATTACKER
                            ? runCalc(moveId, options, language)
                            : runCombinedCalc(
                                  secondMoveId === undefined
                                      ? [moveId]
                                      : [moveId, secondMoveId],
                                  options,
                                  written,
                                  language,
                              )
                    if (result.stdout !== "") console.log(result.stdout)
                    if (result.stderr !== "") console.error(result.stderr)
                    process.exitCode = result.exitCode
                },
            ),
            language,
        ),
        language,
    )
    return recordWrittenOptions(command, written)
}

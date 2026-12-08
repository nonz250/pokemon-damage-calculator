import { Command } from "commander"
import {
    defaultAbilityInfosOf,
    parseBuild,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import {
    addDamageInputOptions,
    attackerBuildOptions,
    type CalcOptions,
    defenderBuildOptions,
    learnsetWarningsOf,
    parseMoveId,
    parseTurns,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import {
    formatDamage,
    formatKnockOut,
    formatPercent,
    formatResidualDamage,
    formatTurnOrder,
    toKnockOutJson,
    toPokemonJson,
} from "@/cli/format"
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
    calculateDamage,
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutDamage,
    calculateKnockOutProbability,
    calculateResidualDamage,
    calculateTurnOrder,
    calculateTypeEffectiveness,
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
        // 確定数は、定数ダメージを指定しなければこの状態のまま撃ち続けたときの発数（5-2）。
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
                          typeEffectiveness: typeEffectiveness ?? null,
                          rolls,
                          summary,
                          knockOut: toKnockOutJson(knockOut),
                          ...(knockOutWithinTurns !== undefined && {
                              knockOutWithinTurns,
                          }),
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

export const createCalcCommand = (language: Language): Command =>
    withUsageErrors(
        addDamageInputOptions(
            new Command("calc")
                .description("Calculate the damage of one move.")
                .argument("<moveId>", "Move ID.")
                .option(
                    "--turns <n>",
                    "Also print the chance to knock out within n uses of the move (1 to 100).",
                )
                .option(
                    "--critical-by-chance",
                    "Also print the knock out with each hit landing a critical hit at its rate (1/24 at stage 0) from the move, abilities, items and --critical-stage. Can't be used with --critical.",
                )
                .option(
                    "--defender-move <moveId>",
                    "The defender's move this turn. Also print both priorities, both Speed stats and the chance that the attacker moves before the defender. Changes neither the damage nor the knock out: sets none of --attacker-moving-after-defender, --defender-attacks and --defender-contacts, and is not checked against --defender-switched-in, --defender-protected or --defender-endured. Gale Wings reads --attacker-current-hp and --defender-current-hp, so with --stealth-rock or --spikes it reads the HP before switching in.",
                )
                .option(
                    "--json",
                    "Print the result, the warnings and the errors as JSON.",
                ),
        ).action((moveId: string, options: CalcOptions) => {
            const result = runCalc(moveId, options, language)
            if (result.stdout !== "") console.log(result.stdout)
            if (result.stderr !== "") console.error(result.stderr)
            process.exitCode = result.exitCode
        }),
        language,
    )

import { Command } from "commander"
import { DEFAULT_NATURE_ID, DEFAULT_STAT_POINTS } from "@/cli/build"
import {
    type CalcOptions,
    parseTurns,
    toCalculateDamageInput,
} from "@/cli/damage-input"
import {
    formatDamage,
    formatKnockOut,
    formatPercent,
    formatResidualDamage,
} from "@/cli/format"
import { type CommandResult, EXIT_SUCCESS, errorResult } from "@/cli/result"
import {
    calculateDamage,
    calculateDamageSummary,
    calculateKnockOut,
    calculateKnockOutDamage,
    calculateKnockOutProbability,
    calculateResidualDamage,
    GENDERS,
    type KnockOutDamage,
    STATUS_CONDITIONS,
} from "@/index"

const STATUS_IDS_HELP = STATUS_CONDITIONS.join(", ")
const GENDER_IDS_HELP = GENDERS.join(", ")

const formatKnockOutWithinTurns = ({
    turns,
    probability,
}: {
    readonly turns: number
    readonly probability: number
}): string => `${turns} 回の使用までに倒せる確率: ${formatPercent(probability)}`

/**
 * ja: calc の処理です。例外は投げず、出力と終了コードにして返します。
 * en: Runs calc. Never throws; returns the output and the exit code.
 */
export const runCalc = (
    moveId: string,
    options: CalcOptions,
): CommandResult => {
    try {
        const input = toCalculateDamageInput(moveId, options)
        const turns =
            options.turns === undefined ? undefined : parseTurns(options.turns)
        const rolls = calculateDamage(input)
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
        return {
            stdout:
                options.json === true
                    ? JSON.stringify({
                          rolls,
                          summary,
                          knockOut,
                          ...(knockOutWithinTurns !== undefined && {
                              knockOutWithinTurns,
                          }),
                          ...(criticalByChance !== undefined && {
                              criticalByChance,
                          }),
                          ...(residualDamage !== undefined && {
                              residualDamage,
                          }),
                      })
                    : [
                          formatDamage(rolls, summary, knockOut),
                          ...(knockOutWithinTurns === undefined
                              ? []
                              : [
                                    formatKnockOutWithinTurns(
                                        knockOutWithinTurns,
                                    ),
                                ]),
                          ...(criticalByChance === undefined
                              ? []
                              : [
                                    `急所を含めた確定数: ${formatKnockOut(criticalByChance.knockOut)}`,
                                    ...(criticalByChance.knockOutWithinTurns ===
                                    undefined
                                        ? []
                                        : [
                                              `急所を含めた ${formatKnockOutWithinTurns(criticalByChance.knockOutWithinTurns)}`,
                                          ]),
                                ]),
                          ...(residualDamage === undefined
                              ? []
                              : [formatResidualDamage(residualDamage)]),
                      ].join("\n"),
            stderr: "",
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, options.json === true)
    }
}

export const createCalcCommand = (): Command =>
    new Command("calc")
        .description("Calculate the damage of one move.")
        .argument("<moveId>", "Move ID.")
        .requiredOption("--attacker <pokemonId>", "Attacker Pokemon ID.")
        .option(
            "--attacker-nature <natureId>",
            "Attacker nature ID.",
            DEFAULT_NATURE_ID,
        )
        .option(
            "--attacker-sp <h,a,b,c,d,s>",
            "Attacker stat points.",
            DEFAULT_STAT_POINTS,
        )
        .option("--attacker-ability <abilityId>", "Attacker ability ID.")
        .option("--attacker-item <itemId>", "Attacker item ID.")
        .requiredOption("--defender <pokemonId>", "Defender Pokemon ID.")
        .option(
            "--defender-nature <natureId>",
            "Defender nature ID.",
            DEFAULT_NATURE_ID,
        )
        .option(
            "--defender-sp <h,a,b,c,d,s>",
            "Defender stat points.",
            DEFAULT_STAT_POINTS,
        )
        .option("--defender-ability <abilityId>", "Defender ability ID.")
        .option("--defender-item <itemId>", "Defender item ID.")
        .option("--weather <weatherId>", "Weather ID.")
        .option(
            "--weather-negated",
            "Another Pokemon on the field negates weather effects.",
        )
        .option("--terrain <terrainId>", "Terrain ID.")
        .option("--gravity", "Gravity is in effect on the field.")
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
        .option("--critical", "The move lands a critical hit.")
        .option("--critical-stage <n>", "Extra critical hit stage.")
        .option(
            "--critical-by-chance",
            "Also print the knock out with each hit landing a critical hit at its rate (1/24 at stage 0) from the move, abilities, items and --critical-stage. Can't be used with --critical.",
        )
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
            "--attacker-libero-or-protean-used",
            "The attacker already used Libero or Protean since it switched in. Types stay as built.",
        )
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
        .option(
            "--turns <n>",
            "Also print the chance to knock out within n uses of the move (1 to 100).",
        )
        .option("--json", "Print the result as JSON.")
        .action((moveId: string, options: CalcOptions) => {
            const result = runCalc(moveId, options)
            if (result.stdout !== "") console.log(result.stdout)
            if (result.stderr !== "") console.error(result.stderr)
            process.exitCode = result.exitCode
        })

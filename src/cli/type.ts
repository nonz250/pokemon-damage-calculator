import { Command } from "commander"
import {
    choosesNoAbility,
    NO_ABILITY_ID,
    unownedAbilityWarningsOf,
} from "@/cli/build"
import { withHelp } from "@/cli/help"
import { displayNameOf, resolveId, unknownIdError } from "@/cli/id"
import type { Language } from "@/cli/language"
import { messagesOf } from "@/cli/messages"
import {
    type CommandResult,
    EXIT_SUCCESS,
    errorResult,
    formatWarnings,
    withUsageErrors,
} from "@/cli/result"
import {
    type AbilityId,
    calculateDefensiveTypeMultiplier,
    getCatalog,
    isAbilityId,
    isPokemonId,
    isTypeId,
    type PokemonId,
    type TypeId,
} from "@/index"

export interface TypeOptions {
    ability?: string
    json?: boolean
}

const parsePokemonId = (raw: string): PokemonId => {
    const pokemonId = resolveId("pokemon", raw)
    if (!isPokemonId(pokemonId)) throw unknownIdError("pokemon", raw)
    return pokemonId
}

const parseTypeId = (raw: string): TypeId => {
    const typeId = resolveId("type", raw)
    if (!isTypeId(typeId)) throw unknownIdError("type", raw)
    return typeId
}

const parseAbilityId = (raw: string | undefined): AbilityId | undefined => {
    if (raw === undefined || choosesNoAbility({ abilityId: raw }))
        return undefined
    const abilityId = resolveId("ability", raw)
    if (!isAbilityId(abilityId)) throw unknownIdError("ability", raw)
    return abilityId
}

/** テキストで四捨五入する小数の桁数。0.3125 倍は省かずに出せるが、フェアリーオーラの 5448/4096 倍は丸める */
const MULTIPLIER_FRACTION_DIGITS = 4

const formatMultiplier = (multiplier: number): string =>
    String(Number(multiplier.toFixed(MULTIPLIER_FRACTION_DIGITS)))

/**
 * ja: type の処理です。攻撃のタイプを省くとすべてのタイプの倍率を出します。例外は投げず、出力と終了コードにして返します。
 * en: Runs type. Prints every attacking type when it is left out. Never throws; returns the output and the exit code.
 */
export const runType = (
    pokemonId: string,
    typeId: string | undefined,
    options: TypeOptions,
    language: Language,
): CommandResult => {
    const json = options.json === true
    try {
        const defenderId = parsePokemonId(pokemonId)
        const attackTypeIds =
            typeId === undefined
                ? getCatalog("type")
                      .map(({ id }) => id)
                      .filter(isTypeId)
                : [parseTypeId(typeId)]
        const abilityId = parseAbilityId(options.ability)
        const multipliers = attackTypeIds.map(
            (attackTypeId) =>
                [
                    attackTypeId,
                    calculateDefensiveTypeMultiplier(
                        defenderId,
                        attackTypeId,
                        abilityId,
                    ),
                ] as const,
        )
        return {
            stdout: json
                ? JSON.stringify({
                      pokemonId: defenderId,
                      abilityId: abilityId ?? null,
                      multipliers: Object.fromEntries(multipliers),
                  })
                : multipliers
                      .map(([attackTypeId, multiplier]) =>
                          messagesOf(language).output.typeMultiplier(
                              displayNameOf("type", attackTypeId, language),
                              formatMultiplier(multiplier),
                          ),
                      )
                      .join("\n"),
            stderr: formatWarnings(
                unownedAbilityWarningsOf(
                    "defender",
                    { abilityId: options.ability },
                    {
                        pokemonId: defenderId,
                        abilityId: abilityId ?? NO_ABILITY_ID,
                    },
                    { pokemonId: defenderId },
                ),
                json,
                language,
            ),
            exitCode: EXIT_SUCCESS,
        }
    } catch (error) {
        return errorResult(error, json, language)
    }
}

export const createTypeCommand = (language: Language): Command => {
    const { help } = messagesOf(language)
    return withHelp(
        withUsageErrors(
            new Command("type")
                .description(help.commands.type)
                .argument("<pokemonId>", help.arguments.pokemonId)
                .argument("[typeId]", help.arguments.typeId)
                .option("--ability <abilityId>", help.type.ability)
                .option("--json", help.jsonWithWarnings)
                .action(
                    (
                        pokemonId: string,
                        typeId: string | undefined,
                        options: TypeOptions,
                    ) => {
                        const result = runType(
                            pokemonId,
                            typeId,
                            options,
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
}

import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"
import type { Who } from "@/cli/result"

const languageChoices = LANGUAGES.join(" or ")
const alternatives = new Intl.ListFormat("en", { type: "disjunction" })
const LIST_SEPARATOR = ", "

const whoText = (who: Who): string =>
    typeof who === "string" ? who : who.position

/** 英語で単数の形（OHKO、1 use）にする数 */
const SINGULAR_COUNT = 1
const hitsKnockOut = (hits: number): string =>
    hits === SINGULAR_COUNT ? "OHKO" : `${hits}HKO`
const usesOf = (uses: number): string =>
    uses === SINGULAR_COUNT ? `${uses} use` : `${uses} uses`

/** commander と同じく、候補を 2 行目に添える */
const didYouMean = (suggestions: readonly string[]): string => {
    if (suggestions.length === 0) return ""
    if (suggestions.length === SINGULAR_COUNT)
        return `\n(Did you mean ${suggestions.join(LIST_SEPARATOR)}?)`
    return `\n(Did you mean one of ${suggestions.join(LIST_SEPARATOR)}?)`
}

export const en: Messages = {
    output: {
        none: "none",
        percentUnder: (percent) => `under ${percent}%`,
        percentOver: (percent) => `over ${percent}%`,
        guaranteedHits: (hits) => `guaranteed ${hitsKnockOut(hits)}`,
        guaranteedAndPossibleHits: (
            guaranteedHits,
            possibleHits,
            probability,
        ) =>
            `guaranteed ${hitsKnockOut(guaranteedHits)} / ${probability} chance to ${hitsKnockOut(possibleHits)}`,
        cannotKnockOut: "can't knock out",
        noEffect: "no effect",
        knockOutWithinTurns: (turns, probability) =>
            `Chance to knock out within ${usesOf(turns)}: ${probability}`,
        criticalByChanceKnockOut: (knockOut) =>
            `With critical hits by chance: ${knockOut}`,
        criticalByChanceKnockOutWithinTurns: (turns, probability) =>
            `Chance to knock out within ${usesOf(turns)} with critical hits by chance: ${probability}`,
        residualEffects: {
            "stealth-rock": "Stealth Rock",
            spikes: "Spikes",
            sandstorm: "Sandstorm",
            "grassy-terrain": "Grassy Terrain",
            poison: "Poison",
            "badly-poisoned": "Bad poison",
            burn: "Burn",
            bind: "Binding",
        },
        hpChangeSeparator: ", ",
        residualBeforeFirstUse: (changes) =>
            `Residual damage before use 1: ${changes}`,
        residualAfterUses: (firstUse, lastUse, changes) =>
            `Residual damage after ${firstUse === lastUse ? `use ${firstUse}` : `uses ${firstUse}-${lastUse}`}: ${changes}`,
        residualAfterUseAndLater: (firstUse, changes) =>
            `Residual damage after use ${firstUse} and later: ${changes}`,
        survivalStatPointsHeader: (turns, defenseStat) =>
            `Stat points of H and ${defenseStat} to survive ${usesOf(turns)} for sure`,
        smallestSumMark: " (smallest)",
        knockOutStatPoints: (turns, attackStat, statPoints) =>
            `Stat points of ${attackStat} to knock out within ${usesOf(turns)} for sure: ${statPoints}`,
        priority: (attacker, defender) =>
            `Priority: attacker ${attacker} / defender ${defender}`,
        speed: (attacker, defender) =>
            `Speed: attacker ${attacker} / defender ${defender}`,
        attackerMovesFirst: (probability) =>
            `Chance that the attacker moves before the defender: ${probability}`,
        version: (cliVersion, gameVersion, regulation) =>
            `${cliVersion} (data: game ${gameVersion}, regulation ${regulation})`,
    },
    infos: {
        prefix: "Info: ",
        defaultAbility: (who, pokemon, ability, abilities) =>
            `${whoText(who)} (${pokemon}) has no ability given; calculated with ${ability}, the first of ${abilities.join(LIST_SEPARATOR)}.`,
    },
    warnings: {
        prefix: "Warning: ",
        notLearned: (who, pokemon, move) =>
            `${whoText(who)} (${pokemon}) does not learn ${move}.`,
        unownedAbility: (who, pokemon, ability) =>
            `${whoText(who)} (${pokemon}) does not have ${ability} as an ability.`,
    },
    errors: {
        invalidLanguageOption: (raw) =>
            `Invalid ${LANGUAGE_OPTION}: ${raw} (${languageChoices})`,
        invalidLanguageEnv: (raw) =>
            `Invalid ${LANGUAGE_ENV}: ${raw} (${languageChoices})`,
        catalogKinds: {
            pokemon: "pokemon",
            move: "move",
            ability: "ability",
            item: "item",
            nature: "nature",
            weather: "weather",
            terrain: "terrain",
        },
        unknownId: (kind, raw, suggestions) =>
            suggestions.length === 0
                ? `Unknown ${kind}: ${raw}`
                : `Unknown ${kind}: ${raw} (did you mean ${suggestions.join(LIST_SEPARATOR)}?)`,
        choiceFields: {
            status: "status",
            gender: "gender",
            battleFormat: "battle format",
            goal: "goal",
            kind: "kind",
            spPreset: "sp preset",
        },
        unknownChoice: (field, raw, choices) =>
            `Unknown ${field}: ${raw} (one of ${choices.join(LIST_SEPARATOR)})`,
        invalid: (field, reason) => `Invalid ${field}: ${reason}`,
        unknownKey: (field) => `Invalid ${field}: unknown key`,
        missingKey: (field) => `Invalid ${field}: missing`,
        usage: {
            prefix: "error: ",
            missingArgument: (name) => `missing required argument '${name}'`,
            optionArgumentMissing: (flags) =>
                `option '${flags}' argument missing`,
            requiredOptionMissing: (flags) =>
                `required option '${flags}' not specified`,
            unknownOption: (flag, suggestions) =>
                `unknown option '${flag}'${didYouMean(suggestions)}`,
            tooManyArguments: (command, expected, received, args) =>
                `too many arguments${command === undefined ? "" : ` for '${command}'`}. Expected ${expected} argument${expected === SINGULAR_COUNT ? "" : "s"} but got ${received}: ${args.join(LIST_SEPARATOR)}.`,
            unknownCommand: (name, suggestions) =>
                `unknown command '${name}'${didYouMean(suggestions)}`,
        },
        libraryPhrases: {},
        missingFromList: (pokemon) => `missing ${pokemon}`,
        heldItem: (item) => `holding ${item}`,
        reasons: {
            notString: "not a string",
            notNumber: "not a number",
            notSixNumbers: "not six numbers",
            notStringArrayOrObject: "not a string, an array or an object",
            notObject: "not an object",
            notArray: "not an array",
            empty: "empty",
            duplicate: (name) => `duplicate ${name}`,
            noLearnset: (pokemon) => `${pokemon} has no learnset`,
            noDamagingMoves: (pokemon) => `${pokemon} learns no damaging moves`,
            unreadableStdin: (message) => `standard input: ${message}`,
            presetNotAlone: (preset) => `write the preset ${preset} alone`,
            noStatLetter: (word, letters) =>
                `${word} (write a stat letter ${alternatives.format(letters)} with its value, such as a32)`,
        },
    },
}

import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"

const languageChoices = LANGUAGES.join(" or ")

/** 英語で単数の形（OHKO、1 use）にする数 */
const SINGULAR_COUNT = 1
const hitsKnockOut = (hits: number): string =>
    hits === SINGULAR_COUNT ? "OHKO" : `${hits}HKO`
const usesOf = (uses: number): string =>
    uses === SINGULAR_COUNT ? `${uses} use` : `${uses} uses`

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
    errors: {
        invalidLanguageOption: (raw) =>
            `Invalid ${LANGUAGE_OPTION}: ${raw} (${languageChoices})`,
        invalidLanguageEnv: (raw) =>
            `Invalid ${LANGUAGE_ENV}: ${raw} (${languageChoices})`,
    },
}

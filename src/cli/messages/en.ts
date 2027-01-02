import { LANGUAGE_ENV, LANGUAGE_OPTION, LANGUAGES } from "@/cli/language"
import type { Messages } from "@/cli/messages/messages"
import type { Who } from "@/cli/result"
import { GENDERS, STATUS_CONDITIONS } from "@/index"

const languageChoices = LANGUAGES.join(" or ")
const alternatives = new Intl.ListFormat("en", { type: "disjunction" })
const LIST_SEPARATOR = ", "
const STATUS_IDS = STATUS_CONDITIONS.join(LIST_SEPARATOR)
const GENDER_IDS = GENDERS.join(LIST_SEPARATOR)
const ABILITY_LEFT_OUT =
    "Leaving it out uses the Pokemon's first ability, and none calculates without an ability."
const HELD_SEED =
    "Leave out the change from a held seed; it activates on its terrain."
const CHARGE_RAISED_RANK =
    "For Meteor Beam and Electro Shot, give the rank before charging; the special attack raised while charging is counted."
const HAZARD_SWITCH_IN =
    "Pass the HP before switching in with --defender-current-hp; leave this out if the defender is already out. A defender holding its Mega Stone switches in already mega evolved. For one that mega evolves after switching in, pass the HP left after the hazards with --defender-current-hp and leave this out."

const STAT_POINTS_SUBJECTS = {
    pokemon: "Stat points",
    attacker: "Attacker stat points",
    defender: "Defender stat points",
} as const

const whoText = (who: Who): string =>
    typeof who === "string"
        ? who
        : "attackOrder" in who
          ? `attacker ${who.attackOrder}`
          : who.position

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
    help: {
        program:
            "Pokemon damage calculator. Pokemon, move, ability, item, nature, weather, terrain and type IDs also take their English or Japanese names, ignoring case, spaces, symbols and hiragana or katakana.",
        languageOption:
            "Language of the output: ja or en. Defaults to the PDC_LANG environment variable, or ja without it.",
        commands: {
            batch: "Calculate the damage of the attackers' moves on every defender.",
            calc: "Calculate the damage of one move.",
            confusion:
                "Calculate the damage a confused Pokemon deals to itself.",
            search: "Find the IDs by an ID, an English name or a Japanese name. Prints the ID, the name in the display language and the name in the other language, tab separated.",
            sp: "Find the stat points to survive a move or to knock out with it.",
            stats: "Print the real stats of a build.",
            type: "Print the damage multipliers a Pokemon takes by attacking type. Leaves out ability effects that depend on anything other than the attacking type, such as Multiscale or the halved contact moves of Fluffy, and the effects of items, weather, terrain and the attacker's ability.",
        },
        arguments: {
            moveId: "Move ID.",
            secondMoveId:
                "Move ID of the second attacker. With two --attacker options, prints the damage and the knock out chance when both attack the same defender once in the order written. Attacker options apply to the --attacker written just before them.",
            pokemonId: "Pokemon ID.",
            kind: (kinds) => `One of ${kinds.join(LIST_SEPARATOR)}.`,
            query: "Part of the ID or a name, ignoring loose spelling. Close IDs when nothing contains it. Every ID of the kind when left out.",
            typeId: "Attacking type ID. Leaving it out prints all 18 types.",
        },
        optionGroups: {
            build: "Build options:",
            field: "Field options:",
            move: "Move options:",
            battleState: "Battle state options:",
            residualDamage: "Residual damage options:",
        },
        statPoints: (subject, presets, remainder) =>
            `${STAT_POINTS_SUBJECTS[subject]}: six values h,a,b,c,d,s (0,32,0,0,2,32), stat letters with the others 0 (a32,s32,d2), or a preset of ${alternatives.format(presets)}. Add + and a stat letter the preset leaves out with a value to choose where its remaining ${remainder} go (AS+B2, HB+S2).`,
        damageInput: {
            attacker: "Attacker Pokemon ID.",
            attackerNature: "Attacker nature ID.",
            attackerAbility: `Attacker ability ID. ${ABILITY_LEFT_OUT}`,
            attackerItem: "Attacker item ID.",
            defender: "Defender Pokemon ID.",
            defenderNature: "Defender nature ID.",
            defenderAbility: `Defender ability ID. ${ABILITY_LEFT_OUT}`,
            defenderItem: "Defender item ID.",
            weather: "Weather ID.",
            weatherNegated:
                "Another Pokemon on the field negates weather effects.",
            terrain: "Terrain ID.",
            gravity: "Gravity is in effect on the field.",
            trickRoom:
                "Trick Room is in effect on the field. Only changes the turn order that pdc calc prints with --defender-move, not the damage.",
            attackerTailwind:
                "Tailwind is in effect on the attacker side. Doubles the attacker's Speed.",
            defenderTailwind:
                "Tailwind is in effect on the defender side. Doubles the defender's Speed.",
            battleFormat: "singles or doubles.",
            loneTarget: "The defender is the only Pokemon in range.",
            reflect: "Reflect is up on the defender side.",
            lightScreen: "Light Screen is up on the defender side.",
            auroraVeil: "Aurora Veil is up on the defender side.",
            friendGuarded: "The defender has a Friend Guard ally.",
            helpingHand: "The attacker received Helping Hand.",
            plusMinusAlly: "The attacker has a Plus or Minus ally.",
            steelySpiritAlly: "The attacker has a Steely Spirit ally.",
            unnerveAlly: "The attacker has an Unnerve ally.",
            fairyAuraOnField: "Another Pokemon on the field has Fairy Aura.",
            critical: "The move lands a critical hit.",
            criticalStage: "Extra critical hit stage.",
            attackerStatus: `Attacker status ID (${STATUS_IDS}).`,
            defenderStatus: `Defender status ID (${STATUS_IDS}).`,
            attackerRanks: `Attacker stat ranks. ${HELD_SEED} ${CHARGE_RAISED_RANK}`,
            defenderRanks: `Defender stat ranks. ${HELD_SEED}`,
            attackerCurrentHp: "Attacker current HP.",
            defenderCurrentHp: "Defender current HP.",
            attackerGender: `Attacker gender (${GENDER_IDS}).`,
            defenderGender: `Defender gender (${GENDER_IDS}).`,
            attackerConsumedItem: "The attacker lost the item it was holding.",
            defenderConsumedItem: "The defender lost the item it was holding.",
            attackerIngrained: "The attacker is rooted with Ingrain.",
            defenderIngrained: "The defender is rooted with Ingrain.",
            attackerMagnetRisen: "The attacker is levitating with Magnet Rise.",
            defenderMagnetRisen: "The defender is levitating with Magnet Rise.",
            attackerSlowStartEnded:
                "The attacker's Slow Start has worn off, so its Attack and Speed are no longer halved.",
            defenderSlowStartEnded:
                "The defender's Slow Start has worn off, so its Speed is no longer halved.",
            defenderSwitchedIn: "The defender switched in this turn.",
            defenderMinimized: "The defender has used Minimize.",
            defenderProtected: "The defender is protecting itself.",
            defenderDefenseless: "The defender just used Glaive Rush.",
            defenderSubstitute:
                "The defender is behind a substitute. Pass the HP left after making it with --defender-current-hp; without it, the defender counts as being at full HP.",
            defenderSubstituteHp:
                "Remaining HP of the defender's substitute. Defaults to one the defender just made. For one passed by Shed Tail or Baton Pass, give the HP it had.",
            defenderEndured: "The defender used Endure this turn.",
            residualDamage:
                "Count residual damage and healing in the knock out: hazards, weather, terrain, status, binding, items and abilities. Any residual option below turns this on.",
            stealthRock: `The defender switches in onto Stealth Rock and takes it before the first use. ${HAZARD_SWITCH_IN}`,
            spikes: `Layers of Spikes the defender switches in onto (0 to 3), taken before the first use. ${HAZARD_SWITCH_IN}`,
            defenderToxicTurns:
                "Turn of the defender's bad poison at the end of the first use (1 to 15). Defaults to 1.",
            defenderBound: "The attacker has bound the defender.",
            defenderBoundTurns:
                "Turns left for the binding damage (1 to 5). Defaults to 4, a bind that starts at the first use. Pass the turns left for an ongoing bind.",
            defenderAttacks:
                "The defender hits the attacker with a move every turn. It moves first with --attacker-moving-after-defender. Not counted on any turn with --defender-protected, nor on the first turn with --defender-endured or --defender-switched-in.",
            defenderContacts:
                "The defender's move makes contact. Pass with --defender-attacks.",
            attackerMovingAfterDefender:
                "The attacker moves after the defender.",
            attackerMovingLast:
                "The attacker moves last among the Pokemon on the field this turn.",
            attackerDamagedThisTurn: "The attacker took move damage this turn.",
            defenderDamagedThisTurn:
                "The defender already took damage this turn.",
            defenderDisguiseBroken:
                "The defender's Disguise is already broken.",
            attackerRanksLoweredThisTurn:
                "The attacker had its stats lowered this turn.",
            attackerMoveFailedLastTurn: "The attacker's move failed last turn.",
            moveAlreadyUsedThisTurn:
                "Another Pokemon already used this move this turn.",
            attackerCharged:
                "The attacker is Charged (Electromorphosis or the move Charge).",
            attackerFireBoosted:
                "The attacker is fire boosted by Flash Fire. It stays after Mega Evolution.",
            attackerLiberoOrProteanUsed:
                "The attacker already used Libero or Protean since it switched in. Types stay as built.",
            powerDoubled:
                "Double the power of a move that may double it by chance (Fickle Beam). Without it, the power is not doubled. Can't be used with other moves.",
            hits: "Hit count of a multi hit move. Triple Axel takes 1 to 3 and defaults to 3. Dragon Darts in doubles takes 1 or 2 and defaults to 1. With --lone-target Dragon Darts is always 2.",
            consecutiveUses:
                "Which use in a row of the same move to calculate. KO counts start from this use. Defaults to 1.",
            timesHit: "Times the attacker was hit this battle.",
            faintedAllies: "Fainted Pokemon on the attacker's side.",
            damageTakenThisTurn: "Damage the attacker took this turn.",
            party: "Party Pokemon IDs that join Beat Up.",
            stockpileCount: "Times the attacker used Stockpile.",
        },
        calc: {
            turns: "Also print the chance to knock out within n uses of the move (1 to 100).",
            criticalByChance:
                "Also print the knock out with each hit landing a critical hit at its rate (1/24 at stage 0) from the move, abilities, items and --critical-stage. Can't be used with --critical.",
            defenderMove:
                "The defender's move this turn. Also print both priorities, both Speed stats and the chance that the attacker moves before the defender. Changes neither the damage nor the knock out: sets none of --attacker-moving-after-defender, --defender-attacks and --defender-contacts, and is not checked against --defender-switched-in, --defender-protected or --defender-endured. Gale Wings reads --attacker-current-hp and --defender-current-hp, so with --stealth-rock or --spikes it reads the HP before switching in.",
        },
        sp: {
            goal: "survive finds the defender's HP and defense stat points to survive the uses. knock-out finds the attacker's stat points to knock out within the uses. survive starts the defender at full HP, so it doesn't take --defender-current-hp.",
            turns: "Uses of the move to survive or to knock out within (1 to 100).",
        },
        batch: {
            attackers:
                'JSON file of the attackers, or - for the standard input: an array of builds with pokemonId and optionally natureId, sp, abilityId and itemId (the same values as pdc calc, with sp also in its short forms such as AS or a32,s32, as an array of six numbers or an object of h, a, b, c, d and s with 0 for the ones left out) and moves (an array of move IDs). Leaving out moves calculates every damaging move the attacker learns, strongest first for each defender. Leaving out abilityId uses the Pokemon\'s first ability, and "none" calculates without an ability.',
            defenders:
                "JSON file of the defenders in the same form. Their moves are checked but not used, so the same file can be passed to both. - reads the standard input, and - for both reads it once for both.",
        },
        pokemon: {
            nature: "Nature ID.",
            ability: `Ability ID. ${ABILITY_LEFT_OUT}`,
            item: "Item ID. Only a Mega Stone changes the damage.",
            ranks: "Stat ranks.",
            currentHp: "Current HP.",
        },
        type: {
            ability:
                "Ability ID. Leaving it out or giving none prints the type matchup alone.",
        },
        jsonWithWarnings:
            "Print the result, the warnings and the errors as JSON.",
        json: "Print the result and the errors as JSON.",
        titles: {
            "Usage:": "Usage:",
            "Arguments:": "Arguments:",
            "Options:": "Options:",
            "Global Options:": "Global Options:",
            "Commands:": "Commands:",
        },
        helpOption: "display help for command",
        versionOption: "output the version number",
        helpCommand: "display help for command",
        withDefaultValue: (description, value) =>
            `${description} (default: ${value})`,
    },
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
        damagePremises: {
            "first-use-repeats":
                "Assumption: this move's damage can change with each use, but later uses are counted with the damage of the first use",
            "first-use-state-repeats":
                "Assumption: this attack's modifiers change after it hits, so later uses deal different damage, but they are counted with the damage of the first use",
            "later-uses-succeed":
                "Assumption: this move fails if used again in a row, but later uses are counted as succeeding with the damage of the first use",
        },
        attackDamage: (order, pokemon, move, damage) =>
            `${order}. ${pokemon}'s ${move}: ${damage}`,
        totalDamage: (damage) => `Total: ${damage}`,
        combinedKnockOut: (probability) =>
            `Chance to knock out with both attacks: ${probability}`,
        combinedAttackPremises: {
            "added-effects-excluded":
                "Assumption: chance-based added effects and status move effects of the first move are not counted in the second attack, nor are some guaranteed added effects such as the Speed drop of Icy Wind",
            "defender-reactions-excluded":
                "Assumption: stat changes and switching caused by the defender's ability or item after the first attack are not counted in the second attack",
            "berry-before-item-removal":
                "Assumption: the defender is counted as eating its healing berry before the first attacker's Knock Off removes it",
            "protection-remains":
                "Assumption: the first move lifting the defender's protection is not counted in the second attack",
        },
        criticalHit: (value, cause) =>
            `Critical hit chance: ${value} (${cause})`,
        criticalHitAlways: "always",
        criticalHitNever: "never",
        criticalStage: (stage) => `stage ${stage}`,
        fixedDamage: "fixed damage",
        moveCategory: (category) => `Category: ${category}`,
        moveCategories: { physical: "physical", special: "special" },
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
        typeMultiplier: (type, multiplier) => `${type}: ${multiplier}x`,
        version: (cliVersion, gameVersion, regulation) =>
            `${cliVersion} (data: game ${gameVersion}, regulation ${regulation})`,
    },
    infos: {
        prefix: "Info: ",
        assumedDoubles:
            "--battle-format is not given; calculated as a double battle.",
        defaultAbility: (who, pokemon, ability, abilities) =>
            `${whoText(who)} (${pokemon}) has no ability given; calculated with ${ability}, the first of ${abilities.join(LIST_SEPARATOR)}.`,
        attackForm: (who, pokemon, ability, attackForm) =>
            `${whoText(who)} (${pokemon}) was calculated as attacking in the form of ${attackForm} because of ${ability}.`,
        defaultHits: (who, pokemon, move, hits) =>
            `${whoText(who)} (${pokemon}) has no hit count given for ${move}; calculated assuming all ${hits} hits land.`,
        powerDoubled: (who, pokemon, move) =>
            `${whoText(who)} (${pokemon}) was calculated assuming the power of ${move} is doubled on every use.`,
        powerDoubledOnce: (who, pokemon, move) =>
            `${whoText(who)} (${pokemon}) was calculated assuming the power of ${move} is doubled.`,
        powerNotDoubled: (who, pokemon, move) =>
            `${whoText(who)} (${pokemon}) may use ${move} with doubled power; calculated assuming the power is not doubled.`,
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
            type: "type",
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
        attackPosition: (order) => `attacker ${order}`,
        tooManyAttackers: (attackers, maximum) =>
            `--attacker can be given up to ${maximum} times but got ${attackers}`,
        attackerCountMismatch: (attackers, moves) =>
            `the numbers of --attacker and moves differ (--attacker: ${attackers}, moves: ${moves})`,
        optionBeforeAttacker: (flag) =>
            `${flag} is before the first --attacker: with two --attacker options, write it after the --attacker it applies to`,
        singleAttackerOption: (flag) =>
            `${flag} can't be used with two attackers`,
        combinedAttackInSingles:
            "two attackers can only be calculated in doubles: leave out --battle-format or give doubles",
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
            presetNotAlone: (preset) =>
                `write the preset ${preset} alone, or add where its rest goes as ${preset}+<stat letter><value>`,
            noStatLetter: (word, letters) =>
                `${word} (write a stat letter ${alternatives.format(letters)} with its value, such as a32)`,
            remainderForm: (preset, written) =>
                `${preset}+${written} (write one stat letter with its value after ${preset}+)`,
            maxedStat: (preset, stat, points) =>
                `${preset} already puts ${points} in ${stat}`,
            remainderExceeded: (preset, stat, points, remainder) =>
                `${stat}${points} is more than the ${remainder} that ${preset} leaves`,
        },
    },
}

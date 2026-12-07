#!/usr/bin/env node

import { Command } from "commander"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import { DEFAULT_LANGUAGE } from "@/cli/language"
import { createSearchCommand } from "@/cli/search"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"
import { versionText } from "@/cli/version"

const language = DEFAULT_LANGUAGE
const program = new Command()

program
    .name("pdc")
    .description(
        "Pokemon damage calculator. Pokemon, move, ability, item, nature, weather and terrain IDs also take their English or Japanese names, ignoring case, spaces, symbols and hiragana or katakana.",
    )
    .version(versionText(language))
program.addCommand(createBatchCommand(language))
program.addCommand(createCalcCommand(language))
program.addCommand(createConfusionCommand(language))
program.addCommand(createSearchCommand(language))
program.addCommand(createSpCommand(language))
program.addCommand(createStatsCommand(language))

await program.parseAsync()

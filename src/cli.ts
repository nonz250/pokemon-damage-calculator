#!/usr/bin/env node

import { Command } from "commander"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import { createSearchCommand } from "@/cli/search"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"
import { versionText } from "@/cli/version"

const program = new Command()

program
    .name("pdc")
    .description(
        "Pokemon damage calculator. Pokemon, move, ability, item, nature, weather and terrain IDs also take their English or Japanese names, ignoring case, spaces, symbols and hiragana or katakana.",
    )
    .version(versionText())
program.addCommand(createBatchCommand())
program.addCommand(createCalcCommand())
program.addCommand(createConfusionCommand())
program.addCommand(createSearchCommand())
program.addCommand(createSpCommand())
program.addCommand(createStatsCommand())

await program.parseAsync()

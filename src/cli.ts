#!/usr/bin/env node

import { Command } from "commander"
import { createBatchCommand } from "@/cli/batch"
import { createCalcCommand } from "@/cli/calc"
import { createConfusionCommand } from "@/cli/confusion"
import { createSpCommand } from "@/cli/sp"
import { createStatsCommand } from "@/cli/stats"

const program = new Command()

program
    .name("pdc")
    .description(
        "Pokemon damage calculator. Every ID also takes its English name, ignoring case, spaces and symbols.",
    )
    .version("0.0.1")
program.addCommand(createBatchCommand())
program.addCommand(createCalcCommand())
program.addCommand(createConfusionCommand())
program.addCommand(createSpCommand())
program.addCommand(createStatsCommand())

program.parse()

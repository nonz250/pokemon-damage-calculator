#!/usr/bin/env node

import { Command } from "commander"
import { createCalcCommand } from "@/cli/calc"
import { createStatsCommand } from "@/cli/stats"

const program = new Command()

program.name("pdc").description("Pokemon damage calculator.").version("0.0.1")
program.addCommand(createCalcCommand())
program.addCommand(createStatsCommand())

program.parse()

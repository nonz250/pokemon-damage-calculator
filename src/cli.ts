#!/usr/bin/env node

import { Command } from "commander"
import { createStatsCommand } from "@/cli/stats"

const program = new Command()

program.name("pdc").description("Pokemon damage calculator.").version("0.0.1")
program.addCommand(createStatsCommand())

program.parse()

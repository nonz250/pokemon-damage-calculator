#!/usr/bin/env node

import {Command} from "commander";

const program = new Command()

program
    .name("pdc")
    .description("Pokemon damage calculator.")
    .version("0.0.1")

program.parse()

if (process.argv.length <= 2) {
    program.help();
}
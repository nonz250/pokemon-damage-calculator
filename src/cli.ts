#!/usr/bin/env node

import { runProgram } from "@/cli/program"

/** process.argv の先頭の node とスクリプトのパスを飛ばした、利用者の引数の始まり */
const USER_ARGS_START = 2

await runProgram(process.argv.slice(USER_ARGS_START), process.env)

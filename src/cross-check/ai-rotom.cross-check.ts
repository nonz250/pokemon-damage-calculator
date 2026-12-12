import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { DATA_VERSION } from "@/domain/data-version"
import { startMcpServer } from "./mcp-client"
import { countOutcomes, renderReport } from "./report"
import { runCrossCheck } from "./run"

const SEED = 20261213
const COMBINATION_COUNT = 5000
const REPORT_DIRECTORY = "cross-check-report"
const REPORT_FILE = "report.md"

interface AiRotomPackage {
    readonly version: string
    readonly bin: Readonly<Record<string, string>>
}

const AI_ROTOM_PACKAGE = "@nonz250/ai-rotom"
const AI_ROTOM_BIN = "ai-rotom"

const resolveAiRotom = () => {
    const packageJsonPath = createRequire(import.meta.url).resolve(
        `${AI_ROTOM_PACKAGE}/package.json`,
    )
    const packageJson: AiRotomPackage = JSON.parse(
        readFileSync(packageJsonPath, "utf8"),
    )
    const bin = packageJson.bin[AI_ROTOM_BIN]
    if (bin === undefined) throw new Error(`Missing bin: ${AI_ROTOM_BIN}`)
    return {
        version: packageJson.version,
        entry: path.join(path.dirname(packageJsonPath), bin),
    }
}

describe("ai-rotom との検算", () => {
    it("共通の範囲の組み合わせで、乱数 16 個・確定数・実数値が ai-rotom と一致すること。確定数だけが違い、たべのこし・バインド技・たねまきで ai-rotom の確定数がターン終わりの効果を含む組み合わせは比べない", async () => {
        const aiRotom = resolveAiRotom()
        const client = await startMcpServer(process.execPath, [aiRotom.entry])
        const result = await runCrossCheck(client, {
            seed: SEED,
            count: COMBINATION_COUNT,
        }).finally(() => client.close())

        mkdirSync(REPORT_DIRECTORY, { recursive: true })
        const reportPath = path.join(REPORT_DIRECTORY, REPORT_FILE)
        writeFileSync(
            reportPath,
            renderReport(result, {
                seed: SEED,
                aiRotomVersion: aiRotom.version,
                dataVersion: `${DATA_VERSION.gameVersion} ${DATA_VERSION.regulation}`,
            }),
        )

        const { match, residual } = countOutcomes(result.records)
        expect(
            match + residual,
            `一致しない組み合わせがある。一覧は ${reportPath}`,
        ).toBe(result.records.length)
    })
})

import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { versionText } from "@/cli/version"
import { DATA_VERSION } from "@/index"

describe("versionText", () => {
    it("CLIの版とデータのゲームバージョンとレギュレーションを日本語の1行にすること", () => {
        expect(versionText("ja")).toBe(
            `0.0.1 (データ: ゲーム ${DATA_VERSION.gameVersion}、レギュレーション ${DATA_VERSION.regulation})`,
        )
    })

    it("CLIの版はpackage.jsonのversionと同じであること", () => {
        // 公開の workflow はリリースのタグを package.json の version とだけ照らすので、CLI の版のずれはここで止める
        const packageJson: unknown = JSON.parse(
            readFileSync(
                new URL("../../package.json", import.meta.url),
                "utf8",
            ),
        )
        const { version } = packageJson as { version: string }

        expect(versionText("en").startsWith(`${version} (`)).toBe(true)
    })

    it("英語ではdataとgameとregulationの語で1行にすること", () => {
        expect(versionText("en")).toBe(
            `0.0.1 (data: game ${DATA_VERSION.gameVersion}, regulation ${DATA_VERSION.regulation})`,
        )
    })
})

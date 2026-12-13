import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { versionText } from "@/cli/version"
import { DATA_VERSION } from "@/index"

// 公開の workflow はリリースのタグを package.json の version とだけ照らすので、CLI の版は package.json に合わせる
const packageVersion = (): string => {
    const packageJson: unknown = JSON.parse(
        readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
    )
    return (packageJson as { version: string }).version
}

describe("versionText", () => {
    it("package.jsonの版とデータのゲームバージョンとレギュレーションを日本語の1行にすること", () => {
        expect(versionText("ja")).toBe(
            `${packageVersion()} (データ: ゲーム ${DATA_VERSION.gameVersion}、レギュレーション ${DATA_VERSION.regulation})`,
        )
    })

    it("英語ではpackage.jsonの版とdataとgameとregulationの語で1行にすること", () => {
        expect(versionText("en")).toBe(
            `${packageVersion()} (data: game ${DATA_VERSION.gameVersion}, regulation ${DATA_VERSION.regulation})`,
        )
    })
})

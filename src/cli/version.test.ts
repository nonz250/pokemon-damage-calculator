import { describe, expect, it } from "vitest"
import { versionText } from "@/cli/version"
import { DATA_VERSION } from "@/index"

describe("versionText", () => {
    it("CLIの版とデータのゲームバージョンとレギュレーションを日本語の1行にすること", () => {
        expect(versionText("ja")).toBe(
            `0.0.1 (データ: ゲーム ${DATA_VERSION.gameVersion}、レギュレーション ${DATA_VERSION.regulation})`,
        )
    })

    it("英語ではdataとgameとregulationの語で1行にすること", () => {
        expect(versionText("en")).toBe(
            `0.0.1 (data: game ${DATA_VERSION.gameVersion}, regulation ${DATA_VERSION.regulation})`,
        )
    })
})

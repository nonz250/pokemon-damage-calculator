import { describe, expect, it } from "vitest"
import { versionText } from "@/cli/version"
import { DATA_VERSION } from "@/index"

describe("versionText", () => {
    it("CLIの版とデータのゲームバージョンとレギュレーションを1行にすること", () => {
        expect(versionText("ja")).toBe(
            `0.0.1 (data: game ${DATA_VERSION.gameVersion}, regulation ${DATA_VERSION.regulation})`,
        )
    })
})

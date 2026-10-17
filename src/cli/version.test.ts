import { describe, expect, it } from "vitest"
import { versionText } from "@/cli/version"

describe("versionText", () => {
    it("CLIの版とデータのゲームバージョンとレギュレーションを1行にすること", () => {
        expect(versionText()).toBe("0.0.1 (data: game 1.2.0, regulation M-C)")
    })
})

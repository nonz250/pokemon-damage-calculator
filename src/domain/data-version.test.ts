import { describe, expect, it } from "vitest"
import { DATA_VERSION } from "@/domain/data-version"

const GAME_VERSION_PATTERN = /^\d+\.\d+\.\d+$/

describe("DATA_VERSION", () => {
    it("記録している版がゲームバージョン 1.3.0 とレギュレーション M-D の 2 項目だけであること", () => {
        expect(DATA_VERSION).toStrictEqual({
            gameVersion: "1.3.0",
            regulation: "M-D",
        })
    })

    it("ゲームバージョンが Ver. を含まない数字だけの形であること", () => {
        expect(DATA_VERSION.gameVersion).toMatch(GAME_VERSION_PATTERN)
    })

    it("版データは読み込み時に凍結され、書き換えられないこと", () => {
        const mutable = DATA_VERSION as { gameVersion: string }
        expect(() => {
            mutable.gameVersion = "0.0.0"
        }).toThrow(TypeError)
    })
})

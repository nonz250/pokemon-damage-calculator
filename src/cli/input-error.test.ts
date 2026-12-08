import { describe, expect, it } from "vitest"
import { InputError, withPosition } from "@/cli/input-error"
import { errorResult, exitCodeOf } from "@/cli/result"

const thrownBy = (run: () => unknown): unknown => {
    try {
        run()
    } catch (error) {
        return error
    }
    throw new Error("Expected to throw")
}

const combination = {
    attacker: "attackers[0]",
    moveId: "Lumina-Crash",
    defender: "defenders[1]",
} as const

describe("InputError", () => {
    it("messageをIDのままの英語の文にすること", () => {
        expect(
            new InputError({
                kind: "unknownId",
                catalogKind: "pokemon",
                raw: "Garchomb",
                suggestions: ["Garchomp"],
            }).message,
        ).toBe("Unknown pokemon: Garchomb (did you mean Garchomp?)")
    })

    it("入力の誤りとして終了コード2になること", () => {
        expect(
            exitCodeOf(
                new InputError({
                    kind: "invalid",
                    field: "turns",
                    reason: { kind: "value", value: "0" },
                }),
            ),
        ).toBe(2)
    })
})

describe("withPosition", () => {
    it.each([
        ["Error", Error, 2],
        ["TypeError", TypeError, 3],
    ] as const)("位置を付けても%sの型と終了コードを変えないこと", (_, ErrorType, exitCode) => {
        const thrown = thrownBy(() =>
            withPosition(combination, () => {
                throw new ErrorType("boom")
            }),
        )
        expect((thrown as Error).constructor).toBe(ErrorType)
        expect(exitCodeOf(thrown)).toBe(exitCode)
    })

    it("終了コード3の例外にも位置を付けること", () => {
        const thrown = thrownBy(() =>
            withPosition(combination, () => {
                throw new TypeError("boom")
            }),
        )
        expect(errorResult(thrown, false, "ja").stderr).toBe(
            "attackers[0] ルミナコリジョン → defenders[1]: boom",
        )
    })

    it("入れ子にした位置を外側から順に付けること", () => {
        const thrown = thrownBy(() =>
            withPosition("attackers[0]", () =>
                withPosition("moves[1]", () => {
                    throw new Error("boom")
                }),
            ),
        )
        expect(errorResult(thrown, false, "ja").stderr).toBe(
            "attackers[0]: moves[1]: boom",
        )
    })

    it("位置を付けてもmessageを書き換えないこと", () => {
        const thrown = thrownBy(() =>
            withPosition("attackers[0]", () => {
                throw new Error("boom")
            }),
        )
        expect((thrown as Error).message).toBe("boom")
    })

    it("Errorでない値を投げた処理には位置を付けずそのまま投げ直すこと", () => {
        const thrown = thrownBy(() =>
            withPosition(combination, () => {
                throw "boom"
            }),
        )
        expect(thrown).toBe("boom")
    })
})

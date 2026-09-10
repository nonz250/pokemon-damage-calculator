import { describe, expect, it } from "vitest"
import { getScreenModifier } from "@/domain/screen"

describe("getScreenModifier", () => {
    it("壁が無ければ物理技も特殊技も等倍になること", () => {
        expect(getScreenModifier({}, "physical")).toBe(1.0)
        expect(getScreenModifier({}, "special")).toBe(1.0)
    })

    it("リフレクターは物理技だけを軽減すること", () => {
        expect(getScreenModifier({ isReflect: true }, "physical")).toBe(
            2048 / 4096,
        )
        expect(getScreenModifier({ isReflect: true }, "special")).toBe(1.0)
    })

    it("ひかりのかべは特殊技だけを軽減すること", () => {
        expect(getScreenModifier({ isLightScreen: true }, "special")).toBe(
            2048 / 4096,
        )
        expect(getScreenModifier({ isLightScreen: true }, "physical")).toBe(1.0)
    })

    it("オーロラベールは物理技も特殊技も軽減すること", () => {
        expect(getScreenModifier({ isAuroraVeil: true }, "physical")).toBe(
            2048 / 4096,
        )
        expect(getScreenModifier({ isAuroraVeil: true }, "special")).toBe(
            2048 / 4096,
        )
    })

    it("対戦形式の省略時はシングルの軽減率になること", () => {
        expect(getScreenModifier({ isReflect: true }, "physical")).toBe(
            getScreenModifier({ isReflect: true }, "physical", "singles"),
        )
    })

    it("シングルの軽減率が2048/4096であること", () => {
        expect(
            getScreenModifier({ isReflect: true }, "physical", "singles"),
        ).toBe(2048 / 4096)
    })

    it("ダブルの軽減率が2732/4096であること", () => {
        expect(
            getScreenModifier({ isReflect: true }, "physical", "doubles"),
        ).toBe(2732 / 4096)
    })

    it("リフレクターとオーロラベールが同時でも物理技の軽減はリフレクター単体と同じであること", () => {
        expect(
            getScreenModifier(
                { isReflect: true, isAuroraVeil: true },
                "physical",
            ),
        ).toBe(getScreenModifier({ isReflect: true }, "physical"))
    })

    it("リフレクターとひかりのかべが同時でも物理技の軽減は重複しないこと", () => {
        expect(
            getScreenModifier(
                { isReflect: true, isLightScreen: true },
                "physical",
            ),
        ).toBe(2048 / 4096)
    })

    it("オーロラベールとひかりのかべが同時でも特殊技の軽減は重複しないこと", () => {
        expect(
            getScreenModifier(
                { isAuroraVeil: true, isLightScreen: true },
                "special",
            ),
        ).toBe(2048 / 4096)
    })
})

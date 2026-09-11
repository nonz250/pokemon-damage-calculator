import { describe, expect, it, vi } from "vitest"
import { isPokemonUsable } from "@/domain/regulation"

// 循環と欠落は実データに入れられないので、このファイルだけ定義を差し替える
vi.mock("@/data/regulations.json", () => ({
    default: {
        "Cycle-A": {
            previousId: "Cycle-B",
            added: { pokemons: ["Metagross"], items: [] },
        },
        "Cycle-B": {
            previousId: "Cycle-A",
            added: { pokemons: [], items: [] },
        },
        Broken: {
            previousId: "Missing",
            added: { pokemons: [], items: [] },
        },
    },
}))

describe("isPokemonUsable: 壊れたレギュレーションの鎖", () => {
    it("循環している鎖は例外になること", () => {
        expect(() => isPokemonUsable("Cycle-A", "Metagross")).toThrow(
            "Invalid regulation chain: Cycle-A",
        )
    })

    it("前のレギュレーションが引けない鎖は例外になること", () => {
        expect(() => isPokemonUsable("Broken", "Metagross")).toThrow(
            "Invalid previousId: Missing",
        )
    })
})

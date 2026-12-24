import { describe, expect, it } from "vitest"
import learnsetsJson from "@/data/learnsets.json"
import megasJson from "@/data/megas.json"
import movesJson from "@/data/moves.json"
import pokemonsJson from "@/data/pokemons.json"
import { getLearnset } from "@/domain/learnset"
import type { Moves } from "@/domain/move"
import { uncheckedId } from "@/domain/test-helper"

const learnsets: Record<string, string[]> = learnsetsJson

// ネイティオは M-D の使用可能リストに無く、習得技のデータが存在しない
const POKEMON_IDS_WITHOUT_LEARNSET = ["Xatu"]
// 12 月 2 日の調整後の 21919 件に、M-D で増えた通常種 26 姿の 1466 件とメガ 4 種の 251 件と、
// 3 びきかぞくと同じ一覧を持つイッカネズミの 4 ひきかぞくの 50 件と、
// 別の情報源で確かめたゴーゴートのミルクのみの 1 件と、
// 情報源の間で食い違い、実機では未確認のミカルゲのじこあんじの 1 件を足したもの。
// 21919 件は M-C の 21872 件に、調整で覚えるようになった公式の 34 件と、そのメガ 10 件・ポワルンの天気のすがた 3 件を足したもの
const TOTAL_LEARNED_MOVE_COUNT = 23688
// はたく は情報源にも「どの種も覚えない」と載っている。取り込みの取りこぼしではない。
// わるあがき は使える技がなくなったときに出す技で、習得技には載らない
const UNLEARNED_MOVE_IDS = ["Pound", "Struggle"]
const PIDGEOT_LEARNSET = [
    "Aerial-Ace",
    "Agility",
    "Air-Slash",
    "Attract",
    "Brave-Bird",
    "Dual-Wingbeat",
    "Endure",
    "Facade",
    "Feather-Dance",
    "Fly",
    "Giga-Impact",
    "Heat-Wave",
    "Hurricane",
    "Hyper-Beam",
    "Protect",
    "Quick-Attack",
    "Rain-Dance",
    "Rest",
    "Roost",
    "Round",
    "Sky-Attack",
    "Sleep-Talk",
    "Snore",
    "Steel-Wing",
    "Substitute",
    "Sunny-Day",
    "Tailwind",
    "Thief",
    "U-turn",
    "Uproar",
    "Whirlwind",
]
const PIDGEOT_UNLEARNABLE_MOVE_IDS = [
    "Earthquake",
    "Psychic",
    "Surf",
    "Thunderbolt",
]

// 12 月 2 日のバトルバランス調整で使えるようになった技と、その対象。
// 一覧は公式のお知らせによる
const DECEMBER_2_ADDED_LEARNERS: Readonly<Record<string, readonly string[]>> = {
    "Psych-Up": [
        "Alakazam",
        "Starmie",
        "Mr-Mime",
        "Mawile",
        "Altaria",
        "Castform",
        "Absol",
        "Roserade",
        "Weavile",
        "Rotom",
        "Heat-Rotom",
        "Wash-Rotom",
        "Frost-Rotom",
        "Fan-Rotom",
        "Mow-Rotom",
        "Liepard",
        "Musharna",
        "Audino",
        "Cofagrigus",
        "Slurpuff",
        "Drampa",
        "Annihilape",
    ],
    "Slack-Off": ["Emboar"],
    Roost: ["Beedrill", "Hydreigon"],
    Tailwind: ["Emolga"],
    "Wonder-Room": ["Umbreon"],
    "Play-Rough": [
        "Vaporeon",
        "Jolteon",
        "Flareon",
        "Espeon",
        "Umbreon",
        "Leafeon",
        "Glaceon",
    ],
}
const CASTFORM_WEATHER_FORM_IDS = [
    "Sunny-Castform",
    "Rainy-Castform",
    "Snowy-Castform",
]

// M-D で増えた技と、それを覚えるポケモン。別の情報源の技ごとの一覧による
const REGULATION_MD_MOVE_LEARNERS: Readonly<Record<string, readonly string[]>> =
    {
        "Magma-Storm": ["Heatran"],
        "Mist-Ball": ["Latias"],
        "Luster-Purge": ["Latios"],
        "Crush-Grip": ["Regigigas"],
        "Thunder-Cage": ["Regieleki"],
        "Dragon-Energy": ["Regidrago"],
        "Order-Up": ["Dondozo"],
        Conversion: ["Porygon-Z"],
        "Conversion-2": ["Porygon-Z"],
        Doodle: ["Grafaiai"],
    }
const TATSUGIRI_FORM_IDS = [
    "Tatsugiri-Curly-Form",
    "Tatsugiri-Droopy-Form",
    "Tatsugiri-Stretchy-Form",
]

describe("getLearnset", () => {
    it("メタモンの習得技が取得できること", () => {
        expect(getLearnset("Ditto")).toStrictEqual(["Transform"])
    })

    it("使用可能リスト外の種は undefined を返すこと", () => {
        expect(getLearnset("Xatu")).toBe(undefined)
    })

    it("存在しない種は undefined を返すこと", () => {
        expect(getLearnset(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のキーは undefined を返すこと", () => {
        expect(getLearnset(uncheckedId("constructor"))).toBe(undefined)
    })

    it("習得技は読み込み時に凍結され、書き換えられないこと", () => {
        const mutableLearnset = getLearnset("Ditto") as unknown as string[]
        expect(() => mutableLearnset.push("Tackle")).toThrow(TypeError)
        expect(getLearnset("Ditto")).toStrictEqual(["Transform"])
    })
})

describe("learnsets.json のデータ整合性", () => {
    const pokemons: Record<string, unknown> = pokemonsJson
    const moves = movesJson as unknown as Moves
    const megas: Record<
        string,
        { pokemonId: string; megaPokemonId: string }[]
    > = megasJson
    const learnedMoveIds = new Set(Object.values(learnsets).flat())

    it("習得技を持つ種が、習得技を持たない種を除いた pokemons.json の全件と並び順まで一致すること", () => {
        const expected = Object.keys(pokemons).filter(
            (id) => !POKEMON_IDS_WITHOUT_LEARNSET.includes(id),
        )
        expect(Object.keys(learnsets)).toStrictEqual(expected)
    })

    it("習得技の総数が配置したファイルの件数と一致すること", () => {
        const total = Object.values(learnsets).reduce(
            (sum, list) => sum + list.length,
            0,
        )
        expect(total).toBe(TOTAL_LEARNED_MOVE_COUNT)
    })

    it("すべての技 ID が moves.json に存在すること", () => {
        const invalid = [...learnedMoveIds].filter(
            (id) => !Object.hasOwn(moves, id),
        )
        expect(invalid).toStrictEqual([])
    })

    it("どの種も覚えない技が既知の一覧と一致すること", () => {
        const unlearned = Object.keys(moves)
            .filter((id) => !learnedMoveIds.has(id))
            .sort()
        expect(unlearned).toStrictEqual(UNLEARNED_MOVE_IDS)
    })

    it("1 種の中で同じ技が重複しないこと", () => {
        const invalid = Object.entries(learnsets)
            .filter(([, list]) => new Set(list).size !== list.length)
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("技 ID が昇順に並んでいること", () => {
        const invalid = Object.entries(learnsets)
            .filter(([, list]) => list.join() !== [...list].sort().join())
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("習得技が 0 件の種が無いこと", () => {
        const invalid = Object.entries(learnsets)
            .filter(([, list]) => list.length === 0)
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    // カエンジシは雌雄の 2 件が同じメガを指すので、この比較は雌雄の習得技が一致することも兼ねる
    it("メガの習得技が変身前と一致すること", () => {
        const invalid = Object.values(megas)
            .flat()
            .filter(({ pokemonId, megaPokemonId }) => {
                const before = learnsets[pokemonId]
                const after = learnsets[megaPokemonId]
                return (
                    before === undefined ||
                    after === undefined ||
                    JSON.stringify(before) !== JSON.stringify(after)
                )
            })
            .map(({ megaPokemonId }) => megaPokemonId)
        expect(invalid).toStrictEqual([])
    })

    it("使用者でタイプが変わる技を、その使用者が習得していること", () => {
        const invalid = Object.entries(moves).flatMap(([moveId, move]) =>
            Object.keys(move.typeByPokemon ?? {})
                .filter(
                    (pokemonId) =>
                        !POKEMON_IDS_WITHOUT_LEARNSET.includes(pokemonId) &&
                        !(learnsets[pokemonId] ?? []).includes(moveId),
                )
                .map((pokemonId) => `${moveId}:${pokemonId}`),
        )
        expect(invalid).toStrictEqual([])
    })

    it("はらぺこもようのモルペコの習得技がまんぷくもようと一致すること", () => {
        expect(learnsets["Morpeko-Hangry-Mode"]).toStrictEqual(
            learnsets.Morpeko,
        )
    })

    it("イッカネズミの 4 ひきかぞくの習得技が 3 びきかぞくと一致すること", () => {
        expect(learnsets["Maushold-Family-of-Four"]).toStrictEqual(
            learnsets.Maushold,
        )
    })
})

describe("12 月 2 日のバトルバランス調整", () => {
    it("使えるようになった技を、公式のお知らせに載っているポケモンが覚えること", () => {
        const invalid = Object.entries(DECEMBER_2_ADDED_LEARNERS).flatMap(
            ([moveId, pokemonIds]) =>
                pokemonIds
                    .filter(
                        (pokemonId) =>
                            !(learnsets[pokemonId] ?? []).includes(moveId),
                    )
                    .map((pokemonId) => `${moveId}:${pokemonId}`),
        )
        expect(invalid).toStrictEqual([])
    })

    it("ポワルンの天気のすがたもじこあんじを覚えること", () => {
        const invalid = CASTFORM_WEATHER_FORM_IDS.filter(
            (pokemonId) => !(learnsets[pokemonId] ?? []).includes("Psych-Up"),
        )
        expect(invalid).toStrictEqual([])
    })
})

describe("レギュレーション M-D の習得技", () => {
    it("M-D で増えた技を覚えるのが、技のページの一覧のポケモンだけであること", () => {
        const actual = Object.fromEntries(
            Object.keys(REGULATION_MD_MOVE_LEARNERS).map((moveId) => [
                moveId,
                Object.entries(learnsets)
                    .filter(
                        ([pokemonId, list]) =>
                            list.includes(moveId) &&
                            !pokemonId.startsWith("Mega-"),
                    )
                    .map(([pokemonId]) => pokemonId),
            ]),
        )
        expect(actual).toStrictEqual(REGULATION_MD_MOVE_LEARNERS)
    })

    it("シャリタツの 3 つのすがたの習得技が一致すること", () => {
        const [curly, ...others] = TATSUGIRI_FORM_IDS.map(
            (pokemonId) => learnsets[pokemonId],
        )
        expect(curly).not.toBeUndefined()
        for (const form of others) expect(form).toStrictEqual(curly)
    })

    it("きずなへんげのゲッコウガの習得技が通常のゲッコウガと一致すること", () => {
        expect(learnsets["Greninja-Battle-Bond"]).toStrictEqual(
            learnsets.Greninja,
        )
    })
})

describe("情報源からの抜き取り", () => {
    it("ピジョットの習得技が情報源と一致すること", () => {
        expect(learnsets.Pidgeot).toStrictEqual(PIDGEOT_LEARNSET)
    })

    it("ミルクのみを覚えるのがゴーゴートだけであること", () => {
        const learners = Object.entries(learnsets)
            .filter(([, list]) => list.includes("Milk-Drink"))
            .map(([pokemonId]) => pokemonId)
        expect(learners).toStrictEqual(["Gogoat"])
    })

    it("ミカルゲがじこあんじを覚えること", () => {
        expect(learnsets.Spiritomb).toContain("Psych-Up")
    })

    it("ピジョットが覚えない技を持たないこと", () => {
        const invalid = PIDGEOT_UNLEARNABLE_MOVE_IDS.filter((moveId) =>
            (learnsets.Pidgeot ?? []).includes(moveId),
        )
        expect(invalid).toStrictEqual([])
    })
})

import { describe, expect, it } from "vitest"
import megasJson from "@/data/megas.json"
import pokemonsJson from "@/data/pokemons.json"
import { type AbilityId, isAbilityId } from "@/domain/ability"
import {
    calculateRealABCDS,
    calculateRealHP,
    createBuild,
    getBaseStats,
    getPokemonAbilities,
    isPokemonId,
    type PokemonId,
    pokemon,
    type StatPoints,
    toWeightHg,
    validateStatPoints,
} from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"
import type { TypeId } from "@/domain/type"

const zeroSp: StatPoints = { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 }

describe("calculateRealHP", () => {
    it("HP 実数値が計算できること（クエスパトラ）", () => {
        expect(calculateRealHP(95, 32)).toBe(202)
    })
})

describe("calculateABCDS", () => {
    it("ABCDS 実数値が計算できること（クエスパトラ - 最速）", () => {
        expect(calculateRealABCDS(105, 32, 1.1)).toBe(172)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - 準速）", () => {
        expect(calculateRealABCDS(105, 32, 1.0)).toBe(157)
    })
    it("ABCDS 実数値が計算できること（クエスパトラ - おくびょう - S - 6）", () => {
        expect(calculateRealABCDS(105, 6, 1.1)).toBe(144)
    })
})

describe("pokemon", () => {
    it("クエスパトラの実数値が計算できること", () => {
        expect(
            pokemon({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            types: ["Psychic"],
            weightHg: 900,
            realStats: {
                h: 202,
                a: 72,
                b: 108,
                c: 121,
                d: 80,
                s: 144,
            },
            abilityId: "Speed-Boost",
        })
    })

    it("小数を含む体重も 0.1kg 単位の整数になること（ドサイドン）", () => {
        expect(
            pokemon({
                pokemonId: "Rhyperior",
                sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
                natureId: "Serious",
                abilityId: "Lightning-Rod",
            })?.weightHg,
        ).toBe(2828)
    })

    it("種族データと共有するタイプの配列は書き換えられないこと", () => {
        const build = {
            pokemonId: "Espathra",
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Serious",
            abilityId: "Speed-Boost",
        } as const
        const types = pokemon(build)?.types as TypeId[]
        expect(() => types.push("Fire")).toThrow(TypeError)
        expect(pokemon(build)?.types).toStrictEqual(["Psychic"])
    })
})

describe("pokemon: 攻撃するときに変わる姿", () => {
    const quiet = (pokemonId: PokemonId) =>
        pokemon({
            pokemonId,
            sp: { h: 32, a: 2, b: 0, c: 32, d: 0, s: 0 },
            natureId: "Quiet",
            abilityId: "Stance-Change",
        })

    it("シールドフォルムは指定した姿の実数値と、ブレードフォルムの実数値を持つこと", () => {
        const shield = quiet("Aegislash-Shield-Forme")
        expect(shield?.realStats).toStrictEqual({
            h: 167,
            a: 72,
            b: 160,
            c: 112,
            d: 160,
            s: 72,
        })
        expect(shield?.attackForm).toStrictEqual({
            pokemonId: "Blade-Aegislash",
            realStats: { h: 167, a: 162, b: 70, c: 211, d: 70, s: 72 },
        })
    })

    it.each<PokemonId>([
        "Blade-Aegislash",
        "Espathra",
    ])("%s は攻撃するときの姿を持たないこと", (pokemonId) => {
        expect(quiet(pokemonId)).not.toHaveProperty("attackForm")
    })
})

describe("getBaseStats", () => {
    it("登録されているポケモンの種族値が取得できること", () => {
        expect(getBaseStats("Hippowdon")).toStrictEqual({
            h: 108,
            a: 112,
            b: 118,
            c: 68,
            d: 72,
            s: 47,
        })
    })

    it("存在しないポケモンはundefinedを返すこと", () => {
        expect(getBaseStats(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のポケモンはundefinedを返すこと", () => {
        expect(getBaseStats(uncheckedId("constructor"))).toBe(undefined)
    })
})

describe("getPokemonAbilities", () => {
    it("特性が 1 つのポケモンはその 1 件を返すこと", () => {
        expect(getPokemonAbilities("Wash-Rotom")).toStrictEqual(["Levitate"])
    })

    it("特性が 2 つのポケモンは通常の特性・隠れ特性の順で返すこと", () => {
        expect(getPokemonAbilities("Garchomp")).toStrictEqual([
            "Sand-Veil",
            "Rough-Skin",
        ])
    })

    it("特性が 3 つのポケモンは特性 1・特性 2・隠れ特性の順で返すこと", () => {
        expect(getPokemonAbilities("Azumarill")).toStrictEqual([
            "Thick-Fat",
            "Huge-Power",
            "Sap-Sipper",
        ])
    })

    it("フォルム違いはその姿の特性を返すこと", () => {
        expect(getPokemonAbilities("Dusk-Lycanroc")).toStrictEqual([
            "Tough-Claws",
        ])
        expect(getPokemonAbilities("Meowstic")).toStrictEqual([
            "Keen-Eye",
            "Infiltrator",
            "Prankster",
        ])
        expect(getPokemonAbilities("Female-Meowstic")).toStrictEqual([
            "Keen-Eye",
            "Infiltrator",
            "Competitive",
        ])
    })

    it("対戦中に変わる姿はその姿の特性を返すこと", () => {
        expect(getPokemonAbilities("Morpeko-Hangry-Mode")).toStrictEqual([
            "Hunger-Switch",
        ])
        expect(getPokemonAbilities("Blade-Aegislash")).toStrictEqual([
            "Stance-Change",
        ])
    })

    it("メガシンカ後の姿は megas.json の特性 1 件を返すこと", () => {
        expect(getPokemonAbilities("Mega-Venusaur")).toStrictEqual([
            "Thick-Fat",
        ])
    })

    it("雌雄で同じメガシンカ後の姿も特性を 1 件だけ返すこと", () => {
        expect(getPokemonAbilities("Mega-Pyroar")).toStrictEqual(["Fire-Mane"])
    })

    it("存在しないポケモンはundefinedを返すこと", () => {
        expect(getPokemonAbilities(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のポケモンはundefinedを返すこと", () => {
        expect(getPokemonAbilities(uncheckedId("constructor"))).toBe(undefined)
    })

    it("返した一覧を書き換えられないこと", () => {
        const abilities = getPokemonAbilities("Garchomp") as AbilityId[]
        const megaAbilities = getPokemonAbilities(
            "Mega-Venusaur",
        ) as AbilityId[]
        expect(() => abilities.push("Intimidate")).toThrow(TypeError)
        expect(() => megaAbilities.push("Intimidate")).toThrow(TypeError)
        expect(getPokemonAbilities("Garchomp")).toStrictEqual([
            "Sand-Veil",
            "Rough-Skin",
        ])
    })
})

describe("toWeightHg", () => {
    it("kg の体重を 0.1kg 単位の整数にすること", () => {
        expect(toWeightHg(0.1)).toBe(1)
        expect(toWeightHg(94.3)).toBe(943)
        expect(toWeightHg(282.9)).toBe(2829)
        expect(toWeightHg(999.9)).toBe(9999)
    })
})

describe("pokemons.json の体重", () => {
    const weightHgOf = (pokemonId: PokemonId, abilityId: AbilityId) =>
        pokemon({ pokemonId, sp: zeroSp, natureId: "Serious", abilityId })
            ?.weightHg

    it("ドクロッグの体重はチャンピオンズの仕様の 44.4kg であること", () => {
        expect(weightHgOf("Toxicroak", "Dry-Skin")).toBe(444)
    })

    it("メガボーマンダの体重はチャンピオンズの仕様の 112.6kg であること", () => {
        expect(weightHgOf("Mega-Salamence", "Aerilate")).toBe(1126)
    })

    it("メガケケンカニの体重はチャンピオンズの仕様の 252.8kg であること", () => {
        expect(weightHgOf("Mega-Crabominable", "Iron-Fist")).toBe(2528)
    })

    it("メガジジーロンの体重はチャンピオンズの仕様の 240.5kg であること", () => {
        const MEGA_DRAMPA_WEIGHT_HG = 2405
        expect(weightHgOf("Mega-Drampa", "Berserk")).toBe(MEGA_DRAMPA_WEIGHT_HG)
    })

    it("ジジーロンの体重はメガシンカ後と違う 185kg であること", () => {
        const DRAMPA_WEIGHT_HG = 1850
        expect(weightHgOf("Drampa", "Berserk")).toBe(DRAMPA_WEIGHT_HG)
    })

    it("イッカネズミの 3 びきかぞくの体重はチャンピオンズの仕様の 2.3kg であること", () => {
        expect(weightHgOf("Maushold", "Technician")).toBe(23)
    })

    it("イッカネズミの 4 ひきかぞくの体重はチャンピオンズの仕様の 2.8kg であること", () => {
        expect(weightHgOf("Maushold-Family-of-Four", "Technician")).toBe(28)
    })
})

describe("イッカネズミの 2 つのすがた", () => {
    const realOf = (pokemonId: PokemonId) =>
        pokemon({
            pokemonId,
            sp: { h: 32, a: 2, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Jolly",
            abilityId: "Technician",
        })

    it.each<PokemonId>([
        "Maushold",
        "Maushold-Family-of-Four",
    ])("%s の実数値が種族値 74-75-70-65-75-111 から求めた値になること", (pokemonId) => {
        expect(realOf(pokemonId)?.realStats).toStrictEqual({
            h: 181,
            a: 97,
            b: 90,
            c: 76,
            d: 95,
            s: 179,
        })
    })

    it("4 ひきかぞくのタイプと特性の候補が 3 びきかぞくと同じであること", () => {
        expect(pokemonsJson["Maushold-Family-of-Four"].types).toStrictEqual([
            "Normal",
        ])
        expect(getPokemonAbilities("Maushold-Family-of-Four")).toStrictEqual([
            "Friend-Guard",
            "Cheek-Pouch",
            "Technician",
        ])
    })

    it("3 びきかぞくはいままでの ID と名前のまま登録されていること", () => {
        expect(pokemonsJson.Maushold.name).toStrictEqual({
            ja: "イッカネズミ",
            en: "Maushold",
        })
    })

    it("4 ひきかぞくを名前で 3 びきかぞくと見分けられること", () => {
        expect(pokemonsJson["Maushold-Family-of-Four"].name).toStrictEqual({
            ja: "イッカネズミ(4ひきかぞく)",
            en: "Maushold (Family of Four)",
        })
    })
})

// 使用可能リストの通常種 296 + リスト外 2 + メガシンカ 86。
// はらぺこもようは情報源に別エントリが無いが、オーラぐるまのタイプを使用者で決めるために足している。
// イッカネズミの 4 ひきかぞくも情報源に別エントリが無いが、体重で威力が決まる技のために足している
const REGISTERED_POKEMON_COUNT = 384
const USABLE_LIST_POKEMON_COUNT = 296
const MEGA_FORM_ID_SEGMENT = "Mega-"
const MIN_TYPE_COUNT = 1
const MAX_TYPE_COUNT = 2
const MIN_ABILITY_COUNT = 1
const OFF_LIST_POKEMON_IDS = ["Morpeko-Hangry-Mode", "Maushold-Family-of-Four"]
const FORM_POKEMON_IDS = [
    "Alolan-Raichu",
    "Female-Basculegion",
    "Pyroar-Male",
    "Pyroar-Female",
    "Aegislash-Shield-Forme",
    "Paldean-Tauros-Combat-Breed",
    "Greninja-Battle-Bond",
    "Tatsugiri-Curly-Form",
    "Tatsugiri-Droopy-Form",
    "Tatsugiri-Stretchy-Form",
    "Maushold-Family-of-Four",
]
const MEGA_POKEMON_IDS = [
    "Mega-Kangaskhan",
    "Mega-Charizard-X",
    "Mega-Charizard-Y",
    "Mega-Absol",
    "Mega-Absol-Z",
    "Mega-Floette",
    "Mega-Meowstic",
    "Female-Mega-Meowstic",
    "Mega-Pyroar",
    "Mega-Latias",
    "Mega-Latios",
    "Mega-Heatran",
    "Mega-Tatsugiri",
]

describe("pokemons.json のデータ整合性", () => {
    it("体重は 0.1kg 刻みの正の値であること", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(
                ([, { weight }]) =>
                    weight <= 0 || toWeightHg(weight) / 10 !== weight,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("登録件数が pokemons.json の全件であること", () => {
        expect(Object.keys(pokemonsJson)).toHaveLength(REGISTERED_POKEMON_COUNT)
    })

    it("メガ姿とリスト外を除いた登録数が使用可能リストの件数と一致すること", () => {
        const listed = Object.keys(pokemonsJson).filter(
            (id) =>
                !id.includes(MEGA_FORM_ID_SEGMENT) &&
                !OFF_LIST_POKEMON_IDS.includes(id),
        )
        expect(listed).toHaveLength(USABLE_LIST_POKEMON_COUNT)
    })

    it("使用可能リスト外として数えるポケモンがすべて登録されていること", () => {
        const missing = OFF_LIST_POKEMON_IDS.filter(
            (id) => !Object.hasOwn(pokemonsJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    it("はらぺこもようのモルペコが登録されていること", () => {
        expect(pokemonsJson["Morpeko-Hangry-Mode"]).toStrictEqual({
            name: {
                ja: "モルペコ(はらぺこもよう)",
                en: "Morpeko (Hangry Mode)",
            },
            types: ["Electric", "Dark"],
            weight: 3,
            baseStats: { h: 58, a: 95, b: 58, c: 70, d: 58, s: 97 },
            abilities: ["Hunger-Switch"],
        })
    })

    it("フォルム違いのIDが規則どおりに作られていること", () => {
        const missing = FORM_POKEMON_IDS.filter(
            (id) => !Object.hasOwn(pokemonsJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    it("メガシンカ後のIDが規則どおりに作られていること", () => {
        const missing = MEGA_POKEMON_IDS.filter(
            (id) => !Object.hasOwn(pokemonsJson, id),
        )
        expect(missing).toStrictEqual([])
    })

    it("タイプが1つか2つであること", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(
                ([, { types }]) =>
                    types.length < MIN_TYPE_COUNT ||
                    types.length > MAX_TYPE_COUNT,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("同じタイプを2つ持たないこと", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(([, { types }]) => new Set(types).size !== types.length)
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("種族値がすべて正の整数であること", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(([, { baseStats }]) =>
                Object.values(baseStats).some(
                    (value) => !Number.isInteger(value) || value <= 0,
                ),
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名と英語名が空でないこと", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(([, { name }]) => name.ja === "" || name.en === "")
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("日本語名が重複しないこと", () => {
        const names = Object.values(pokemonsJson).map(({ name }) => name.ja)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })

    it("英語名が重複しないこと", () => {
        const names = Object.values(pokemonsJson).map(({ name }) => name.en)
        const duplicated = names.filter(
            (name, index) => names.indexOf(name) !== index,
        )
        expect(duplicated).toStrictEqual([])
    })
})

describe("pokemons.json の攻撃するときに変わる姿", () => {
    const attackForms = Object.entries(pokemonsJson).flatMap(([id, entry]) =>
        "attackFormId" in entry
            ? [{ id, entry, attackFormId: entry.attackFormId }]
            : [],
    )

    it("シールドフォルムだけがブレードフォルムを指すこと", () => {
        expect(
            attackForms.map(({ id, attackFormId }) => [id, attackFormId]),
        ).toStrictEqual([["Aegislash-Shield-Forme", "Blade-Aegislash"]])
    })

    it("登録済みの姿を指し、HPの種族値とタイプと体重が元の姿と等しいこと", () => {
        const invalid = attackForms
            .filter(({ entry, attackFormId }) => {
                if (!isPokemonId(attackFormId)) return true
                const form = pokemonsJson[attackFormId]
                return (
                    form.baseStats.h !== entry.baseStats.h ||
                    form.weight !== entry.weight ||
                    form.types.join() !== entry.types.join()
                )
            })
            .map(({ id }) => id)
        expect(invalid).toStrictEqual([])
    })
})

const megaPokemonIds = new Set(
    Object.values(megasJson).flatMap((megas) =>
        megas.map(({ megaPokemonId }) => megaPokemonId),
    ),
)
const abilitiesOf = (entry: object): unknown =>
    "abilities" in entry ? entry.abilities : undefined
const abilityListsOfNonMega = Object.entries(pokemonsJson)
    .filter(([id]) => !megaPokemonIds.has(id))
    .map(([id, entry]) => [id, abilitiesOf(entry)] as const)

describe("pokemons.json の特性の一覧", () => {
    it("メガシンカ後でない全件が特性を 1 件以上持つこと", () => {
        const invalid = abilityListsOfNonMega
            .filter(
                ([, abilities]) =>
                    !Array.isArray(abilities) ||
                    abilities.length < MIN_ABILITY_COUNT,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後の姿は特性の一覧を持たないこと", () => {
        const invalid = Object.entries(pokemonsJson)
            .filter(
                ([id, entry]) =>
                    megaPokemonIds.has(id) && abilitiesOf(entry) !== undefined,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })

    it("一覧の特性がすべて abilities.json に登録されていること", () => {
        const unknown = abilityListsOfNonMega.flatMap(([id, abilities]) =>
            (Array.isArray(abilities) ? abilities : [])
                .filter((abilityId) => !isAbilityId(abilityId))
                .map((abilityId) => `${id}: ${abilityId}`),
        )
        expect(unknown).toStrictEqual([])
    })

    it("同じ特性を 2 回持たないこと", () => {
        const invalid = abilityListsOfNonMega
            .filter(
                ([, abilities]) =>
                    Array.isArray(abilities) &&
                    new Set(abilities).size !== abilities.length,
            )
            .map(([id]) => id)
        expect(invalid).toStrictEqual([])
    })
})

describe("能力ポイントの検証", () => {
    it("0〜32の整数で合計66以下の配分を受け入れること", () => {
        expect(() =>
            validateStatPoints({ h: 32, a: 32, b: 2, c: 0, d: 0, s: 0 }),
        ).not.toThrow()
    })

    it.each([
        ["上限超過", { ...zeroSp, a: 33 }, "Invalid sp.a: 33"],
        ["負数", { ...zeroSp, h: -1 }, "Invalid sp.h: -1"],
        ["小数", { ...zeroSp, b: 1.5 }, "Invalid sp.b: 1.5"],
        ["NaN", { ...zeroSp, c: Number.NaN }, "Invalid sp.c: NaN"],
        [
            "Infinity",
            { ...zeroSp, d: Number.POSITIVE_INFINITY },
            "Invalid sp.d: Infinity",
        ],
        [
            "合計超過",
            { h: 32, a: 32, b: 3, c: 0, d: 0, s: 0 },
            "Invalid sp total: 67",
        ],
    ])("%s を拒否すること", (_, sp, message) => {
        expect(() => validateStatPoints(sp)).toThrow(message)
    })

    it("配分の不正を未知のポケモンIDより先に報告すること", () => {
        expect(() =>
            pokemon({
                pokemonId: "Unknown" as never,
                sp: { ...zeroSp, h: 33 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp.h: 33")
    })

    it("有効な配分では未知のIDの契約を維持すること", () => {
        expect(
            pokemon({
                pokemonId: "Unknown" as never,
                sp: zeroSp,
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toBeUndefined()
    })

    it("プロトタイプ由来のポケモンIDはundefinedを返すこと", () => {
        expect(
            pokemon({
                pokemonId: "constructor" as never,
                sp: zeroSp,
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toBeUndefined()
    })
})

describe("createBuild", () => {
    it("有効な配分からBuildを返すこと", () => {
        expect(
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
        })
    })

    it("もちものを指定すればもちものも保持すること", () => {
        expect(
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
                itemId: "Air-Balloon",
            }),
        ).toStrictEqual({
            pokemonId: "Espathra",
            sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            natureId: "Timid",
            abilityId: "Speed-Boost",
            itemId: "Air-Balloon",
        })
    })

    it("元の配分を書き換えても返り値が変わらないこと", () => {
        const sp = { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 }
        const actual = createBuild({
            pokemonId: "Espathra",
            sp,
            natureId: "Timid",
            abilityId: "Speed-Boost",
        })
        sp.h = 0
        expect(actual.sp.h).toBe(32)
    })

    it("32を超える能力は例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: "Espathra",
                sp: { ...zeroSp, a: 33 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp.a: 33")
    })

    it("合計が66を超える配分は例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: "Espathra",
                sp: { h: 32, a: 32, b: 3, c: 0, d: 0, s: 0 },
                natureId: "Timid",
                abilityId: "Speed-Boost",
            }),
        ).toThrow("Invalid sp total: 67")
    })

    it("特性を省略すると 1 つ目の特性が入ること", () => {
        expect(
            createBuild({
                pokemonId: "Garchomp",
                sp: zeroSp,
                natureId: "Jolly",
            }),
        ).toStrictEqual({
            pokemonId: "Garchomp",
            sp: zeroSp,
            natureId: "Jolly",
            abilityId: "Sand-Veil",
        })
    })

    it("メガシンカ後の姿で特性を省略すると megas.json の特性が入ること", () => {
        expect(
            createBuild({
                pokemonId: "Mega-Venusaur",
                sp: zeroSp,
                natureId: "Modest",
            }).abilityId,
        ).toBe("Thick-Fat")
    })

    it("持てない特性を渡してもそのまま返すこと", () => {
        expect(
            createBuild({
                pokemonId: "Garchomp",
                sp: zeroSp,
                natureId: "Jolly",
                abilityId: "Intimidate",
            }).abilityId,
        ).toBe("Intimidate")
    })

    it("空文字の特性は省略として扱わずそのまま返すこと", () => {
        expect(
            createBuild({
                pokemonId: "Garchomp",
                sp: zeroSp,
                natureId: "Jolly",
                abilityId: uncheckedId(""),
            }).abilityId,
        ).toBe("")
    })

    it("特性を渡せば未登録のポケモンでも例外にしないこと", () => {
        expect(
            createBuild({
                pokemonId: uncheckedId("Unknown"),
                sp: zeroSp,
                natureId: "Jolly",
                abilityId: "Intimidate",
            }).pokemonId,
        ).toBe("Unknown")
    })

    it("特性を省略して未登録のポケモンを渡すと例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: uncheckedId("Unknown"),
                sp: zeroSp,
                natureId: "Jolly",
            }),
        ).toThrow("Invalid pokemonId: Unknown")
    })

    it("特性を省略してプロトタイプ由来のポケモンを渡すと例外になること", () => {
        expect(() =>
            createBuild({
                pokemonId: uncheckedId("constructor"),
                sp: zeroSp,
                natureId: "Jolly",
            }),
        ).toThrow("Invalid pokemonId: constructor")
    })

    it("能力ポイントの検証を特性の既定より先に行うこと", () => {
        expect(() =>
            createBuild({
                pokemonId: uncheckedId("Unknown"),
                sp: { ...zeroSp, a: 33 },
                natureId: "Jolly",
            }),
        ).toThrow("Invalid sp.a: 33")
    })

    it("返したBuildから実数値が計算できること", () => {
        expect(
            pokemon(
                createBuild({
                    pokemonId: "Espathra",
                    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
                    natureId: "Timid",
                    abilityId: "Speed-Boost",
                }),
            ),
        ).toStrictEqual({
            pokemonId: "Espathra",
            types: ["Psychic"],
            weightHg: 900,
            realStats: {
                h: 202,
                a: 72,
                b: 108,
                c: 121,
                d: 80,
                s: 144,
            },
            abilityId: "Speed-Boost",
        })
    })
})

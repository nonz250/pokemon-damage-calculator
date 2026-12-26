import { describe, expect, expectTypeOf, it } from "vitest"
import itemsJson from "@/data/items.json"
import megasJson from "@/data/megas.json"
import pokemonsJson from "@/data/pokemons.json"
import { getAbility } from "@/domain/ability"
import type { ItemId } from "@/domain/item"
import { getItem } from "@/domain/item"
import {
    getMega,
    getMegaSource,
    isOwnMegaStone,
    type Mega,
    type Megas,
    megaPokemon,
} from "@/domain/mega"
import {
    type Build,
    getBaseStats,
    type PokemonId,
    pokemon,
    type StatPoints,
} from "@/domain/pokemon"
import { uncheckedId } from "@/domain/test-helper"

const sp: StatPoints = { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 }

const kangaskhanBuild = (itemId?: ItemId): Build => ({
    pokemonId: "Kangaskhan",
    sp,
    natureId: "Jolly",
    abilityId: "Scrappy",
    ...(itemId !== undefined && { itemId }),
})

const espathraWithKangaskhanite: Build = {
    pokemonId: "Espathra",
    sp,
    natureId: "Timid",
    abilityId: "Speed-Boost",
    itemId: "Kangaskhanite",
}

const femaleMeowsticWithMeowsticite: Build = {
    pokemonId: "Female-Meowstic",
    sp,
    natureId: "Timid",
    abilityId: "Prankster",
    itemId: "Meowsticite",
}

const greninjaWithGreninjite: Build = {
    pokemonId: "Greninja",
    sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
    natureId: "Timid",
    abilityId: "Torrent",
    itemId: "Greninjite",
}

// 種族値 142 に 20 と能力ポイント 32 を足した 194 の 1.1 倍。メガシンカ前なら 191 になる
const MEGA_GRENINJA_SPEED = 213

const battleBondGreninjaWithGreninjite: Build = {
    ...greninjaWithGreninjite,
    pokemonId: "Greninja-Battle-Bond",
    abilityId: "Battle-Bond",
}

describe("Megas", () => {
    it("もちもの ID を鍵にし、メガストーンでないもちものの鍵を省けること", () => {
        expectTypeOf<Megas>().toEqualTypeOf<
            Readonly<Partial<Record<ItemId, readonly Mega[]>>>
        >()
    })
})

describe("getMega", () => {
    it("ガルーラナイトのメガシンカ情報が取得できること", () => {
        expect(getMega("Kangaskhanite")).toStrictEqual([
            {
                pokemonId: "Kangaskhan",
                megaPokemonId: "Mega-Kangaskhan",
                abilityId: "Parental-Bond",
            },
        ])
    })

    it("メガストーンでないもちものは undefined を返すこと", () => {
        expect(getMega("Life-Orb")).toBe(undefined)
    })

    it("存在しないもちものは undefined を返すこと", () => {
        expect(getMega(uncheckedId("Unknown"))).toBe(undefined)
    })

    it("プロトタイプ由来のもちものは undefined を返すこと", () => {
        expect(getMega(uncheckedId("constructor"))).toBe(undefined)
    })

    it("メガシンカ情報は読み込み時に凍結され、書き換えられないこと", () => {
        const mutableMegas = getMega("Kangaskhanite") as unknown as [
            { pokemonId: string },
        ]
        expect(() => mutableMegas.push({ pokemonId: "Espathra" })).toThrow(
            TypeError,
        )
        expect(() => {
            mutableMegas[0].pokemonId = "Espathra"
        }).toThrow(TypeError)
        expect(megaPokemon(kangaskhanBuild("Kangaskhanite"))?.pokemonId).toBe(
            "Mega-Kangaskhan",
        )
    })
})

describe("getMegaSource", () => {
    it.each<[PokemonId, ItemId]>([
        ["Mega-Charizard-X", "Charizardite-X"],
        ["Mega-Charizard-Y", "Charizardite-Y"],
    ])("%s からメガシンカ前のリザードンと %s が取得できること", (megaPokemonId, megaStoneId) => {
        expect(getMegaSource(megaPokemonId)).toStrictEqual({
            pokemonId: "Charizard",
            megaStoneId,
        })
    })

    it("メガシンカ後の姿でないポケモンは undefined を返すこと", () => {
        expect(getMegaSource("Garchomp")).toBe(undefined)
    })

    it("プロトタイプ由来のポケモンは undefined を返すこと", () => {
        expect(getMegaSource(uncheckedId("constructor"))).toBe(undefined)
    })
})

describe("isOwnMegaStone", () => {
    it("メガシンカの前の種が自分のメガストーンを持てば true であること", () => {
        expect(isOwnMegaStone("Salamencite", "Salamence")).toBe(true)
    })

    it("メガシンカの後の種が自分のメガストーンを持てば true であること", () => {
        expect(isOwnMegaStone("Salamencite", "Mega-Salamence")).toBe(true)
    })

    it.each<[PokemonId]>([
        ["Meowstic"],
        ["Mega-Meowstic"],
        ["Female-Meowstic"],
        ["Female-Mega-Meowstic"],
    ])("複数の種に対応するニャオニクスナイトは %s が持てば true であること", (pokemonId) => {
        expect(isOwnMegaStone("Meowsticite", pokemonId)).toBe(true)
    })

    it("ゲッコウガナイトはゲッコウガ(きずなへんげ)が持っても true であること", () => {
        expect(isOwnMegaStone("Greninjite", "Greninja-Battle-Bond")).toBe(true)
    })

    it("対応しない種がメガストーンを持てば false であること", () => {
        expect(isOwnMegaStone("Salamencite", "Garchomp")).toBe(false)
    })

    it("ほかの種のメガシンカ後の姿がメガストーンを持てば false であること", () => {
        expect(isOwnMegaStone("Garchompite", "Mega-Salamence")).toBe(false)
    })

    it("メガストーンでない持ち物は false であること", () => {
        expect(isOwnMegaStone("Leftovers", "Salamence")).toBe(false)
    })

    it("プロトタイプ由来の持ち物は false であること", () => {
        expect(isOwnMegaStone(uncheckedId("constructor"), "Salamence")).toBe(
            false,
        )
    })
})

describe("megaPokemon", () => {
    it("ガルーラナイトを持たせたガルーラがメガガルーラになること", () => {
        expect(megaPokemon(kangaskhanBuild("Kangaskhanite"))).toStrictEqual({
            pokemonId: "Mega-Kangaskhan",
            types: ["Normal"],
            weightHg: 1000,
            realStats: {
                h: 182,
                a: 177,
                b: 120,
                c: 72,
                d: 120,
                s: 167,
            },
            abilityId: "Parental-Bond",
            itemId: "Kangaskhanite",
        })
    })

    it("メガシンカ後の実数値はメガガルーラを直接指定した場合と一致すること", () => {
        const actual = megaPokemon(kangaskhanBuild("Kangaskhanite"))
        const direct = pokemon({
            pokemonId: "Mega-Kangaskhan",
            sp,
            natureId: "Jolly",
            abilityId: "Parental-Bond",
        })
        expect(actual?.realStats).toStrictEqual(direct?.realStats)
    })

    it("同じメガストーンの複数の候補から育成内容の種で選ばれること", () => {
        const actual = megaPokemon(femaleMeowsticWithMeowsticite)
        expect(actual?.pokemonId).toBe("Female-Mega-Meowstic")
        expect(actual?.abilityId).toBe("Trace")
    })

    it("ゲッコウガナイトを持たせたゲッコウガ(きずなへんげ)が通常のゲッコウガと同じメガゲッコウガになること", () => {
        const actual = megaPokemon(battleBondGreninjaWithGreninjite)
        expect(actual?.pokemonId).toBe("Mega-Greninja")
        expect(actual?.abilityId).toBe("Protean")
        expect(actual?.realStats.s).toBe(MEGA_GRENINJA_SPEED)
        expect(actual).toStrictEqual(megaPokemon(greninjaWithGreninjite))
    })

    it("ゲッコウガ(きずなへんげ)もメガストーンを持っていなければ undefined であること", () => {
        const { itemId: _, ...withoutItem } = battleBondGreninjaWithGreninjite
        expect(megaPokemon(withoutItem)).toBe(undefined)
    })

    it("メガストーンを持っていなければ undefined であること", () => {
        expect(megaPokemon(kangaskhanBuild())).toBe(undefined)
    })

    it("メガストーン以外のもちものでは undefined であること", () => {
        expect(megaPokemon(kangaskhanBuild("Life-Orb"))).toBe(undefined)
    })

    it("対応しない種がメガストーンを持っても undefined であること", () => {
        expect(megaPokemon(espathraWithKangaskhanite)).toBe(undefined)
    })

    it("プロトタイプ由来のもちものでは undefined であること", () => {
        expect(megaPokemon(kangaskhanBuild(uncheckedId("constructor")))).toBe(
            undefined,
        )
    })

    it("ぶきようでもメガストーンを持っていればメガシンカできること", () => {
        const actual = megaPokemon({
            pokemonId: "Metagross",
            sp,
            natureId: "Adamant",
            abilityId: "Klutz",
            itemId: "Metagrossite",
        })
        expect(actual?.pokemonId).toBe("Mega-Metagross")
        expect(actual?.abilityId).not.toBe("Klutz")
    })
})

// メガストーンは 85 個、メガシンカ後の姿は 86 種。ニャオニクスナイトは雌雄で
// 別のメガになり、カエンジシナイトは雌雄が、シャリタツナイトは 3 つのすがたが、
// ゲッコウガナイトは通常のゲッコウガときずなへんげが同じメガになるため、
// 「メガストーンと元のポケモンの組」だけが 90 になる
const REGISTERED_MEGA_STONE_COUNT = 85
const REGISTERED_MEGA_COUNT = 90
const MEGA_FORM_ID_SEGMENT = "Mega-"
const MEGA_STONE_FLING_POWER = 80
// メガストーンと同じなげつける威力 80 を持つが、石ではないもちもの。
// せんせいのツメと、M-D で使えるようになったとつげきチョッキ・じゃくてんほけん
const NON_MEGA_STONE_ITEM_IDS = [
    "Quick-Claw",
    "Assault-Vest",
    "Weakness-Policy",
]

describe("megas.json のデータ整合性", () => {
    // domain の Mega は pokemonId / abilityId が pokemons.json / abilities.json のキーの union なので、megas.json 由来の string を代入できない
    const megas: Record<
        string,
        { pokemonId: string; megaPokemonId: string; abilityId: string }[]
    > = megasJson
    const pokemons: Record<string, unknown> = pokemonsJson
    const all = Object.entries(megas).flatMap(([itemId, list]) =>
        list.map((mega) => [itemId, mega] as const),
    )

    it("登録件数がM-Dのメガストーンの全件であること", () => {
        expect(Object.keys(megas)).toHaveLength(REGISTERED_MEGA_STONE_COUNT)
    })

    it("登録件数がメガストーンと元のポケモンの組の全件であること", () => {
        expect(all).toHaveLength(REGISTERED_MEGA_COUNT)
    })

    it("メガシンカを1件も持たないメガストーンが無いこと", () => {
        const invalid = Object.entries(megas)
            .filter(([, list]) => list.length === 0)
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ前の pokemonId が pokemons.json に存在すること", () => {
        const invalid = all
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.pokemonId))
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("メガシンカ後の pokemonId が pokemons.json に存在すること", () => {
        const invalid = all
            .filter(([, mega]) => !Object.hasOwn(pokemons, mega.megaPokemonId))
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("pokemons.json のメガ姿が megas.json の宣言と一致すること", () => {
        const declared = all.map(([, mega]) => mega.megaPokemonId)
        const registered = Object.keys(pokemons).filter((id) =>
            id.includes(MEGA_FORM_ID_SEGMENT),
        )
        expect([...new Set(declared)].sort()).toStrictEqual(registered.sort())
    })

    it("メガストーンが items.json に存在すること", () => {
        const invalid = Object.keys(megas).filter(
            (id) => getItem(uncheckedId(id)) === undefined,
        )
        expect(invalid).toStrictEqual([])
    })

    it("なげつける威力 80 のもちものがせんせいのツメを除いて megas.json のキーと一致すること", () => {
        const fling80Ids = Object.entries(itemsJson)
            .filter(
                ([, item]) =>
                    "flingPower" in item &&
                    item.flingPower === MEGA_STONE_FLING_POWER,
            )
            .map(([id]) => id)
        expect(
            NON_MEGA_STONE_ITEM_IDS.filter((id) => !fling80Ids.includes(id)),
        ).toStrictEqual([])
        const stones = fling80Ids.filter(
            (id) => !NON_MEGA_STONE_ITEM_IDS.includes(id),
        )
        expect(stones.sort()).toStrictEqual(Object.keys(megas).sort())
    })

    it("メガシンカ後のとくせいが abilities.json に存在すること", () => {
        const invalid = all
            .filter(
                ([, mega]) =>
                    getAbility(uncheckedId(mega.abilityId)) === undefined,
            )
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("異なるメガストーンが同じメガシンカ後を指さないこと", () => {
        const stonesByMega = new Map<string, Set<string>>()
        for (const [itemId, mega] of all) {
            const stones = stonesByMega.get(mega.megaPokemonId)
            if (stones === undefined)
                stonesByMega.set(mega.megaPokemonId, new Set([itemId]))
            else stones.add(itemId)
        }
        const invalid = [...stonesByMega]
            .filter(([, stones]) => stones.size > 1)
            .map(([megaPokemonId]) => megaPokemonId)
        expect(invalid).toStrictEqual([])
    })

    it("同じメガストーンの中でメガシンカ前の pokemonId が重複しないこと", () => {
        const invalid = Object.entries(megas)
            .filter(([, list]) => {
                const ids = list.map((mega) => mega.pokemonId)
                return new Set(ids).size !== ids.length
            })
            .map(([itemId]) => itemId)
        expect(invalid).toStrictEqual([])
    })

    it("同じメガシンカ後になるポケモンどうしのこうげき種族値が等しいこと", () => {
        const baseAttackOf = (pokemonId: PokemonId | undefined) =>
            pokemonId && getBaseStats(pokemonId)?.a
        const invalid = Object.values(megas)
            .flat()
            .filter(
                ({ pokemonId, megaPokemonId }) =>
                    baseAttackOf(uncheckedId(pokemonId)) !==
                    baseAttackOf(
                        getMegaSource(uncheckedId(megaPokemonId))?.pokemonId,
                    ),
            )
            .map(({ megaPokemonId }) => megaPokemonId)
        expect(invalid).toStrictEqual([])
    })

    it("雌雄で別のメガシンカ後になるメガストーンが2件を持つこと", () => {
        expect(getMega("Meowsticite")).toStrictEqual([
            {
                pokemonId: "Meowstic",
                megaPokemonId: "Mega-Meowstic",
                abilityId: "Trace",
            },
            {
                pokemonId: "Female-Meowstic",
                megaPokemonId: "Female-Mega-Meowstic",
                abilityId: "Trace",
            },
        ])
    })

    it("シャリタツナイトは3つのすがたのどれからでも同じメガシャリタツになること", () => {
        expect(getMega("Tatsugirinite")).toStrictEqual([
            {
                pokemonId: "Tatsugiri-Curly-Form",
                megaPokemonId: "Mega-Tatsugiri",
                abilityId: "Special-Order",
            },
            {
                pokemonId: "Tatsugiri-Droopy-Form",
                megaPokemonId: "Mega-Tatsugiri",
                abilityId: "Special-Order",
            },
            {
                pokemonId: "Tatsugiri-Stretchy-Form",
                megaPokemonId: "Mega-Tatsugiri",
                abilityId: "Special-Order",
            },
        ])
    })

    it("ゲッコウガナイトは通常のゲッコウガときずなへんげのどちらからでも同じメガゲッコウガになること", () => {
        expect(getMega("Greninjite")).toStrictEqual([
            {
                pokemonId: "Greninja",
                megaPokemonId: "Mega-Greninja",
                abilityId: "Protean",
            },
            {
                pokemonId: "Greninja-Battle-Bond",
                megaPokemonId: "Mega-Greninja",
                abilityId: "Protean",
            },
        ])
    })

    it("M-Dで増えたラティアス・ラティオス・ヒードランのメガがメガストーンから引けること", () => {
        const stoneIds: readonly ItemId[] = [
            "Latiasite",
            "Latiosite",
            "Heatranite",
        ]

        expect(stoneIds.map((itemId) => getMega(itemId))).toStrictEqual([
            [
                {
                    pokemonId: "Latias",
                    megaPokemonId: "Mega-Latias",
                    abilityId: "Levitate",
                },
            ],
            [
                {
                    pokemonId: "Latios",
                    megaPokemonId: "Mega-Latios",
                    abilityId: "Levitate",
                },
            ],
            [
                {
                    pokemonId: "Heatran",
                    megaPokemonId: "Mega-Heatran",
                    abilityId: "Water-Compaction",
                },
            ],
        ])
    })

    it("性別で同じメガシンカ後になるメガストーンが2件を持つこと", () => {
        expect(getMega("Pyroarite")).toStrictEqual([
            {
                pokemonId: "Pyroar-Male",
                megaPokemonId: "Mega-Pyroar",
                abilityId: "Fire-Mane",
            },
            {
                pokemonId: "Pyroar-Female",
                megaPokemonId: "Mega-Pyroar",
                abilityId: "Fire-Mane",
            },
        ])
    })

    it("1種2メガのメガストーンがそれぞれ別のメガシンカ後を指すこと", () => {
        expect(
            getMega("Charizardite-X")?.map((mega) => mega.megaPokemonId),
        ).toStrictEqual(["Mega-Charizard-X"])
        expect(
            getMega("Charizardite-Y")?.map((mega) => mega.megaPokemonId),
        ).toStrictEqual(["Mega-Charizard-Y"])
    })

    it("きれあじ・スカイスキン・ふゆう・はどうのぼうご・かたいツメ・ねつこうかんのメガがメガストーンから引けること", () => {
        const stoneIds: readonly ItemId[] = [
            "Absolite-Z",
            "Salamencite",
            "Garchompite-Z",
            "Lucarionite-Z",
            "Golisopite",
            "Baxcalibrite",
        ]

        expect(stoneIds.map((itemId) => getMega(itemId)?.[0])).toStrictEqual([
            {
                pokemonId: "Absol",
                megaPokemonId: "Mega-Absol-Z",
                abilityId: "Sharpness",
            },
            {
                pokemonId: "Salamence",
                megaPokemonId: "Mega-Salamence",
                abilityId: "Aerilate",
            },
            {
                pokemonId: "Garchomp",
                megaPokemonId: "Mega-Garchomp-Z",
                abilityId: "Levitate",
            },
            {
                pokemonId: "Lucario",
                megaPokemonId: "Mega-Lucario-Z",
                abilityId: "Aura-Guard",
            },
            {
                pokemonId: "Golisopod",
                megaPokemonId: "Mega-Golisopod",
                abilityId: "Tough-Claws",
            },
            {
                pokemonId: "Baxcalibur",
                megaPokemonId: "Mega-Baxcalibur",
                abilityId: "Thermal-Exchange",
            },
        ])
    })

    it("うなぎのぼりのメガがメガストーンから引けること", () => {
        expect(getMega("Eelektrossite")).toStrictEqual([
            {
                pokemonId: "Eelektross",
                megaPokemonId: "Mega-Eelektross",
                abilityId: "Eelevate",
            },
        ])
    })
})

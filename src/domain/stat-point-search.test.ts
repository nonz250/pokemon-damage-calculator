import { describe, expect, it } from "vitest"
import type { CalculateDamageInput } from "@/domain/damage"
import { megaPokemon } from "@/domain/mega"
import type { MoveId } from "@/domain/move"
import {
    type Build,
    MAXIMUM_STAT_POINT,
    type PokemonReal,
    pokemon,
} from "@/domain/pokemon"
import {
    calculateKnockOutStatPoints,
    calculateSurvivalStatPoints,
} from "@/domain/stat-point-search"
import { uncheckedId } from "@/domain/test-helper"

const real = (build: Build) => pokemon(build) as PokemonReal

const myEspathra: Build = {
    pokemonId: "Espathra",
    sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}
const hdHippowdon: Build = {
    pokemonId: "Hippowdon",
    sp: { h: 32, a: 0, b: 2, c: 0, d: 32, s: 0 },
    natureId: "Impish",
    abilityId: "Sand-Stream",
}
const carefulHippowdon: Build = { ...hdHippowdon, natureId: "Careful" }
const asMetagross: Build = {
    pokemonId: "Metagross",
    sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
    natureId: "Adamant",
    abilityId: "Clear-Body",
}
const megaKangaskhan: Build = {
    pokemonId: "Kangaskhan",
    sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
    natureId: "Jolly",
    abilityId: "Scrappy",
    itemId: "Kangaskhanite",
}
const csPikachu: Build = {
    pokemonId: "Pikachu",
    sp: { h: 2, a: 0, b: 0, c: 32, d: 0, s: 32 },
    natureId: "Timid",
    abilityId: "Speed-Boost",
}
const hbCorviknight: Build = {
    pokemonId: "Corviknight",
    sp: { h: 32, a: 0, b: 32, c: 0, d: 2, s: 0 },
    natureId: "Impish",
    abilityId: "Pressure",
}

/** シェルアームズの分類を比べるための、SP 0・がんばりやの育成。 */
const plainBuild = (
    pokemonId: Build["pokemonId"],
    abilityId: Build["abilityId"],
): Build => ({
    pokemonId,
    sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
    natureId: "Hardy",
    abilityId,
})
/** A150 C100。カビゴンには物理 69・特殊 30 で、シェルアームズが物理技になる */
const plainGarchomp = plainBuild("Garchomp", "Sand-Veil")
/** A85 C150。カビゴンには物理 39・特殊 45 で、シェルアームズが特殊技になる */
const plainGengar = plainBuild("Gengar", "Cursed-Body")
/** B85 D130 */
const plainSnorlax = plainBuild("Snorlax", "Immunity")

describe("calculateSurvivalStatPoints", () => {
    const survivalOf = (
        moveId: MoveId,
        attacker: Build,
        defender: Build,
        uses: number,
    ) =>
        calculateSurvivalStatPoints(
            { moveId, attacker: real(attacker), defender: real(defender) },
            defender,
            uses,
        )

    it("特殊技はHPととくぼうの組をHPの小さい順に返すこと", () => {
        expect(
            survivalOf("Lumina-Crash", myEspathra, carefulHippowdon, 3),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [
                { h: 0, a: 0, b: 2, c: 0, d: 8, s: 0 },
                { h: 1, a: 0, b: 2, c: 0, d: 6, s: 0 },
                { h: 7, a: 0, b: 2, c: 0, d: 3, s: 0 },
                { h: 10, a: 0, b: 2, c: 0, d: 1, s: 0 },
                { h: 16, a: 0, b: 2, c: 0, d: 0, s: 0 },
            ],
        })
    })

    it("物理技はHPとぼうぎょの組を返すこと", () => {
        expect(
            survivalOf("Zen-Headbutt", asMetagross, hdHippowdon, 3),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [
                { h: 0, a: 0, b: 32, c: 0, d: 32, s: 0 },
                { h: 1, a: 0, b: 27, c: 0, d: 32, s: 0 },
                { h: 7, a: 0, b: 23, c: 0, d: 32, s: 0 },
                { h: 10, a: 0, b: 19, c: 0, d: 32, s: 0 },
                { h: 16, a: 0, b: 15, c: 0, d: 32, s: 0 },
                { h: 19, a: 0, b: 12, c: 0, d: 32, s: 0 },
                { h: 25, a: 0, b: 9, c: 0, d: 32, s: 0 },
                { h: 28, a: 0, b: 5, c: 0, d: 32, s: 0 },
            ],
        })
    })

    it("シェルアームズが入力の状態で物理技になるとHPとぼうぎょの組を探すこと", () => {
        expect(
            survivalOf("Shell-Side-Arm", plainGarchomp, plainSnorlax, 1)
                .defenseStatKey,
        ).toBe("b")
    })

    it("シェルアームズが入力の状態で特殊技になるとHPととくぼうの組を探すこと", () => {
        expect(
            survivalOf("Shell-Side-Arm", plainGengar, plainSnorlax, 1)
                .defenseStatKey,
        ).toBe("d")
    })

    it("合計66を超える配分は候補にしないこと", () => {
        expect(
            survivalOf(
                "Zen-Headbutt",
                asMetagross,
                {
                    ...hdHippowdon,
                    sp: { h: 0, a: 0, b: 0, c: 0, d: 32, s: 6 },
                },
                3,
            ),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [{ h: 1, a: 0, b: 27, c: 0, d: 32, s: 6 }],
        })
    })

    it("サイコショックはHPとぼうぎょの組を返すこと", () => {
        expect(
            survivalOf("Psyshock", myEspathra, hdHippowdon, 5),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [
                { h: 0, a: 0, b: 32, c: 0, d: 32, s: 0 },
                { h: 3, a: 0, b: 24, c: 0, d: 32, s: 0 },
                { h: 13, a: 0, b: 18, c: 0, d: 32, s: 0 },
                { h: 18, a: 0, b: 12, c: 0, d: 32, s: 0 },
                { h: 28, a: 0, b: 6, c: 0, d: 32, s: 0 },
            ],
        })
    })

    it("満たす組が無ければ空の一覧を返すこと", () => {
        expect(
            survivalOf("Lumina-Crash", myEspathra, hdHippowdon, 4),
        ).toStrictEqual({ defenseStatKey: "d", statPoints: [] })
    })

    it("固定ダメージの技はHPだけの組になること", () => {
        expect(
            survivalOf("Seismic-Toss", myEspathra, myEspathra, 4),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [{ h: 31, a: 0, b: 0, c: 0, d: 0, s: 6 }],
        })
    })

    it("HPを増やすと耐えなくなる値があっても最小の組を返すこと", () => {
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Seismic-Toss",
                    attacker: real(myEspathra),
                    defender: { ...real(myEspathra), status: "poison" },
                    residualDamage: {},
                },
                myEspathra,
                3,
            ),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [{ h: 29, a: 0, b: 0, c: 0, d: 0, s: 6 }],
        })
    })

    it("あめのうるおいボディはどくのダメージを足さずに耐える組を返すこと", () => {
        const survivedUses = 2
        const vaporeon = plainBuild("Vaporeon", "Hydration")
        const { statPoints } = calculateSurvivalStatPoints(
            {
                moveId: "Earthquake",
                attacker: real(plainGarchomp),
                defender: { ...real(vaporeon), status: "poison" },
                weatherId: "Rain",
                residualDamage: {},
            },
            vaporeon,
            survivedUses,
        )
        expect(statPoints[0]).toStrictEqual({
            h: 0,
            a: 0,
            b: 19,
            c: 0,
            d: 0,
            s: 0,
        })
    })

    it("オボンのみは探すHPごとに発動のHPと回復量を決め直すこと", () => {
        const sitrusEspathra: Build = {
            ...myEspathra,
            sp: { h: 0, a: 0, b: 28, c: 0, d: 0, s: 6 },
            itemId: "Sitrus-Berry",
        }
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Seismic-Toss",
                    attacker: real(myEspathra),
                    defender: real(sitrusEspathra),
                },
                sitrusEspathra,
                5,
            ),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [{ h: 31, a: 0, b: 0, c: 0, d: 0, s: 6 }],
        })
    })

    it("イカサマの耐久調整は防御側のこうげきを入力のまま使うこと", () => {
        expect(
            survivalOf("Foul-Play", myEspathra, hdHippowdon, 5),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [
                { h: 0, a: 0, b: 6, c: 0, d: 32, s: 0 },
                { h: 3, a: 0, b: 2, c: 0, d: 32, s: 0 },
                { h: 8, a: 0, b: 0, c: 0, d: 32, s: 0 },
            ],
        })
    })

    it("急所の指定ですべての発を急所として探すこと", () => {
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Lumina-Crash",
                    attacker: real(myEspathra),
                    defender: real(carefulHippowdon),
                    isCritical: true,
                },
                carefulHippowdon,
                2,
            ),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [
                { h: 0, a: 0, b: 2, c: 0, d: 6, s: 0 },
                { h: 6, a: 0, b: 2, c: 0, d: 3, s: 0 },
                { h: 10, a: 0, b: 2, c: 0, d: 1, s: 0 },
                { h: 16, a: 0, b: 2, c: 0, d: 0, s: 0 },
            ],
        })
    })

    it("メガシンカしたポケモンはメガシンカ後の種族値で探すこと", () => {
        const aMegaKangaskhan: Build = {
            ...megaKangaskhan,
            sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 0 },
        }
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: megaPokemon(aMegaKangaskhan) as PokemonReal,
                },
                aMegaKangaskhan,
                2,
            ),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [
                { h: 0, a: 32, b: 5, c: 0, d: 0, s: 0 },
                { h: 1, a: 32, b: 3, c: 0, d: 0, s: 0 },
                { h: 3, a: 32, b: 1, c: 0, d: 0, s: 0 },
                { h: 7, a: 32, b: 0, c: 0, d: 0, s: 0 },
            ],
        })
    })

    it("防御を増やすと耐えなくなる値があってもどちらも減らせない組を返すこと", () => {
        const sitrusPikachu: Build = {
            pokemonId: "Pikachu",
            sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
            natureId: "Hardy",
            abilityId: "Speed-Boost",
            itemId: "Sitrus-Berry",
        }
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Lumina-Crash",
                    attacker: real(myEspathra),
                    defender: real(sitrusPikachu),
                },
                sitrusPikachu,
                2,
            ),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [
                { h: 0, a: 0, b: 0, c: 0, d: 27, s: 0 },
                { h: 2, a: 0, b: 0, c: 0, d: 25, s: 0 },
                { h: 3, a: 0, b: 0, c: 0, d: 23, s: 0 },
                { h: 6, a: 0, b: 0, c: 0, d: 21, s: 0 },
                { h: 8, a: 0, b: 0, c: 0, d: 19, s: 0 },
                { h: 11, a: 0, b: 0, c: 0, d: 17, s: 0 },
                { h: 13, a: 0, b: 0, c: 0, d: 16, s: 0 },
                { h: 16, a: 0, b: 0, c: 0, d: 14, s: 0 },
                { h: 18, a: 0, b: 0, c: 0, d: 12, s: 0 },
                { h: 21, a: 0, b: 0, c: 0, d: 11, s: 0 },
                { h: 22, a: 0, b: 0, c: 0, d: 9, s: 0 },
                { h: 26, a: 0, b: 0, c: 0, d: 8, s: 0 },
                { h: 27, a: 0, b: 0, c: 0, d: 7, s: 0 },
                { h: 30, a: 0, b: 0, c: 0, d: 5, s: 0 },
                { h: 32, a: 0, b: 0, c: 0, d: 4, s: 0 },
            ],
        })
    })

    it("みがわりの残りHPは探すHPごとに決め直すこと", () => {
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Lumina-Crash",
                    attacker: real(myEspathra),
                    defender: real(carefulHippowdon),
                    defenderState: { substitute: true },
                },
                carefulHippowdon,
                6,
            ),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [
                { h: 17, a: 0, b: 2, c: 0, d: 30, s: 0 },
                { h: 25, a: 0, b: 2, c: 0, d: 27, s: 0 },
                { h: 29, a: 0, b: 2, c: 0, d: 23, s: 0 },
            ],
        })
    })

    it("使用の回数の下限1で結果を返すこと", () => {
        expect(
            survivalOf("Lumina-Crash", myEspathra, carefulHippowdon, 1),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [{ h: 0, a: 0, b: 2, c: 0, d: 0, s: 0 }],
        })
    })

    it("こらえるの指定は1回目の使用をHP0の組でも耐えさせること", () => {
        expect(
            calculateSurvivalStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: real(hdHippowdon),
                    defenderState: { endured: true },
                },
                hdHippowdon,
                1,
            ),
        ).toStrictEqual({
            defenseStatKey: "b",
            statPoints: [{ h: 0, a: 0, b: 0, c: 0, d: 32, s: 0 }],
        })
    })

    it("変化技は耐久調整をHP0の組だけで満たすこと", () => {
        expect(
            survivalOf("Aqua-Ring", myEspathra, hdHippowdon, 5),
        ).toStrictEqual({
            defenseStatKey: "d",
            statPoints: [{ h: 0, a: 0, b: 2, c: 0, d: 0, s: 0 }],
        })
    })

    it("探さない能力の合計が66なら候補は(0,0)だけであること", () => {
        expect(
            survivalOf(
                "Zen-Headbutt",
                asMetagross,
                {
                    ...hdHippowdon,
                    sp: { h: 0, a: 32, b: 0, c: 2, d: 32, s: 0 },
                },
                3,
            ),
        ).toStrictEqual({ defenseStatKey: "b", statPoints: [] })
    })

    it("雨のポワルンの耐久調整はあまみずのすがたと同じ配分になること", () => {
        const HYDRO_CANNON_USES = 2
        const samurott = real(plainBuild("Samurott", "Torrent"))
        const spreadsOf = (pokemonId: Build["pokemonId"]) => {
            const castform = plainBuild(pokemonId, "Forecast")
            return calculateSurvivalStatPoints(
                {
                    moveId: "Hydro-Cannon",
                    attacker: samurott,
                    defender: real(castform),
                    weatherId: "Rain",
                },
                castform,
                HYDRO_CANNON_USES,
            )
        }
        const spreads = spreadsOf("Castform")
        expect(spreads.statPoints).not.toHaveLength(0)
        expect(spreads).toStrictEqual(spreadsOf("Rainy-Castform"))
    })
})

describe("能力ポイントの逆算: メトロノーム", () => {
    const TWO_USES = 2
    const metronomeGarchomp: Build = {
        ...plainBuild("Garchomp", "Rough-Skin"),
        itemId: "Metronome",
    }
    const input: CalculateDamageInput = {
        moveId: "Earthquake",
        attacker: real(metronomeGarchomp),
        defender: real(plainSnorlax),
    }

    it("耐久調整は、1回目と1.2倍の2回目の最大の和を耐える組を返すこと", () => {
        // 期待値は、使用ごとの最大のダメージの和を、すべての組の HP と比べて求めた。1 回目が続くものとして数えると (0, 1) と (2, 0) になる
        const { statPoints } = calculateSurvivalStatPoints(
            input,
            plainSnorlax,
            TWO_USES,
        )
        expect(statPoints.map(({ h, b }) => [h, b])).toStrictEqual([
            [0, 10],
            [4, 8],
            [6, 7],
            [10, 6],
            [12, 5],
            [17, 4],
            [19, 2],
            [23, 1],
            [26, 0],
        ])
    })

    it("火力調整は、1回目と1.2倍の2回目の最小の和で倒す能力ポイントを返すこと", () => {
        // 期待値は、使用ごとの最小のダメージの和を、すべての能力ポイントで HP と比べて求めた。1 回目が続くものとして数えると 26 になる
        expect(
            calculateKnockOutStatPoints(input, metronomeGarchomp, TWO_USES)
                .statPoints?.a,
        ).toBe(11)
    })
})

describe("能力ポイントの逆算: 技の途中でぶきようが無くなる攻撃側のメトロノーム", () => {
    const THREE_USES = 3
    const FIVE_USES = 5
    const plainCofagrigus = plainBuild("Cofagrigus", "Mummy")
    const bulkyCofagrigus: Build = {
        ...plainCofagrigus,
        sp: {
            ...plainCofagrigus.sp,
            h: MAXIMUM_STAT_POINT,
            b: MAXIMUM_STAT_POINT,
        },
    }
    const klutzLopunny: Build = {
        ...plainBuild("Lopunny", "Klutz"),
        itemId: "Metronome",
    }
    const strongLopunny: Build = {
        ...klutzLopunny,
        sp: { ...klutzLopunny.sp, a: MAXIMUM_STAT_POINT },
    }

    it("耐久調整は、使用ごとに倍率が上がる最大の和を耐える組を返すこと", () => {
        // 期待値は、使用ごとの最大のダメージの和を、すべての組の HP と比べて求めた。1 回目が続くものとして数えると (0, 4) と (3, 0) になる
        const { statPoints } = calculateSurvivalStatPoints(
            {
                moveId: "Triple-Axel",
                attacker: real(strongLopunny),
                defender: real(plainCofagrigus),
            },
            plainCofagrigus,
            THREE_USES,
        )
        expect(statPoints.map(({ h, b }) => [h, b])).toStrictEqual([
            [5, 23],
            [15, 13],
            [18, 9],
            [21, 4],
            [25, 0],
        ])
    })

    it("火力調整は、使用ごとに倍率が上がる最小の和で倒す能力ポイントを返すこと", () => {
        // 期待値は、使用ごとの最小のダメージの和を、すべての能力ポイントで HP と比べて求めた。1 回目が続くものとして数えると、どの能力ポイントでも倒せない
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Triple-Axel",
                    attacker: real(klutzLopunny),
                    defender: real(bulkyCofagrigus),
                },
                klutzLopunny,
                FIVE_USES,
            ).statPoints?.a,
        ).toBe(2)
    })
})

describe("calculateSurvivalStatPoints: 入力の検証", () => {
    const hippowdonInput: CalculateDamageInput = {
        moveId: "Lumina-Crash",
        attacker: real(myEspathra),
        defender: real(hdHippowdon),
    }

    it.each([0, 101, 1.5])("使用の回数%sは例外になること", (uses) => {
        expect(() =>
            calculateSurvivalStatPoints(hippowdonInput, hdHippowdon, uses),
        ).toThrow(`Invalid uses: ${uses}`)
    })

    it("急所率で混ぜる指定は例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                { ...hippowdonInput, isCriticalByChance: true },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid isCriticalByChance: true")
    })

    it("急所率で混ぜない指定は省略と同じであること", () => {
        expect(
            calculateSurvivalStatPoints(
                { ...hippowdonInput, isCriticalByChance: false },
                hdHippowdon,
                4,
            ),
        ).toStrictEqual(
            calculateSurvivalStatPoints(hippowdonInput, hdHippowdon, 4),
        )
    })

    it("耐久調整は防御側の現在のHPを受けないこと", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    ...hippowdonInput,
                    defender: { ...real(hdHippowdon), currentHp: 215 },
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid defenderCurrentHp: 215")
    })

    it("育成の性格が入力の実数値と合わなければ例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                { ...hippowdonInput, defender: real(carefulHippowdon) },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid build: realStats.b")
    })

    it("手で組んだ実数値は例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    ...hippowdonInput,
                    defender: {
                        ...real(hdHippowdon),
                        realStats: { ...real(hdHippowdon).realStats, h: 300 },
                    },
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid build: realStats.h")
    })

    it("能力ポイントの合計が66を超える育成は例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                hippowdonInput,
                {
                    ...hdHippowdon,
                    sp: { h: 32, a: 0, b: 3, c: 0, d: 32, s: 0 },
                },
                3,
            ),
        ).toThrow("Invalid sp total: 67")
    })

    it("未登録の性格は例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                hippowdonInput,
                { ...hdHippowdon, natureId: uncheckedId("Unknown") },
                3,
            ),
        ).toThrow("Invalid natureId: Unknown")
    })

    it("未登録のポケモンは例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    ...hippowdonInput,
                    defender: {
                        ...real(hdHippowdon),
                        pokemonId: uncheckedId("Unknown"),
                    },
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid pokemonId: Unknown")
    })

    it("未登録の技は例外になること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                { ...hippowdonInput, moveId: uncheckedId("Unknown") },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid moveId: Unknown")
    })

    it("使用の回数は急所率で混ぜる指定より先に見ること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                { ...hippowdonInput, isCriticalByChance: true },
                hdHippowdon,
                0,
            ),
        ).toThrow("Invalid uses: 0")
    })

    it("急所率で混ぜる指定は防御側の現在のHPより先に見ること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    ...hippowdonInput,
                    isCriticalByChance: true,
                    defender: { ...real(hdHippowdon), currentHp: 215 },
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid isCriticalByChance: true")
    })

    it("防御側の現在のHPは育成より先に見ること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    ...hippowdonInput,
                    defender: { ...real(carefulHippowdon), currentHp: 215 },
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid defenderCurrentHp: 215")
    })

    it("育成の食い違いは技の未登録より先に見ること", () => {
        expect(() =>
            calculateSurvivalStatPoints(
                {
                    moveId: uncheckedId("Unknown"),
                    attacker: real(myEspathra),
                    defender: real(carefulHippowdon),
                },
                hdHippowdon,
                3,
            ),
        ).toThrow("Invalid build: realStats.b")
    })
})

describe("calculateKnockOutStatPoints", () => {
    const knockOutOf = (
        moveId: MoveId,
        attacker: Build,
        defender: Build,
        uses: number,
    ) =>
        calculateKnockOutStatPoints(
            { moveId, attacker: real(attacker), defender: real(defender) },
            attacker,
            uses,
        )
    const foulPlayEspathra: Build = {
        ...myEspathra,
        sp: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 2 },
    }

    it("n回の使用までに確定で倒す最小の能力ポイントを返すこと", () => {
        expect(
            knockOutOf("Zen-Headbutt", asMetagross, hdHippowdon, 4),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 9, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    it("満たす値が無ければ配分をundefinedにすること", () => {
        expect(
            knockOutOf("Zen-Headbutt", asMetagross, hdHippowdon, 3),
        ).toStrictEqual({ attackStatKey: "a", statPoints: undefined })
    })

    it("ボディプレスは攻撃側のぼうぎょを探すこと", () => {
        expect(
            knockOutOf("Body-Press", hbCorviknight, hdHippowdon, 7),
        ).toStrictEqual({
            attackStatKey: "b",
            statPoints: { h: 32, a: 0, b: 15, c: 0, d: 2, s: 0 },
        })
    })

    it("イカサマは攻撃側のこうげきによらず0で満たすこと", () => {
        expect(
            knockOutOf("Foul-Play", foulPlayEspathra, hdHippowdon, 7),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 2 },
        })
    })

    it("イカサマで満たさなければ配分をundefinedにすること", () => {
        expect(
            knockOutOf("Foul-Play", foulPlayEspathra, hdHippowdon, 6),
        ).toStrictEqual({ attackStatKey: "a", statPoints: undefined })
    })

    it.each([
        [
            3,
            {
                attackStatKey: "a",
                statPoints: { h: 32, a: 0, b: 28, c: 0, d: 0, s: 6 },
            },
        ],
        [2, { attackStatKey: "a", statPoints: undefined }],
    ])("固定ダメージの技は%i回で0で満たすか無いかになること", (uses, expected) => {
        expect(
            knockOutOf("Seismic-Toss", myEspathra, csPikachu, uses),
        ).toStrictEqual(expected)
    })

    it("防御側の現在のHPから倒すこと", () => {
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: { ...real(hdHippowdon), currentHp: 180 },
                },
                asMetagross,
                3,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 29, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    describe("ダブルのドラゴンアロー", () => {
        const TWO_HITS = 2
        const TWO_USES = 2
        // 1 発の最小 92 の 2 回分で HP 183 に届くには、こうげき 183 が要る。
        // A 27 で 183、A 26 で 182 になる
        const ATTACK_POINTS_FOR_ONE_HIT = 27
        const ATTACK_POINTS_FOR_TWO_HITS = 0
        const dragapult: Build = {
            pokemonId: "Dragapult",
            sp: { h: 2, a: 32, b: 0, c: 0, d: 0, s: 32 },
            natureId: "Adamant",
            abilityId: "Clear-Body",
        }

        it.each([
            ["hitsの省略では1発", {}, ATTACK_POINTS_FOR_ONE_HIT],
            ["hits2では2発", { hits: TWO_HITS }, ATTACK_POINTS_FOR_TWO_HITS],
        ])("%sで数えて、2回で倒すこうげきを探すこと", (_, hits, a) => {
            expect(
                calculateKnockOutStatPoints(
                    {
                        moveId: "Dragon-Darts",
                        attacker: real(dragapult),
                        defender: real(plainGarchomp),
                        battleFormat: "doubles",
                        ...hits,
                    },
                    dragapult,
                    TWO_USES,
                ),
            ).toStrictEqual({
                attackStatKey: "a",
                statPoints: { ...dragapult.sp, a },
            })
        })
    })

    it("オボンのみの回復を数えて倒すこと", () => {
        expect(
            knockOutOf(
                "Zen-Headbutt",
                asMetagross,
                { ...hdHippowdon, itemId: "Sitrus-Berry" },
                5,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 9, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    it("1に丸まる確率を確定とみなさないこと", () => {
        expect(
            knockOutOf(
                "Seismic-Toss",
                myEspathra,
                { ...csPikachu, itemId: "Focus-Band" },
                100,
            ),
        ).toStrictEqual({ attackStatKey: "a", statPoints: undefined })
    })

    it("使用の回数の下限1で結果を返すこと", () => {
        expect(
            knockOutOf("Zen-Headbutt", asMetagross, hdHippowdon, 1),
        ).toStrictEqual({ attackStatKey: "a", statPoints: undefined })
    })

    it("特殊技は攻撃側のとくこうを探すこと", () => {
        expect(
            knockOutOf("Lumina-Crash", csPikachu, hdHippowdon, 10),
        ).toStrictEqual({
            attackStatKey: "c",
            statPoints: { h: 2, a: 0, b: 0, c: 15, d: 0, s: 32 },
        })
    })

    it("シェルアームズが入力の状態で物理技になると攻撃側のこうげきを探すこと", () => {
        expect(
            knockOutOf("Shell-Side-Arm", plainGarchomp, plainSnorlax, 1)
                .attackStatKey,
        ).toBe("a")
    })

    it("シェルアームズが入力の状態で特殊技になると攻撃側のとくこうを探すこと", () => {
        expect(
            knockOutOf("Shell-Side-Arm", plainGengar, plainSnorlax, 1)
                .attackStatKey,
        ).toBe("c")
    })

    it("変化技は火力調整を満たさないこと", () => {
        expect(
            knockOutOf("Aqua-Ring", asMetagross, hdHippowdon, 2),
        ).toStrictEqual({ attackStatKey: "c", statPoints: undefined })
    })

    it("どくの定数ダメージを重ねて倒すこと", () => {
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: { ...real(hdHippowdon), status: "poison" },
                    residualDamage: {},
                },
                asMetagross,
                4,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 0, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    it("あめのうるおいボディはどくのダメージを足さずに倒すこと", () => {
        const usesToKnockOut = 3
        const hbVaporeon: Build = {
            ...plainBuild("Vaporeon", "Hydration"),
            sp: { h: 32, a: 0, b: 32, c: 0, d: 0, s: 0 },
        }
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Earthquake",
                    attacker: real(plainGarchomp),
                    defender: { ...real(hbVaporeon), status: "poison" },
                    weatherId: "Rain",
                    residualDamage: {},
                },
                plainGarchomp,
                usesToKnockOut,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 0, a: 6, b: 0, c: 0, d: 0, s: 0 },
        })
    })

    it("こらえるの指定は1回目の使用では確定で倒せないこと", () => {
        const oneHpHippowdon = {
            ...real(hdHippowdon),
            realStats: { ...real(hdHippowdon).realStats, h: 1 },
        }
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: oneHpHippowdon,
                    defenderState: { endured: true },
                },
                asMetagross,
                1,
            ),
        ).toStrictEqual({ attackStatKey: "a", statPoints: undefined })
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: oneHpHippowdon,
                },
                asMetagross,
                1,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 0, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    it("急所の指定を火力調整でも重ねること", () => {
        expect(
            calculateKnockOutStatPoints(
                {
                    moveId: "Zen-Headbutt",
                    attacker: real(asMetagross),
                    defender: real(hdHippowdon),
                    isCritical: true,
                },
                asMetagross,
                4,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 2, a: 0, b: 0, c: 0, d: 0, s: 32 },
        })
    })

    it("おやこあいのダメおしは、2発目の威力が2倍になるので能力ポイント0で4回で倒せること", () => {
        // こうげき 145 で 1 回 43〜52 を与え、4 回の最小 172 が HP 166 以上になる
        const FOUR_USES = 4
        expect(
            knockOutOf(
                "Assurance",
                plainBuild("Mega-Kangaskhan", "Parental-Bond"),
                plainBuild("Dragonite", "Inner-Focus"),
                FOUR_USES,
            ),
        ).toStrictEqual({
            attackStatKey: "a",
            statPoints: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        })
    })
})

describe("calculateKnockOutStatPoints: 入力の検証", () => {
    const metagrossInput: CalculateDamageInput = {
        moveId: "Zen-Headbutt",
        attacker: real(asMetagross),
        defender: real(hdHippowdon),
    }

    it.each([0, 101, 1.5])("使用の回数%sは例外になること", (uses) => {
        expect(() =>
            calculateKnockOutStatPoints(metagrossInput, asMetagross, uses),
        ).toThrow(`Invalid uses: ${uses}`)
    })

    it("急所率で混ぜる指定は例外になること", () => {
        expect(() =>
            calculateKnockOutStatPoints(
                { ...metagrossInput, isCriticalByChance: true },
                asMetagross,
                3,
            ),
        ).toThrow("Invalid isCriticalByChance: true")
    })

    it("火力調整は攻撃側の育成を確かめること", () => {
        expect(() =>
            calculateKnockOutStatPoints(
                metagrossInput,
                { ...asMetagross, natureId: "Jolly" },
                4,
            ),
        ).toThrow("Invalid build: realStats.a")
    })
})

describe("能力ポイントの逆算: バトルスイッチ", () => {
    const ONE_USE = 1
    const modestAegislash = (
        pokemonId: Build["pokemonId"],
        c: number,
    ): Build => ({
        pokemonId,
        sp: { h: 32, a: 0, b: 0, c, d: 0, s: 0 },
        natureId: "Modest",
        abilityId: "Stance-Change",
    })
    const gardevoir = plainBuild("Gardevoir", "Synchronize")
    const inputOf = (attacker: Build): CalculateDamageInput => ({
        moveId: "Shadow-Ball",
        attacker: real(attacker),
        defender: real(gardevoir),
    })

    it.each<Build["pokemonId"]>([
        "Aegislash-Shield-Forme",
        "Blade-Aegislash",
    ])("%s のシャドーボールがサーナイトを1回で倒すとくこうの能力ポイントは32であること", (pokemonId) => {
        const attacker = modestAegislash(pokemonId, 0)
        expect(
            calculateKnockOutStatPoints(inputOf(attacker), attacker, ONE_USE),
        ).toStrictEqual({
            attackStatKey: "c",
            statPoints: { h: 32, a: 0, b: 0, c: 32, d: 0, s: 0 },
        })
    })

    it("サーナイトがシャドーボールを1回耐える能力ポイントの組が、2つのフォルムで一致すること", () => {
        const survivalOf = (pokemonId: Build["pokemonId"]) =>
            calculateSurvivalStatPoints(
                inputOf(modestAegislash(pokemonId, MAXIMUM_STAT_POINT)),
                gardevoir,
                ONE_USE,
            )
        const blade = survivalOf("Blade-Aegislash")
        // HP 143 で最大 170 を受けるので、能力ポイントを振らないと耐えない
        expect(blade.statPoints).not.toHaveLength(0)
        expect(blade.statPoints).not.toContainEqual(gardevoir.sp)
        expect(survivalOf("Aegislash-Shield-Forme")).toStrictEqual(blade)
    })
})

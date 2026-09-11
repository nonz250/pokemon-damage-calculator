import regulationsJson from "@/data/regulations.json"
import type { BattleFormat } from "@/domain/foundation"
import type { ItemId } from "@/domain/item"
import type { PokemonId } from "@/domain/pokemon"

export type RegulationId = string

export interface RegulationPeriod {
    start: string
    /** 終了日時。この日時ちょうどまで有効 */
    end: string
}

export interface SelectionRule {
    partySize: number
    pickCount: number
}

export interface Regulation {
    name: { ja: string; en: string }
    period: RegulationPeriod
    previousId?: RegulationId
    /** 解禁された ID。メガシンカはメガシンカ後の pokemonId を pokemons に入れる */
    added: { pokemons: PokemonId[]; items: ItemId[] }
    selection: Record<BattleFormat, SelectionRule>
}

export type Regulations = Record<string, Regulation>

export const REGULATION_IDS: readonly RegulationId[] =
    Object.keys(regulationsJson)

export const getRegulation = (
    regulationId: RegulationId,
): Regulation | undefined => {
    const regulations: Regulations = regulationsJson
    // Object.prototype 由来のキー("constructor" など)をレギュレーションとして拾わないため
    return Object.hasOwn(regulations, regulationId)
        ? regulations[regulationId]
        : undefined
}

export const getCurrentRegulationId = (
    date: Date,
): RegulationId | undefined => {
    const regulations: Regulations = regulationsJson
    const time = date.getTime()
    for (const [id, regulation] of Object.entries(regulations)) {
        if (
            Date.parse(regulation.period.start) <= time &&
            time <= Date.parse(regulation.period.end)
        )
            return id
    }
    return undefined
}

const collectAddedIds = (
    regulationId: RegulationId,
    pick: (regulation: Regulation) => readonly string[],
): Set<string> | undefined => {
    // 鎖の途中の欠落は下で例外にする。引数の未知 ID だけは undefined を返したいので先に分ける
    if (getRegulation(regulationId) === undefined) return undefined

    const ids = new Set<string>()
    const visited = new Set<RegulationId>()
    let currentId: RegulationId | undefined = regulationId
    while (currentId !== undefined) {
        if (visited.has(currentId))
            throw new Error(`Invalid regulation chain: ${currentId}`)
        visited.add(currentId)
        const regulation = getRegulation(currentId)
        if (regulation === undefined)
            throw new Error(`Invalid previousId: ${currentId}`)
        for (const id of pick(regulation)) ids.add(id)
        currentId = regulation.previousId
    }
    return ids
}

export const isPokemonUsable = (
    regulationId: RegulationId,
    pokemonId: PokemonId,
): boolean =>
    collectAddedIds(regulationId, (r) => r.added.pokemons)?.has(pokemonId) ??
    false

export const isItemUsable = (
    regulationId: RegulationId,
    itemId: ItemId,
): boolean =>
    collectAddedIds(regulationId, (r) => r.added.items)?.has(itemId) ?? false

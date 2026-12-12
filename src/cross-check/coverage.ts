import type { AbilityId } from "@/domain/ability"
import { getCatalog } from "@/domain/catalog"
import type { ItemId } from "@/domain/item"
import { getMoves, type MoveId } from "@/domain/move"
import type { NatureId } from "@/domain/nature"
import type { PokemonId } from "@/domain/pokemon"
import type { CommonEntries } from "./combination"
import {
    type AiRotomMoveInfo,
    type AiRotomPokemonInfo,
    compareEnglishName,
    compareMove,
    comparePokemon,
    type FieldDifference,
} from "./data-difference"
import type { McpClient } from "./mcp-client"
import { type EntityDifference, type EntityKind, entityKey } from "./outcome"

/** 突き合わせるマスターの種類。 */
export type CoverageKind = EntityKind | "nature"

/** 両方の計算が知っている範囲と、ai-rotom に無いもの、データの食い違い */
export interface Coverage {
    readonly common: CommonEntries
    /** pdc にあって ai-rotom で引けなかったものの日本語名 */
    readonly missing: Readonly<Record<CoverageKind, readonly string[]>>
    readonly entityDifferences: ReadonlyMap<string, EntityDifference>
}

const INFO_TOOLS: Readonly<Record<CoverageKind, string>> = {
    pokemon: "get_pokemon_info",
    move: "get_move_info",
    ability: "get_ability_info",
    item: "get_item_info",
    nature: "get_nature_info",
}

/** ai-rotom が名前を引けなかったときの文面。ほかの誤りは ai-rotom の不具合なので無いものにしない */
const NOT_FOUND_PATTERN = /見つかりません|使用できません/

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value)

const isPokemonInfo = (
    info: Record<string, unknown>,
): info is Record<string, unknown> & AiRotomPokemonInfo =>
    isRecord(info.baseStats) &&
    Array.isArray(info.types) &&
    Array.isArray(info.abilitiesJa) &&
    typeof info.weightkg === "number"

const isMoveInfo = (
    info: Record<string, unknown>,
): info is Record<string, unknown> & AiRotomMoveInfo =>
    typeof info.type === "string" &&
    typeof info.category === "string" &&
    (typeof info.basePower === "number" || info.basePower === null) &&
    typeof info.priority === "number" &&
    (typeof info.accuracy === "number" || info.accuracy === true)

const invalidInfo = (tool: string, info: Record<string, unknown>) =>
    new Error(`ai-rotom ${tool}: ${JSON.stringify(info)}`)

const nameOfInfo = (info: Record<string, unknown>, tool: string): string => {
    if (typeof info.name !== "string") throw invalidInfo(tool, info)
    return info.name
}

const differencesOf = (
    kind: CoverageKind,
    id: string,
    englishName: string,
    info: Record<string, unknown>,
): readonly FieldDifference[] => {
    const tool = INFO_TOOLS[kind]
    switch (kind) {
        case "pokemon":
            if (!isPokemonInfo(info)) throw invalidInfo(tool, info)
            return comparePokemon(id as PokemonId, info)
        case "move": {
            if (!isMoveInfo(info)) throw invalidInfo(tool, info)
            const move = getMoves(id as MoveId)
            if (move === undefined) throw new Error(`Invalid moveId: ${id}`)
            return compareMove(move, info)
        }
        case "ability":
        case "item":
            return compareEnglishName(englishName, nameOfInfo(info, tool))
        case "nature":
            return []
    }
}

/**
 * ja: pdc の各マスターを日本語名で ai-rotom に引き、両方が知っている範囲とデータの食い違いを集めます。ai-rotom が見つからないと返した名前は ai-rotom に無いものとし、ほかの誤りは例外にします。
 * en: Looks up each pdc entry in ai-rotom by its Japanese name and collects the common entries and data differences.
 */
export const resolveCoverage = async (client: McpClient): Promise<Coverage> => {
    const found: Record<CoverageKind, string[]> = {
        pokemon: [],
        move: [],
        ability: [],
        item: [],
        nature: [],
    }
    const missing: Record<CoverageKind, string[]> = {
        pokemon: [],
        move: [],
        ability: [],
        item: [],
        nature: [],
    }
    const entityDifferences = new Map<string, EntityDifference>()
    for (const kind of Object.keys(INFO_TOOLS) as CoverageKind[]) {
        const tool = INFO_TOOLS[kind]
        for (const { id, name } of getCatalog(kind)) {
            const { isError, text } = await client.callTool(tool, {
                name: name.ja,
            })
            if (isError) {
                if (!NOT_FOUND_PATTERN.test(text))
                    throw new Error(`ai-rotom ${tool}: ${text}`)
                missing[kind].push(name.ja)
                continue
            }
            const info: unknown = JSON.parse(text)
            if (!isRecord(info)) throw new Error(`ai-rotom ${tool}: ${text}`)
            found[kind].push(id)
            const differences = differencesOf(kind, id, name.en, info)
            if (kind !== "nature" && differences.length > 0)
                entityDifferences.set(entityKey(kind, id), {
                    kind,
                    id,
                    nameJa: name.ja,
                    differences,
                })
        }
    }
    return {
        common: {
            pokemonIds: found.pokemon as PokemonId[],
            moveIds: new Set(found.move as MoveId[]),
            abilityIds: new Set(found.ability as AbilityId[]),
            itemIds: found.item as ItemId[],
            natureIds: found.nature as NatureId[],
        },
        missing,
        entityDifferences,
    }
}

import naturesJson from "@/data/natures.json"
export type NatureId = keyof typeof naturesJson
export const isNatureId = (value: string): value is NatureId =>
    Object.hasOwn(naturesJson, value)
export type NatureModifier = 0.9 | 1.0 | 1.1

export interface Nature {
    name: { ja: string; en: string }
    increase: string /* "a" | "b" | "c" | "d" | "s" */ | null
    decrease: string /* "a" | "b" | "c" | "d" | "s" */ | null
}

export type Natures = Record<string, Nature>

export const getNatureModifiers = (id: NatureId) => {
    const natures: Natures = naturesJson
    // Object.prototype 由来のキー("constructor" など)をせいかくとして拾わないため
    const nature = isNatureId(id) ? natures[id] : undefined
    if (nature === undefined) return undefined
    return {
        h: getNatureModifier(nature, "h"),
        a: getNatureModifier(nature, "a"),
        b: getNatureModifier(nature, "b"),
        c: getNatureModifier(nature, "c"),
        d: getNatureModifier(nature, "d"),
        s: getNatureModifier(nature, "s"),
    }
}

export const getNatureModifier = (
    nature: Nature,
    statName: string,
): NatureModifier => {
    if (nature.increase === statName) return 1.1
    else if (nature.decrease === statName) return 0.9
    return 1.0
}

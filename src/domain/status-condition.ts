/** 状態依存の威力補正で判定できる状態異常。 */
export const STATUS_CONDITIONS = [
    "burn",
    "poison",
    "badly-poisoned",
    "paralysis",
    "sleep",
    "freeze",
] as const

export type StatusCondition = (typeof STATUS_CONDITIONS)[number]

export const isStatusCondition = (value: string): value is StatusCondition =>
    (STATUS_CONDITIONS as readonly string[]).includes(value)

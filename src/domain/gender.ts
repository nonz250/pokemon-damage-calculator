/** 性別。pokemons.json は性別比を持たないので、計算のたびに入力で受け取る */
export const GENDERS = ["male", "female", "genderless"] as const

export type Gender = (typeof GENDERS)[number]

export const isGender = (value: string): value is Gender =>
    (GENDERS as readonly string[]).includes(value)

/** 雄か雌か。無性別と省略（不明）はどちらも false になる */
export const isGendered = (gender?: Gender): boolean =>
    gender === "male" || gender === "female"

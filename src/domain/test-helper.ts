/**
 * 型検査済みの内部 API に不正な文字列を渡し、実行時の防御動作を確認する。
 * 通常の入力変換では各 `is*Id` 型ガードを使用すること。
 */
export const uncheckedId = <T extends string>(value: string): T =>
    value as unknown as T

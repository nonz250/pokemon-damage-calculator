import type { BattleFormat } from "@/domain/foundation"

export interface ScreenState {
    isReflect?: boolean
    isLightScreen?: boolean
    isAuroraVeil?: boolean
}

/** シングルバトルで壁が掛けるダメージ補正。 */
const SINGLES_SCREEN_MODIFIER = 2048 / 4096
/** ダブルバトルで壁が掛けるダメージ補正。 */
const DOUBLES_SCREEN_MODIFIER = 2732 / 4096

/** 壁の状態・技分類・対戦形式から最終ダメージ補正を取得する。 */
export const getScreenModifier = (
    screens: ScreenState,
    moveCategory: string,
    battleFormat?: BattleFormat,
): number => {
    // 壁は重ねて張れるが軽減は重複しない。該当を真偽に畳んでから倍率を 1 回だけ選ぶ
    const isBlocked =
        screens.isAuroraVeil === true ||
        (moveCategory === "physical"
            ? screens.isReflect === true
            : screens.isLightScreen === true)
    if (!isBlocked) return 1.0
    // 軽減率は技が何体に当たるかではなく対戦形式で決まる。単体技でもダブルなら 2732/4096
    return battleFormat === "doubles"
        ? DOUBLES_SCREEN_MODIFIER
        : SINGLES_SCREEN_MODIFIER
}

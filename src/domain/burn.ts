// タイプ・とくせい・接地を横断するため、ability.ts に置くと grounded.ts 経由で循環参照になる
import {
    burnsAttackerOnBodyHitByAbility,
    preventsBurnByAbility,
} from "@/domain/ability"
import type { ResolvedCombatContext } from "@/domain/combat-context"
import { isGrounded } from "@/domain/grounded"

/**
 * 技を本体が受けたときに、防御側のとくせいで攻撃側がやけどになるか判定する。
 * きのみですぐ治る場合も、やけどにはなるので true を返す
 */
export const isAttackerBurnedOnBodyHit = ({
    attacker,
    defender,
    terrainId,
    gravity,
    fieldWeatherId,
}: ResolvedCombatContext): boolean =>
    burnsAttackerOnBodyHitByAbility(defender.abilityId) &&
    attacker.status === undefined &&
    !attacker.types.includes("Fire") &&
    !preventsBurnByAbility(attacker.abilityId, { fieldWeatherId }) &&
    !(
        terrainId === "Misty-Terrain" &&
        isGrounded(attacker, attacker.abilityId, gravity === true)
    )

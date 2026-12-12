import path from "node:path"
import { defineConfig } from "vitest/config"

/** 検算 1 回の上限。ai-rotom を別のプロセスで動かし、数千件を順に計算する */
const CROSS_CHECK_TIMEOUT_MS = 600_000

// 既定の npm test に入れないため、検算は別の設定で *.cross-check.ts だけを動かす
export default defineConfig({
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "src"),
        },
    },
    test: {
        include: ["src/**/*.cross-check.ts"],
        testTimeout: CROSS_CHECK_TIMEOUT_MS,
    },
})

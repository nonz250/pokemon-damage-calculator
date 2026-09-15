import { defineConfig } from "tsdown"

export default defineConfig({
    entry: {
        index: "src/index.ts",
        cli: "src/cli.ts",
    },
    format: "esm",
    platform: "node",
    // package.json の main・types・bin に合わせて .js と .d.ts で出力する
    fixedExtension: false,
    dts: true,
    // 解決できない import は外部依存として出力に残り、ビルドは成功してしまうので、警告で止める
    failOnWarn: true,
    // tsc が JSON から作る型定義は CommonJS 形式で警告が出るが、ID 型は正しく出力される
    suppressWarnings: /src\/data\/[\w-]+\.json\.d\.ts uses CommonJS dts syntax/,
})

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
})

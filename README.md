# pokemon-damage-calculator

ポケモンチャンピオンズのダメージ計算機です。コマンドラインの `pdc` と、TypeScript のライブラリの両方で使えます。

## 概要

- 技のダメージ、確定数、倒せる確率を計算します
- 技を耐えるのに要る SP と、技で倒すのに要る SP を逆算します
- 実数値、各タイプから受ける倍率、行動順を調べられます
- ポケモンや技は、日本語名でも英語名でも指定できます
- 結果は JSON でも、英語でも出せます

ゲームのバージョン 1.3.0、レギュレーション M-D に対応しています。

AI に相談しながら計算したいときは、このライブラリを使っている [ai-rotom](https://github.com/nonz250/ai-rotom) を使えます。

## インストール

Node.js 26 以上が必要です。

コマンドとして使うときは、グローバルにインストールします。

```sh
npm install --global @nonz250/pokemon-damage-calculator
```

ライブラリとして使うときは、使う側のプロジェクトにインストールします。

```sh
npm install @nonz250/pokemon-damage-calculator
```

## クイックスタート

技、攻撃側、防御側を指定すると、ダメージと確定数が出ます。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --defender メタグロス --defender-ability クリアボディ
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
確定 2 発
急所率: 1/24（ランク 0）
```

1 行目は 16 通りの乱数ごとのダメージ、2 行目はダメージの範囲と、防御側の最大 HP に対する割合です。

インストールせずに試すときは、`pdc` の代わりに `npx @nonz250/pokemon-damage-calculator` と書きます。

## よく使うコマンド（使用例）

性格、SP、持ち物を指定してダメージを計算します。

```sh
pdc calc じしん \
  --attacker ガブリアス --attacker-nature いじっぱり --attacker-sp AS --attacker-item いのちのたま \
  --defender メタグロス --defender-sp HB
```

技を 1 回耐えるのに要る SP を逆算します。

```sh
pdc sp じしん --goal survive --turns 1 \
  --attacker ガブリアス --attacker-nature いじっぱり --attacker-sp AS \
  --defender メタグロス --defender-nature わんぱく
```

実数値を出します。

```sh
pdc stats ガブリアス --nature ようき --sp AS
```

各タイプから受ける倍率を出します。

```sh
pdc type ウォッシュロトム --ability ふゆう
```

ほかのコマンドは `pdc --help`、オプションは `pdc <コマンド> --help` で確かめられます。

技ごとの注意点、`pdc batch` の書き方、計算の前提などの詳しい説明は [docs/usage.md](./docs/usage.md) にあります。

## ライブラリとして利用する

```ts
import {
    calculateDamage,
    calculateKnockOut,
    createBuild,
    pokemon,
} from "@nonz250/pokemon-damage-calculator"

const attacker = pokemon(
    createBuild({
        pokemonId: "Garchomp",
        natureId: "Adamant",
        sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 32 },
        abilityId: "Rough-Skin",
    }),
)
const defender = pokemon(
    createBuild({
        pokemonId: "Metagross",
        natureId: "Hardy",
        sp: { h: 32, a: 0, b: 0, c: 0, d: 0, s: 0 },
        abilityId: "Clear-Body",
    }),
)
if (attacker === undefined || defender === undefined) throw new Error("Invalid build")

const rolls = calculateDamage({ moveId: "Earthquake", attacker, defender })
console.log(rolls.join(" "))
// 152 152 156 156 158 162 162 164 164 168 170 170 174 174 176 180

console.log(calculateKnockOut(rolls, defender.realStats.h))
// { guaranteedHits: 2, possibleHits: 2, possibleHitsProbability: 1 }
```

ライブラリでは、ポケモンや技を ID で指定します。ID は `pdc search pokemon ガブリアス` のように調べられます。

公開している関数と型は [src/index.ts](./src/index.ts) にあります。

## 著作権・商標

本プロジェクトはポケモンの**ファンメイドツール**です。
**ポケモンに関する著作権・商標権はすべて権利者に帰属します。**

- © Nintendo / Creatures Inc. / GAME FREAK Inc.
- © Pokémon.
- 「ポケットモンスター」「ポケモン」「Pokémon」および関連する名称・ロゴは、任天堂株式会社、株式会社クリーチャーズ、株式会社ゲームフリーク、株式会社ポケモンの商標または登録商標です。
- 「ポケモンチャンピオンズ」および本ツールが対象とするゲームタイトルは上記権利者の著作物です。

### 本プロジェクトの位置付け

- 本プロジェクトは**ファンメイド作品**であり、ポケモンの**公式商品ではありません**。
- 任天堂株式会社、株式会社ポケモン、株式会社クリーチャーズ、株式会社ゲームフリークは、本プロジェクトに関与していません。
- 本プロジェクトは対戦研究・個人利用を目的としており、**商用を目的とするものではありません**。

### ライセンスと権利尊重について

本プロジェクトのソースコードは下記「ライセンス」セクションのとおり MIT License で配布されますが、**利用・改変・再配布に際してはポケモンに関する著作権・商標権を最大限尊重してください**。

具体的には、次の行為を避けてください。

- ポケモンの公式ツール・公式サービスであるかのように誤認させる表示
- ポケモン関連の著作物（ゲーム画像・音声・ロゴ等）を権利者の許諾なく本プロジェクトに同梱すること
- 権利者の利益を損なう形での商用利用

権利者から連絡をいただいた場合は、速やかに対応します。

## ライセンス

本プロジェクトのソースコードは [MIT License](./LICENSE) で提供されます。
ただし前述のとおり、ポケモンに関する権利は MIT License の対象ではなく、各権利者に帰属します。

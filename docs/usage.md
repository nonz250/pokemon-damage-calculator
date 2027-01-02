# pokemon-damage-calculator の使い方

`pdc` とライブラリの詳しい使い方と、計算の前提をまとめています。概要とインストールの手順は [README.md](../README.md) にあります。

## 計算の前提

- レベルは 50、個体値は 31 で固定です
- テラスタルには対応していません
- 命中率は計算に含めません
- 確定数は、原則として 1 回目のダメージが続くものとして数えます

確定数の数え方の例外など、詳しい条件は[対応していないもの](#対応していないもの)にあります。

レベル、個体値、能力ポイント（SP）は、ポケモンチャンピオンズの仕様に合わせています。SP は各能力に 0〜32、合計 66 まで振れます。HP と、性格補正が掛からない能力では、1 SP で実数値が 1 上がります。性格補正が掛かる能力では、上昇補正なら 1〜2、下降補正なら 0〜1 上がります。

## 準備

### バージョンを確かめる

`pdc --version` は、`pdc` のバージョンと、対応しているゲームのバージョンとレギュレーションを出します。

```console
$ pdc --version
0.0.8 (データ: ゲーム 1.3.0、レギュレーション M-D)
```

### インストールせずに試す

`npx` で動かせます。パッケージ名の後ろに、`pdc` の後ろに書くコマンドとオプションをそのまま続けます。

```sh
npx @nonz250/pokemon-damage-calculator calc じしん --attacker ガブリアス --defender メタグロス
```

### ソースから動かす

clone してビルドすると、公開前の変更も試せます。

```sh
git clone https://github.com/nonz250/pokemon-damage-calculator.git
cd pokemon-damage-calculator
npm ci
npm run build
npm link
```

`npm link` で `pdc` コマンドが使えるようになります。グローバルに入れたくないときは、`pdc` の代わりに `node dist/cli.js` で動かせます。

## CLI の使い方

### コマンド

| コマンド | 引数 | 説明 |
|---|---|---|
| `pdc calc` | 技 | 技 1 回のダメージと確定数を計算します |
| `pdc batch` | なし | JSON ファイルに書いた攻撃側の技を、防御側の全員に対してまとめて計算します |
| `pdc sp` | 技 | 技を耐える、または技で倒すのに要る SP を逆算します |
| `pdc stats` | ポケモン | 実数値を出します |
| `pdc type` | ポケモンとタイプ | ポケモンが受ける倍率を、攻撃のタイプごとに出します |
| `pdc search` | 種類と語 | ID・日本語名・英語名の一部から ID を探します |
| `pdc confusion` | ポケモン | 混乱したときの自傷ダメージを計算します |

オプションはコマンドごとに多くあるので、ここではよく使うものに絞って紹介します。すべてのオプションは `pdc <コマンド> --help` で確かめてください。たとえば `pdc stats --help` は次のように出ます。

```console
$ pdc stats --help
使い方: pdc stats [options] <pokemonId>

育成したポケモンの実数値を出す。

引数:
  pokemonId              ポケモンの ID。

オプション:
  --nature <natureId>    性格の ID。(既定: "Hardy")
  --sp <sp>              能力ポイント。h,a,b,c,d,s の 6 つの値を 0,32,0,0,2,32
                         のように並べるか、a32,s32,d2 のように振る能力の文字と値
                         だけを書き、書かなかった能力は 0 にする。プリセット AS
                         (a32,s32,h2)、CS (c32,s32,h2)、HA (h32,a32,b2)、HC
                         (h32,c32,b2)、HB (h32,b32,d2)、HD (h32,d32,b2) も使え
                         る。プリセットの残りの 2 は、AS+B2、HB+S2 のように + と
                         振っていない能力の文字と値を添えると振り先を変えられ
                         る。(既定: "0,0,0,0,0,0")
  --ability <abilityId>  特性の ID。省くと持てる特性の 1 つ目で計算し、none を渡
                         すと特性なしで計算する。
  --json                 結果とエラーを JSON で出す。
  -h, --help             ヘルプを出す。

全体のオプション:
  -V, --version          CLI とデータの版を出す。
  --lang <lang>          表示の言語。ja か en。省くと環境変数 PDC_LANG の値を使
                         い、それも無ければ ja にする。
```

オプションはコマンド名の後ろに書きます。`pdc --json calc …` のようにコマンド名の前に書くと、`オプション '--json' が見つからない` の誤りで失敗します。[表示の言語](#表示の言語)の `--lang` だけは、コマンド名の前にも書けます。

### 名前の指定

ポケモン・技・特性・持ち物・性格・天候・フィールド・タイプは、日本語名・英語名・ID のどれでも指定できます。ひらがなとカタカナ、大文字と小文字、空白や記号の違いは無視します。次の 3 つは同じ計算です。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --defender メタグロス --defender-ability クリアボディ
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
確定 2 発
急所率: 1/24（ランク 0）
$ pdc calc earthquake --attacker garchomp --attacker-ability "rough skin" --defender "META GROSS" --defender-ability clear-body
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
確定 2 発
急所率: 1/24（ランク 0）
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --defender めたぐろす --defender-ability くりあぼでぃ
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
確定 2 発
急所率: 1/24（ランク 0）
```

登録されていない名前を指定すると、近い候補を出します。

```console
$ pdc calc じしん --attacker Charizard-Mega-Y --defender メタグロス
ポケモンが見つからない: Charizard-Mega-Y（候補: メガリザードンY）
```

特性を省略すると、`pdc type` を除いて、そのポケモンの 1 つ目の特性で計算します。持てる特性が 2 つ以上あるときは、`calc`・`sp`・`batch` が計算に使った特性と持てる特性を標準エラーに出します。

```console
$ pdc calc じしん --attacker ガブリアス --defender メタグロス
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
確定 2 発
急所率: 1/24（ランク 0）
情報: 攻撃側のガブリアスは特性が指定されていないので、1 つ目の特性のすながくれで計算した（持てる特性: すながくれ、さめはだ）。
情報: 防御側のメタグロスは特性が指定されていないので、1 つ目の特性のクリアボディで計算した（持てる特性: クリアボディ、ライトメタル）。
```

特性なしで計算するときは、特性に `none` を渡します。そのポケモンが持てない特性を指定すると、計算したうえで標準エラーに警告を出します。

### 性格・SP・持ち物

SP は `h,a,b,c,d,s` の順に 6 つ並べます。`a32,s32` のように振った能力だけを能力の文字と値で書くこともでき、書かなかった能力は 0 になります。`AS`・`CS`・`HA`・`HC`・`HB`・`HD` のプリセットも使え、内訳は `--help` に出ます。プリセットの残りの 2 は、`AS+B2`・`HB+S2` のように `+` と能力の文字と値を添えると振り先を変えられます。プリセットで 32 振った能力には重ねられず、2 か所に分けたいときは `a32,s32,h1,d1` のように部分指定で書きます。`--turns` を付けると、その回数の使用までに倒せる確率も出します。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-nature いじっぱり --attacker-sp 0,32,0,0,0,32 --attacker-ability さめはだ --attacker-item いのちのたま --defender メタグロス --defender-sp 32,0,0,0,0,0 --defender-ability クリアボディ --turns 2
198 198 203 203 205 211 211 213 213 218 221 221 226 226 229 234
198 - 234 (105.9% - 125.1%)
確定 1 発
2 回の使用までに倒せる確率: 100.0%
急所率: 1/24（ランク 0）
```

### メガシンカと天候

メガシンカは、持ち物にメガストーンを指定して表します。メガストーンを持たせると、特性はメガシンカ後のものになり、特性を省略しても標準エラーには何も出ません。特性に `none` を渡したときは、メガシンカしても特性なしのままです。リザードナイトY ならひでりです。天候は特性で起きるものも `--weather` で指定します。

```console
$ pdc calc かえんほうしゃ --attacker リザードン --attacker-item リザードナイトY --attacker-nature ひかえめ --attacker-sp 0,0,0,32,0,32 --defender メタグロス --defender-ability クリアボディ --weather にほんばれ
320 326 330 332 338 342 344 348 354 356 360 362 368 372 374 380
320 - 380 (206.5% - 245.2%)
確定 1 発
急所率: 1/24（ランク 0）
```

### フィールド

```console
$ pdc calc 10まんボルト --attacker ライチュウ --attacker-ability ひらいしん --defender ペリッパー --defender-ability あめふらし --terrain エレキフィールド
324 328 328 336 336 340 348 348 352 360 360 364 372 372 376 384
324 - 384 (240.0% - 284.4%)
確定 1 発
急所率: 1/24（ランク 0）
```

### 場のほかのポケモンのフェアリーオーラ

ダブルバトルで攻撃側の味方などがフェアリーオーラを持っている場合は、`--fairy-aura-on-field` を付けてください。  
フェアリー技の威力が約 1.33 倍になります。  
`calc`・`sp`・`batch` で使えます。

```console
$ pdc calc ムーンフォース --attacker サーナイト --attacker-ability シンクロ --attacker-nature ひかえめ --attacker-sp c32 --defender ガブリアス --defender-ability さめはだ --battle-format doubles --fairy-aura-on-field
264 266 270 272 276 278 282 284 288 290 294 296 300 302 306 312
264 - 312 (144.3% - 170.5%)
確定 1 発
急所率: 1/24（ランク 0）
```

※ 攻撃側か防御側がフェアリーオーラを持っている場合は、付ける必要はありません。付けても倍率が掛かるのは 1 回だけです。

### 攻撃側の味方のきんちょうかん

ダブルバトルで攻撃側の味方がきんちょうかんを持っている場合は、`--unnerve-ally` を付けてください。  
防御側の半減きのみや回復のきのみが発動しないものとして計算します。  
`calc`・`sp`・`batch` で使えます。

```console
$ pdc calc つじぎり --attacker マニューラ --attacker-ability プレッシャー --attacker-nature いじっぱり --attacker-sp a32 --defender メタグロス --defender-ability クリアボディ --defender-item ナモのみ --battle-format doubles --unnerve-ally
102 102 102 104 104 108 108 108 110 110 114 114 114 116 116 120
102 - 120 (65.8% - 77.4%)
確定 2 発
急所率: 1/8（ランク +1）
```

※ 攻撃側がきんちょうかんを持っている場合は、付ける必要はありません。

### 2 匹で同じ相手を攻撃する計算

ダブルバトルで 2 匹が同じターンに同じ相手を攻撃したときの、ダメージと倒せる確率を計算します。  
技と `--attacker` を、攻撃する順に 2 つずつ書いてください。  
`calc` で使えます。

```console
$ pdc calc じしん ねっぷう --attacker ガブリアス --attacker-ability さめはだ --attacker リザードン --attacker-ability もうか --defender メタグロス --defender-ability クリアボディ --defender-sp h32 --battle-format doubles
1. ガブリアスのじしん: 84 - 102 (44.9% - 54.5%)
2. リザードンのねっぷう: 96 - 114 (51.3% - 61.0%)
合計: 180 - 216 (96.3% - 115.5%)
2 匹の攻撃で倒せる確率: 88.7%
```

オプションを掛ける相手は、次のとおりです。

| オプション | 掛ける相手 |
|---|---|
| `--attacker-tailwind` を除く `--attacker-` で始まるもの、`--helping-hand`、`--critical`、`--hits`、`--lone-target` など、攻撃側の 1 匹に関わるもの | 直前に書いた `--attacker` のポケモン |
| 防御側のオプション、天候や壁など場のオプション、`--attacker-tailwind` | 2 匹の両方。どこに書いても結果は同じ |

2 匹の特性のうち、フェアリーオーラ、はがねのせいしん、プラス、マイナス、ノーてんき、きんちょうかんは、オプションを付けなくてももう片方の攻撃に反映します。  
1 匹目の攻撃で変わった残り HP や持ち物などは 2 匹目の計算に引き継ぎ、引き継がないものがあるときは前提の行を出します。  
詳しくは、[ライブラリの 2 匹の集中攻撃](#2-匹の集中攻撃)を見てください。

`--json` を付けたときのキーは、1 匹の計算と違います。

| キー | 内容 |
|---|---|
| `attacks` | 攻撃する順に並べた 1 匹ずつの結果。攻撃側の `attacker`、技の `moveId`、ダメージの範囲の `damage` を持ちます。攻撃するときに姿が変わるポケモンでは `attackForm` も入ります |
| `defender` | 防御側 |
| `total` | 2 匹のダメージの合計の範囲 |
| `knockOutProbability` | 2 匹の攻撃で倒せる確率。0 から 1 までの数 |
| `premises` | 前提の ID の配列。前提が無ければ空 |

- `--battle-format` を省くと、ダブルバトルとして計算します。`singles` はエラーになります
- 次のオプションは一緒に使えません。付けるとエラーになります
    - `--turns`、`--critical-by-chance`、`--defender-move`
    - `--residual-damage`、`--stealth-rock`、`--spikes`、`--defender-toxic-turns`、`--defender-bound`、`--defender-bound-turns`、`--defender-attacks`、`--defender-contacts`
- 1 匹の計算で出る次の項目は出しません
    - 乱数ごとのダメージ、確定数、急所率
    - シェルアームズのように物理か特殊かが変わる技の分類
    - 効果の無い技の「効果なし」。ダメージは 0 - 0 になります
- 1 匹目の技の範囲に 2 匹目がいる場合は、減ったあとの HP を 2 匹目の `--attacker-current-hp` で渡してください

### ランク

ランクは `a,b,c,d,s` の順に 5 つ並べます。次の例は、いかくで攻撃が 1 段階下がったガブリアスです。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --attacker-ranks -1,0,0,0,0 --defender メタグロス --defender-ability クリアボディ
78 78 78 80 80 80 84 84 84 86 86 86 90 90 90 92
78 - 92 (50.3% - 59.4%)
確定 2 発
急所率: 1/24（ランク 0）
```

### 分類が変わる技

シェルアームズは、物理技として計算した値が特殊技として計算した値より大きければ物理技になり、相手に接触します。比べる値には能力のランクだけを反映し、特性や持ち物の補正は入れません。2 つの値が等しいと実機では分類がランダムに決まりますが、`pdc` は特殊技として計算します。計算に使った分類は急所率の行の前に出し、`--json` では `moveCategory` に入れます。

```console
$ pdc calc シェルアームズ --attacker ガラルヤドラン --attacker-ability マイペース --defender カビゴン --defender-ability めんえき
72 73 73 75 75 76 76 78 79 79 81 81 82 82 84 85
72 - 85 (30.6% - 36.2%)
確定 4 発 / 乱数 3 発 (50.4%)
分類: 物理
急所率: 1/24（ランク 0）
$ pdc calc シェルアームズ --attacker ガラルヤドラン --attacker-ability マイペース --attacker-ranks 0,0,2,0,0 --defender カビゴン --defender-ability めんえき
94 96 97 99 99 100 102 103 103 105 106 108 108 109 111 112
94 - 112 (40.0% - 47.7%)
確定 3 発
分類: 特殊
急所率: 1/24（ランク 0）
```

### 攻撃するときに姿が変わるポケモン

特性がバトルスイッチのギルガルドは、攻撃技を使う前にブレードフォルムへ変わります。攻撃側にシールドフォルムを指定しても、ブレードフォルムの種族値で計算します。`calc`・`sp`・`batch` は、姿を変えて計算したことを標準エラーに出します。`calc` の `--json` では、計算に使った姿と実数値を `attackForm` に入れます。防御側は指定した姿で技を受けます。

```console
$ pdc calc シャドーボール --attacker "ギルガルド(シールドフォルム)" --attacker-nature ひかえめ --attacker-sp HC --defender サーナイト --defender-ability シンクロ
144 146 146 150 150 152 152 156 158 158 162 162 164 164 168 170
144 - 170 (100.7% - 118.9%)
確定 1 発
急所率: 1/24（ランク 0）
情報: 攻撃側のギルガルド(シールドフォルム)は、バトルスイッチでギルガルド(ブレードフォルム)に変わって攻撃するものとして計算した。
```

### トリプルアクセルの当たる回数

トリプルアクセルは 3 回の攻撃のそれぞれに命中判定があり、外れるとそこで終わります。`--hits` に 1〜3 を渡すと、その回数だけ当たったときのダメージを計算します。省くと 3 発とも当たるものとして計算し、`calc`・`sp`・`batch` はそのことを標準エラーに出します。`batch` の `--hits` は計算するすべての技に掛かるので、指定した回数を受け付けない技が混ざると入力の誤りになります。

```console
$ pdc calc トリプルアクセル --attacker マニューラ --attacker-nature いじっぱり --attacker-sp a32 --attacker-ability プレッシャー --defender ニンフィア --defender-ability メロメロボディ
152 155 157 159 160 162 164 165 167 169 170 173 175 177 178 182
152 - 182 (89.4% - 107.1%)
確定 2 発 / 乱数 1 発 (30.0%)
急所率: 1/24（ランク 0）
情報: 攻撃側のマニューラのトリプルアクセルは当たる回数が指定されていないので、3 発とも当たる前提で計算した。
```

### 威力が 2 倍になることがある技

きまぐレーザーは、30% の確率で威力が 2 倍になります。`--power-doubled` を渡すと、2 倍になったときのダメージを計算します。省くと 2 倍にならないものとして計算します。`calc`・`sp`・`batch` は、どちらの前提で計算したかを標準エラーに出します。

```console
$ pdc calc きまぐレーザー --attacker カミツオロチ --attacker-ability さいせいりょく --attacker-nature ひかえめ --attacker-sp HC --defender ガブリアス --defender-ability さめはだ --defender-sp AS
164 164 168 170 170 174 176 176 180 182 182 186 188 188 192 194
164 - 194 (88.6% - 104.9%)
確定 2 発 / 乱数 1 発 (31.3%)
急所率: 1/24（ランク 0）
情報: 攻撃側のカミツオロチのきまぐレーザーは威力が 2 倍になることがあるが、指定されていないので、2 倍にならない前提で計算した。
$ pdc calc きまぐレーザー --attacker カミツオロチ --attacker-ability さいせいりょく --attacker-nature ひかえめ --attacker-sp HC --defender ガブリアス --defender-ability さめはだ --defender-sp AS --power-doubled
324 330 332 336 338 344 348 350 356 360 362 366 372 374 378 384
324 - 384 (175.1% - 207.6%)
確定 1 発
急所率: 1/24（ランク 0）
情報: 攻撃側のカミツオロチのきまぐレーザーは、2 回目以降の使用も威力が 2 倍になる前提で計算した。
```

確定数は、2 回目以降の使用も 1 回目と同じ威力で数えます。30% の確率は、確定数にも倒せる確率にも含めません。

2 倍にならない技に `--power-doubled` を渡すと、入力の誤りになります。`batch` では計算するすべての技に掛かるので、攻撃側の `moves` にきまぐレーザーだけを書きます。`moves` を省くと、覚える攻撃技をすべて計算するので、入力の誤りになります。

### 力をためるときに能力が上がる技

メテオビームとエレクトロビームは、力をためるときにとくこうが 1 段階上がってから攻撃します。`--attacker-ranks` には力をためる前のランクを渡します。上がる分は計算に入るので、自分で +1 を足すと 2 段階上がった値になります。確定数は、使うたびにとくこうがもう 1 段階上がるものとして数えます。次の例は、とくこうランク 0 のブリジュラスのメテオビームで、ダメージは +1 の値になり、2 回目からは +2、+3 と上がったとくこうで数えます。

```console
$ pdc calc メテオビーム --attacker ブリジュラス --attacker-ability じきゅうりょく --defender カバルドン --defender-ability すなおこし
53 54 54 55 56 56 57 57 58 59 59 60 61 61 62 63
53 - 63 (29.0% - 34.4%)
確定 3 発
急所率: 1/24（ランク 0）
```

### 行動順

`--defender-move` に防御側の技を指定すると、両者の優先度と素早さ、攻撃側が先に動く確率を出します。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-nature ようき --attacker-sp 0,32,0,0,0,32 --attacker-ability さめはだ --defender メタグロス --defender-ability クリアボディ --defender-move バレットパンチ
138 140 140 144 144 146 150 150 152 152 156 156 158 158 162 164
138 - 164 (89.0% - 105.8%)
確定 2 発 / 乱数 1 発 (37.5%)
急所率: 1/24（ランク 0）
優先度: 攻撃側 0 / 防御側 +1
素早さ: 攻撃側 169 / 防御側 90
攻撃側が防御側より先に動く確率: 0.0%
```

### SP の逆算

`pdc sp` は `--goal` と `--turns` で目的を決めます。`--goal survive` は防御側が技を耐える H と B の SP の組み合わせを出します。特殊技なら B の代わりに D です。`--goal knock-out` は攻撃側が技で倒すのに要る SP を出します。

```console
$ pdc sp じしん --goal survive --turns 1 --attacker ガブリアス --attacker-nature いじっぱり --attacker-sp 0,32,0,0,0,32 --attacker-ability さめはだ --defender メタグロス --defender-nature わんぱく --defender-ability クリアボディ
1 回の使用まで確定で耐える H と B の能力ポイント
H 0 + B 11 = 11
H 2 + B 8 = 10
H 4 + B 5 = 9 (最小)
H 8 + B 2 = 10
H 10 + B 0 = 10
$ pdc sp じしん --goal knock-out --turns 1 --attacker ガブリアス --attacker-nature いじっぱり --attacker-ability さめはだ --attacker-item いのちのたま --defender メタグロス --defender-sp 32,0,0,0,0,0 --defender-ability クリアボディ
1 回の使用までに確定で倒す A の能力ポイント: 21
```

### 実数値・混乱・検索

```console
$ pdc stats ガブリアス --nature ようき --sp 0,32,0,0,0,32 --ability さめはだ
H 183
A 182
B 115
C  90
D 105
S 169
$ pdc confusion ガブリアス
20 20 20 21 21 21 21 22 22 22 22 23 23 23 23 24
20 - 24 (10.9% - 13.1%)
確定 10 発 / 乱数 8 発 (0.5%)
$ pdc search pokemon ガブ
Garchomp	ガブリアス	Garchomp
Mega-Garchomp	メガガブリアス	Mega Garchomp
Mega-Garchomp-Z	メガガブリアスZ	Mega Garchomp Z
Mega-Chesnaught	メガブリガロン	Mega Chesnaught
```

### 各タイプから受ける倍率

`pdc type` は、ポケモンが攻撃のタイプから受ける倍率を出します。`--ability` を付けると、特性で無効になる効果と、ダメージが増減する効果を倍率に含めます。特性を省くとタイプの相性だけの倍率になり、1 つ目の特性では補いません。

```console
$ pdc type ウォッシュロトム じめん --ability ふゆう
じめん: 0 倍
$ pdc type ウォッシュロトム じめん
じめん: 2 倍
```

タイプを省くと、18 タイプすべての倍率を出します。

```console
$ pdc type カビゴン --ability あついしぼう
ノーマル: 1 倍
ほのお: 0.5 倍
みず: 1 倍
でんき: 1 倍
くさ: 1 倍
こおり: 0.5 倍
かくとう: 2 倍
どく: 1 倍
じめん: 1 倍
ひこう: 1 倍
エスパー: 1 倍
むし: 1 倍
いわ: 1 倍
ゴースト: 0 倍
ドラゴン: 1 倍
あく: 1 倍
はがね: 1 倍
フェアリー: 1 倍
```

次の効果は倍率に含めません。

- HP が満タンのときのマルチスケイルや、もふもふの接触技の半減のように、攻撃のタイプ以外の条件で決まる特性の効果
- 半減きのみなどの持ち物の効果
- 天候、フィールド、攻撃側の特性の効果

### まとめて計算する

`pdc batch` は、攻撃側と防御側を JSON ファイルで受け取り、攻撃側の技を防御側の全員に対して計算します。`sp` は文字列のほか、6 つの数の配列や、`h`・`a`・`b`・`c`・`d`・`s` をキーにしたオブジェクトでも書けます。オブジェクトで省いた能力は 0 です。

<details>
<summary>attackers.json と defenders.json</summary>

```json
[
  { "pokemonId": "ガブリアス", "natureId": "いじっぱり", "sp": [0, 32, 0, 0, 0, 32], "abilityId": "さめはだ", "moves": ["じしん", "げきりん"] }
]
```

```json
[
  { "pokemonId": "メタグロス", "sp": { "h": 32 }, "abilityId": "クリアボディ" },
  { "pokemonId": "サーフゴー", "sp": { "h": 32, "d": 32 }, "abilityId": "おうごんのからだ" }
]
```

</details>

```console
$ pdc batch --attackers attackers.json --defenders defenders.json
attackers[0] ガブリアス → defenders[0] メタグロス
じしん: 152 - 180 (81.3% - 96.3%) 確定 2 発
げきりん: 45 - 54 (24.1% - 28.9%) 確定 5 発 / 乱数 4 発 (97.6%)

attackers[0] ガブリアス → defenders[1] サーフゴー
じしん: 198 - 234 (102.1% - 120.6%) 確定 1 発
げきりん: 59 - 69 (30.4% - 35.6%) 確定 4 発 / 乱数 3 発 (36.9%)
```

### 表示の言語

結果・情報・警告・エラー・ヘルプの文は日本語で出します。`--lang en` を付けるか、環境変数 `PDC_LANG=en` を設定すると英語で出します。両方あるときは `--lang` を優先します。`--lang` は、ほかのオプションと違ってコマンド名の前に書いても効きます。`ja`・`en` 以外の値を渡すと、使える値を示して終了コード 1 で止まります。各コマンドのヘルプの「全体のオプション」にも `--lang` が載っています。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --defender メタグロス --defender-ability クリアボディ --lang en
116 116 120 120 120 122 122 126 126 128 128 132 132 134 134 138
116 - 138 (74.8% - 89.0%)
guaranteed 2HKO
Critical hit chance: 1/24 (stage 0)
```

### JSON で出す

`--json` を付けると、結果を JSON 1 行で出します。

```console
$ pdc calc じしん --attacker ガブリアス --attacker-ability さめはだ --defender メタグロス --defender-ability クリアボディ --json
{"attacker":{"pokemonId":"Garchomp","types":["Dragon","Ground"],"natureId":"Hardy","sp":{"h":0,"a":0,"b":0,"c":0,"d":0,"s":0},"abilityId":"Rough-Skin","itemId":null,"realStats":{"h":183,"a":150,"b":115,"c":100,"d":105,"s":122}},"defender":{"pokemonId":"Metagross","types":["Steel","Psychic"],"natureId":"Hardy","sp":{"h":0,"a":0,"b":0,"c":0,"d":0,"s":0},"abilityId":"Clear-Body","itemId":null,"realStats":{"h":155,"a":155,"b":150,"c":115,"d":110,"s":90}},"typeEffectiveness":2,"rolls":[116,116,120,120,120,122,122,126,126,128,128,132,132,134,134,138],"summary":{"minDamage":116,"maxDamage":138,"minDamageRatio":0.7483870967741936,"maxDamageRatio":0.8903225806451613,"minRemainingHp":17,"maxRemainingHp":39},"knockOut":{"guaranteedHits":2,"possibleHits":2,"possibleHitsProbability":1},"critical":{"kind":"chance","stage":0,"chance":{"criticals":1,"outOf":24}}}
```

## ライブラリとして使う

[README.md のインストール](../README.md#インストール)の手順で、使う側のプロジェクトに入れます。

ライブラリは名前の表記揺れを吸収しません。名前から ID を引くときは、`getCatalog` の一覧から名前が一致するものを探します。

```ts
import {
    calculateDamage,
    calculateKnockOut,
    createBuild,
    getCatalog,
    isPokemonId,
    pokemon,
} from "@nonz250/pokemon-damage-calculator"

const findPokemonId = (name: string) => {
    const id = getCatalog("pokemon").find((entry) => entry.name.ja === name)?.id
    if (id === undefined || !isPokemonId(id)) throw new Error(`Unknown pokemon: ${name}`)
    return id
}

const attacker = pokemon(
    createBuild({
        pokemonId: findPokemonId("ガブリアス"),
        sp: { h: 0, a: 32, b: 0, c: 0, d: 0, s: 32 },
        natureId: "Adamant",
        abilityId: "Rough-Skin",
    }),
)
const defender = pokemon(
    createBuild({
        pokemonId: findPokemonId("メタグロス"),
        sp: { h: 32, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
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

`createBuild` は特性を省略でき、そのときはポケモンの 1 つ目の特性を使います。持てる特性の一覧は `getPokemonAbilities` で引けます。特性を省略して登録されていないポケモンの ID を渡すと、`createBuild` は例外を投げます。

メテオビームとエレクトロビームでは、攻撃側の `ranks` に力をためる前のランクを渡します。ためるときに上がるとくこうは `calculateDamage` が計算に入れます。乱数 16 個を `calculateKnockOut` に渡すと、どの使用も同じダメージとして数えます。使うたびに上がるとくこうを確定数に入れるときは、`calculateKnockOutDamage` の結果を `calculateKnockOut` に渡します。持ち物のメトロノームで、使うたびに上がる倍率を確定数に入れるときも同じです。マルチスケイルや半減きのみのように、本体には最初の 1 発だけ掛かる効果も、乱数 16 個を渡すとどの使用にも掛かるので、同じように `calculateKnockOutDamage` を使います。

きまぐレーザーの威力が 2 倍になったときのダメージは、`isPowerDoubled` に `true` を渡して計算します。省略すると 2 倍にならないものとして計算します。2 倍にならない技に `true` を渡すと例外を投げます。技の威力が確率で 2 倍になるかは、`getMoves` で引いた技を `hasChanceToDoublePower` に渡して調べます。

攻撃側と防御側のほかに、場のポケモンがフェアリーオーラを持っている場合は、`isFairyAuraOnField` に `true` を渡してください。  
`--fairy-aura-on-field` を付けたときと同じ計算になります。

攻撃側の味方がきんちょうかんを持っている場合は、`hasUnnerveAlly` に `true` を渡してください。  
`--unnerve-ally` を付けたときと同じ計算になります。

攻撃するときに姿が変わるかは、`getAttackForm` に攻撃側のポケモンと技の ID を渡して調べます。姿が変わるなら変わったあとの姿の ID と実数値を、変わらなければ `undefined` を返します。変わったあとの実数値は `pokemon` が性格と SP から求めます。姿が変わる攻撃では、`realStats` を書き換えてもダメージには反映されないので、性格や SP を変えるときは `pokemon` で作り直します。

ポケモンが攻撃のタイプから受ける倍率は、`calculateDefensiveTypeMultiplier` で求めます。`getCatalog("type")` の一覧と組み合わせると、弱点のタイプを並べられます。3 つ目の引数の特性を省略すると、タイプの相性だけの倍率を返します。倍率に含めない効果は `pdc type` と同じです。

```ts
import {
    calculateDefensiveTypeMultiplier,
    getCatalog,
    isTypeId,
} from "@nonz250/pokemon-damage-calculator"

const weaknesses = getCatalog("type").filter(
    ({ id }) => isTypeId(id) && calculateDefensiveTypeMultiplier("Wash-Rotom", id, "Levitate") > 1,
)
console.log(weaknesses.map(({ name }) => name.ja))
// [ 'くさ' ]
```

`createBuild` と `pokemon` は、SP が範囲を超えると例外を投げます。`pokemon` は、ポケモンや性格の ID が登録されていないときに `undefined` を返します。そのほかに公開している関数と型は [src/index.ts](../src/index.ts) を見てください。

### 2 匹の集中攻撃

ダブルバトルで 2 匹が同じターンに同じ相手を攻撃したときのダメージと倒せる確率は、`calculateCombinedAttack` で求めます。  
`attacks` には、2 匹の攻撃を攻撃する順に並べて渡してください。  
防御側と場の状態には、1 匹目が攻撃する前のものを渡してください。

```ts
import { calculateCombinedAttack, createBuild, pokemon } from "@nonz250/pokemon-damage-calculator"

const garchomp = pokemon(
    createBuild({
        pokemonId: "Garchomp",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Rough-Skin",
    }),
)
const charizard = pokemon(
    createBuild({
        pokemonId: "Charizard",
        sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Blaze",
    }),
)
const metagross = pokemon(
    createBuild({
        pokemonId: "Metagross",
        sp: { h: 32, a: 0, b: 0, c: 0, d: 0, s: 0 },
        natureId: "Hardy",
        abilityId: "Clear-Body",
        itemId: "Sitrus-Berry",
    }),
)
if (garchomp === undefined || charizard === undefined || metagross === undefined)
    throw new Error("Invalid build")

const { attacks, total, knockOutProbability, premises } = calculateCombinedAttack({
    defender: metagross,
    attacks: [
        { moveId: "Earthquake", attacker: garchomp },
        { moveId: "Heat-Wave", attacker: charizard },
    ],
})
console.log(attacks.map(({ minDamage, maxDamage }) => `${minDamage} - ${maxDamage}`))
// [ '84 - 102', '96 - 114' ]
console.log(`${total.minDamage} - ${total.maxDamage}`)
// 180 - 216
console.log(knockOutProbability)
// 0.51171875
console.log(premises)
// []
```

1 匹目の攻撃で変わった残り HP、持ち物、能力ランク、天候などを、2 匹目の計算に引き継ぎます。  
2 匹の特性のうち、フェアリーオーラ、はがねのせいしん、プラス、マイナス、ノーてんき、きんちょうかんは、もう片方の攻撃にも反映します。  
1 匹目がとんぼがえり、ボルトチェンジ、クイックターンでダメージを与えたときは、控えがいて必ず交代できるものとして計算し、1 匹目の特性を 2 匹目の攻撃に反映しません。  
2 匹目のダメージが 1 匹目の乱数で変わる場合は、`total` が 1 匹ずつの最小と最大の和と一致しないことがあります。  
防御側にみがわりがある場合は、2 匹とも、みがわりが受けた攻撃の数を反映してダメージの範囲を求めます。

`premises` には、計算が置いている前提の ID のうち、当てはまるものがすべて入ります。

| ID | 前提 |
|---|---|
| `added-effects-excluded` | 1 匹目の技の確率で起きる追加効果と、変化技の効果を 2 匹目に引き継がない。こごえるかぜで下がる素早さのように、必ず起きる追加効果にも引き継がないものがある |
| `defender-reactions-excluded` | じゃくてんほけんやせいぎのこころのような、攻撃を受けた防御側の能力の変化と交代を 2 匹目に引き継がない |
| `berry-before-item-removal` | 1 匹目のはたきおとすで持ち物が無くなる前に、オボンのみかオレンのみを食べる |
| `protection-remains` | 1 匹目の技でまもるが解けることを 2 匹目に引き継がない |

計算に含めず、`premises` にも入らない影響があります。次の一覧は主なもので、載っていない影響もあります。

- 1 匹目の技の範囲に 2 匹目がいるときに、2 匹目が受けるダメージ。減ったあとの HP は 2 匹目の `attacker` の `currentHp` で渡してください
- 1 匹目が反動やさめはだなどで倒れ、1 匹目の特性の効果が無くなること。じばくやいのちがけで倒れる場合は計算に含めます
- どろぼうやついばむのように、はたきおとすのほかの技で、防御側の持ち物が無くなること
- マジシャンやわるいてぐせで、防御側の持ち物が変わること
- レッドカードで 1 匹目が交代し、防御側のレッドカードが無くなること
- 1 匹目の技を無効にした防御側の特性で、HP が回復したり能力が上がったりすること。ちくでんやひらいしんが当てはまります
- 1 匹目の技で 1 匹目の能力が上がったときに、びんじょうの防御側の能力も上がること
- ドラゴンテールやともえなげで、防御側が交代すること
- うちおとすで、防御側が接地すること
- 攻撃する 2 匹の片方のしめりけで、もう片方のじばくなどが失敗すること
- 攻撃する 2 匹の片方のひらいしんやよびみずが、もう片方の単体を狙う技を引き寄せること
- 1 匹目がじばくなどで倒れて、2 匹目のおはかまいりの威力が上がること。倒れた 1 匹目の分は、2 匹目の `faintedAllies` に 1 を足して渡してください
- ふしょくの攻撃側が、どくタイプやはがねタイプの防御側をどくにすること
- ねっとう、ねっさのだいち、シャカシャカほうで、防御側のこおりが解けること

## 対応していないもの

- テラスタルには対応していません
- 命中率は扱いません。技が外れる確率は計算に含めません
- 確定数は、2 回目以降の使用も成功し、1 回目のダメージが続くものとして数えます。ただし、メテオビームとエレクトロビームのとくこうと、持ち物のメトロノームの倍率は、使用ごとに上げて数えます。次の計算では、実際の回数と違うことがあります。`calc` と `sp` は、該当する計算で前提の行を出し、`--json` では `damagePremise` を足します。
    - いかりのまえば、がむしゃら、ハードプレス、りゅうせいぐんのように、使うたびにダメージが変わる技
    - もえつきる、でんこうそうげき、ねこだましのように、続けて使うと 2 回目が失敗する技
    - 持ち物を持つ相手へのはたきおとす、とびだすハバネロの相手への物理技、オーラぐるま、ふしぎなうろこの相手へのほっぺすりすりのように、1 回目のあとにタイプや補正が変わる攻撃
    - へんしょく、ミイラ、さまようたましい、こぼれダネ、すなはき、じきゅうりょく、くだけるよろいの相手への攻撃のうち、特性が働いて 2 回目のダメージが変わるもの。ミイラかさまようたましいの相手への接触技で攻撃側のぶきようが無くなり、メトロノームが働き始める場合も含みます。このときの確定数は、2 回目以降の使用もぶきようの状態から数え、ぶきようが無くなったあとの攻撃にだけメトロノームの倍率を掛けます
- 前提の行が無くても、実際の回数と違うことがあります。前提の行を出すかは、おもに 1 回目のダメージと、1 回目のあとの状態で計算し直した 2 回目のダメージを比べて決めます。比べるのは、マルチスケイルや半減きのみのように最初の 1 発だけに掛かる効果を除いた技のダメージです。必ず急所に当たる計算では急所のダメージ、ほかの計算では急所でないダメージを比べます。1 回目のあとの変化には、計算に反映しないものもあります。たとえば、次の変化だけでは前提の行を出しません。
    - 1 発の技で受けたやけどをラムのみかチーゴのみで治し、次の使用でまたやけどになる場合
    - ふしぎなうろこの相手が、ほっぺすりすりのまひをラムのみかクラボのみで治すか、キラースピンのどくをラムのみかモモンのみで治し、次の使用でまた同じ状態異常になる場合
    - さまようたましいで相手に移ったじきゅうりょくのように、2 回目の使用で働く特性によって 3 回目からダメージが変わる場合
    - ぼうぎょのランクが上がっているくだけるよろいの相手に、必ず急所に当たる攻撃をして、3 回目以降の使用から初めてダメージが変わる場合
    - さまようたましいで相手に移ったひでり、グラスメイカー、バリアフリーのような特性が、天候、フィールド、壁を変える場合
    - わるいてぐせ、マジシャン、ふうせんで、次の使用から持ち物が変わる場合
    - せいぎのこころ、ぬめぬめ、じゃくてんほけんのように、前提の行を出す例に挙げていない防御側の特性や持ち物で能力ランクが変わる場合。くだけるよろいで上がる素早さも含みます
    - ミイラかさまようたましいで、攻撃側のきょううんやスナイパーが無くなるか、攻撃側のシェルアーマーやカブトアーマーが相手に移り、急所率か急所のダメージだけが変わる場合。必ず急所に当たる計算では、ダメージが変われば前提の行を出します
    - こぼれダネのグラスフィールドによる回復のように、`--residual-damage` で数える定数ダメージや回復だけが変わる場合
    - へんしょくの相手がきあいのタスキやこらえるでぜったいれいどを耐え、2 回目から効かなくなる場合
    - 反動やさめはだなどで攻撃側の HP が減り、もうかやきしかいせいで次の使用からダメージが変わる場合
- メテオビームとエレクトロビームのとくこうの上昇、持ち物のメトロノームで使うたびに上がる倍率、マルチスケイルや半減きのみのように最初の 1 発だけに掛かる効果は、確定数に反映します
- レギュレーションで使えるかどうかは判定しません
- 今のレギュレーションで使えない持ち物は指定できません。登録されていない ID として扱います
- 補正の内訳は出しません。どの補正がいくつ掛かったかはわかりません
- Web の画面はありません。使えるのは CLI とライブラリです

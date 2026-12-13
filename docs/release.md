# 版上げと npm への公開

npm に出した版は取り消せない。公開はオーナーが行う。

## 版とタグ

- 版は package.json の version で、package-lock.json、src/cli/version.ts の `CLI_VERSION`、README の `pdc --version` の例も同じ版にする。`CLI_VERSION` が package.json の version とずれると src/cli/version.test.ts が止める。テストは期待値を package.json から組み立てるので、版上げで書き換えなくてよい
- タグと GitHub の release は、ai-rotom と同じく `v` を付けない `X.Y.Z` にする。publish.yml は release のタグがそのまま package.json の version と同じかを確かめ、手動実行では version と同じ名前のタグが main の先頭を指すことを確かめる。`v1.2.3` のようなタグで release を作ると、公開の前に止まる
- `0.1.0-beta.1` のように `-` を含むプレリリースの版は、dist-tag の `next` に出る。それ以外は `latest` に出る

## 2 回目からの公開

版上げから公開までは `.claude/skills/bump-version/SKILL.md` の手順で進める。流れは次のとおり。

1. 版を書き換える PR を作り、マージする
2. その PR のマージコミットを指して、release を下書きで作る
3. release を公開すると publish.yml が動く。確認の job が CI と同じ lint・型チェック・テスト・ビルドと scripts/pack-and-install-smoke.sh を通して tarball を作り、公開の job がその tarball を Trusted Publisher で provenance を付けて npm に出す。すでに公開した版なら公開の job を飛ばす

公開の job が失敗したときは、原因を直してから run の Re-run failed jobs でやり直す。確認の job が作った tarball は 7 日残る。

## 最初の公開

Trusted Publisher は npm にすでにある package にしか設定できない。npm にまだ package が無いので、0.0.1 は publish.yml では出せず、手元から出す。provenance は CI からの公開でしか付かないので、0.0.1 には付かない。

### 1. 手元から 0.0.1 を出す

main の最新を作業の残っていない状態で取り出し、CI と同じチェックを通してから出す。npm のアカウントは 2 段階認証を有効にしておく。

```sh
git fetch origin
git switch --detach origin/main
npm ci
npm run lint:ci
npm run typecheck
npm test -- --run
npm run build
bash scripts/pack-and-install-smoke.sh
npm login
npm publish --access public
```

### 2. release の 0.0.1 を作る

1 と同じ作業ディレクトリで、1 で出したコミットを指して release を作る。publish.yml が動くが、0.0.1 は公開済みなので公開の job は飛ばされる。

```sh
gh release create 0.0.1 --title 0.0.1 --target "$(git rev-parse HEAD)" --notes "最初の公開"
```

### 3. repo を public にし、次の版を下書きの Release まで進める

repo を public にする。publish.yml は `--provenance` を付けて出すので、repo が private のままだと公開の job が失敗する。

続けて、0.0.2 などの次の版を「2 回目からの公開」の 1 と 2 まで進める。版上げの PR をマージし、Release を下書きで作るところまでで止める。

### 4. Trusted Publisher を設定する

下書きの Release を公開する直前に設定する。新しく作った設定は、2 日以内に 1 回公開しないと失効して使えなくなる。

npm 11.15.0 以上なら、手元から次のコマンドで設定できる。npm のアカウントの 2 段階認証が要る。

```sh
npm trust github @nonz250/pokemon-damage-calculator --file publish.yml --repo nonz250/pokemon-damage-calculator --env production --allow-publish
npm trust list @nonz250/pokemon-damage-calculator
```

npm のサイトで設定するときは、package の設定の Trusted Publisher の欄で GitHub Actions を選び、ユーザーに `nonz250`、repo に `pokemon-damage-calculator`、workflow のファイル名に `publish.yml`、environment に `production` を入れる。いまの npm は新しい設定で `npm stage publish` だけを既定で許すが、publish.yml は `npm publish` で直接出すので、`npm publish` も許可する。

まだ 1 回も公開に使っていない設定が 2 日を過ぎて失効したときは、設定し直す。一度公開に使えた設定は失効しないので、その後の版では設定し直さない。設定し直すときは、古い設定を消してから作る。npm は 1 つの package に設定を 1 つしか持てず、失効した設定も一覧に残るので、消さずに `npm trust github` を流すとエラーになる。`npm trust list` で古い設定の id を見て、`npm trust revoke` で消してから、上と同じ `npm trust github` で作り直す。npm のサイトでは、古い設定を消してから新しく足す。

```sh
npm trust list @nonz250/pokemon-damage-calculator
npm trust revoke --id <list で出た id> @nonz250/pokemon-damage-calculator
npm trust github @nonz250/pokemon-damage-calculator --file publish.yml --repo nonz250/pokemon-damage-calculator --env production --allow-publish
```

### 5. 次の版の Release を公開する

設定したら、2 日のうちに下書きの Release を公開する。publish.yml が Trusted Publisher で provenance を付けて npm に出す。これより後の版は「2 回目からの公開」の手順だけで出せる。

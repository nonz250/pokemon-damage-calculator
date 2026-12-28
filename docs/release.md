# 版上げと npm への公開

npm に出した版は取り消せない。公開はオーナーが行う。

## 版とタグ

- 版は package.json の version で、package-lock.json、src/cli/version.ts の `CLI_VERSION`、docs/usage.md の `pdc --version` の例も同じ版にする。`CLI_VERSION` が package.json の version とずれると src/cli/version.test.ts が止める。テストは期待値を package.json から組み立てるので、版上げで書き換えなくてよい
- タグと GitHub の release は、ai-rotom と同じく `v` を付けない `X.Y.Z` にする。publish.yml は release のタグがそのまま package.json の version と同じかを確かめ、手動実行では version と同じ名前のタグが main の先頭を指すことを確かめる。`v1.2.3` のようなタグで release を作ると、公開の前に止まる
- `0.1.0-beta.1` のように `-` を含むプレリリースの版は、dist-tag の `next` に出る。それ以外は `latest` に出る

## 公開の手順

版上げから公開までは `.claude/skills/bump-version/SKILL.md` の手順で進める。流れは次のとおり。

1. 版を書き換える PR を作り、マージする
2. その PR のマージコミットを指して、release を下書きで作る
3. release を公開すると publish.yml が動く。確認の job が CI と同じ lint・型チェック・テスト・ビルドと scripts/pack-and-install-smoke.sh を通して tarball を作り、公開の job がその tarball を Trusted Publisher で provenance を付けて npm に出す。すでに公開した版なら公開の job を飛ばす

公開の job が失敗したときは、原因を直してから run の Re-run failed jobs でやり直す。確認の job が作った tarball は 7 日残る。

## Trusted Publisher を設定し直す

0.0.2 を Trusted Publisher で公開できたので、設定は済んでいる。一度公開に使えた設定は失効しないので、ふだんの公開では触らない。設定を消したとき、新しく作った設定が公開に使われないまま失効したとき、workflow のファイル名や environment を変えたときに設定し直す。名前を変えたときは、この節のコマンドの `--file` と `--env`、npm のサイトの入力値を変更後の名前に読み替える。

新しく作った設定は、2 日以内に 1 回公開しないと失効して使えなくなる。次の版の Release を下書きで作るところまで進めてから設定し、2 日のうちに Release を公開する。2 日を過ぎて失効したときも、同じ手順で設定し直す。

npm 11.15.0 以上なら、手元から次のコマンドで設定できる。npm のアカウントの 2 段階認証が要る。

```sh
npm trust github @nonz250/pokemon-damage-calculator --file publish.yml --repo nonz250/pokemon-damage-calculator --env production --allow-publish
npm trust list @nonz250/pokemon-damage-calculator
```

npm のサイトで設定するときは、package の設定の Trusted Publisher の欄で GitHub Actions を選び、ユーザーに `nonz250`、repo に `pokemon-damage-calculator`、workflow のファイル名に `publish.yml`、environment に `production` を入れる。いまの npm は新しい設定で `npm stage publish` だけを既定で許すが、publish.yml は `npm publish` で直接出すので、`npm publish` も許可する。

古い設定が残っているときは、消してから作る。npm は 1 つの package に設定を 1 つしか持てず、失効した設定も一覧に残るので、消さずに `npm trust github` を流すとエラーになる。`npm trust list` で古い設定の id を見て、`npm trust revoke` で消してから、上と同じ `npm trust github` で作り直す。npm のサイトでは、古い設定を消してから新しく足す。

```sh
npm trust list @nonz250/pokemon-damage-calculator
npm trust revoke --id <list で出た id> @nonz250/pokemon-damage-calculator
npm trust github @nonz250/pokemon-damage-calculator --file publish.yml --repo nonz250/pokemon-damage-calculator --env production --allow-publish
```

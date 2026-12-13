---
name: bump-version
description: npm で公開する @nonz250/pokemon-damage-calculator の版を上げ、GitHub Release を作って npm への公開までを進める。ユーザーが「バージョンを上げて」「版上げ」「bump version」「リリースして」「0.1.0 を出して」「npm に公開して」と言ったときに使用する。
argument-hint: "[X.Y.Z]"
---

# 版上げとリリース

版とタグの決まりは docs/release.md の「版とタグ」に従う。npm に出した版は取り消せないので、Release を公開する前に必ずユーザーの確認を取る。

npm にまだ package が無いとき（`npm view @nonz250/pokemon-damage-calculator version` が 404 になるとき）は、publish.yml では出せない。このスキルの手順は使わず、docs/release.md の「最初の公開（0.0.1）」をユーザーに示して止める。npm への公開と Trusted Publisher の設定はユーザーが行う。

## 1. 上げる版を決める

上げる版はユーザーが決める。引数で渡された版は `$ARGUMENTS` で、これを使う。空なら、今の版と前のタグからマージされた PR を見せて聞く。上げ幅を提案しない。

```bash
node -p "require('./package.json').version"
gh release list --limit 1
gh pr list --state merged --base main --limit 200 --search "merged:>$(gh release view --json publishedAt -q .publishedAt)" --json number,title -q '.[] | "#\(.number) \(.title)"'
```

一覧が 200 件ちょうどなら、それより前の PR が切れているので、そのことをユーザーに伝える。

`X.Y.Z` の形（プレリリースなら `X.Y.Z-beta.1` のような形）で、今の版より大きいことを確かめる。引数に `v` が付いていたら外して版にし、タグと Release の名前には `v` を付けて `vX.Y.Z` にする。

## 2. 版を書き換える

main を最新にしてから topic ブランチを切る。ほかの topic ブランチから切ると、そのブランチの未マージのコミットが版上げの PR に混ざる。ブランチ名は `bump-version-X.Y.Z` とし、個人の命名の決まりがあればそれに従う。以降の `<repo>` はリポジトリのパスに置き換える。

```bash
git -C <repo> switch main
git -C <repo> pull --ff-only
git -C <repo> switch -c bump-version-X.Y.Z
```

版を書き換える。

```bash
npm version X.Y.Z --no-git-tag-version --ignore-scripts
```

これで `package.json` と `package-lock.json` が変わる。続けて次の 2 か所を手で同じ版に書き換える。

- `src/cli/version.ts` の `CLI_VERSION`。`pdc --version` に出す版で、ずれると `src/cli/version.test.ts` が落ちる
- `README.md` の「CLI として使う」にある `pdc --version` の出力の例

`package-lock.json` の差分が、ルートの package の `version` の 2 行だけであることを確かめる。integrity などほかの行が変わっていたら、先に進まずユーザーに伝える。

```bash
git -C <repo> diff --stat
git -C <repo> diff package-lock.json
npm run lint:ci
npm run typecheck
npm test -- --run
npm run build
```

## 3. PR を作る

コミットメッセージは `chore: bump the version to X.Y.Z` とし、本文にこの版に含める主な変更と、破壊的変更があればそのことを書く。create-pr の手順で Draft PR を作る。Ready とマージはユーザーが行う。

## 4. Release を下書きで作る

PR がマージされたら、その PR のマージコミットを指して Release を下書きで作る。手元の main の先頭を指すと、まだ push していないコミットや、版上げの後にマージされた PR まで含めてしまう。publish.yml は、Release のコミットが main に含まれないと公開を止める。

```bash
gh release create vX.Y.Z --draft --title vX.Y.Z --target "$(gh pr view <PR 番号> --json mergeCommit -q .mergeCommit.oid)" --generate-notes
```

プレリリースの版なら `--prerelease` も付ける。publish.yml は版に `-` を含むと dist-tag の `next` に出す。

前の版から破壊的変更があるときは、自動で作られた一覧の上に `## Breaking Changes` を足し、該当する PR と利用者が何をすればよいかを書く。書き方は過去の Release にそろえる。

```bash
mkdir -p "${CLAUDE_JOB_DIR:-/tmp}/tmp"
gh release view vX.Y.Z --json body -q .body > "${CLAUDE_JOB_DIR:-/tmp}/tmp/release-X.Y.Z.md"
gh release edit vX.Y.Z --notes-file "${CLAUDE_JOB_DIR:-/tmp}/tmp/release-X.Y.Z.md"
```

## 5. 公開する

下書きの URL と本文をユーザーに見せ、公開してよいか確認を取ってから公開する。

```bash
gh release edit vX.Y.Z --draft=false
```

公開すると `publish.yml` が動き、確認の job（verify）の後に公開の job（publish）が npm に出す。

run を探し、`run_in_background` で完了を待つ。公開の直後はまだ run が作られていないことがあり、そのまま一覧の先頭を取ると前の版の run を見てしまう。release で動いた run は `headBranch` がタグ名になるので、vX.Y.Z の run が出てくるまで探し直す。

```bash
gh run list --workflow publish.yml --event release --json databaseId,headBranch,status -q '.[] | select(.headBranch == "vX.Y.Z")'
gh run watch <run-id> --exit-status
```

run が進まないときは、その状態をユーザーに伝えて待つ。environment の production に承認の設定があれば、承認はユーザーが行う。失敗したら、ログの要点をユーザーに伝える。勝手に再実行しない。

## 6. 結果を確かめる

npm の版が上がったことを確かめる。プレリリースの版なら `next` を見る。

```bash
npm view @nonz250/pokemon-damage-calculator dist-tags
```

---
name: bump-version
description: npm で公開する @nonz250/pokemon-damage-calculator の版を上げ、GitHub Release を作って npm への公開までを進める。ユーザーが「バージョンを上げて」「版上げ」「bump version」「リリースして」「0.1.0 を出して」「npm に公開して」と言ったときに使用する。
argument-hint: "[X.Y.Z]"
---

# 版上げとリリース

版とタグの決まりは docs/release.md の「版とタグ」に従う。npm に出した版は取り消せないので、Release を公開する前に必ずユーザーの確認を取る。

始める前に、npm に package があり、GitHub に Release が 1 つ以上あることを確かめる。`npm view` が 404 になるなら npm にまだ package が無く、publish.yml では出せない。Release が無いなら最初の公開が終わっていない。どちらのときもこのスキルの手順は使わず、docs/release.md の「最初の公開」をユーザーに示して止める。npm への公開と Trusted Publisher の設定はユーザーが行う。

```bash
npm view @nonz250/pokemon-damage-calculator version
gh release list --exclude-drafts --limit 1
```

## 1. 上げる版を決める

上げる版はユーザーが決める。引数で渡された版は `$ARGUMENTS` で、これを使う。空なら、今の版と前のタグからマージされた PR を見せて聞く。上げ幅を提案しない。

前の Release は、下書きを除いた一番新しいものにする。プレリリースも含める。PR の一覧は、Release を公開した日時ではなく、そのタグが指すコミットを作った版上げの PR がマージされた日時から後にマージされたものを出す。Release は版上げの PR のマージコミットを指すので、公開した日時を起点にすると、マージから公開までのあいだに入った PR が前の版にも次の版の一覧にも出てこない。タグのコミットの日時を起点にすると、PR のマージの日時はそれより 1 秒ほど遅れるので、前の版の版上げの PR まで一覧に入る。履歴を書き換える前のマージコミットのように、タグのコミットに結び付く PR が無いときは、タグのコミットの日時を起点にする。

```bash
node -p "require('./package.json').version"
PREVIOUS_TAG=$(gh release list --exclude-drafts --limit 1 --json tagName -q '.[0].tagName')
echo "$PREVIOUS_TAG"
SINCE=$(gh api "repos/{owner}/{repo}/commits/$PREVIOUS_TAG/pulls" -q '.[0].merged_at // empty')
[ -n "$SINCE" ] || SINCE=$(gh api "repos/{owner}/{repo}/commits/$PREVIOUS_TAG" -q .commit.committer.date)
gh pr list --state merged --base main --limit 200 --search "merged:>$SINCE" --json number,title -q '.[] | "#\(.number) \(.title)"'
```

一覧が 200 件ちょうどなら、それより前の PR が切れているので、そのことをユーザーに伝える。

`X.Y.Z` の形で、今の版より大きいことを確かめる。プレリリースの版は `X.Y.Z-beta.1` のように `-` の後ろに識別子を付ける。引数に `v` が付いていたら外す。タグと Release の名前も `v` を付けない `X.Y.Z` にする。

## 2. 版を書き換える

main を最新にしてから topic ブランチを切る。ほかの topic ブランチから切ると、そのブランチの未マージのコミットが版上げの PR に混ざる。ブランチ名は `bump-version-X.Y.Z` とし、個人の命名の決まりがあればそれに従う。以降の `<repo>` はリポジトリのパスに置き換える。

```bash
git -C <repo> switch main
git -C <repo> pull --ff-only
git -C <repo> switch -c bump-version-X.Y.Z
npm ci
```

`npm ci` で、この後のチェックを main の依存で動かす。

版を書き換える。

```bash
npm version X.Y.Z --no-git-tag-version --ignore-scripts
```

これで `package.json` と `package-lock.json` が変わる。続けて次の 2 か所を手で同じ版に書き換える。

- `src/cli/version.ts` の `CLI_VERSION`。`pdc --version` に出す版で、package.json の version とずれると `src/cli/version.test.ts` が落ちる。テストの期待値は package.json から組み立てるので、テストは書き換えない
- `README.md` の「CLI として使う」にある `pdc --version` の出力の例

`package-lock.json` の差分が、ルートの package の `version` の 2 行だけであることを確かめる。integrity などほかの行が変わっていたら、先に進まずユーザーに伝える。

```bash
git -C <repo> diff --stat
git -C <repo> diff package-lock.json
npm run lint:ci
npm run typecheck
npm test -- --run
npm run build
bash scripts/pack-and-install-smoke.sh
```

## 3. PR を作る

コミットメッセージは `chore: bump the version to X.Y.Z` とし、本文にこの版に含める主な変更と、破壊的変更があればそのことを書く。create-pr の手順で Draft PR を作る。Ready とマージはユーザーが行う。

## 4. Release を下書きで作る

PR がマージされたら、その PR のマージコミットを指して Release を下書きで作る。手元の main の先頭を指すと、まだ push していないコミットや、版上げの後にマージされた PR まで含めてしまう。publish.yml は、Release のコミットが main に含まれないと公開を止める。

```bash
gh release create X.Y.Z --draft --title X.Y.Z --target "$(gh pr view <PR 番号> --json mergeCommit -q .mergeCommit.oid)" --generate-notes
```

プレリリースの版なら `--prerelease` も付ける。publish.yml は版に `-` を含むと dist-tag の `next` に出す。

前の版から破壊的変更があるときは、自動で作られた一覧の上に `## Breaking Changes` を足し、該当する PR と利用者が何をすればよいかを書く。書き方は過去の Release にそろえる。本文をファイルに書き出し、ファイルの先頭にその節を足してから、Release に戻す。

```bash
mkdir -p "${CLAUDE_JOB_DIR:-/tmp}/tmp"
gh release view X.Y.Z --json body -q .body > "${CLAUDE_JOB_DIR:-/tmp}/tmp/release-X.Y.Z.md"
# ここでファイルの先頭に ## Breaking Changes の節を足す
gh release edit X.Y.Z --notes-file "${CLAUDE_JOB_DIR:-/tmp}/tmp/release-X.Y.Z.md"
```

## 5. 公開する

公開の前に、repo が public であることを確かめる。publish.yml は provenance を付けて出すので、private の repo からは出せない。

```bash
gh repo view nonz250/pokemon-damage-calculator --json visibility -q .visibility
```

Trusted Publisher が設定済みで、その設定がまだ失効しておらず、`npm publish` を許可していることもユーザーに確かめる。新しく作った設定は 2 日以内に 1 回公開しないと失効し、一度公開に使えた設定は失効しない。ユーザーが npm にログインしていれば、次のコマンドで設定があるかは見られる。

```bash
npm trust list @nonz250/pokemon-damage-calculator
```

このコマンドは repo・workflow のファイル・environment しか出さず、失効した設定も一覧に残る。失効していないことと `npm publish` を許可していることは、npm の package の設定画面で見てもらう。そのうえで、設定の状態ごとに次のように進める。

- 設定が無いとき。最初の公開の途中なので、docs/release.md の「4. Trusted Publisher を設定する」で新しく作ってもらい、2 日のうちにこの手順の公開まで進める
- 設定はあるが、まだ 1 回も公開に使っておらず、作ってから 2 日を過ぎたとき。失効しているので、docs/release.md の 4 にある設定し直す手順で、古い設定を消してから作り直してもらう。npm は 1 つの package に設定を 1 つしか持てないので、消さずに作るとエラーになる
- 一度でも Trusted Publisher で公開できた設定。失効しないので触らない

設定し直すときのコマンドは次のとおり。

```bash
npm trust list @nonz250/pokemon-damage-calculator
npm trust revoke --id <list で出た id> @nonz250/pokemon-damage-calculator
npm trust github @nonz250/pokemon-damage-calculator --file publish.yml --repo nonz250/pokemon-damage-calculator --env production --allow-publish
```

下書きの URL と本文をユーザーに見せ、公開してよいか確認を取ってから公開する。

```bash
gh release edit X.Y.Z --draft=false
```

公開すると `publish.yml` が動く。確認の job の verify が通ると、公開の job の publish が npm に出す。

run を探し、`run_in_background` で完了を待つ。公開の直後はまだ run が作られていないことがあり、そのまま一覧の先頭を取ると前の版の run を見てしまう。release で動いた run は `headBranch` がタグ名になるので、X.Y.Z の run が出てくるまで探し直す。

```bash
gh run list --workflow publish.yml --event release --branch X.Y.Z --json databaseId,headBranch,status
gh run watch <run-id> --exit-status
```

run が進まないときは、その状態をユーザーに伝えて待つ。environment の production に承認の設定があれば、承認はユーザーが行う。失敗したら、ログの要点をユーザーに伝える。勝手に再実行しない。

## 6. 結果を確かめる

npm の版が上がったことを確かめる。プレリリースの版なら `next` を見る。

```bash
npm view @nonz250/pokemon-damage-calculator dist-tags
```

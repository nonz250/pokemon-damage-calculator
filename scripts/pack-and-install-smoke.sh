#!/usr/bin/env bash
#
# 配布物を npm pack で作り、一時ディレクトリに入れて動かす。
#   1. 配布物の最上位が dist・README.md・LICENSE・package.json だけであること
#   2. dist に型定義の source map（.d.ts.map）が無いこと
#   3. 一時ディレクトリの project に npm install できること
#   4. 入れた bin の pdc が repo の外で動くこと
#   5. 入れたライブラリを import して計算できること
#
# repo の中では node_modules が揃っているので、依存の宣言漏れは repo の外に入れないと見つからない。
# 先に npm run build で dist を作っておく。

set -euo pipefail

readonly PACKAGE_NAME='@nonz250/pokemon-damage-calculator'
readonly REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# npm は files に書かなくても package.json・README・LICENSE を入れるので、files から作らず固定で持つ。
# files を増やしたらここも手で揃える
readonly EXPECTED_TOP_LEVEL_ENTRIES=(
  'LICENSE'
  'README.md'
  'dist'
  'package.json'
)

WORK_DIR="$(mktemp -d)"
readonly WORK_DIR
trap 'rm -rf "${WORK_DIR}"' EXIT
readonly EXTRACT_DIR="${WORK_DIR}/extract"
readonly INSTALL_DIR="${WORK_DIR}/install"
mkdir -p "${EXTRACT_DIR}" "${INSTALL_DIR}"

echo '>>> npm pack'
TARBALL_NAME="$(cd "${REPO_ROOT}" && npm pack --pack-destination "${WORK_DIR}" --silent)"
readonly TARBALL="${WORK_DIR}/${TARBALL_NAME}"
tar -xzf "${TARBALL}" -C "${EXTRACT_DIR}"

echo '>>> 配布物の最上位'
ACTUAL_TOP_LEVEL="$(cd "${EXTRACT_DIR}/package" && ls -A | LC_ALL=C sort)"
EXPECTED_TOP_LEVEL="$(printf '%s\n' "${EXPECTED_TOP_LEVEL_ENTRIES[@]}" | LC_ALL=C sort)"
if [[ "${ACTUAL_TOP_LEVEL}" != "${EXPECTED_TOP_LEVEL}" ]]; then
  echo '::error::配布物の最上位が想定と違う。package.json の files を確かめる' >&2
  diff <(printf '%s\n' "${EXPECTED_TOP_LEVEL}") <(printf '%s\n' "${ACTUAL_TOP_LEVEL}") >&2 || true
  exit 1
fi

# 型定義の source map は配布しない src を指すので、tsconfig の declarationMap で出さないようにしている
echo '>>> 型定義の source map'
DECLARATION_MAPS="$(find "${EXTRACT_DIR}/package/dist" -name '*.d.ts.map')"
if [[ -n "${DECLARATION_MAPS}" ]]; then
  echo '::error::配布物に型定義の source map がある。tsconfig の declarationMap と tsdown の dts の設定を確かめる' >&2
  echo "${DECLARATION_MAPS}" >&2
  exit 1
fi

echo '>>> npm install'
(
  cd "${INSTALL_DIR}"
  npm init -y >/dev/null
  npm install --silent "${TARBALL}"
)

echo '>>> pdc'
VERSION="$(node -p "require('${REPO_ROOT}/package.json').version")"
readonly VERSION
VERSION_OUTPUT="$(cd "${INSTALL_DIR}" && npx --no-install pdc --version)"
if [[ "${VERSION_OUTPUT}" != "${VERSION} "* ]]; then
  echo "::error::pdc --version が ${VERSION} で始まらない: ${VERSION_OUTPUT}" >&2
  exit 1
fi
(cd "${INSTALL_DIR}" && npx --no-install pdc calc Earthquake --attacker Garchomp --attacker-ability Rough-Skin --defender Metagross --defender-ability Clear-Body --json >/dev/null)

echo '>>> ライブラリ'
(
  cd "${INSTALL_DIR}"
  node --input-type=module -e "
    import { calculateDamage, createBuild, pokemon } from '${PACKAGE_NAME}';
    const build = (pokemonId) => pokemon(createBuild({ pokemonId, natureId: 'Hardy', sp: { h: 0, a: 0, b: 0, c: 0, d: 0, s: 0 } }));
    const rolls = calculateDamage({ moveId: 'Earthquake', attacker: build('Garchomp'), defender: build('Metagross') });
    if (!Array.isArray(rolls) || rolls.length === 0) throw new Error('calculateDamage returned no rolls');
  "
)

echo 'pack と install の確認が通った'

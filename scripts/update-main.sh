#!/usr/bin/env bash
# Makes `main` = `testing` as it is on GitHub, minus the files and folders below. Nothing else changes.
#   bash scripts/update-main.sh          shows what it would do
#   bash scripts/update-main.sh --push   does it
# It never touches `testing` nor the files in your folder, and there are no conflicts to solve: main's contents are
# always made again from testing's. Something changed by hand in main only is replaced (its history stays).
set -euo pipefail

ONLY_IN_TESTING=(
  CLAUDE.md
  TASKS.md
  .claude
  .husky
  docs/plans
  docs/history
  docs/demo
  scripts/update-main.sh
)

cd "$(git rev-parse --show-toplevel)"
git fetch -q origin +refs/heads/testing:refs/remotes/origin/testing +refs/heads/main:refs/remotes/origin/main
testing=$(git rev-parse refs/remotes/origin/testing)
main=$(git rev-parse refs/remotes/origin/main)

# A list of files of its own: the one of your folder is not used.
folder=$(mktemp -d); trap 'rm -rf "$folder"' EXIT
export GIT_INDEX_FILE="$folder/index"
git read-tree "$testing"
git rm -r -q --cached --ignore-unmatch -- "${ONLY_IN_TESTING[@]}"
tree=$(git write-tree)

if [ "$tree" = "$(git rev-parse "$main^{tree}")" ]; then echo "main is already up to date."; exit 0; fi
echo "Only in testing: $(git diff --name-only "$tree" "$testing" | wc -l) files (${ONLY_IN_TESTING[*]})"
echo "Changes in main: $(git diff --shortstat "$main" "$tree")"
if [ "${1:-}" != "--push" ]; then echo "Nothing done. To do it: bash scripts/update-main.sh --push"; exit 0; fi

commit=$(git commit-tree "$tree" -p "$main" -p "$testing" -m "Update main from testing ($(git rev-parse --short "$testing"))")
git push -q origin "$commit:refs/heads/main"
echo "main updated: $(git rev-parse --short "$commit")"

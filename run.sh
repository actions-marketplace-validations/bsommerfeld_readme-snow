#!/usr/bin/env bash
set -euo pipefail

case "$SNOW_PUSH" in
  true|false) ;;
  *) echo '::error::Set push to true or false.'; exit 1 ;;
esac
if [[ "$SNOW_PUSH" == true && "$GITHUB_REF" != refs/heads/* ]]; then
  echo '::error::Run on a branch to publish images.'
  exit 1
fi

# Resolve the target in the checkout. Never write through a symlink.
export GIT_LITERAL_PATHSPECS=1
if [[ -z "$SNOW_README" || "$SNOW_README" == /* || "$SNOW_README" == -* ||
      "$SNOW_README" == *$'\n'* || ! -f "$SNOW_README" ||
      "$(realpath -- "$SNOW_README")" != "$PWD/$SNOW_README" ]] ||
   ! git ls-files --error-unmatch -- "$SNOW_README" >/dev/null; then
  echo '::error::Choose a tracked Markdown file such as README.md or docs/README.md.'
  exit 1
fi

folder="$(dirname -- "$SNOW_README")/.github/readme-snow"
shopt -s nullglob
for file in "$(dirname -- "$SNOW_README")/.github" "$folder" "$folder/desktop.svg" "$folder/mobile.svg" "$folder"/{desktop,mobile}-[0-9]*.svg; do
  if [[ -L "$file" ]]; then
    echo '::error::The image output path cannot contain symlinks.'
    exit 1
  fi
done

node "$GITHUB_ACTION_PATH/build.mjs" "$PWD/$SNOW_README" --install
if [[ "$SNOW_PUSH" == false ]]; then
  echo "Preview complete. No changes were pushed."
  exit 0
fi

git add -f -- "$SNOW_README" "$folder/desktop.svg" "$folder/mobile.svg" "$folder"/{desktop,mobile}-[0-9]*.svg
git add -u -- "$folder"
if git diff --cached --quiet; then
  echo "The snowfall is already up to date."
  exit 0
fi
git -c user.name='github-actions[bot]' \
    -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
    commit -m 'Update README snowfall'
git push origin "HEAD:$GITHUB_REF" || {
  echo '::error::Check contents: write, branch rules and new commits on the branch. Run again from the latest commit.'
  exit 1
}

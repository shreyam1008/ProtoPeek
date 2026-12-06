#!/usr/bin/env bash
# Reuse test evidence only for a successful CI push run on the exact source.
set -euo pipefail

branch=${1:?expected branch}
sha=${2:?expected source SHA}
if [[ ! "$branch" =~ ^(main|master)$ || ! "$sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo 'Expected main or master and the full source commit SHA.' >&2
  exit 2
fi

verified_sha=$(gh api --method GET \
  "repos/${GITHUB_REPOSITORY:?}/actions/workflows/ci.yml/runs" \
  -f head_sha="$sha" -f branch="$branch" -f event=push -f per_page=1 \
  --jq '.workflow_runs[] | select(.status == "completed" and .conclusion == "success") | .head_sha')
if [[ "$verified_sha" != "$sha" ]]; then
  printf 'Release requires successful push CI on %s at %s. Wait for CI or fix the failed checks.\n' "$branch" "$sha" >&2
  exit 1
fi
printf 'Verified push CI on %s at %s.\n' "$branch" "$sha"

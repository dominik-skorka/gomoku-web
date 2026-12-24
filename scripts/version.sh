#!/usr/bin/env bash
# Prints the version of this checkout.  CI compares it with the target branch
# and with the title of a release (actions/component-release in gomoku-deploy).
set -euo pipefail
cd "$(dirname "$0")/.."

jq --raw-output --exit-status .version package.json

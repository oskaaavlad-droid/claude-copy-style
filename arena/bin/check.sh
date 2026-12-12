#!/usr/bin/env bash
# check.sh — one command a person can run: is the Arena edition ready?
# Prints the same table as `node bin/cs.mjs check`, then names the next step.
set -eu
cd "$(dirname "$0")/.."
node bin/cs.mjs check "$@"

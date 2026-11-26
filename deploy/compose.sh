#!/bin/sh
set -eu
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
repo_dir=$(dirname "$script_dir")
export MDMP_DEPLOY_ROOT=${MDMP_DEPLOY_ROOT:-$(dirname "$repo_dir")}
export MDMP_SOURCE_REVISION=${MDMP_SOURCE_REVISION:-$(git -C "$repo_dir" rev-parse HEAD)}
export MDMP_IMAGE_TAG=${MDMP_IMAGE_TAG:-$(git -C "$repo_dir" rev-parse --short=12 HEAD)}
exec docker compose -p mdmp-prod --env-file "$MDMP_DEPLOY_ROOT/.env" -f "$script_dir/compose.yml" "$@"

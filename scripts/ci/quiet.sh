#!/usr/bin/env bash
# Runs a CI step with all of its output in a runner temp file and prints only
# the exit status, so nothing the step names reaches the public log.
# Usage: bash scripts/ci/quiet.sh <label> <command...>
set -u
label="$1"
shift
log="${RUNNER_TEMP:-/tmp}/$label.log"
status=0
"$@" >"$log" 2>&1 || status=$?
echo "$label: exit $status"
exit "$status"

#!/usr/bin/env bash
# Fail-first for the gitleaks CI step: the same pinned binary and command as .github/workflows/ci.yml
# must fail on a throwaway repo holding a fake AWS-style key, and pass on this repo.
# The fake key is put together at run time, so no key-shaped text is ever committed.
set -u
GITLEAKS_VERSION=8.30.1
GITLEAKS_SHA256=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb
REPO="$(pwd)"
WORK="$(mktemp -d)"
cd "$WORK"
curl -sSfL -o gitleaks.tar.gz "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz"
echo "${GITLEAKS_SHA256}  gitleaks.tar.gz" | sha256sum --check || exit 2
tar -xzf gitleaks.tar.gz gitleaks

mkdir leaky && cd leaky && git init -q && git config user.email t@example.invalid && git config user.name test && git config commit.gpgsign false
FAKE="AKIA$(head -c 4096 /dev/urandom | tr -dc 'A-Z2-7' | head -c 16)"
[ ${#FAKE} -eq 20 ] || { echo "fake key has the wrong length"; exit 2; }
printf 'aws_access_key_id = %s\n' "$FAKE" > config.ini
git add config.ini && git commit -q -m "add config"
echo "== throwaway repo with a fake key (must FAIL):"
"$WORK/gitleaks" git --redact --verbose --exit-code 1 . 2>&1 | grep -E "RuleID|Finding|leaks found|no leaks"
echo "exit code: ${PIPESTATUS[0]}"

echo "== this repo (must pass):"
"$WORK/gitleaks" git --redact --exit-code 1 "$REPO" 2>&1 | grep -E "commits scanned|leaks found|no leaks"
echo "exit code: ${PIPESTATUS[0]}"
cd / && rm -rf "$WORK"

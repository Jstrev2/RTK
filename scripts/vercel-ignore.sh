#!/usr/bin/env bash
# Vercel runs this before every git build (vercel.json "ignoreCommand").
# Exit 0 = skip the build, exit 1 = build.
#
# 1. On a push to main, publish any new guides: the guide-writing routine's
#    sandbox can't reach runnertoolkit.com, so the sync is triggered here.
# 2. Skip preview builds: routine branches merge to main, nobody opens their
#    previews, and each build costs build minutes (VERCEL_COSTS.md). The
#    routines' branches (guides-*, photos-*, fuel-audit-*, catalog-*) start no
#    deployment at all (vercel.json git.deploymentEnabled): even this skip ran
#    in a build container billed a full minute (December 18, 2026).
# 3. Skip the production build when the push changed nothing the site is
#    built from. Each production deploy also starts with an empty page
#    cache, so every crawler visit re-renders pages until it refills.
#    Not built from: content/ (guides arrive through the sync), scripts/,
#    .github/, top-level notes (*.md), and data/ files that app/, lib/ and
#    components/ don't import (catalogs reach the site through the daily
#    cron's database sync, not through a deploy).

if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then
  curl -fsS -m 50 https://runnertoolkit.com/api/guides/sync || echo "guide sync call failed; the daily cron will retry"
  echo
fi

if [ "$VERCEL_ENV" = "preview" ]; then
  echo "Preview build: skipped. Deploy one by hand with 'npx vercel' if you need it."
  exit 0
fi

base="${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}"
if ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  exit 1 # can't compare (shallow clone or first deploy): build
fi

# data/ files the site imports (import x from "@/data/...") still build.
imported=$(grep -rhoE '@/data/[A-Za-z0-9._/-]+' app lib components 2>/dev/null | sed 's#^@/##' | sort -u)
if [ -n "$imported" ] && ! git diff --quiet "$base" HEAD -- $imported; then
  echo "An imported data file changed: building."
  exit 1
fi

if git diff --quiet "$base" HEAD -- . ':(exclude)content' ':(exclude)scripts' ':(exclude).github' ':(exclude)data' ':(exclude,glob)*.md'; then
  echo "Nothing the site is built from changed: skipping the build."
  exit 0
fi
exit 1

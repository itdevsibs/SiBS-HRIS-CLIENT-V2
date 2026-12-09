#!/bin/sh
# Runs inside the candidate image, before Jenkins replaces the live container.
set -eu
root=/usr/share/nginx/html
base=http://127.0.0.1
scratch=$(mktemp -d)
trap 'nginx -s quit >/dev/null 2>&1 || true; rm -rf "$scratch"' EXIT
nginx -t
nginx
# The same HTML must be returned on direct navigation to every implemented
# workspace route, including query-driven HR Reports. Finance links are not
# routed in this source version and must not be mistaken for working pages.
for route in / /login \
  /recruitment/workforce-hiring-overview /recruitment/workforce-hiring-plan \
  /recruitment/job-description /recruitment/hiring-needs /recruitment/available-positions \
  /recruitment/applicant-leads /recruitment/talent-pool /recruitment/candidate-pipeline \
  /recruitment/offers /recruitment/new-hire-orientation /public/applicant-portal \
  /recruitment/onboarding /recruitment/esep-coaching /recruitment/trainer-monitoring \
  /recruitment/candidate-experience /recruitment/sourcing-analytics \
  /recruitment/action-items /recruitment/attrition-reports /recruitment/weekly-reports \
  /trainee-learning /insights/general /insights/timekeeping \
  '/insights/timekeeping?view=hr-reports' /insights/medical \
  /departments /locations /email-logs /settings/recruitment /settings/users; do
  wget -S -O "$scratch/body" "$base$route" 2>"$scratch/headers"
  cmp -s "$root/index.html" "$scratch/body"
  grep -qi 'Cache-Control:.*no-store' "$scratch/headers"
done
# Verify a generated JS file is served byte-for-byte, not the SPA document.
asset=$(find "$root/assets/releases" -type f -name '*.js' | head -n 1)
test -n "$asset"
wget -S -O "$scratch/body" "$base${asset#"$root"}" 2>"$scratch/headers"
cmp -s "$asset" "$scratch/body"
grep -qi 'Cache-Control:.*immutable' "$scratch/headers"
grep -Eqi 'Content-Type: *(application|text)/javascript' "$scratch/headers"
# Missing old and new JS URLs must be genuine, non-cacheable 404s.
for path in /assets/__missing_test__.js /assets/releases/__missing_test__/chunk.js; do
  if wget -S -O "$scratch/body" "$base$path" 2>"$scratch/headers"; then
    echo "Unexpected successful response for $path" >&2; exit 1
  fi
  grep -q '404' "$scratch/headers"
  # Alpine BusyBox wget stops reading headers on an HTTP error. Read the
  # raw response as well, so the no-store assertion actually checks headers.
  printf 'GET %s HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' "$path" |
    busybox nc -w 5 127.0.0.1 80 >"$scratch/raw"
  grep -Eq '^HTTP/1\.[01] 404' "$scratch/raw"
  grep -qi '^Cache-Control:.*no-store' "$scratch/raw"
done
echo '[build] Nginx workspace entry and asset HTTP checks passed'

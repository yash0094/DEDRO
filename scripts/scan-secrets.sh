#!/usr/bin/env bash
# Looks for secrets that must never be in the code. Every line should say PASS.
# Usage (from the repo root):  ./scripts/scan-secrets.sh
cd "$(dirname "$0")/.."
fail=0
check() { # name, pattern
  if git grep -nIE "$2" -- . ':!scripts/scan-secrets.sh' ':!docs' ':!*.md' >/tmp/scan_hit 2>/dev/null; then
    echo "FAIL  $1"; sed 's/^/        /' /tmp/scan_hit | cut -c1-140 | head -5; fail=1
  else echo "PASS  $1"; fi
}
check "no Supabase secret (sb_secret_...) keys"            'sb_secret_[A-Za-z0-9_-]{10,}'
check "no private-key blocks"                              '-----BEGIN [A-Z ]*PRIVATE KEY-----'
check "no Google API keys (AIza...)"                       'AIza[0-9A-Za-z_-]{30,}'
check "no long JWT tokens hard-coded (eyJ...)"             'eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}'
if git grep -nIiE 'SERVICE_ROLE|service_role_key' -- 'app/*.ts' 'app/*.tsx' 'app/*.js' 'app/*.json' >/tmp/scan_hit 2>/dev/null; then echo "FAIL  service_role key referenced in the app (phone/web) code"; cut -c1-140 /tmp/scan_hit | head -5; fail=1; else echo "PASS  app code never references the service_role key (edge functions may, from server env)"; fi
check "no Razorpay/Cashfree secret keys"                   'rzp_(live|test)_[A-Za-z0-9]{10,}|cashfree.*secret'
if git ls-files | grep -E '(^|/)\.env($|\.)' | grep -v '\.env\.example$' >/tmp/scan_env; then echo "FAIL  .env file is tracked by git"; cat /tmp/scan_env; fail=1; else echo "PASS  no .env file is tracked by git"; fi
if git ls-files | grep -E '\.(keystore|jks)$|play-service-account\.json$' >/tmp/scan_ks; then echo "FAIL  keystore / service account file tracked"; cat /tmp/scan_ks; fail=1; else echo "PASS  no keystore or Play service-account file tracked"; fi
exit $fail

#!/usr/bin/env bash
# macOS CI only. Connected-mode checks for the iOS shell on a simulator, against a local HTTPS lab proxy
# with a throwaway CA trusted only inside this simulator. Debug build; no signing, no store, no real server.
set -euo pipefail
APP=native/ios/build/Debug-iphonesimulator/ORLINE.app
EV=evidence/ios-connected; mkdir -p "$EV"; W=$(mktemp -d)
fail=0; results=()
record(){ results+=("$1"); echo "ORLINE_RESULT $1"; }
cleanup(){
  set +e
  [ -n "${proxy_pid:-}" ] && kill "$proxy_pid"; [ -n "${server_pid:-}" ] && kill "$server_pid"
  printf '%s\n' "${results[@]}" > "$EV/results.txt"
  echo "===== ORLINE iOS connected evidence ====="; cat "$EV"/results.txt; echo "--- proxy log"; cat "$EV/proxy.jsonl" 2>/dev/null; echo "--- native markers"; cat "$EV"/markers-*.txt 2>/dev/null
  for f in "$EV"/*.png; do [ -f "$f" ] || continue; j="$W/$(basename "$f" .png).jpg"
    sips -s format jpeg -s formatOptions 45 -Z 640 "$f" --out "$j" >/dev/null 2>&1 && { echo "ORLINE_SHOT_BEGIN $(basename "$f")"; base64 -i "$j" | tr -d '\n' | fold -w 4000; echo; echo "ORLINE_SHOT_END"; }; done
  [ -n "${udid:-}" ] && xcrun simctl shutdown "$udid"
}
trap cleanup EXIT

# Throwaway CA + localhost leaf (config files, portable across LibreSSL/OpenSSL).
cat > "$W/ca.cnf" <<'C'
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=ORLINE Simulator Lab CA
[ext]
basicConstraints=critical,CA:TRUE
keyUsage=critical,keyCertSign,cRLSign
subjectKeyIdentifier=hash
C
cat > "$W/leaf.ext" <<'C'
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:localhost
C
openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 2 -keyout "$W/ca.key" -out "$W/ca.pem" -config "$W/ca.cnf"
openssl req -newkey rsa:2048 -nodes -sha256 -keyout "$W/leaf.key" -out "$W/leaf.csr" -subj "/CN=localhost"
openssl x509 -req -sha256 -days 2 -in "$W/leaf.csr" -CA "$W/ca.pem" -CAkey "$W/ca.key" -CAcreateserial -out "$W/leaf.pem" -extfile "$W/leaf.ext"

HOST=127.0.0.1 PORT=18931 ORLINE_DB="$W/lab.sqlite" node src/server.mjs > "$EV/server.log" 2>&1 & server_pid=$!
node scripts/ios-lab-proxy.mjs --port 8443 --control 8444 --upstream http://127.0.0.1:18931 --cert "$W/leaf.pem" --key "$W/leaf.key" --log "$EV/proxy.jsonl" > "$EV/proxy.out" 2>&1 & proxy_pid=$!
for i in $(seq 1 30); do curl -s --cacert "$W/ca.pem" -o /dev/null https://localhost:8443/ && break; sleep 1; done
curl -sf --cacert "$W/ca.pem" -o /dev/null https://localhost:8443/ || { record "setup: proxy not reachable"; exit 1; }
setmode(){ curl -sf "http://127.0.0.1:8444/mode?set=$1" >/dev/null; }

xcrun simctl list devices available -j > "$W/devices.json"
udid=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1]))["devices"]; items=[x for k in sorted(d,reverse=True) if "iOS" in k for x in d[k] if x.get("isAvailable") and x["name"].startswith("iPhone")]; assert items,"No iPhone simulator"; print(items[0]["udid"])' "$W/devices.json")
xcrun simctl boot "$udid" 2>/dev/null || true
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl keychain "$udid" add-root-cert "$W/ca.pem"
xcrun simctl install "$udid" "$APP"
plutil -extract ORLINE_SERVER_URL raw "$APP/Info.plist" | tee "$EV/server-url.txt"
xcodebuild -version > "$EV/xcode.txt"; xcrun simctl list devices | grep "$udid" > "$EV/device.txt" || true

scenario(){ # name mode wait expect forbid
  local name=$1 mode=$2 wait=$3 expect=$4 forbid=${5:-}
  setmode "$mode"; local t0; t0=$(date '+%Y-%m-%d %H:%M:%S')
  # App stdout/stderr go straight to host files (debug builds write ORLINE_NATIVE markers to stderr).
  xcrun simctl launch --terminate-running-process --stdout="$PWD/$EV/stdout-$name.txt" --stderr="$PWD/$EV/stderr-$name.txt" "$udid" com.orline.gold.demo > "$EV/launch-$name.txt"
  sleep "$wait"
  xcrun simctl io "$udid" screenshot "$EV/$name.png" >/dev/null
  grep -h "ORLINE_NATIVE" "$EV/stdout-$name.txt" "$EV/stderr-$name.txt" > "$EV/markers-$name.txt" 2>/dev/null || true
  echo "[$name] $(wc -l < "$EV/markers-$name.txt" | tr -d ' ') marker(s) since $t0"
  local ok=1
  grep -q "$expect" "$EV/markers-$name.txt" || ok=0
  if [ -n "$forbid" ] && grep -q "$forbid" "$EV/markers-$name.txt"; then ok=0; fi
  if [ $ok = 1 ]; then record "PASS $name (mode=$mode expect='$expect'${forbid:+ forbid='$forbid'})"; else record "FAIL $name (mode=$mode expect='$expect'${forbid:+ forbid='$forbid'})"; fail=1; fi
  xcrun simctl terminate "$udid" com.orline.gold.demo >/dev/null 2>&1 || true; sleep 2
}
scenario server-503 503 15 "retry status=503" "loaded status"
scenario connection-drop drop 20 "retry error=NSURLErrorDomain" "loaded status"
scenario healthy ok 20 "loaded status=200" "retry"
# The healthy page must have fetched its module scripts through the lab origin.
if grep -q '"mode":"ok".*"path":"/app.js","status":200' "$EV/proxy.jsonl"; then record "PASS healthy-assets (/app.js 200 via https://localhost:8443)"; else record "FAIL healthy-assets"; fail=1; fi
exit $fail

#!/usr/bin/env bash
# Runs inside reactivecircus/android-emulator-runner once the emulator has booted.
# Installs the debug APK, launches it, records process/screenshot/logcat, then
# drives the WebView via DevTools (scripts/android-webview-cdp.mjs).
# Offline synthetic demo only; no server, no real transactions.
set -euo pipefail
E=evidence/android
S=${ANDROID_SERIAL:-emulator-5554}
APK=native/android/app/build/outputs/apk/debug/app-debug.apk
PKG=com.orline.gold.demo
mkdir -p "$E"
# Artifacts are the primary evidence; also print results and small screenshot copies into the job log
# so a reviewer without artifact access can inspect them (decode the base64 between the markers).
print_evidence() {
  for f in "$E/cdp-results.json" "$E/device.txt" "$E/process.txt" "$E/devtools-sockets.txt"; do [ -s "$f" ] && { echo "=== $f"; cat "$f"; }; done
  for f in "$E"/home.png "$E"/retry-screen.png "$E"/step-*.png; do
    [ -s "$f" ] || continue
    if command -v convert >/dev/null; then convert "$f" -resize 360x -quality 70 "/tmp/shot.jpg" && { echo "ORLINE_SHOT_BEGIN $(basename "$f" .png)"; base64 -w0 /tmp/shot.jpg; echo; echo "ORLINE_SHOT_END"; }; fi
  done
}
finish() {
  rc=$?
  print_evidence || true
  timeout 20 adb -s "$S" logcat -d -v time > "$E/logcat.txt" 2>&1 || true
  timeout 20 adb -s "$S" logcat -d -v time -s chromium:* cr_*:* ActivityManager:* AndroidRuntime:* > "$E/logcat-app.txt" 2>&1 || true
  echo "exit=$rc" > "$E/result.txt"
  exit "$rc"
}
trap finish EXIT
git rev-parse HEAD > "$E/commit.txt"
timeout 60 adb -s "$S" wait-for-device
{
  echo "release=$(adb -s "$S" shell getprop ro.build.version.release | tr -d '\r')"
  echo "sdk=$(adb -s "$S" shell getprop ro.build.version.sdk | tr -d '\r')"
  echo "model=$(adb -s "$S" shell getprop ro.product.model | tr -d '\r')"
  echo "abi=$(adb -s "$S" shell getprop ro.product.cpu.abi | tr -d '\r')"
  echo "boot_completed=$(adb -s "$S" shell getprop sys.boot_completed | tr -d '\r')"
  echo "webview=$(adb -s "$S" shell dumpsys webviewupdate | grep -m1 'Current WebView package' | tr -d '\r')"
} | tee "$E/device.txt"
sha256sum "$APK" | tee "$E/apk-sha256.txt"
timeout 120 adb -s "$S" install -r "$APK" | tee "$E/install.txt"
grep -q Success "$E/install.txt"
timeout 60 adb -s "$S" shell am start -W -n "$PKG/com.orline.demo.MainActivity" | tee "$E/launch.txt"
grep -q 'Status: ok' "$E/launch.txt"
sleep 15
pid=$(timeout 15 adb -s "$S" shell pidof "$PKG" | tr -d '\r')
test -n "$pid"
echo "$pid" > "$E/pid.txt"
timeout 15 adb -s "$S" shell ps -p "$pid" -o PID,NAME | tee "$E/process.txt"
timeout 20 adb -s "$S" exec-out screencap -p > "$E/home.png"
test -s "$E/home.png"
timeout 15 adb -s "$S" shell cat /proc/net/unix | grep -a devtools_remote | tee "$E/devtools-sockets.txt" || true
timeout 15 adb -s "$S" forward tcp:9222 "localabstract:webview_devtools_remote_$pid"
timeout 300 node scripts/android-webview-cdp.mjs "$E" "$S" 9222 | tee "$E/cdp.txt"
# The process must still be alive after the checks.
timeout 15 adb -s "$S" shell pidof "$PKG" | tr -d '\r' | tee "$E/pid-after.txt"
test -s "$E/pid-after.txt"
echo 'APK installed and launched on the emulator; WebView checks in cdp-results.json. Offline demo only; not a real-device test.' > "$E/scope.txt"

#!/usr/bin/env bash
# Install and launch an APK on the emulator; fail if the process dies.
set -uo pipefail
APK="$1"
PKG="$2"
adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 15
PID="$(adb shell pidof "$PKG" | tr -d '\r')"
echo "pidof $PKG => '${PID}'"
adb logcat -d > logcat.txt
grep -E "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|JavascriptException|SoLoader|UnsatisfiedLinkError" logcat.txt | head -80 || true
if [ -z "$PID" ]; then
  echo "::error::$PKG is not running 15s after launch (startup crash reproduced)"
  tail -120 logcat.txt
  exit 1
fi
echo "$PKG is running (pid $PID)"

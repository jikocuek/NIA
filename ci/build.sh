#!/usr/bin/env bash
# Bangun APK. Coba dengan Node.js tertanam; kalau plugin tidak ada/gagal, bangun tanpa plugin.
set -u
MODE=plain

build_apk() {
  rm -rf android dist
  npm run build || return 1
  npx cap add android || return 1
  npx cap sync android || return 1
  node ci/native.mjs || return 1
  sed -i 's/minSdkVersion = [0-9]*/minSdkVersion = 24/' android/variables.gradle
  sed -i 's|<activity|<activity android:screenOrientation="portrait"|' android/app/src/main/AndroidManifest.xml
  (cd android && chmod +x gradlew && ./gradlew assembleDebug --no-daemon) || return 1
}

PLUGIN=""
for repo in EdenwareApps/Capacitor-NodeJS:v1.0.0-beta.9 hampoelz/Capacitor-NodeJS:v1.0.0-beta.7; do
  url=$(curl -fsSL ${GITHUB_TOKEN:+-H "Authorization: Bearer $GITHUB_TOKEN"} "https://api.github.com/repos/${repo%:*}/releases/tags/${repo#*:}" | grep -o 'https://[^"]*\.tgz' | grep -vi types | head -1)
  echo "== plugin $repo -> ${url:-tidak ditemukan}"
  [ -n "$url" ] || continue
  curl -fsSL "$url" -o /tmp/nodeplugin.tgz || continue
  # harus --save: Capacitor hanya memasang plugin yang tercatat di package.json
  if npm install --save --legacy-peer-deps /tmp/nodeplugin.tgz; then PLUGIN="capacitor-nodejs@"; break; fi
done
[ -n "$PLUGIN" ] || echo "::warning::Plugin Node tidak bisa diunduh/dipasang, chat tidak akan jalan"

if [ -n "$PLUGIN" ]; then
  (cd public/nodejs && npm install --omit=dev) && build_apk 2>&1 | tee /tmp/node.log; [ "${PIPESTATUS[0]}" = 0 ] && MODE=node
  if [ "$MODE" != node ]; then
    echo "::warning::Build dengan Node tertanam GAGAL, membangun ulang tanpa plugin"
    { echo "Error build Node:"; grep -iE "error|what went wrong" -A3 /tmp/node.log | head -30; } >> "$GITHUB_STEP_SUMMARY"
    npm uninstall "${PLUGIN%@*}" || rm -rf "node_modules/${PLUGIN%@*}"
  fi
fi

if [ "$MODE" != node ]; then
  build_apk || { echo "::error::Build tanpa plugin gagal"; exit 1; }
fi

cp android/app/build/outputs/apk/debug/app-debug.apk cubetown-live.apk
unzip -tq cubetown-live.apk || { echo "::error::APK rusak, build dibatalkan"; exit 1; }
{ echo "Ukuran APK: $(stat -c %s cubetown-live.apk) byte"; echo "SHA256: $(sha256sum cubetown-live.apk | cut -d' ' -f1)"; } | tee -a "$GITHUB_STEP_SUMMARY"
echo "MODE=$MODE" | tee -a "$GITHUB_STEP_SUMMARY"
echo "APK: $MODE (node = Node tertanam aktif; plain = tanpa Node tertanam, pakai Mode Demo / alamat relay)" >> "$GITHUB_STEP_SUMMARY"

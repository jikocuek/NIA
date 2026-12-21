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
for cand in "capacitor-nodejs@beta" "capacitor-nodejs@next" "@hampoelz/capacitor-nodejs"; do
  echo "== coba plugin: $cand"
  if npm install --no-save --legacy-peer-deps "$cand"; then
    name=$(node -e "const p=require('./node_modules/${cand%@*}/package.json');console.log(p.version)" 2>/dev/null || echo "?")
    case "$name" in 0.*|"?") echo "versi $name dilewati"; npm uninstall --no-save "${cand%@*}" || true; continue;; esac
    PLUGIN="$cand"; echo "plugin dipakai: $cand ($name)"; break
  fi
done

if [ -n "$PLUGIN" ]; then
  (cd public/nodejs && npm install --omit=dev) && build_apk && MODE=node
  if [ "$MODE" != node ]; then
    echo "::warning::Build dengan Node tertanam GAGAL, membangun ulang tanpa plugin"
    npm uninstall --no-save "${PLUGIN%@*}" || rm -rf "node_modules/${PLUGIN%@*}"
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

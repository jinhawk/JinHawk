#!/usr/bin/env bash
# Builds android/DeepRut.apk from the web game in this repository.
#
# Needs a JDK (11 or newer) and the Android SDK with "platforms;android-34" and
# "build-tools;34.0.0" (set ANDROID_SDK_ROOT). The APK is signed with the key in
# android/keystore/deeprut.jks; if there is none, a new one is made. Keep that key: an update only
# installs over an earlier version (keeping its saved game) when it is signed with the same key.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
SDK=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}
BT=$SDK/build-tools/34.0.0
JAR=$SDK/platforms/android-34/android.jar
APP=$ROOT/android
OUT=$APP/build
KEYDIR=$APP/keystore
KS=${KEYSTORE:-$KEYDIR/deeprut.jks}
VERSION_CODE=${VERSION_CODE:-$(git -C "$ROOT" rev-list --count HEAD 2>/dev/null || echo 1)}
VERSION_NAME=${VERSION_NAME:-1.0.$VERSION_CODE}

for f in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$JAR"; do
  [ -e "$f" ] || { echo "missing $f (install platforms;android-34 and build-tools;34.0.0)" >&2; exit 1; }
done

rm -rf "$OUT"
mkdir -p "$OUT/assets/www" "$OUT/classes" "$OUT/gen"

# 1. the game, as served on the web, plus its fonts and three.js so it runs offline
cp -r "$ROOT/index.html" "$ROOT/css" "$ROOT/js" "$ROOT/assets" "$ROOT/icon.svg" "$ROOT/manifest.webmanifest" "$OUT/assets/www/"
mkdir -p "$OUT/assets/www/fonts"
cp "$APP"/fonts/*.ttf "$APP"/fonts/OFL-*.txt "$OUT/assets/www/fonts/"
cp "$APP/fonts/fonts.css" "$OUT/assets/www/css/fonts.css"
[ -s "$OUT/assets/www/js/lib/three.min.js" ] || { echo "js/lib/three.min.js is missing" >&2; exit 1; }
python3 - "$OUT/assets/www/index.html" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
# local fonts instead of Google Fonts, and no CDN fallback: the app has no network permission
s = re.sub(r'<link rel="preconnect"[^>]*>\n', '', s)
s = re.sub(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', '<link rel="stylesheet" href="css/fonts.css">', s)
s = re.sub(r'<script>window\.THREE \|\| document\.write\([^\n]*</script>\n', '', s)
assert 'googleapis' not in s and 'jsdelivr' not in s
open(p, 'w', encoding='utf-8').write(s)
PY

# 2. resources and manifest
"$BT/aapt2" compile --dir "$APP/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" \
  --manifest "$APP/AndroidManifest.xml" \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -A "$OUT/assets" --java "$OUT/gen" "$OUT/res.zip"

# 3. code
# Java 8 bytecode: d8 reads it fully (newer javac output trips older d8 releases)
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -encoding UTF-8 -d "$OUT/classes" \
  $(find "$APP/src" -name '*.java') $(find "$OUT/gen" -name '*.java')
"$BT/d8" --release --min-api 24 --lib "$JAR" --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -q base.apk classes.dex)

# 4. align and sign
"$BT/zipalign" -f -p 4 "$OUT/base.apk" "$OUT/aligned.apk"
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  KS_PASS=${KS_PASS:-$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 20)}
  keytool -genkeypair -keystore "$KS" -alias deeprut -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KS_PASS" -keypass "$KS_PASS" -dname "CN=Deep Rut" >/dev/null
  printf '%s\n' "$KS_PASS" > "$(dirname "$KS")/password.txt"
  echo "made a new signing key: $KS (password in $(dirname "$KS")/password.txt)"
fi
KS_PASS=${KS_PASS:-$(cat "$(dirname "$KS")/password.txt")}
export KS_PASS
"$BT/apksigner" sign --ks "$KS" --ks-key-alias deeprut --ks-pass env:KS_PASS --key-pass env:KS_PASS --v4-signing-enabled false \
  --out "$APP/DeepRut.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$APP/DeepRut.apk"
echo "built $APP/DeepRut.apk (version $VERSION_NAME, code $VERSION_CODE, $(du -h "$APP/DeepRut.apk" | cut -f1))"

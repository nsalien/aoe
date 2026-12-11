#!/usr/bin/env bash
# Bouwt de Android-app (APK) van Rijken van de Vallei.
# Nodig: JDK 17+, Gradle 8.9+, Android SDK (ANDROID_HOME) met "platforms;android-35" en "build-tools;35.0.0".
# De sleutel (keystore/rijken.jks) staat NIET in git. Bewaar hem goed (offline, met het wachtwoord):
# wie hem heeft, kan een app maken die als 'Rijken van de Vallei' over de echte heen installeert.
# Een nieuwe sleutel = spelers moeten de oude app eerst verwijderen, en de nieuwe vingerafdruk moet in
# public/.well-known/assetlinks.json (anders blokkeert `npm test` de deploy en toont de app een adresbalk).
#
# Wachtwoord: RVDV_KEYSTORE_PASS, anders keystore/wachtwoord.txt. Bestaat er nog geen sleutel, dan maakt dit
# script een sterk willekeurig wachtwoord en bewaart het in keystore/wachtwoord.txt (ook niet in git).
set -euo pipefail
cd "$(dirname "$0")"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
mkdir -p keystore
chmod 700 keystore
PASS="${RVDV_KEYSTORE_PASS:-}"
if [ -z "$PASS" ] && [ -f keystore/wachtwoord.txt ]; then PASS="$(cat keystore/wachtwoord.txt)"; fi
if [ ! -f keystore/rijken.jks ]; then
  if [ -z "$PASS" ]; then
    PASS="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-28)"
    (umask 077 && printf '%s' "$PASS" > keystore/wachtwoord.txt)
    echo "Nieuw wachtwoord voor de sleutel bewaard in android/keystore/wachtwoord.txt"
  fi
  [ "${#PASS}" -ge 16 ] || { echo "Kies een wachtwoord van minstens 16 tekens (RVDV_KEYSTORE_PASS)." >&2; exit 1; }
  keytool -genkeypair -keystore keystore/rijken.jks -alias rijken -keyalg RSA -keysize 3072 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" -dname "CN=Rijken van de Vallei"
fi
[ -n "$PASS" ] || { echo "Geef het wachtwoord van keystore/rijken.jks in RVDV_KEYSTORE_PASS." >&2; exit 1; }
export RVDV_KEYSTORE_PASS="$PASS"
echo "sdk.dir=$ANDROID_HOME" > local.properties
GRADLE="${GRADLE:-$(command -v gradle || echo /opt/gradle/bin/gradle)}"
"$GRADLE" --no-daemon -q assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../public/rijken-van-de-vallei.apk
echo "APK: public/rijken-van-de-vallei.apk"
echo "Vingerafdruk voor public/.well-known/assetlinks.json:"
keytool -list -v -keystore keystore/rijken.jks -storepass "$PASS" -alias rijken 2>/dev/null | grep -E "SHA256:" | sed 's/.*SHA256: //'

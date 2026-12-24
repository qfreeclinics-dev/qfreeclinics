#!/bin/sh
# Builds android/qfree-clinics.apk, a test app that opens the given address.
# Usage: sh android/build.sh http://192.168.1.3:3001
set -eu
cd "$(dirname "$0")"
URL="${1:?give the address of the site, for example http://192.168.1.3:3001}"
SDK="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21}"
export JAVA_HOME PATH="$JAVA_HOME/bin:$PATH"
BT="$SDK/build-tools/36.0.0"
JAR="$SDK/platforms/android-36/android.jar"
rm -rf out && mkdir -p out/classes out/dex out/gen
# the app icon comes from the brand folder
mkdir -p res/drawable-xxxhdpi && cp ../public/brand/icon-192.png res/drawable-xxxhdpi/icon.png
printf 'package in.clinictoken.app;\nfinal class BuildUrl {\n  static final String URL = "%s";\n}\n' "$URL" > out/gen/BuildUrl.java
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -o out/unsigned.apk out/res.zip
javac --release 17 -classpath "$JAR" -d out/classes src/in/clinictoken/app/*.java out/gen/BuildUrl.java
"$BT/d8" --release --min-api 24 --lib "$JAR" --output out/dex $(find out/classes -name '*.class')
(cd out/dex && zip -q ../unsigned.apk classes.dex)
"$BT/zipalign" -f 4 out/unsigned.apk out/aligned.apk
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -storepass android -keypass android -alias debug -keyalg RSA -validity 10000 -dname "CN=Debug" >/dev/null 2>&1
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:android --out qfree-clinics.apk out/aligned.apk
"$BT/apksigner" verify qfree-clinics.apk
rm -f qfree-clinics.apk.idsig
echo "built $(pwd)/qfree-clinics.apk -> $URL"

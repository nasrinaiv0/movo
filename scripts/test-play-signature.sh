#!/usr/bin/env bash
# Isolated JDK 21 fixtures. Never use the Android signing environment here.
set -euo pipefail
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
verifier="$(dirname "$(realpath "$0")")/VerifyPlaySignature.java"
cd "$work"
export TEST_PASSWORD="$(openssl rand -hex 24)"
keytool -genkeypair -alias test -keyalg RSA -validity 1 -dname CN=Disposable \
  -keystore test.p12 -storepass:env TEST_PASSWORD >/dev/null
pin=$(keytool -exportcert -keystore test.p12 -alias test -storepass:env TEST_PASSWORD | sha256sum | cut -d' ' -f1)
javac -d . "$verifier"
reject() {
  if java VerifyPlaySignature bundle.aab "$1" >result 2>&1; then
    echo "Unexpected signature acceptance for $2" >&2
    exit 1
  fi
  grep -q 'SecurityException' result || { cat result >&2; exit 1; }
  echo "Rejected $2"
}
mkdir -p base/manifest
echo sample >base/manifest/AndroidManifest.xml
jar cf bundle.aab base
reject "$pin" unsigned
jarsigner -keystore test.p12 -storepass:env TEST_PASSWORD bundle.aab test >/dev/null
java VerifyPlaySignature bundle.aab "$pin"
reject '' missing-pin
reject "$(printf '%064d' 0)" wrong-signer
cp bundle.aab signed.aab
echo extra >extra
jar uf bundle.aab extra
reject "$pin" unsigned-addition
cp signed.aab bundle.aab
echo changed >base/manifest/AndroidManifest.xml
jar uf bundle.aab base/manifest/AndroidManifest.xml
reject "$pin" tampered

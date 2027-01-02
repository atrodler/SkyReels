#!/usr/bin/env bash
# Makes the key that signs the Android app, once (Git Bash on Windows, macOS or Linux). With it every APK has the same signature and
# installs over the one before, keeping the accounts signed in. It is a secret: it stays in your home folder, never in the repository.
#   bash scripts/make-android-key.sh
set -euo pipefail

folder="$HOME/skyreels-android-key"
if [ -e "$folder/skyreels.p12" ]; then echo "There is one already in $folder. Keep using it: another key means uninstalling the app again."; exit 1; fi
mkdir -p "$folder"
cd "$folder"
export MSYS_NO_PATHCONV=1 # Git Bash would take /CN=… for a folder
openssl req -x509 -newkey rsa:4096 -sha256 -days 18250 -nodes -subj "/CN=SkyReels" -keyout key.pem -out cert.pem 2> /dev/null
openssl pkcs12 -export -inkey key.pem -in cert.pem -name skyreels -passout pass:skyreels -out skyreels.p12
rm key.pem cert.pem
openssl base64 -A -in skyreels.p12 -out ANDROID_KEY.txt
chmod 600 skyreels.p12 ANDROID_KEY.txt

echo "Done, in $folder"
echo "1. GitHub, this repository: Settings > Secrets and variables > Actions > New repository secret"
echo "2. Name: ANDROID_KEY     Secret: everything in ANDROID_KEY.txt"
echo "3. Keep a copy of the folder somewhere safe (not in the repository, not in a chat)."

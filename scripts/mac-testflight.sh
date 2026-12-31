#!/bin/bash
# Build Huebang on a Mac and upload it to TestFlight, without Codemagic.
#   ./scripts/mac-testflight.sh              build with the iCloud save and upload
#   ICLOUD=0 ./scripts/mac-testflight.sh     the same without the iCloud save
#   UPLOAD=0 ./scripts/mac-testflight.sh     build and export the .ipa only, upload nothing
#   TEAM_ID=XXXXXXXXXX ...                   when more than one Apple team is signed in to Xcode
# Needs: Xcode (signed in: Settings > Accounts), Node 22+, CocoaPods. No password or key is read or stored here.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"; OUT="$ROOT/ios/App/output"; PROJ="ios/App/App.xcodeproj/project.pbxproj"
ICLOUD="${ICLOUD:-1}"; UPLOAD="${UPLOAD:-1}"; BUILD="${BUILD:-$(date +%y%m%d.%H%M)}"
die() { echo "ERROR: $*" >&2; exit 1; }

# CocoaPods needs a UTF-8 locale, and `gem install --user-install` puts it in a folder that is not on the PATH
export LANG="${LANG:-en_US.UTF-8}"; case "$LANG" in *UTF-8*|*utf8*) ;; *) export LANG=en_US.UTF-8;; esac
for d in /opt/homebrew/bin /usr/local/bin "$HOME"/.gem/ruby/*/bin "$HOME"/.local/share/gem/ruby/*/bin; do
  if ! command -v pod >/dev/null && [ -x "$d/pod" ]; then export PATH="$d:$PATH"; fi
done
command -v xcodebuild >/dev/null || die "Xcode is missing. Install it from the App Store and open it once."
xcodebuild -version >/dev/null 2>&1 || die "Xcode is not selected or its licence is not accepted. Run: sudo xcode-select -s /Applications/Xcode.app && sudo xcodebuild -license"
command -v node >/dev/null || die "Node is missing (22 or newer): brew install node"
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || die "Node 22 or newer is needed, found $(node -v)"
command -v pod >/dev/null || die "CocoaPods is missing: brew install cocoapods"
git diff --quiet -- "$PROJ" || die "$PROJ has uncommitted changes. Commit or undo them first."

if [ -z "${TEAM_ID:-}" ]; then
  TEAMS=$( { defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null || true; defaults read com.apple.dt.Xcode IDEProvisioningTeams 2>/dev/null || true; } \
    | sed -n 's/.*teamID = "\{0,1\}\([A-Z0-9]\{10\}\)"\{0,1\};.*/\1/p' | sort -u)
  N=$(printf '%s' "$TEAMS" | grep -c . || true)
  [ "$N" = "1" ] || die "Found $N Apple teams in Xcode. Sign in under Xcode > Settings > Accounts, or run again with TEAM_ID=your 10-character team id (developer.apple.com/account > Membership details)."
  TEAM_ID="$TEAMS"
fi

# the project file is changed only for this build and always put back
trap 'cd "$ROOT" && git checkout -q -- "$PROJ"' EXIT
npm ci
npm run build
npx cap sync ios
if [ "$ICLOUD" = "1" ]; then
  node - "$PROJ" <<'JS'
const fs = require('fs'), p = process.argv[2], c = 'ios/App/App/capacitor.config.json';
let s = fs.readFileSync(p, 'utf8'); const a = 'INFOPLIST_FILE = App/Info.plist;', n = s.split(a).length - 1;
if (n !== 2) throw new Error('expected 2 build configurations, found ' + n);
fs.writeFileSync(p, s.split(a).join(a + '\n\t\t\t\tCODE_SIGN_ENTITLEMENTS = App/App.entitlements;'));
const j = JSON.parse(fs.readFileSync(c, 'utf8')); j.ios = j.ios || {}; j.ios.appendUserAgent = ' HuebangCloud'; fs.writeFileSync(c, JSON.stringify(j, null, 2));
JS
  echo "iCloud save: ON"
else echo "iCloud save: OFF"; fi

rm -rf "$OUT"; mkdir -p "$OUT"
echo "Archiving build $BUILD for team $TEAM_ID ..."
xcodebuild -workspace ios/App/App.xcworkspace -scheme App -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$OUT/Huebang.xcarchive" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM_ID" CURRENT_PROJECT_VERSION="$BUILD" archive > "$OUT/archive.log" 2>&1 \
  || { grep -E "error:|requires a provisioning|No Account|No profiles" "$OUT/archive.log" | sort -u | head -20 || true; die "Archive failed. Full log: $OUT/archive.log"; }

[ "$UPLOAD" = "1" ] && DEST=upload || DEST=export
cat > "$OUT/ExportOptions.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DEST</string>
  <key>teamID</key><string>$TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict></plist>
PL
xcodebuild -exportArchive -archivePath "$OUT/Huebang.xcarchive" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -exportPath "$OUT" -allowProvisioningUpdates > "$OUT/export.log" 2>&1 \
  || { grep -iE "error" "$OUT/export.log" | sort -u | head -20 || true; die "Export or upload failed. Full log: $OUT/export.log"; }
if [ "$UPLOAD" = "1" ]; then echo "UPLOADED: build $BUILD. It shows in App Store Connect > TestFlight after Apple has processed it."
else echo "EXPORTED (not uploaded): $OUT"; fi

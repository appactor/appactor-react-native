#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/appactor-rn-bridge-tests.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

if [[ -n "${APPACTOR_IOS_PATH:-}" ]]; then
  RESOLVED_IOS_PATH="$(cd "$APPACTOR_IOS_PATH" && pwd)"
  IOS_DEP=".package(path: \"$RESOLVED_IOS_PATH\")"
  IOS_PKG_IDENTITY="$(basename "$RESOLVED_IOS_PATH")"
else
  IOS_VERSION="$(sed -nE "s/.*'AppActorPlugin'[[:space:]]*,[[:space:]]*'([0-9]+\.[0-9]+\.[0-9]+)'.*/\1/p" "$REPO_ROOT/AppactorReactNative.podspec" | head -n1)"
  if [[ -z "$IOS_VERSION" ]]; then
    echo "Failed to determine AppActorPlugin version from AppactorReactNative.podspec" >&2
    exit 1
  fi
  IOS_DEP=".package(url: \"https://github.com/appactor/appactor-ios.git\", exact: \"$IOS_VERSION\")"
  IOS_PKG_IDENTITY="appactor-ios"
fi

mkdir -p \
  "$TMP_DIR/Sources/React" \
  "$TMP_DIR/Sources/AppactorReactNative" \
  "$TMP_DIR/Tests/BridgeRemovedCommandsTests"

cp "$REPO_ROOT/tests/ReactStub.swift" "$TMP_DIR/Sources/React/"
cp "$REPO_ROOT/ios/AppactorReactNative.swift" "$REPO_ROOT/ios/StartupEvents.swift" "$TMP_DIR/Sources/AppactorReactNative/"
cp "$REPO_ROOT/tests/BridgeRemovedCommandsTests.swift" "$TMP_DIR/Tests/BridgeRemovedCommandsTests/"

cat > "$TMP_DIR/Package.swift" <<EOF
// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "AppactorReactNativeBridgeTests",
    platforms: [.iOS(.v16), .macOS(.v13)],
    dependencies: [
        $IOS_DEP
    ],
    targets: [
        .target(name: "React", path: "Sources/React"),
        .target(
            name: "AppactorReactNative",
            dependencies: [
                "React",
                .product(name: "AppActorPlugin", package: "$IOS_PKG_IDENTITY")
            ],
            path: "Sources/AppactorReactNative"
        ),
        .testTarget(
            name: "BridgeRemovedCommandsTests",
            dependencies: ["AppactorReactNative", "React"],
            path: "Tests/BridgeRemovedCommandsTests"
        )
    ]
)
EOF

(cd "$TMP_DIR" && swift test)

if [[ "${RUN_IOS_SIMULATOR:-0}" == "1" ]]; then
  IOS_SIMULATOR="${IOS_SIMULATOR:-$(xcrun simctl list devices available -j | node -e '
    const {devices} = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const phone = Object.values(devices).flat().find(d => d.name.startsWith("iPhone"));
    if (!phone) throw new Error("No available iPhone simulator");
    process.stdout.write(phone.name);
  ')}"
  (cd "$TMP_DIR" && xcodebuild test -scheme AppactorReactNativeBridgeTests-Package -destination "platform=iOS Simulator,name=$IOS_SIMULATOR" -derivedDataPath "$TMP_DIR/dd" -quiet)
fi

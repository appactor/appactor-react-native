// Verifies AppactorReactNative.execute against the real AppActorPlugin native router.
// Run against the pinned remote tag (CI default):
//   bash tests/run-bridge-tests.sh
// Or against a local appactor-ios checkout:
//   APPACTOR_IOS_PATH=../appactor-ios bash tests/run-bridge-tests.sh
// Pass RUN_IOS_SIMULATOR=1 to also run on an available iOS Simulator via xcodebuild.
import XCTest
@testable import AppactorReactNative

final class BridgeRemovedCommandsTests: XCTestCase {
    private static let removedCommands = [
        "set_integration_identifier",
        "update_attribution",
        "set_push_token",
        "collect_iab_tcf_consent",
        "collect_attribution_from_url",
        "collect_device_identifiers",
        "set_ad_consent",
        "enable_install_referrer",
    ]

    private func execute(
        _ module: AppactorReactNative,
        method: String,
        payload: String = "{}"
    ) throws -> [String: Any] {
        let done = expectation(description: "execute \(method)")
        var response: String?
        module.execute(
            method,
            payload: payload,
            resolve: { value in
                response = value as? String
                done.fulfill()
            },
            reject: { code, message, _ in
                XCTFail("Unexpected reject for \(method): \(code ?? "") \(message ?? "")")
                done.fulfill()
            }
        )
        wait(for: [done], timeout: 5)
        let json = try XCTUnwrap(response, "Expected JSON envelope string for \(method)")
        return try XCTUnwrap(
            try JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
            "Expected JSON object envelope for \(method)"
        )
    }

    func testSdkVersionResolvesWithSuccessEnvelope() throws {
        let module = AppactorReactNative()
        let envelope = try execute(module, method: "get_sdk_version")
        let version = try XCTUnwrap(envelope["success"] as? String)
        XCTAssertFalse(version.isEmpty)
        XCTAssertNil(envelope["error"])
    }

    func testRemovedIntegrationCommandsReturnUnknownMethodError() throws {
        let module = AppactorReactNative()
        for method in Self.removedCommands {
            let envelope = try execute(module, method: method)
            let error = try XCTUnwrap(
                envelope["error"] as? [String: Any],
                "Expected error envelope for \(method)"
            )
            XCTAssertEqual(error["code"] as? Int, 1003, "Expected 1003 for \(method)")
            XCTAssertNil(envelope["success"], "Unexpected success envelope for \(method)")
        }
    }

    func testAppleSearchAdsCommandsRemainRegistered() throws {
        let module = AppactorReactNative()
        for method in ["enable_apple_search_ads_tracking", "get_asa_diagnostics"] {
            let envelope = try execute(module, method: method)
            let error = envelope["error"] as? [String: Any]
            XCTAssertNotEqual(error?["code"] as? Int, 1003, "\(method) must remain registered")
        }
    }
}

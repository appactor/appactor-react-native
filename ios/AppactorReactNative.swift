import Foundation
import React
import AppActorPlugin

@objc(AppactorReactNative)
final class AppactorReactNative: RCTEventEmitter {
    @MainActor private var events = StartupEvents()

    private func runOnMainActor(_ block: @escaping @MainActor () -> Void) {
        Task { @MainActor in
            block()
        }
    }

    override init() {
        super.init()
        AppActorPlugin.shared.delegate = self
        runOnMainActor {
            AppActorPlugin.shared.startEventListening()
        }
    }

    deinit {
        // Only release the shared plugin's delegate/event-listening if this
        // instance still owns it. On bridge recreation (RN dev reload, or
        // brownfield/multi-bridge mounts) a new instance may have already
        // registered itself as the delegate before this old instance is
        // deallocated; tearing it down here would clobber the live registration
        // and silently stop event delivery to JS.
        if AppActorPlugin.shared.delegate === self {
            AppActorPlugin.shared.delegate = nil
            runOnMainActor {
                AppActorPlugin.shared.stopEventListening()
            }
        }
    }

    override static func requiresMainQueueSetup() -> Bool {
        true
    }

    override func supportedEvents() -> [String]! {
        ["appactor_event"]
    }

    override func startObserving() {
        runOnMainActor { [weak self] in
            guard let self else { return }
            for event in self.events.start() {
                self.sendEvent(withName: "appactor_event", body: event)
            }
            AppActorPlugin.shared.startEventListening()
        }
    }

    override func stopObserving() {
        runOnMainActor { [weak self] in self?.events.stop() }
    }

    @objc(execute:payload:resolve:reject:)
    func execute(
        _ method: String,
        payload: String,
        resolve: @escaping RCTPromiseResolveBlock,
        reject: @escaping RCTPromiseRejectBlock
    ) {
        Task { @MainActor in
            let response = await AppActorPlugin.shared.executeBridged(method, json: payload)
            self.runOnMainActor { resolve(response) }
        }
    }
}

extension AppactorReactNative: AppActorPluginDelegate {
    func appActorPlugin(
        _ plugin: AppActorPlugin,
        didReceiveEvent eventName: String,
        withJson jsonString: String
    ) {
        runOnMainActor { [weak self] in
            guard let self else { return }
            let event = ["name": eventName, "json": jsonString]
            if self.events.receive(event) {
                self.sendEvent(withName: "appactor_event", body: event)
            }
        }
    }
}

private extension AppActorPlugin {
    @MainActor
    func executeBridged(_ method: String, json: String) async -> String {
        // Remove this compatibility path when the minimum plugin includes native TCF collection.
        guard method == "collect_iab_tcf_consent", !registeredMethods.contains(method) else {
            return await execute(method: method, withJson: json)
        }
        var payload = "{}"
        if let tc = UserDefaults.standard.object(forKey: "IABTCF_TCString") as? String,
           tc.utf8.count <= 1024, tc.wholeMatch(of: #/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*/#) != nil {
            payload = #"{"tc_string":"\#(tc)"}"#
        }
        return await execute(method: "set_ad_consent", withJson: payload)
    }
}

import Foundation

public typealias RCTPromiseResolveBlock = (Any?) -> Void
public typealias RCTPromiseRejectBlock = (String?, String?, Error?) -> Void

open class RCTEventEmitter: NSObject {
    public var emittedEvents: [(String, Any?)] = []

    public override init() {
        super.init()
    }

    open class func requiresMainQueueSetup() -> Bool {
        false
    }

    open func supportedEvents() -> [String]! {
        []
    }

    open func startObserving() {}

    open func stopObserving() {}

    open func sendEvent(withName name: String!, body: Any!) {
        emittedEvents.append((name, body))
    }
}

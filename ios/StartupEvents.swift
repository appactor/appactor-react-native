/// Owned by the emitter on the main actor. Only the initial listener gap is replayed.
struct StartupEvents {
    typealias Event = [String: String]
    private var pending: [Event]? = []
    private var observing = false

    mutating func receive(_ event: Event) -> Bool {
        if observing { return true }
        if pending?.count == 64 { pending?.removeFirst() }
        pending?.append(event)
        return false
    }

    mutating func start() -> [Event] {
        observing = true
        defer { pending = nil }
        return pending ?? []
    }

    mutating func stop() {
        observing = false
        pending = nil
    }
}

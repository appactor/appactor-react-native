// swiftc ios/StartupEvents.swift tests/StartupEventsTests.swift -o /tmp/events && /tmp/events
@main
enum StartupEventsTests {
    static func main() {
        var events = StartupEvents()
        for i in 0...64 { precondition(!events.receive(["json": String(i)])) }
        precondition(events.start().compactMap { $0["json"] } == (1...64).map(String.init))
        precondition(events.start().isEmpty)
        precondition(events.receive(["name": "live"]))
        events.stop()
        precondition(!events.receive(["name": "stopped"]))
        precondition(events.start().isEmpty)
    }
}

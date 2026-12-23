import XCTest

final class Fingers: XCTestCase {
    func testMoves() throws {
        let e = ProcessInfo.processInfo.environment, app = XCUIApplication()
        app.launchEnvironment = ["BLINK_URL": e["BLINK_URL"] ?? "", "BLINK_COOKIE": e["BLINK_COOKIE"] ?? "", "BLINK_JS": e["BLINK_JS"] ?? ""]
        app.launch(); let web = app.webViews.firstMatch; XCTAssertTrue(web.waitForExistence(timeout: 90)); sleep(9)
        let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"; f.timeZone = TimeZone(identifier: "UTC")
        func step(_ s: String) { print("STEP \(f.string(from: Date())) \(s)") }
        func at(_ x: Double, _ y: Double) -> XCUICoordinate { app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
        func drag(_ a: (Double, Double), _ b: (Double, Double), _ v: Double = 700, hold: Double = 0) { at(a.0, a.1).press(forDuration: 0.03, thenDragTo: at(b.0, b.1), withVelocity: XCUIGestureVelocity(rawValue: v), thenHoldForDuration: hold) }
        step("camera to chats, slowly, resting on the way"); drag((0.15, 0.45), (0.6, 0.45), 250, hold: 2.5); sleep(2)
        step("chats to camera, quick"); drag((0.85, 0.45), (0.2, 0.45), 1200); sleep(3)
        step("camera to chats, quick"); drag((0.2, 0.45), (0.85, 0.45), 1200); sleep(2)
        step("chats pulled down"); drag((0.5, 0.35), (0.5, 0.75), 600, hold: 1.2); sleep(3)
        step("chats scrolled"); drag((0.5, 0.8), (0.5, 0.3), 900); sleep(2); drag((0.5, 0.3), (0.5, 0.8), 900); sleep(2)
        step("chat opened"); at(0.6, 0.3).tap(); sleep(3)
        step("chat drawn a little"); drag((0.8, 0.5), (0.62, 0.5), 200, hold: 1.0); sleep(2)
        step("chat drawn away"); drag((0.85, 0.5), (0.3, 0.5), 260, hold: 1.5); sleep(2)
        step("chat again, writing"); at(0.6, 0.3).tap(); sleep(3); at(0.42, 0.925).tap(); sleep(3)
        app.typeText("salam"); sleep(2); step("send pressed")
        let send = web.buttons["إرسال"].firstMatch; if send.waitForExistence(timeout: 5) { send.tap() } else { step("no send button found") }; sleep(3)
        app.typeText("again"); sleep(1); step("return key"); app.typeText("\n"); sleep(3)
        step("chat drawn away with the keyboard open"); drag((0.85, 0.3), (0.2, 0.3), 900); sleep(3)
        step("chats to ads"); drag((0.2, 0.45), (0.85, 0.45), 1200); sleep(3)
        step("ads, beyond the end"); drag((0.2, 0.6), (0.85, 0.6), 700, hold: 1.0); sleep(2)
        step("ads to chats to camera to blinks to explore"); for _ in 0..<4 { drag((0.85, 0.62), (0.2, 0.62), 1400); sleep(2) }
        step("explore scrolled and back"); drag((0.5, 0.8), (0.5, 0.2), 1500); sleep(2); drag((0.5, 0.2), (0.5, 0.85), 2000); sleep(1); drag((0.5, 0.2), (0.5, 0.85), 2000); sleep(2)
        step("explore pulled for a new mix"); drag((0.5, 0.3), (0.5, 0.72), 600, hold: 0.4); sleep(4)
        step("done"); sleep(2)
    }
}

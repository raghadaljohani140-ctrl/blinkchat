import XCTest

final class Fingers: XCTestCase {
    func testMoves() throws {
        let e = ProcessInfo.processInfo.environment, app = XCUIApplication()
        app.launchEnvironment = ["BLINK_URL": e["BLINK_URL"] ?? "", "BLINK_COOKIE": e["BLINK_COOKIE"] ?? "", "BLINK_JS": e["BLINK_JS"] ?? ""]
        app.launch(); let web = app.webViews.firstMatch; XCTAssertTrue(web.waitForExistence(timeout: 90)); sleep(9)
        let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"; f.timeZone = TimeZone(identifier: "UTC"); continueAfterFailure = true
        func step(_ s: String) { print("STEP \(f.string(from: Date())) \(s)") }
        func note(_ n: String) { var r = URLRequest(url: URL(string: (e["BLINK_URL"] ?? "") + "__shot/" + n)!); r.timeoutInterval = 40; let d = DispatchSemaphore(value: 0); URLSession.shared.dataTask(with: r) { _, _, _ in d.signal() }.resume(); _ = d.wait(timeout: .now() + 40) }
        func at(_ x: Double, _ y: Double) -> XCUICoordinate { app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
        func drag(_ a: (Double, Double), _ b: (Double, Double), _ v: Double = 700, hold: Double = 0) { at(a.0, a.1).press(forDuration: 0.03, thenDragTo: at(b.0, b.1), withVelocity: XCUIGestureVelocity(rawValue: v), thenHoldForDuration: hold) }
        func pic(_ n: String) { note("pic-" + n); usleep(1_600_000) }
        step("camera to chats, slowly, resting on the way"); drag((0.1, 0.45), (0.75, 0.45), 260, hold: 2.5); sleep(2); pic("chats")
        step("chats to camera, quick"); drag((0.85, 0.45), (0.2, 0.45), 1400); sleep(3); pic("camera")
        step("camera to chats, quick"); drag((0.15, 0.45), (0.85, 0.45), 1400); sleep(2)
        step("chats pulled down"); drag((0.5, 0.3), (0.5, 0.75), 700, hold: 1.2); sleep(3)
        step("chat opened"); at(0.6, 0.3).tap(); sleep(3); pic("chat")
        step("chat drawn a little"); drag((0.8, 0.5), (0.62, 0.5), 200, hold: 1.0); sleep(2)
        step("chat drawn away"); drag((0.85, 0.5), (0.25, 0.5), 300, hold: 1.4); sleep(2)
        step("chat again, writing"); at(0.6, 0.3).tap(); sleep(3); let box = web.textViews.firstMatch; if box.waitForExistence(timeout: 5) { box.tap() } else { at(0.42, 0.925).tap() }; sleep(3)
        if app.keyboards.firstMatch.waitForExistence(timeout: 6) { step("the keyboard is up"); app.typeText("salam"); sleep(2); pic("typing")
            step("send pressed"); let send = web.buttons["إرسال"].firstMatch; if send.waitForExistence(timeout: 5) { send.tap() } else { step("no send button found") }; sleep(3); step(app.keyboards.firstMatch.exists ? "KEYBOARD STAYS after the button" : "KEYBOARD GONE after the button"); pic("sent")
            if app.keyboards.firstMatch.exists { app.typeText("again"); sleep(1); step("return key"); app.typeText("\n"); sleep(3); step(app.keyboards.firstMatch.exists ? "KEYBOARD STAYS after return" : "KEYBOARD GONE after return"); pic("return") }
        } else { step("NO KEYBOARD"); pic("nokeys") }
        step("chat drawn away with the keyboard open"); drag((0.85, 0.3), (0.2, 0.3), 1000); sleep(3); pic("list")
        step("chats to ads and back to the camera"); drag((0.15, 0.62), (0.85, 0.62), 1400); sleep(2); drag((0.15, 0.62), (0.85, 0.62), 900, hold: 0.6); sleep(2); drag((0.85, 0.62), (0.15, 0.62), 1400); sleep(2); drag((0.85, 0.62), (0.15, 0.62), 1400); sleep(3); pic("camera2")
        step("to blinks"); drag((0.85, 0.5), (0.15, 0.5), 1400); sleep(3); pic("blinks")
        step("a story, up and sideways"); at(0.62, 0.17).tap(); sleep(3); drag((0.5, 0.7), (0.5, 0.35), 500, hold: 1.2); sleep(2); drag((0.2, 0.5), (0.7, 0.5), 500, hold: 1.2); sleep(2); drag((0.5, 0.35), (0.55, 0.75), 700, hold: 1.0); sleep(2); pic("closed")
        step("to explore"); drag((0.85, 0.75), (0.15, 0.75), 1400); sleep(4); pic("explore")
        step("explore, up"); drag((0.5, 0.75), (0.5, 0.35), 500, hold: 1.2); sleep(2); drag((0.5, 0.75), (0.5, 0.2), 1500); sleep(3); drag((0.5, 0.75), (0.5, 0.2), 1500); sleep(3); pic("explore3")
        step("explore, back to the first and pulled"); for _ in 0..<4 { drag((0.5, 0.3), (0.5, 0.8), 1800); sleep(2) }; drag((0.5, 0.3), (0.5, 0.7), 600, hold: 1.0); sleep(3); pic("again")
        step("done"); sleep(2)
    }
}

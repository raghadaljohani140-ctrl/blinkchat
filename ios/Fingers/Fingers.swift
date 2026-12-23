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
        let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        step("from the very edge: camera to chats"); drag((0.004, 0.45), (0.8, 0.45), 900); sleep(3); pic("edge-chats")
        step("notifications on"); let on = web.buttons["تفعيل"].firstMatch
        if on.waitForExistence(timeout: 14) { on.tap(); sleep(3); let ok = board.alerts.buttons.element(boundBy: 1); if ok.waitForExistence(timeout: 8) { pic("ask"); ok.tap() } else { step("NO ALERT") } } else { step("NO TIP") }; sleep(4)
        step("a chat, from the very edge back"); at(0.6, 0.3).tap(); sleep(3); drag((0.996, 0.5), (0.3, 0.5), 700); sleep(3); pic("edge-back")
        step("a chat, the keyboard"); at(0.6, 0.3).tap(); sleep(3); let box = web.textViews.firstMatch; if box.waitForExistence(timeout: 6) { box.tap() }; sleep(4); pic("keyboard"); drag((0.9, 0.3), (0.2, 0.3), 1000); sleep(3)
        step("to the camera"); drag((0.9, 0.6), (0.1, 0.6), 1400); sleep(4)
        step("a video"); let shutter = web.buttons["التقاط"].firstMatch; if shutter.waitForExistence(timeout: 10) { shutter.press(forDuration: 2.2) } else { step("NO SHUTTER") }; sleep(6); pic("video")
        step("scissors"); web.buttons["قص"].firstMatch.tap(); sleep(6); pic("strip"); let y = 0.795
        drag((0.075, y), (0.32, y), 160, hold: 0.4); sleep(2); drag((0.925, y), (0.75, y), 160, hold: 0.4); sleep(2); web.buttons["السرعة"].firstMatch.tap(); sleep(1); web.buttons["كتم الصوت"].firstMatch.tap(); sleep(2); pic("cut")
        step("sent as a story"); web.buttons["قصة"].firstMatch.tap(); sleep(14); pic("story-sent"); note("story")
        step("home, and a call comes"); XCUIDevice.shared.press(.home); sleep(4); note("call"); sleep(4); pic("ring"); 
        let banner = board.staticTexts["مكالمة فيديو واردة"].firstMatch; if banner.waitForExistence(timeout: 12) { step("THE CALL SHOWS"); banner.press(forDuration: 1.6); sleep(3); pic("ring-actions"); let yes = board.buttons["رد"].firstMatch; if yes.waitForExistence(timeout: 6) { yes.tap() } else { step("NO ANSWER BUTTON") } } else { step("NO BANNER"); pic("nobanner") }
        sleep(12); pic("answered"); note("calls")
        step("done"); sleep(2)
    }
}

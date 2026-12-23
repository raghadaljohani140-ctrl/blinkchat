import XCTest

final class Fingers: XCTestCase {
    private let e = ProcessInfo.processInfo.environment, app = XCUIApplication(), board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private func step(_ s: String) { let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"; f.timeZone = TimeZone(identifier: "UTC"); print("STEP \(f.string(from: Date())) \(s)") }
    @discardableResult private func get(_ path: String, _ secs: Double = 40) -> String {
        var c = URLComponents(string: (e["BLINK_URL"] ?? "") + path)!; if let q = path.split(separator: "?").dropFirst().first { c = URLComponents(string: (e["BLINK_URL"] ?? "") + path.split(separator: "?")[0])!; c.queryItems = [URLQueryItem(name: "l", value: String(q))] }
        var r = URLRequest(url: c.url!); r.timeoutInterval = secs; let d = DispatchSemaphore(value: 0); var out = ""
        URLSession.shared.dataTask(with: r) { b, _, _ in out = b.flatMap { String(data: $0, encoding: .utf8) } ?? ""; d.signal() }.resume(); _ = d.wait(timeout: .now() + secs); return out
    }
    private func note(_ n: String) { get("__shot/" + n) }
    private func pic(_ n: String) { note("pic-" + n); usleep(1_300_000) }
    // the finger is put on the screen itself: asking the app for its elements takes a minute on this machine, so the page says where things are
    private func at(_ x: Double, _ y: Double) -> XCUICoordinate { board.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
    private func drag(_ a: (Double, Double), _ b: (Double, Double), _ v: Double = 700, hold: Double = 0) { at(a.0, a.1).press(forDuration: 0.03, thenDragTo: at(b.0, b.1), withVelocity: XCUIGestureVelocity(rawValue: v), thenHoldForDuration: hold) }
    private func whereIs(_ label: String, _ secs: Int = 14) -> (Double, Double)? { for _ in 0..<secs * 2 { let p = get("__where?" + label, 5).split(separator: " ").compactMap { Double($0) }; if p.count == 2 { return (p[0], p[1]) }; usleep(500_000) }; step("NOT THERE: " + label); return nil }
    @discardableResult private func tap(_ label: String, _ secs: Int = 14) -> Bool { guard let p = whereIs(label, secs) else { return false }; at(p.0, p.1).tap(); return true }
    private func start() { continueAfterFailure = true; app.launchEnvironment = ["BLINK_URL": e["BLINK_URL"] ?? "", "BLINK_COOKIE": e["BLINK_COOKIE"] ?? "", "BLINK_JS": e["BLINK_JS"] ?? ""]; app.launch(); _ = whereIs("الكاميرا", 90); sleep(5); step("open, the board is \(board.frame)") }

    func testA() throws {
        start()
        step("from the very edge: camera to chats"); drag((0.004, 0.45), (0.8, 0.45), 900); sleep(3)
        step("a chat, the keyboard without its bar"); at(0.6, 0.3).tap(); sleep(3); tap("أرسل دردشة..."); sleep(4); pic("a1-keyboard"); step("and away from the very edge"); at(0.5, 0.2).tap(); sleep(2); drag((0.996, 0.3), (0.3, 0.3), 700); sleep(3); pic("a2-back")
        step("to the camera, a photo"); drag((0.9, 0.5), (0.1, 0.5), 1400); sleep(3); tap("التقاط"); _ = whereIs("نص", 40); sleep(2); pic("a3-photo")
        step("a touch on the picture"); at(0.45, 0.36).tap(); _ = whereIs("تم", 30); sleep(3); pic("a4-touch"); step("letters"); for x in [0.15, 0.45, 0.65, 0.35] { at(x, 0.735).tap(); usleep(300_000) }; sleep(1); pic("a5-words"); tap("رقعة"); sleep(1); at(0.55, 0.735).tap(); sleep(1); pic("a6-look"); tap("تم"); sleep(3); pic("a7-done")
        step("a sound"); tap("إضافة صوت"); _ = whereIs("تشغيل ليلة خليجية", 30); sleep(1); pic("a8-list"); tap("تشغيل ليلة خليجية"); _ = whereIs("استخدم", 30); sleep(2); pic("a9-heard"); tap("استخدم"); _ = whereIs("تغيير الصوت", 30); sleep(3); pic("a10-bar"); step("push the wave"); drag((0.6, 0.80), (0.3, 0.80), 300, hold: 0.2); sleep(3); pic("a11-part")
        step("sent"); at(0.5, 0.35).tap(); sleep(1); tap("قصة للعام", 10); _ = whereIs("التقاط", 60); sleep(9); note("story"); step("in Explore"); tap("اكسبلور"); sleep(8); pic("a12-explore"); step("done"); sleep(1)
    }
    private func film() { tap("فيديو"); sleep(1); tap("تسجيل"); sleep(3); tap("تسجيل"); if whereIs("قص", 40) == nil { step("NO VIDEO") }; sleep(2) }
    func testB() throws {
        start()
        step("a video"); film(); pic("b1-video")
        step("scissors"); tap("قص"); sleep(6); let y = 0.795; drag((0.075, y), (0.32, y), 160, hold: 0.4); sleep(2); drag((0.925, y), (0.75, y), 160, hold: 0.4); sleep(2); pic("b2-strip")
        step("a sound under it"); tap("إضافة صوت"); tap("تشغيل ليلة خليجية", 30); tap("استخدم", 30); _ = whereIs("تغيير الصوت", 30); sleep(4); pic("b3-sound")
        step("sent"); at(0.5, 0.35).tap(); sleep(2); tap("قصة للعام", 10); _ = whereIs("تسجيل", 60); sleep(14); note("story"); pic("b4-sent")
        step("another, with its own voice"); film(); tap("قصة للعام", 10); _ = whereIs("تسجيل", 60); sleep(14); note("story")
        step("notifications"); tap("المحادثات"); sleep(3); if tap("تفعيل", 30) { sleep(3); let ok = board.alerts.buttons.element(boundBy: 1); if ok.waitForExistence(timeout: 20) { ok.tap() } else { step("NO ALERT") } }; sleep(5)
        step("home, and a call comes"); XCUIDevice.shared.press(.home); sleep(4); note("call"); sleep(3); pic("b5-ring")
        let banner = board.staticTexts["مكالمة فيديو واردة"].firstMatch; if banner.waitForExistence(timeout: 12) { step("THE CALL SHOWS"); banner.press(forDuration: 1.6); sleep(3); pic("b6-actions"); let yes = board.buttons["رد"].firstMatch; if yes.waitForExistence(timeout: 6) { yes.tap(); step("ANSWERED") } else { step("NO ANSWER BUTTON") } } else { step("NO BANNER") }
        sleep(12); pic("b7-answered"); note("calls"); step("done"); sleep(1)
    }

    // the web app on the home screen, put there through Safari: its page is measured, and pictures are taken of every way to fill the screen
    private func any(_ a: XCUIApplication, _ names: [String], _ secs: Double = 8) -> XCUIElement? {
        let end = Date().addingTimeInterval(secs); while Date() < end { for n in names { for q in [a.buttons, a.cells, a.staticTexts, a.otherElements, a.menuItems] { let x = q[n].firstMatch; if x.exists { return x } } }; usleep(400_000) }; return nil
    }
    private func tree(_ a: XCUIApplication, _ n: String) { print("TREE \(n)"); for l in a.debugDescription.split(separator: "\n") where l.contains("label:") || l.contains("identifier:") { print("TREE " + l.trimmingCharacters(in: .whitespaces).prefix(170)) } }
    func testC() throws {
        continueAfterFailure = true; let web = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"); web.launch(); sleep(5); if #available(iOS 16.4, *) { web.open(URL(string: e["BLINK_URL"] ?? "")!) }; step("Safari"); sleep(12); pic("c0-safari")
        for n in ["Continue", "Close", "Not Now"] { if let x = any(web, [n], 1) { x.tap(); sleep(1) } }
        if let s = any(web, ["ShareButton"], 3) { s.tap() } else if let m = any(web, ["MoreMenuButton", "More", "PageFormatMenuButton"], 6) { m.tap(); sleep(2); if let s = any(web, ["ShareButton", "Share", "Share…"], 6) { s.tap() } else { tree(web, "menu") } } else { tree(web, "safari") }
        sleep(4); pic("c1-share"); var add = any(web, ["Add to Home Screen"], 3)
        if add == nil, let v = any(web, ["View More", "More"], 3) { v.tap(); sleep(2); add = any(web, ["Add to Home Screen"], 3) }
        if add == nil { tree(web, "share"); web.swipeUp(); sleep(2); add = any(web, ["Add to Home Screen"], 4) }
        guard let a = add else { step("NO ADD"); tree(web, "after"); pic("c1-none"); return }
        if !a.isHittable { web.swipeUp(); sleep(2) }; a.tap(); sleep(4); pic("c2-add"); if let ok = any(web, ["Add"], 8) { ok.tap() } else { tree(web, "add") }; sleep(5); pic("c3-home")
        let icon = board.icons["BlinkWeb"].firstMatch; if !icon.waitForExistence(timeout: 10) { XCUIDevice.shared.press(.home); sleep(2); board.swipeLeft(); sleep(2) }
        if icon.waitForExistence(timeout: 8) { step("opened from the home screen"); icon.tap() } else { step("NO ICON"); tree(board, "board"); return }
        for _ in 0..<60 { if get("__done", 5) == "yes" { break }; sleep(2) }; step("done")
    }

    // Explore under the finger: another one with every pull, the buttons, the comments with the keyboard; all of it filmed
    func testD() throws {
        start(); step("Explore"); tap("اكسبلور"); sleep(6); pic("d1-explore")
        note("rec-on"); sleep(2); for i in 1...3 { step("pull \(i)"); drag((0.62, 0.30), (0.62, 0.60), 800, hold: 0.05); usleep(1_700_000) }; note("rec-off"); sleep(1); pic("d2-pulled")
        step("a short pull that stays"); drag((0.62, 0.30), (0.62, 0.36), 500, hold: 0.2); sleep(2)
        note("rec-on"); sleep(2); step("heart"); tap("إعجاب"); usleep(1_500_000); step("passed on"); tap("إعادة نشر"); usleep(1_500_000); step("comments"); tap("التعليقات"); sleep(3); note("rec-off"); pic("d3-comments")
        step("the keyboard"); tap("اكتب تعليق"); sleep(4); pic("d4-keyboard"); for x in [0.15, 0.45, 0.65, 0.35] { at(x, 0.735).tap(); usleep(300_000) }; sleep(1); pic("d5-words"); tap("إرسال"); sleep(3); pic("d6-sent"); step("an answer"); if tap("رد") { sleep(2); pic("d7-answer") }
        step("away"); note("rec-on"); sleep(2); drag((0.5, 0.2), (0.5, 0.75), 1200); sleep(2); note("rec-off"); pic("d8-away")
        step("a call"); tap("المحادثات"); sleep(3); at(0.6, 0.27).tap(); sleep(3); pic("d9-chat"); if tap("مكالمة فيديو") { sleep(4); let b = board.alerts.buttons; for n in ["Allow", "OK", "السماح", "موافق"] where b[n].exists { b[n].tap(); sleep(2) }; pic("d10-call"); tap("إنهاء"); sleep(2) }
        step("done"); sleep(1)
    }

    // writing: the send button beside the keyboard, in a chat and under a blink
    private func letters() { if whereIs("KEYS", 70) == nil { step("NO KEYBOARD") }; sleep(2); for x in [0.15, 0.45, 0.65, 0.35] { at(x, 0.71).tap(); usleep(400_000) }; sleep(2) }
    @discardableResult private func press(_ l: String) -> Bool { if let p = whereIs(l) { step("«\(l)» at \(p.0) \(p.1)"); at(p.0, p.1).tap(); return true }; return false }
    func testE() throws {
        start(); step("Explore"); tap("اكسبلور"); sleep(6); press("التعليقات"); sleep(4); press("اكتب تعليق"); letters(); pic("e1-words"); press("إرسال"); sleep(4); pic("e2-sent")
        letters(); press("إرسال"); sleep(4); pic("e3-again"); step("an answer"); if press("رد") { letters(); pic("e4-answering"); press("إرسال"); sleep(4); pic("e5-answer") }
        step("away"); drag((0.5, 0.12), (0.5, 0.5), 1200); sleep(3); pic("e6-away")
        if whereIs("اكتب تعليق", 2) != nil { drag((0.5, 0.4), (0.5, 0.85), 1200); sleep(3); pic("e7-explore") }
        step("a chat"); tap("المحادثات"); sleep(3); at(0.6, 0.27).tap(); sleep(3); press("أرسل دردشة..."); letters(); pic("e8-chat"); press("إرسال"); sleep(3); pic("e9-sent"); letters(); press("إرسال"); sleep(3); pic("e10-again")
        step("done"); sleep(1)
    }

    // the new look on a real system: every section, the offers on their map, the page where one is written with the wheel for its hours, the dark version, and no connection
    func testF() throws {
        note("rec-on"); start(); note("rec-off"); pic("f01-camera"); step("a chat"); tap("المحادثات"); sleep(4); pic("f00-chats"); tap("الكاميرا"); sleep(3); film(); pic("f01-video"); tap("رجوع"); sleep(3); step("chats"); tap("المحادثات"); sleep(5); pic("f02-chats")
        step("around"); tap("حولك"); sleep(10); pic("f03-around"); tap("الجمعة"); sleep(4); pic("f04-friday"); step("the next card"); drag((0.25, 0.80), (0.85, 0.80), 600); sleep(4); pic("f05-next")
        step("about it"); at(0.4, 0.80).tap(); sleep(3); pic("f06-offer"); drag((0.5, 0.5), (0.5, 0.95), 1400); sleep(3); step("the map is moved"); drag((0.6, 0.5), (0.3, 0.42), 500, hold: 0.3); sleep(4); pic("f07-moved")
        step("+"); tap("أضف عرضك"); sleep(8); pic("f08-form"); tap("كل المشروبات بـ10"); letters(); pic("f09-typing"); drag((0.5, 0.32), (0.5, 0.27), 300, hold: 0.2); sleep(2); tap("الجمعة"); sleep(1); tap("السبت"); sleep(2); pic("f10-days")
        step("the hours"); tap("من الساعة"); sleep(4); pic("f11-wheel"); at(0.5, 0.12).tap(); sleep(3); pic("f12-after"); step("published"); tap("انشر العرض"); sleep(6); pic("f13-published")
        step("the ads"); tap("الإعلانات"); sleep(4); pic("f14-ads"); step("Explore"); tap("اكسبلور"); sleep(8); pic("f15-explore"); step("blinks"); tap("البلينكسات"); sleep(5); pic("f16-blinks")
        step("me"); tap("حسابي"); sleep(4); pic("f17-me"); tap("الإعدادات"); sleep(3); tap("المظهر*"); sleep(3); pic("f18-look"); step("dark"); tap("داكن"); sleep(3); pic("f19-dark"); tap("رجوع"); sleep(2); tap("رجوع"); sleep(2); pic("f20-me-dark"); tap("رجوع"); sleep(3); tap("المحادثات"); sleep(4); pic("f21-chats-dark"); tap("حولك"); sleep(6); pic("f22-around-dark")
        step("no connection"); app.terminate(); app.launchEnvironment["BLINK_URL"] = "http://127.0.0.1:8129/"; app.launch(); sleep(14); pic("f23-offline"); step("done"); sleep(1)
    }
}

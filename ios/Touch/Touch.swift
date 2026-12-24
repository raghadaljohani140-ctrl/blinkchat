import XCTest

// Real fingers on the writing tool: these taps go through the phone's own touches, as a person's do. What the page notices comes from ios/touch.js
final class Touch: XCTestCase {
  let env = ProcessInfo.processInfo.environment, app = XCUIApplication()
  func note(_ t: String) { var r = URLRequest(url: URL(string: env["BLINK_URL"]! + "__note")!); r.httpMethod = "POST"; r.httpBody = ("      " + t).data(using: .utf8); r.timeoutInterval = 20; let s = DispatchSemaphore(value: 0); URLSession.shared.dataTask(with: r) { _, _, _ in s.signal() }.resume(); _ = s.wait(timeout: .now() + 20); print("NOTE", t) }
  func shot(_ n: String) { note("picture " + n); do { try XCUIScreen.main.screenshot().image.jpegData(compressionQuality: 0.6)!.write(to: URL(fileURLWithPath: env["OUT"]! + "/" + n + ".jpg")) } catch { note("no picture: \(error)") } }
  func button(_ l: String, _ s: Double = 40) -> XCUIElement { let b = app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", l)).firstMatch; let there = b.waitForExistence(timeout: s); note("\(l) \(there ? "\(b.frame)" : "is not there")"); return b }
  func tap(_ l: String) { let b = button(l, 8); guard b.exists else { note("NOT THERE \(l)"); return }; let f = b.frame; note("tap \(l)"); app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: f.midX, dy: f.midY)).tap(); usleep(900_000) }
  func testWriting() throws {
    continueAfterFailure = true
    app.launchEnvironment = ["BLINK_URL": env["BLINK_URL"]!, "BLINK_COOKIE": env["BLINK_COOKIE"]!, "BLINK_JS": try String(contentsOfFile: env["BLINK_JS_FILE"]!, encoding: .utf8)]
    app.launch(); _ = button("نص", 200); sleep(1); tap("نص"); for k in 1...5 { shot("t1-opening\(k)") }; sleep(4); shot("t2-words")
    tap("عريض"); shot("t3-touched"); tap("عريض"); shot("t4-again"); tap("بارز"); shot("t6-label"); tap("بارز"); shot("t7-label-off"); tap("بارز")
    tap("الألوان"); shot("t8-colours"); let r = app.coordinate(withNormalizedOffset: .zero), y = button("الألوان", 5).frame.midY
    func drag(_ a: CGVector, _ b: CGVector, _ n: String) { note("drag \(n)"); r.withOffset(a).press(forDuration: 0.03, thenDragTo: r.withOffset(b)); usleep(700_000); shot(n) }
    drag(CGVector(dx: 120, dy: y), CGVector(dx: 114, dy: y - 70), "t9-up"); drag(CGVector(dx: 120, dy: y), CGVector(dx: 126, dy: y + 40), "u0-down"); drag(CGVector(dx: 60, dy: y), CGVector(dx: 230, dy: y + 6), "u1-side")
    tap("الظل"); tap("#ffc233"); shot("u2-yellow"); tap("ظل شفاف"); shot("u3-through"); tap("الألوان"); tap("كلاسيك"); shot("u4-classic"); tap("تم"); sleep(1); shot("u5-done")
  }
}

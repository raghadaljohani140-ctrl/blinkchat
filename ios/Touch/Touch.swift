import XCTest

// Real fingers on the writing tool: these taps go through the phone's own touches, as a person's do. What the page notices comes from ios/touch.js
final class Touch: XCTestCase {
  let env = ProcessInfo.processInfo.environment, app = XCUIApplication()
  func note(_ t: String) { var r = URLRequest(url: URL(string: env["BLINK_URL"]! + "__note")!); r.httpMethod = "POST"; r.httpBody = ("      " + t).data(using: .utf8); r.timeoutInterval = 20; let s = DispatchSemaphore(value: 0); URLSession.shared.dataTask(with: r) { _, _, _ in s.signal() }.resume(); _ = s.wait(timeout: .now() + 20); print("NOTE", t) }
  func shot(_ n: String) { note("picture " + n); do { try XCUIScreen.main.screenshot().image.jpegData(compressionQuality: 0.6)!.write(to: URL(fileURLWithPath: env["OUT"]! + "/" + n + ".jpg")) } catch { note("no picture: \(error)") } }
  func button(_ l: String, _ s: Double = 40) -> XCUIElement { let b = app.webViews.buttons.matching(NSPredicate(format: "label == %@", l)).firstMatch; note("\(l) \(b.waitForExistence(timeout: s)) \(b.frame)"); return b }
  func tap(_ l: String) { let b = button(l, 10); note("tap \(l)"); if b.isHittable { b.tap() } else { b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }; usleep(900_000) }
  func testWriting() throws {
    continueAfterFailure = true
    app.launchEnvironment = ["BLINK_URL": env["BLINK_URL"]!, "BLINK_COOKIE": env["BLINK_COOKIE"]!, "BLINK_JS": try String(contentsOfFile: env["BLINK_JS_FILE"]!, encoding: .utf8)]
    app.launch(); _ = button("الكاميرا", 90); sleep(3); shot("t0-first"); tap("الكاميرا"); sleep(3); _ = button("التقاط"); tap("التقاط"); _ = button("نص"); sleep(1); tap("نص"); sleep(2); shot("t1-writing")
    app.typeText("السلام عليكم"); sleep(1); shot("t2-words")
    tap("عريض"); shot("t3-touched"); tap("عريض"); shot("t4-again"); tap("عريض"); shot("t5-third"); tap("بارز"); shot("t6-label"); tap("بارز"); shot("t7-label-off"); tap("بارز")
    tap("الألوان"); shot("t8-colours"); tap("الظل"); tap("#ff6a13"); shot("t9-orange"); tap("ظل شفاف"); shot("u1-through"); tap("الألوان"); shot("u2-letters")
    button("كلاسيك", 5).press(forDuration: 0.5); usleep(900_000); shot("u3-long"); tap("محاذاة النص"); shot("u4-side"); tap("تم"); sleep(1); shot("u5-done")
  }
}

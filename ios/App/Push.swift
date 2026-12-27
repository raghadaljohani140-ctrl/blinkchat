import UIKit
import WebKit
import UserNotifications

// Apple's notifications. The page asks (window.BLINK_APP.push), iOS gives this phone's token, the page hands it to the server,
// and the server sends through Apple with its own key. A tapped notification opens what it is about.
final class Push: NSObject, UNUserNotificationCenterDelegate {
    static let shared = Push()
    typealias Done = ([String: Any]) -> Void
    weak var web: WKWebView?
    private var waiting: [Done] = []
    private var token: String?
    private var tapped: String?

    func setUp() {
        let c = UNUserNotificationCenter.current()
        c.delegate = self
        c.setNotificationCategories([UNNotificationCategory(identifier: "CALL", actions: [
            UNNotificationAction(identifier: "answer", title: NSLocalizedString("call.answer", comment: ""), options: [.foreground], icon: UNNotificationActionIcon(systemImageName: "phone.fill")),
            UNNotificationAction(identifier: "decline", title: NSLocalizedString("call.decline", comment: ""), options: [.destructive], icon: UNNotificationActionIcon(systemImageName: "phone.down.fill")),
        ], intentIdentifiers: [])])
    }

    func badge(_ n: Int) {
        UNUserNotificationCenter.current().setBadgeCount(max(0, n))
        hush()
    }
    /// The app is open now: a call that rings outside of it has said enough.
    private func hush() {
        let c = UNUserNotificationCenter.current()
        c.getDeliveredNotifications { l in
            let calls = l.filter { $0.request.content.categoryIdentifier == "CALL" }.map { $0.request.identifier }
            if !calls.isEmpty { c.removeDeliveredNotifications(withIdentifiers: calls) }
        }
    }

    func state(_ done: @escaping Done) {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            DispatchQueue.main.async {
                switch s.authorizationStatus {
                case .authorized, .provisional, .ephemeral: self.register(done)
                case .denied: done(["st": "denied"])
                default: done(["st": "off"])
                }
            }
        }
    }

    func turnOn(_ done: @escaping Done) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in self.state(done) }
    }

    func turnOff(_ done: @escaping Done) {
        DispatchQueue.main.async {
            UIApplication.shared.unregisterForRemoteNotifications()
            self.token = nil
            done(["st": "off"])
        }
    }

    private func register(_ done: @escaping Done) {
        if let t = token { done(["st": "on", "token": t]); return }
        waiting.append(done)
        UIApplication.shared.registerForRemoteNotifications()
    }

    func got(_ data: Data) {
        token = data.map { String(format: "%02x", $0) }.joined()
        answer(["st": "on", "token": token ?? ""])
    }
    func failed(_ error: Error) {
        print("BLINK notifications:", error.localizedDescription)
        answer(["st": "error"])
    }
    private func answer(_ v: [String: Any]) {
        let w = waiting
        waiting = []
        w.forEach { $0(v) }
    }

    // while the app is open the page shows its own signs
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done(notification.request.content.userInfo["test"] as? Bool == true ? [.banner, .sound] : [])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        let u = response.notification.request.content.userInfo["link"] as? String ?? ""
        if response.actionIdentifier == "decline" { decline(u, done); return }
        if u.hasPrefix("/"), u.count < 200, response.actionIdentifier != UNNotificationDismissActionIdentifier {
            DispatchQueue.main.async { self.tapped = u + (response.actionIdentifier == "answer" ? "/answer" : ""); self.flush() }
        }
        done()
    }
    /// «Decline» on the notification: the caller hears it at once, and the app stays closed.
    private func decline(_ link: String, _ done: @escaping () -> Void) {
        let id = link.components(separatedBy: "/").last ?? "", start = WebViewController.start
        guard link.hasPrefix("/call/"), !id.isEmpty, let url = URL(string: "/api/calls/\(id)", relativeTo: start) else { done(); return }
        DispatchQueue.main.async {
            WKWebsiteDataStore.default().httpCookieStore.getAllCookies { all in
                var r = URLRequest(url: url, timeoutInterval: 12)
                r.httpMethod = "POST"
                r.httpBody = Data(#"{"what":"reject"}"#.utf8)
                r.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with: all.filter { $0.domain == start.host })
                r.setValue("application/json", forHTTPHeaderField: "Content-Type")
                r.setValue("1", forHTTPHeaderField: "x-blink")
                URLSession.shared.dataTask(with: r) { _, _, _ in DispatchQueue.main.async(execute: done) }.resume()
            }
        }
    }
    /// Something in the app, by its address: now if the page is there, or as soon as it is.
    func open(_ path: String) { tapped = path; flush() }
    func flush() {
        guard let u = tapped, let web = web, !web.isLoading,
              let d = try? JSONSerialization.data(withJSONObject: [u]), let s = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("!!(window.blinkOpen && window.blinkOpen(\(s)[0]))") { r, _ in if r as? Bool == true { self.tapped = nil } }
    }
}

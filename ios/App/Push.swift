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

    func setUp() { UNUserNotificationCenter.current().delegate = self }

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
        if let u = response.notification.request.content.userInfo["link"] as? String, u.hasPrefix("/"), u.count < 200 {
            DispatchQueue.main.async { self.tapped = u; self.flush() }
        }
        done()
    }
    func flush() {
        guard let u = tapped, let web = web, !web.isLoading,
              let d = try? JSONSerialization.data(withJSONObject: [u]), let s = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("!!(window.blinkOpen && window.blinkOpen(\(s)[0]))") { r, _ in if r as? Bool == true { self.tapped = nil } }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Push.shared.setUp()
        return true
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) { Push.shared.got(deviceToken) }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) { Push.shared.failed(error) }
}

import UIKit

// The iPhone app: BLINKCHAT's own pages in a full-screen web view, plus what only an app can do: the phone's own camera under the page
// (Camera.swift), Apple's notifications (Push.swift), the position (Place.swift) and saving to Photos.
@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Push.shared.setUp()
        return true
    }
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: session.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) { Push.shared.got(deviceToken) }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) { Push.shared.failed(error) }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: s)
        let link = options.userActivities.compactMap(Self.path).first
        w.rootViewController = WebViewController(toCamera: options.notificationResponse == nil && link == nil)     // a tapped notification or link opens what it is about
        w.makeKeyAndVisible()
        window = w
        if let l = link { Push.shared.open(l) }
    }
    /// One of our links, touched in WhatsApp or anywhere else: iOS brings it here instead of to the browser (the site says so, see server/index.js).
    func scene(_ scene: UIScene, continue activity: NSUserActivity) { if let l = Self.path(activity) { Push.shared.open(l) } }
    private static func path(_ a: NSUserActivity) -> String? {
        guard a.activityType == NSUserActivityTypeBrowsingWeb, let u = a.webpageURL, u.host == WebViewController.start.host, u.path.hasPrefix("/"), u.path.count < 200 else { return nil }
        return u.path
    }
}

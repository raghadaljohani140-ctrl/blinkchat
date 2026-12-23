import SwiftUI

// The iPhone app: BLINKCHAT's own pages in a full-screen web view, plus what only an app can do (Apple's notifications).
@main
struct BlinkApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    var body: some Scene { WindowGroup { Screen().ignoresSafeArea() } }
}

struct Screen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebViewController { WebViewController() }
    func updateUIViewController(_ controller: WebViewController, context: Context) {}
}

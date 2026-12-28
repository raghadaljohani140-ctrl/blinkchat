import Photos
import UIKit
import WebKit

/// The page without the bar of arrows that browsers put above the keyboard.
final class Page: WKWebView { override var inputAccessoryView: UIView? { nil } }

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    static let start: URL = {
        #if DEBUG
        if let s = Trial.env["BLINK_URL"], let u = URL(string: s) { return u }
        #endif
        return URL(string: "https://blinkchat.duckdns.org/")!
    }()
    private var web: WKWebView!
    private var errorView: UIView?
    private var downloads: [ObjectIdentifier: URL] = [:]
    private var ready = false, light = true
    private let hello = Face()                    // goes on where the launch screen ends, until the page has something to show
    private let place = Place()
    private let camera = Camera()
    private let video = Video()
    private lazy var album = Album(video)
    private let book = Book()
    private let ear = Ear()
    private let voice = Voice()
    private let lock = Lock()
    private let soft = UIImpactFeedbackGenerator(style: .light), firm = UIImpactFeedbackGenerator(style: .medium), notch = UISelectionFeedbackGenerator()
    private let toCamera: Bool

    init(toCamera: Bool) {
        self.toCamera = toCamera
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { nil }

    // the page sees window.BLINK_APP, and asks the phone's position through the app, so iOS asks once and not at every start
    private static let team = String((Bundle.main.object(forInfoDictionaryKey: "BLTeam") as? String ?? "").filter { $0.isASCII && ($0.isLetter || $0.isNumber) })
    /// What the phone is set to (or this app alone, in the settings of iOS): the page speaks as it does. navigator.language says it too, but not on every iOS
    private static let tongue = String((Locale.preferredLanguages.first ?? "").filter { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") })
    private static let bridge = """
    (function () {
      var post = function (m) { window.webkit.messageHandlers.blink.postMessage(m); }, cbs = {}, n = 0;
      var ask = function (t, o) { return new Promise(function (ok) { var id = ++n; cbs[id] = ok; post(Object.assign({ t: t, id: id }, o)); }); };
      window.__blink = function (id, v) { var c = cbs[id]; if (c) { delete cbs[id]; c(v); } };
      window.BLINK_APP = { v: 14, team: '\(team)', lang: '\(tongue)', push: function (what) { return ask(what); }, settings: function (w) { post({ t: 'settings', id: 0, app: w === 'app' }); },
        cam: function (a, o) { return ask('cam', Object.assign({ a: a }, o)); }, bar: function (on) { post({ t: 'bar', id: 0, light: !!on }); }, ready: function () { post({ t: 'ready', id: 0 }); },
        vid: function (a, o) { return ask('vid', Object.assign({ a: a }, o)); }, album: function (a, o) { return ask('album', Object.assign({ a: a }, o)); }, ear: function (a, o) { return ask('ear', Object.assign({ a: a }, o)); }, face: function (a, o) { return ask('face', Object.assign({ a: a }, o)); }, voice: function (a, o) { return ask('voice', Object.assign({ a: a }, o)); }, book: function (a, o) { return ask('book', Object.assign({ a: a }, o)); }, tap: function (k) { post({ t: 'tap', id: 0, k: k || '' }); }, badge: function (n) { post({ t: 'badge', id: 0, n: n }); }, awake: function (on) { post({ t: 'awake', id: 0, on: !!on }); }, near: function (on) { post({ t: 'near', id: 0, on: !!on }); } };
      var once = function (s, e) { ask('place').then(function (v) {
        if (v.lat !== undefined) s({ coords: { latitude: v.lat, longitude: v.lng, accuracy: v.acc, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() });
        else if (e) e({ code: v.code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); }); };
      var w = {}, k = 0;
      try { Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: once,
        watchPosition: function (s, e) { var i = ++k; once(s, e); w[i] = setInterval(function () { if (!document.hidden) once(s, e); }, 15000); return i; },
        clearWatch: function (i) { clearInterval(w[i]); delete w[i]; } } }); } catch (x) {}
    })();
    """

    override var preferredStatusBarStyle: UIStatusBarStyle { light ? .lightContent : .darkContent }

    override func loadView() {
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .default()
        conf.allowsInlineMediaPlayback = true
        conf.mediaTypesRequiringUserActionForPlayback = []
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "page.shy") { conf.mediaTypesRequiringUserActionForPlayback = .all }     // no video begins by itself, as on an iPhone that saves its battery: a simulator has none to save
        #endif
        conf.applicationNameForUserAgent = "BlinkApp/1 Mobile Safari/604.1"
        conf.userContentController.addUserScript(WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        conf.userContentController.add(WeakHandler(self), name: "blink")
        let early = toCamera && camera.first()                      // the camera shows before the page is there, and the page starts as glass
        if early { conf.userContentController.addUserScript(WKUserScript(source: "document.documentElement.classList.add('lens')", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        web = Page(frame: .zero, configuration: conf)
        web.navigationDelegate = self
        web.uiDelegate = self
        video.store = { [weak self] in self?.store($0) }
        web.scrollView.contentInsetAdjustmentBehavior = .never      // the page places itself around the notch
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        let root = UIView()
        root.backgroundColor = early ? Face.night : Face.orange
        if !early {
            hello.translatesAutoresizingMaskIntoConstraints = false
            root.addSubview(hello)
            NSLayoutConstraint.activate([hello.widthAnchor.constraint(equalToConstant: 148), hello.heightAnchor.constraint(equalToConstant: 148),
                                         hello.centerXAnchor.constraint(equalTo: root.centerXAnchor), hello.centerYAnchor.constraint(equalTo: root.centerYAnchor)])
        }
        root.addSubview(camera.view)
        web.frame = root.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        root.addSubview(web)
        view = root
        Push.shared.web = web
        camera.tell = { [weak self] v in
            guard let d = try? JSONSerialization.data(withJSONObject: v), let s = String(data: d, encoding: .utf8) else { return }
            self?.web.evaluateJavaScript("window.blinkCam && window.blinkCam(\(s))", completionHandler: nil)
        }
        voice.tell = { [weak self] v in
            guard let d = try? JSONSerialization.data(withJSONObject: v), let s = String(data: d, encoding: .utf8) else { return }
            self?.web.evaluateJavaScript("window.blinkVoice && window.blinkVoice(\(s))", completionHandler: nil)
        }
        voice.wake.tell = { [weak self] in self?.voice.tell?($0) }
        voice.wake.busy = { [weak self] in self.map { !$0.camera.view.isHidden || $0.ear.busy || $0.lock.shut } ?? true }
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        lock.begin(view)
        // a picture of the screen, or a film of it: the page knows what was on it, and whose it is
        let c = NotificationCenter.default
        c.addObserver(self, selector: #selector(pictured), name: UIApplication.userDidTakeScreenshotNotification, object: nil)
        c.addObserver(self, selector: #selector(filmed), name: UIScreen.capturedDidChangeNotification, object: nil)
        #if DEBUG
        Trial.begin(web) { [weak self] in self?.begin() }
        #else
        begin()
        #endif
    }
    @objc private func pictured() { web.evaluateJavaScript("window.blinkShot && window.blinkShot()", completionHandler: nil) }
    @objc private func filmed() { web.evaluateJavaScript("window.blinkShot && window.blinkShot(\(Self.film))", completionHandler: nil) }
    private static var film: Bool { UIScreen.main.isCaptured && UIScreen.screens.count == 1 }     // shown on a television is not filmed
    private func begin() {
        ready = false
        let kept = Shell.open(web, Self.start)
        Shell.refresh(Self.start) { [weak self] in self?.web.evaluateJavaScript("window.blinkNew && window.blinkNew()", completionHandler: nil) }
        if kept { DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in    // the kept page did not come to life: fetch it
            guard let s = self, !s.ready, s.errorView == nil else { return }
            Shell.forget()
            s.web.load(URLRequest(url: Self.start))
        } }
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == Self.start.host,
              let m = message.body as? [String: Any], let t = m["t"] as? String, let id = (m["id"] as? NSNumber)?.intValue else { return }
        switch t {
        case "state": Push.shared.state { self.reply(id, $0) }
        case "on": Push.shared.turnOn { self.reply(id, $0) }
        case "off": Push.shared.turnOff { self.reply(id, $0) }
        case "place": place.ask { self.reply(id, $0) }
        case "cam": if m["a"] as? String == "open" { voice.wake.rest() }; camera.ask(m) { self.reply(id, $0) }
        case "vid": video.ask(m) { self.reply(id, $0) }
        case "album": album.ask(m, over: self) { self.reply(id, $0) }
        case "ear": if m["a"] as? String == "start" { voice.wake.rest() }; ear.ask(m) { self.reply(id, $0) }
        case "voice": voice.ask(m) { self.reply(id, $0) }
        case "face": lock.ask(m) { self.reply(id, $0) }
        case "book": book.ask(m, over: self) { self.reply(id, $0) }
        case "tap": switch m["k"] as? String ?? "" { case "firm": firm.impactOccurred(); case "notch": notch.selectionChanged(); default: soft.impactOccurred() }
        case "badge": Push.shared.badge(m["n"] as? Int ?? 0)
        case "awake": UIApplication.shared.isIdleTimerDisabled = m["on"] as? Bool ?? false     // a video call keeps the screen lit
        case "near": UIDevice.current.isProximityMonitoringEnabled = m["on"] as? Bool ?? false     // a call at the ear: as long as the phone lies there its screen is dark and takes no touch
        case "bar": light = m["light"] as? Bool ?? true; setNeedsStatusBarAppearanceUpdate()
        case "ready":
            ready = true
            voice.wake.stop()                                     // whoever listened was the page before
            UIDevice.current.isProximityMonitoringEnabled = false     // the page has begun anew, and its call is gone
            hello.removeFromSuperview()
            view.backgroundColor = Face.night
            if Self.film { filmed() }
            Push.shared.flush()
        case "settings": if let u = URL(string: m["app"] as? Bool == true ? UIApplication.openSettingsURLString : UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(u) }
        #if DEBUG
        case "trial":   // on the simulator, which has no buttons to take a picture with and no WhatsApp to touch a link in
            if m["do"] as? String == "picture" { NotificationCenter.default.post(name: UIApplication.userDidTakeScreenshotNotification, object: nil) }
            if let w = m["said"] as? String, let d = Data(base64Encoded: w) { voice.wake.feed(d) }
            if let l = m["link"] as? String { Push.shared.open(l) }
            if let g = m["give"] as? [String] { Album.given = g.compactMap { x in    // name:base64: what the next one who opens the album has chosen
                let p = x.split(separator: ":", maxSplits: 1).map(String.init), u = FileManager.default.temporaryDirectory.appendingPathComponent(p[0])
                return p.count == 2 && (try? Data(base64Encoded: p[1])?.write(to: u)) != nil ? NSItemProvider(contentsOf: u) : nil } }
        #endif
        default: break
        }
    }

    private func reply(_ id: Int, _ value: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: value), let s = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.web.evaluateJavaScript("window.__blink(\(id),\(s))", completionHandler: nil) }
    }

    // camera and microphone: iOS has asked already, so the page does not ask a second time. Only for our own pages.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == Self.start.host && origin.protocol == Self.start.scheme ? .grant : .deny)
    }

    // our pages stay here; calls, WhatsApp, maps and other sites open outside
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if ["blob", "data", "about"].contains(url.scheme ?? "") { decisionHandler(.allow); return }
        if url.scheme == Self.start.scheme, url.host == Self.start.host {
            if action.targetFrame == nil { webView.load(action.request); decisionHandler(.cancel) } else { decisionHandler(.allow) }
            return
        }
        if ["https", "http", "tel", "mailto", "whatsapp", "sms", "maps", "comgooglemaps", "otpauth"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }   // otpauth: the key of the two-step sign-in, for the app that keeps its codes
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { if url.host == Self.start.host { webView.load(action.request) } else { UIApplication.shared.open(url) } }
        return nil
    }

    // files the page hands over: photos and videos go to the phone's Photos, anything else (my data) to the share sheet
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let cd = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        decisionHandler(cd.lowercased().hasPrefix("attachment") || !response.canShowMIMEType ? .download : .allow)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent(suggestedFilename.isEmpty ? "blinkchat" : (suggestedFilename as NSString).lastPathComponent)
        downloads[ObjectIdentifier(download)] = url
        completionHandler(url)
    }
    func downloadDidFinish(_ download: WKDownload) {
        if let url = downloads.removeValue(forKey: ObjectIdentifier(download)) { store(url) }
    }
    private func store(_ url: URL) {
        let video = ["mp4", "mov"].contains(url.pathExtension.lowercased())
        guard video || ["jpg", "jpeg", "png"].contains(url.pathExtension.lowercased()) else { share(url); return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { s in
            guard s == .authorized || s == .limited else { DispatchQueue.main.async { self.share(url) }; return }
            PHPhotoLibrary.shared().performChanges({
                if video { PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: url) } else { PHAssetChangeRequest.creationRequestForAssetFromImage(atFileURL: url) }
            }, completionHandler: { ok, _ in
                DispatchQueue.main.async {
                    if ok { try? FileManager.default.removeItem(at: url); self.web.evaluateJavaScript("window.blinkSaved && window.blinkSaved()", completionHandler: nil) } else { self.share(url) }
                }
            })
        }
    }
    private func share(_ url: URL) { present(UIActivityViewController(activityItems: [url], applicationActivities: nil), animated: true) }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) { downloads.removeValue(forKey: ObjectIdentifier(download)) }

    // no connection: a plain page with a retry button instead of an empty screen
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let e = error as NSError
        print("BLINK load failed:", e.domain, e.code)
        if e.domain == NSURLErrorDomain && e.code != NSURLErrorCancelled { showError() }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        errorView?.removeFromSuperview()
        errorView = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { Push.shared.flush() }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

    private func showError() {
        guard errorView == nil else { return }
        let title = UILabel(), note = UILabel(), retry = UIButton(type: .system), face = Face()
        title.text = NSLocalizedString("offline", comment: "")
        title.font = .systemFont(ofSize: 26, weight: .heavy)
        note.text = NSLocalizedString("offline.note", comment: "")
        note.font = .systemFont(ofSize: 17, weight: .medium)
        note.numberOfLines = 0
        var look = UIButton.Configuration.filled()
        look.attributedTitle = AttributedString(NSLocalizedString("again", comment: ""), attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 19, weight: .bold)]))
        look.baseBackgroundColor = Face.plum
        look.baseForegroundColor = .white
        look.cornerStyle = .capsule
        retry.configuration = look
        retry.addTarget(self, action: #selector(retryTapped), for: .touchUpInside)
        [title, note].forEach { $0.textAlignment = .center; $0.textColor = Face.plum }
        let stack = UIStackView(arrangedSubviews: [face, title, note, retry])
        stack.axis = .vertical
        stack.spacing = 14
        stack.setCustomSpacing(26, after: note)
        stack.translatesAutoresizingMaskIntoConstraints = false
        let box = UIView(frame: view.bounds)
        box.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        box.backgroundColor = Face.orange
        box.addSubview(stack)
        NSLayoutConstraint.activate([face.heightAnchor.constraint(equalToConstant: 120), retry.heightAnchor.constraint(equalToConstant: 58),
                                     stack.centerYAnchor.constraint(equalTo: box.centerYAnchor),
                                     stack.leadingAnchor.constraint(equalTo: box.leadingAnchor, constant: 32),
                                     stack.trailingAnchor.constraint(equalTo: box.trailingAnchor, constant: -32)])
        view.addSubview(box)
        errorView = box
    }
    @objc private func retryTapped() {
        errorView?.removeFromSuperview()
        errorView = nil
        web.load(URLRequest(url: Self.start))
    }
}

#if DEBUG
/// For trying the app on a simulator (ios/build.sh check): another address, a signed-in session, and steps to walk through. Never in the real app.
@MainActor enum Trial {
    static let env = ProcessInfo.processInfo.environment
    static func begin(_ web: WKWebView, _ go: @escaping @MainActor @Sendable () -> Void) {
        print("BLINK saves the battery:", ProcessInfo.processInfo.isLowPowerModeEnabled)
        if let js = env["BLINK_JS"] { walk(web, js, 0) }    // also without a session: then the steps begin where a new person does
        if env["BLINK_COOKIE"] == "none" { web.configuration.websiteDataStore.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast, completionHandler: go); return }    // as on a phone that has never had the app
        guard let c = env["BLINK_COOKIE"]?.split(separator: "=", maxSplits: 1).map(String.init), c.count == 2, let host = WebViewController.start.host,
              let k = HTTPCookie(properties: [.name: c[0], .value: c[1], .domain: host, .path: "/", .expires: Date().addingTimeInterval(86400)]) else { go(); return }
        web.configuration.websiteDataStore.httpCookieStore.setCookie(k, completionHandler: go)
    }
    private static func walk(_ web: WKWebView, _ js: String, _ n: Int) {    // once the page is there
        web.evaluateJavaScript("!!window.BLINK_APP && !!document.querySelector('#root > *')") { v, _ in
            guard v as? Bool == true || n > 240 else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { walk(web, js, n + 1) }; return }
            web.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
                switch r { case .success(let v): print("TRIAL ok:", v); case .failure(let e): print("TRIAL failed:", e) }
                fflush(stdout)
            }
        }
    }
}
#endif

/// The logo, drawn here: without a connection the page that holds it cannot be shown.
final class Face: UIView {
    static let plum = UIColor(red: 0.165, green: 0.059, blue: 0.227, alpha: 1), orange = UIColor(red: 1, green: 0.416, blue: 0.075, alpha: 1), night = UIColor.black // night: around the camera, as in web/styles/base.css
    override init(frame: CGRect) { super.init(frame: frame); isOpaque = false; contentMode = .redraw }
    required init?(coder: NSCoder) { fatalError("made in code only") }
    override func draw(_ rect: CGRect) {
        let k = min(bounds.width, bounds.height) / 100, p = { (x: CGFloat, y: CGFloat) in CGPoint(x: x, y: y) }
        guard let c = UIGraphicsGetCurrentContext() else { return }
        c.translateBy(x: (bounds.width - 100 * k) / 2, y: 0)
        c.scaleBy(x: k, y: k)
        let bubble = UIBezierPath(), wink = UIBezierPath()
        bubble.move(to: p(50, 8))
        bubble.addCurve(to: p(94, 48), controlPoint1: p(77, 8), controlPoint2: p(94, 26))
        bubble.addCurve(to: p(50, 87), controlPoint1: p(94, 70), controlPoint2: p(76, 87))
        bubble.addCurve(to: p(32, 84), controlPoint1: p(43, 87), controlPoint2: p(37, 86))
        bubble.addLine(to: p(12, 92))
        bubble.addLine(to: p(17, 73))
        bubble.addCurve(to: p(6, 48), controlPoint1: p(10, 66), controlPoint2: p(6, 58))
        bubble.addCurve(to: p(50, 8), controlPoint1: p(6, 26), controlPoint2: p(23, 8))
        Self.plum.setFill()
        bubble.fill()
        Self.orange.setFill()
        UIBezierPath(ovalIn: CGRect(x: 24.5, y: 37.5, width: 19, height: 19)).fill()
        wink.move(to: p(56, 50))
        wink.addQuadCurve(to: p(76, 50), controlPoint: p(66, 36))
        wink.lineWidth = 8
        wink.lineCapStyle = .round
        Self.orange.setStroke()
        wink.stroke()
    }
}

// the page holds the app only weakly (a script handler is kept by the web view)
final class WeakHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) { target?.userContentController(ucc, didReceive: message) }
}

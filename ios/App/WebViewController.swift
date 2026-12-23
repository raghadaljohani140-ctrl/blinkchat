import UIKit
import WebKit

final class WebViewController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    static let start = URL(string: "https://blinkchat.duckdns.org/")!
    private var web: WKWebView!
    private var errorView: UIView?
    private var downloads: [ObjectIdentifier: URL] = [:]
    private let place = Place()

    // the page sees window.BLINK_APP, and asks the phone's position through the app, so iOS asks once and not at every start
    private static let bridge = """
    (function () {
      var post = function (m) { window.webkit.messageHandlers.blink.postMessage(m); }, cbs = {}, n = 0;
      var ask = function (t) { return new Promise(function (ok) { var id = ++n; cbs[id] = ok; post({ t: t, id: id }); }); };
      window.__blink = function (id, v) { var c = cbs[id]; if (c) { delete cbs[id]; c(v); } };
      window.BLINK_APP = { push: function (what) { return ask(what); }, settings: function () { post({ t: 'settings', id: 0 }); } };
      var once = function (s, e) { ask('place').then(function (v) {
        if (v.lat !== undefined) s({ coords: { latitude: v.lat, longitude: v.lng, accuracy: v.acc, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() });
        else if (e) e({ code: v.code, message: '', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }); }); };
      var w = {}, k = 0;
      try { Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: once,
        watchPosition: function (s, e) { var i = ++k; once(s, e); w[i] = setInterval(function () { if (!document.hidden) once(s, e); }, 15000); return i; },
        clearWatch: function (i) { clearInterval(w[i]); delete w[i]; } } }); } catch (x) {}
    })();
    """

    override var preferredStatusBarStyle: UIStatusBarStyle { .default }

    override func loadView() {
        let conf = WKWebViewConfiguration()
        conf.websiteDataStore = .default()
        conf.allowsInlineMediaPlayback = true
        conf.mediaTypesRequiringUserActionForPlayback = []
        conf.applicationNameForUserAgent = "BlinkApp/1 Mobile Safari/604.1"
        conf.userContentController.addUserScript(WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        conf.userContentController.add(WeakHandler(self), name: "blink")
        web = WKWebView(frame: .zero, configuration: conf)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never      // the page places itself around the notch
        web.scrollView.bounces = false
        web.isOpaque = false
        web.backgroundColor = UIColor(named: "Launch")
        for side in [UIRectEdge.left, UIRectEdge.right] {
            let g = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(edge(_:)))
            g.edges = side
            web.addGestureRecognizer(g)
        }
        let root = UIView()
        root.backgroundColor = UIColor(named: "Launch")
        web.frame = root.bounds
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        root.addSubview(web)
        view = root
        Push.shared.web = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: Self.start))
    }

    // a swipe in from the right edge goes back, as pages come from the left in Arabic
    @objc private func edge(_ g: UIScreenEdgePanGestureRecognizer) {
        guard g.state == .ended, g.edges == .right, g.translation(in: view).x < -60 else { return }
        web.evaluateJavaScript("history.state && history.state.d > 0 && history.back()", completionHandler: nil)
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == Self.start.host,
              let m = message.body as? [String: Any], let t = m["t"] as? String, let id = (m["id"] as? NSNumber)?.intValue else { return }
        switch t {
        case "state": Push.shared.state { self.reply(id, $0) }
        case "on": Push.shared.turnOn { self.reply(id, $0) }
        case "off": Push.shared.turnOff { self.reply(id, $0) }
        case "place": place.ask { self.reply(id, $0) }
        case "settings": if let u = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(u) }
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
        decisionHandler(origin.host == Self.start.host && origin.protocol == "https" ? .grant : .deny)
    }

    // our pages stay here; calls, WhatsApp, maps and other sites open outside
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if ["blob", "data", "about"].contains(url.scheme ?? "") { decisionHandler(.allow); return }
        if url.scheme == "https", url.host == Self.start.host {
            if action.targetFrame == nil { webView.load(action.request); decisionHandler(.cancel) } else { decisionHandler(.allow) }
            return
        }
        if ["https", "http", "tel", "mailto", "whatsapp", "sms", "maps", "comgooglemaps"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { if url.host == Self.start.host { webView.load(action.request) } else { UIApplication.shared.open(url) } }
        return nil
    }

    // files the page hands over (a photo to save, my data): the share sheet, which can also save to Photos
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
        guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        present(UIActivityViewController(activityItems: [url], applicationActivities: nil), animated: true)
    }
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
        let title = UILabel(), note = UILabel(), retry = UIButton(type: .system)
        title.text = "ما قدرنا نتصل"
        title.font = .systemFont(ofSize: 22, weight: .bold)
        note.text = "تأكد من الإنترنت وجرّب مرة ثانية."
        note.numberOfLines = 0
        retry.setTitle("إعادة المحاولة", for: .normal)
        retry.titleLabel?.font = .systemFont(ofSize: 18, weight: .semibold)
        retry.addTarget(self, action: #selector(retryTapped), for: .touchUpInside)
        [title, note].forEach { $0.textAlignment = .center }
        let stack = UIStackView(arrangedSubviews: [title, note, retry])
        stack.axis = .vertical
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false
        let box = UIView(frame: view.bounds)
        box.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        box.backgroundColor = .systemBackground
        box.addSubview(stack)
        NSLayoutConstraint.activate([stack.centerYAnchor.constraint(equalTo: box.centerYAnchor),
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

// the page holds the app only weakly (a script handler is kept by the web view)
final class WeakHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?
    init(_ target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) { target?.userContentController(ucc, didReceive: message) }
}

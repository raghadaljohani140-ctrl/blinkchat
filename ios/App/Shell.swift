import WebKit

// The first page, kept from last time, so the app opens at once instead of waiting for the network. It only names the site's own files,
// which the web view has kept as well. A fresh copy is fetched every time, for the next opening.
enum Shell {
    private static let d = UserDefaults.standard

    /// True when the kept page was used.
    static func open(_ web: WKWebView, _ url: URL) -> Bool {
        if let page = d.data(forKey: "shell.page"), d.string(forKey: "shell.url") == url.absoluteString, let rules = d.string(forKey: "shell.rules"),
           let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": rules]) {
            web.loadSimulatedRequest(URLRequest(url: url), response: r, responseData: page)
            return true
        }
        web.load(URLRequest(url: url))
        return false
    }
    static func forget() { d.removeObject(forKey: "shell.page") }

    /// Calls back when the site has a newer version than the page that was kept.
    static func refresh(_ url: URL, _ newer: @escaping () -> Void) {
        var q = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        q.setValue("text/html", forHTTPHeaderField: "Accept")
        URLSession.shared.dataTask(with: q) { data, answer, _ in
            guard let r = answer as? HTTPURLResponse, r.statusCode == 200, r.url?.host == url.host, let page = data, page.count < 200_000,
                  let rules = r.value(forHTTPHeaderField: "Content-Security-Policy"), String(data: page, encoding: .utf8)?.contains("id=\"root\"") == true else { return }
            DispatchQueue.main.async {
                let old = d.data(forKey: "shell.page")
                d.set(page, forKey: "shell.page")
                d.set(rules, forKey: "shell.rules")
                d.set(url.absoluteString, forKey: "shell.url")
                if let o = old, o != page { newer() }
            }
        }.resume()
    }
}

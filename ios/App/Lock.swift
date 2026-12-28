import LocalAuthentication
import Security
import UIKit

/// The face, or the finger. Two things: a long random word for each account, which iOS hands out only to the face it knows, and with which the page signs in (web/src/app/faceid.js); and the cover over the app,
/// for whoever wants it locked. Of the face the app learns nothing but yes or no.
final class Lock {
    typealias Done = ([String: Any]) -> Void
    private static let service = "org.duckdns.blinkchat.face"
    private let saved = UserDefaults.standard
    weak var over: UIView?                                      // what the cover lies on
    private(set) var shut = false                               // nobody may see the app just now
    private var cover: UIView?, left = Date.distantPast, asking = false, tried = false

    init() {
        shut = saved.bool(forKey: "lock")
        let c = NotificationCenter.default
        c.addObserver(self, selector: #selector(leaving), name: UIApplication.willResignActiveNotification, object: nil)
        c.addObserver(self, selector: #selector(gone), name: UIApplication.didEnterBackgroundNotification, object: nil)
        c.addObserver(self, selector: #selector(back), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    func ask(_ m: [String: Any], _ done: @escaping Done) {      // always on the main queue
        let who = m["user"] as? String ?? ""
        switch m["a"] as? String ?? "" {
        case "can": done(can())
        case "make": make(who, m["name"] as? String ?? "", done)
        case "get": get(who, done)
        case "drop": SecItemDelete(item(who) as CFDictionary); SecItemDelete(note(who) as CFDictionary); done([:])
        case "lock": set(m["on"] as? Bool ?? false, done)
        default: done(["err": "none"])
        }
    }

    private func can() -> [String: Any] {
        let c = LAContext()
        var e: NSError?
        let ok = c.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &e)
        return ["ok": ok, "kind": c.biometryType == .faceID ? "face" : c.biometryType == .touchID ? "touch" : "", "why": ok ? "" : e?.code == LAError.biometryNotEnrolled.rawValue ? "unset" : e?.code == LAError.biometryLockout.rawValue ? "locked" : "off", "list": list(), "lock": saved.bool(forKey: "lock")]
    }

    // ---- the word of an account
    private func item(_ who: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: Self.service, kSecAttrAccount: who] }
    /// whose word there is, to be read without a face
    private func note(_ who: String) -> [CFString: Any] { [kSecClass: kSecClassGenericPassword, kSecAttrService: Self.service + ".who", kSecAttrAccount: who] }
    private func list() -> [[String: Any]] {
        var out: CFTypeRef?
        let q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: Self.service + ".who", kSecMatchLimit: kSecMatchLimitAll, kSecReturnAttributes: true]
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let l = out as? [[CFString: Any]] else { return [] }
        return l.compactMap { x in (x[kSecAttrAccount] as? String).map { ["id": $0, "name": x[kSecAttrLabel] as? String ?? ""] } }
    }
    private func make(_ who: String, _ name: String, _ done: @escaping Done) {
        guard !who.isEmpty else { done(["err": "none"]); return }
        look(.deviceOwnerAuthenticationWithBiometrics) { err in
            if let e = err { done(["err": e]); return }
            var b = [UInt8](repeating: 0, count: 32), why: Unmanaged<CFError>?
            guard SecRandomCopyBytes(kSecRandomDefault, b.count, &b) == errSecSuccess,
                  let may = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, &why) else { done(["err": "none"]); return }     // another face on this phone, and the word is gone
            let word = Data(b).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
            SecItemDelete(self.item(who) as CFDictionary)
            SecItemDelete(self.note(who) as CFDictionary)
            var q = self.item(who), n = self.note(who)
            q[kSecValueData] = Data(word.utf8)
            q[kSecAttrAccessControl] = may
            n[kSecValueData] = Data()
            n[kSecAttrLabel] = name
            n[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            let r = SecItemAdd(q as CFDictionary, nil)
            guard r == errSecSuccess, SecItemAdd(n as CFDictionary, nil) == errSecSuccess else { print("BLINK face:", r); SecItemDelete(self.item(who) as CFDictionary); done(["err": "none"]); return }
            done(["key": word])
        }
    }
    private func get(_ who: String, _ done: @escaping Done) {
        let c = LAContext()
        c.localizedReason = NSLocalizedString("face.enter", comment: "")
        c.localizedFallbackTitle = ""
        var q = item(who)
        q[kSecReturnData] = true
        q[kSecUseAuthenticationContext] = c
        asking = true
        DispatchQueue.global(qos: .userInitiated).async {       // it waits there for the face
            var out: CFTypeRef?
            let r = SecItemCopyMatching(q as CFDictionary, &out)
            DispatchQueue.main.async {
                self.rested()
                if r == errSecSuccess, let d = out as? Data, let w = String(data: d, encoding: .utf8) { done(["key": w]) } else {
                    print("BLINK face get:", r)
                    done(["err": r == errSecUserCanceled ? "cancel" : r == errSecItemNotFound ? "gone" : "failed"])
                }
            }
        }
    }
    private func look(_ how: LAPolicy, _ done: @escaping (String?) -> Void) {
        let c = LAContext()
        asking = true
        c.evaluatePolicy(how, localizedReason: NSLocalizedString(how == .deviceOwnerAuthentication ? "face.open" : "face.enter", comment: "")) { ok, e in
            DispatchQueue.main.async {
                self.rested()
                let n = (e as NSError?)?.code ?? 0
                print("BLINK face look:", ok, n)
                done(ok ? nil : [LAError.userCancel.rawValue, LAError.appCancel.rawValue, LAError.systemCancel.rawValue, LAError.userFallback.rawValue].contains(n) ? "cancel" : n == LAError.passcodeNotSet.rawValue ? "bare" : n == LAError.biometryNotAvailable.rawValue ? "off" : n == LAError.biometryNotEnrolled.rawValue ? "unset" : "failed")
            }
        }
    }
    /// its own window makes the app leave and come back: that is not somebody who comes back
    private func rested() { DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.asking = false } }

    // ---- the cover
    private func set(_ on: Bool, _ done: @escaping Done) {
        look(.deviceOwnerAuthentication) { e in
            if let e = e { done(["err": e]); return }
            self.saved.set(on, forKey: "lock")
            done(["on": on])
        }
    }
    func begin(_ v: UIView) { over = v; if shut { lay() } }
    private func lay() {
        guard cover == nil, let on = over?.window ?? over else { return }
        let box = UIView(frame: on.bounds), face = Face(), b = UIButton(type: .system)
        box.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        box.backgroundColor = Face.orange
        var l = UIButton.Configuration.filled()
        l.attributedTitle = AttributedString(NSLocalizedString("face.button", comment: ""), attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 19, weight: .bold)]))
        l.baseBackgroundColor = Face.plum
        l.baseForegroundColor = .white
        l.cornerStyle = .capsule
        l.contentInsets = NSDirectionalEdgeInsets(top: 16, leading: 44, bottom: 16, trailing: 44)
        b.configuration = l
        b.addAction(UIAction { [weak self] _ in self?.open() }, for: .touchUpInside)
        b.isHidden = !shut
        b.tag = 7
        for v in [face, b] { v.translatesAutoresizingMaskIntoConstraints = false; box.addSubview(v) }
        NSLayoutConstraint.activate([face.widthAnchor.constraint(equalToConstant: 148), face.heightAnchor.constraint(equalToConstant: 148), face.centerXAnchor.constraint(equalTo: box.centerXAnchor), face.centerYAnchor.constraint(equalTo: box.centerYAnchor),
                                     b.centerXAnchor.constraint(equalTo: box.centerXAnchor), b.bottomAnchor.constraint(equalTo: box.safeAreaLayoutGuide.bottomAnchor, constant: -44)])
        on.addSubview(box)
        cover = box
    }
    private func lift() {
        shut = false
        guard let c = cover else { return }
        cover = nil
        UIView.animate(withDuration: 0.18, animations: { c.alpha = 0 }) { _ in c.removeFromSuperview() }
    }
    private func open() {
        guard shut, !asking else { return }
        tried = true
        look(.deviceOwnerAuthentication) { e in if e == nil || e == "bare" { self.lift() } }     // a phone without a code has nothing to ask for
    }
    @objc private func leaving() { if saved.bool(forKey: "lock"), !asking { lay() } }          // also so that the list of open apps shows nothing of it
    @objc private func gone() {
        guard saved.bool(forKey: "lock") else { return }
        if !shut { left = Date() }
        tried = false
        lay()
    }
    @objc private func back() {
        guard !asking, cover != nil || shut else { return }
        if !shut, left != .distantPast, Date().timeIntervalSince(left) > 30 { shut = true; cover?.viewWithTag(7)?.isHidden = false }
        left = .distantPast
        if shut { if !tried { open() } } else { lift() }
    }
}

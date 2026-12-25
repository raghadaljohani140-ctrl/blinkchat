import Contacts
import MessageUI
import UIKit

/// The phone's address book, as far as the person lets the app see it. The names stay in the page; the numbers are looked up by our server, which does
/// not write them down (web/src/app/contacts.jsx).
final class Book: NSObject, MFMessageComposeViewControllerDelegate {
    private let store = CNContactStore()
    private var sent: (([String: Any]) -> Void)?

    static var may: String {
        switch CNContactStore.authorizationStatus(for: .contacts) {
        case .authorized: return "all"
        case .notDetermined: return "ask"
        case .denied, .restricted: return "no"
        default: return "some"                                      // since iOS 18: only those the person has picked
        }
    }

    func ask(_ m: [String: Any], over host: UIViewController, _ reply: @escaping ([String: Any]) -> Void) {
        switch m["a"] as? String ?? "" {
        case "ask": store.requestAccess(for: .contacts) { _, _ in DispatchQueue.main.async { reply(["may": Self.may]) } }
        case "read": read(reply)
        case "text": text(m, over: host, reply)
        default: reply(["may": Self.may])
        }
    }

    private func read(_ reply: @escaping ([String: Any]) -> Void) {
        let may = Self.may
        guard may == "all" || may == "some" else { reply(["may": may, "list": []]); return }
        DispatchQueue.global(qos: .userInitiated).async { [store] in
            var list: [[String: Any]] = []
            let what = CNContactFetchRequest(keysToFetch: [CNContactFormatter.descriptorForRequiredKeys(for: .fullName), CNContactOrganizationNameKey as CNKeyDescriptor,
                                                           CNContactPhoneNumbersKey as CNKeyDescriptor, CNContactEmailAddressesKey as CNKeyDescriptor])
            what.sortOrder = .userDefault
            try? store.enumerateContacts(with: what) { c, stop in
                let tel = c.phoneNumbers.prefix(8).map { $0.value.stringValue }, mail = c.emailAddresses.prefix(4).map { $0.value as String }
                if tel.isEmpty && mail.isEmpty { return }
                let name = CNContactFormatter.string(from: c, style: .fullName) ?? c.organizationName
                list.append(["n": String(name.prefix(80)), "t": tel, "m": mail])
                if list.count >= 10000 { stop.pointee = true }
            }
            reply(["may": may, "list": list])
        }
    }

    // a text message, written and sent by the person themselves, without leaving the app
    private func text(_ m: [String: Any], over host: UIViewController, _ reply: @escaping ([String: Any]) -> Void) {
        guard MFMessageComposeViewController.canSendText(), sent == nil else { reply(["sent": false, "cannot": true]); return }
        let c = MFMessageComposeViewController()
        c.recipients = m["to"] as? [String]
        c.body = m["body"] as? String
        c.messageComposeDelegate = self
        sent = reply
        host.present(c, animated: true)
    }
    func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) {
        controller.dismiss(animated: true)
        sent?(["sent": result == .sent])
        sent = nil
    }
}

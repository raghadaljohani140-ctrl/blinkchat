import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// The phone's album. The field of a web page has iOS write every video anew before it hands it over, as large as it was, and that takes longer than the video lasts. Here it is taken as it is, and
/// Video makes the small one that is sent. Nothing has to be allowed for it: iOS shows the album itself, and the app gets only what was chosen. The page: web/src/app/album.js.
final class Album: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
    typealias Done = ([String: Any]) -> Void
    private let video: Video
    private var done: Done?, list: [NSItemProvider] = [], load: Progress?
    #if DEBUG
    static var given: [NSItemProvider]?                       // nobody can touch the album on a simulator: this is what was chosen
    #endif

    init(_ video: Video) { self.video = video; super.init() }

    func ask(_ m: [String: Any], over host: UIViewController, _ reply: @escaping Done) {
        switch m["a"] as? String ?? "" {
        case "pick": pick(min(10, max(1, m["many"] as? Int ?? 1)), over: host, reply)
        case "load": take(m["i"] as? Int ?? 0, reply)
        case "how": reply(["p": load?.fractionCompleted ?? 0])        // one that lies in iCloud is fetched first
        case "stop": load?.cancel(); load = nil; video.ask(["a": "drop"]) { _ in reply([:]) }
        default: reply(["err": "none"])
        }
    }

    private func pick(_ many: Int, over host: UIViewController, _ reply: @escaping Done) {
        answer([])
        done = reply
        #if DEBUG
        if let l = Album.given { answer(l); return }
        #endif
        var c = PHPickerConfiguration()
        c.selectionLimit = many
        c.preferredAssetRepresentationMode = .current
        c.filter = .any(of: [.images, .videos])
        let p = PHPickerViewController(configuration: c)
        p.delegate = self
        p.presentationController?.delegate = self
        host.present(p, animated: true)
    }
    private func answer(_ l: [NSItemProvider]) {
        list = l
        done?(["n": l.count])
        done = nil
    }
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        answer(results.map { $0.itemProvider })
    }
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { if done != nil { answer([]) } }      // pushed down with a finger

    private func take(_ i: Int, _ reply: @escaping Done) {
        guard list.indices.contains(i) else { reply(["err": "lost"]); return }
        let x = list[i], video = self.video
        let end: Done = { v in DispatchQueue.main.async { self.load = nil; reply(v) } }
        if x.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
            load = x.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { u, e in
                guard let u = u, let f = Video.mine(u) else { print("BLINK album:", (e as NSError?)?.code ?? 0); end(["err": "lost"]); return }      // what iOS lends is gone as soon as this is over
                video.take(f, end)
            }
        } else {
            load = x.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { d, e in
                guard let d = d else { print("BLINK album:", (e as NSError?)?.code ?? 0); end(["err": "lost"]); return }
                video.take(picture: d, end)
            }
        }
    }
}

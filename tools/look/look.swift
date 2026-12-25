// What an iPhone sees in a picture (Vision), tried on public pictures: the list of its words, and what it says about each kind of scene
import AppKit
import CoreImage
import Foundation
import Vision

func words(_ d: Data) -> (String, String) {
    guard let i = NSImage(data: d), let c = i.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return ("unreadable", "") }
    let h = VNImageRequestHandler(cgImage: c, options: [:]), k = VNClassifyImageRequest(), f = VNDetectFaceRectanglesRequest()
    do { try h.perform([k, f]) } catch { return ("failed \(error.localizedDescription)", "") }
    let l = (k.results ?? []).filter { $0.confidence > 0.1 }.sorted { $0.confidence > $1.confidence }.prefix(16).map { "\($0.identifier) \(Int($0.confidence * 100))" }.joined(separator: ", ")
    let s = CIDetector(ofType: CIDetectorTypeFace, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!.features(in: CIImage(cgImage: c), options: [CIDetectorSmile: true]).compactMap { $0 as? CIFaceFeature }
    return (l, "faces \((f.results ?? []).count) smiles \(s.filter { $0.hasSmile }.count)/\(s.count)")
}
func get(_ u: String) -> Data? {
    guard let url = URL(string: u) else { return nil }
    var r = URLRequest(url: url, timeoutInterval: 30); r.setValue("BlinkchatLook/1.0 (https://github.com/raghadaljohani140-ctrl/blinkchat)", forHTTPHeaderField: "User-Agent")
    var out: Data?; let w = DispatchSemaphore(value: 0)
    URLSession.shared.dataTask(with: r) { d, a, _ in if (a as? HTTPURLResponse)?.statusCode == 200 { out = d }; w.signal() }.resume(); w.wait(); return out
}
let q = VNClassifyImageRequest()
for r in VNClassifyImageRequest.supportedRevisions { q.revision = r; let l = (try? q.supportedIdentifiers()) ?? []; print("REVISION \(r) \(l.count)\n\(l.joined(separator: " "))") }
q.revision = VNClassifyImageRequest.defaultRevision; print("DEFAULT \(q.revision)")
let own = CommandLine.arguments[1]
for f in ((try? FileManager.default.contentsOfDirectory(atPath: own)) ?? []).sorted() where f.hasSuffix(".jpg") && !f.hasSuffix(".t.jpg") { if let d = FileManager.default.contents(atPath: own + "/" + f) { let (l, s) = words(d); print("OWN \(f): \(l) | \(s)") } }
let asks = (try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)).split(separator: "\n").map(String.init)
for a in asks {
    let e = ("filetype:bitmap " + a).addingPercentEncoding(withAllowedCharacters: .alphanumerics)!
    guard let d = get("https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=\(e)&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url%7Cmime&iiurlwidth=640&format=json"), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let p = (j["query"] as? [String: Any])?["pages"] as? [String: [String: Any]] else { print("ASK \(a): nothing"); continue }
    for x in p.values { guard let t = x["title"] as? String, let u = (x["imageinfo"] as? [[String: Any]])?.first?["thumburl"] as? String, let b = get(u) else { continue }; let (l, s) = words(b); print("ASK \(a) :: \(t.dropFirst(5).prefix(60)): \(l) | \(s)"); usleep(120_000) }
}

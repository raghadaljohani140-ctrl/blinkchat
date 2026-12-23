import AVFoundation
import UIKit

// Work on a video before it is sent: a shorter part of it, slower or faster, without its sound. The phone writes a new file, so whatever was
// cut away never leaves it. The page hands the video over in pieces and takes the new one the same way: window.BLINK_APP.vid, used by
// web/src/app/cut.js.
final class Video {
    typealias Done = ([String: Any]) -> Void
    private let queue = DispatchQueue(label: "blink.video", qos: .userInitiated)
    private var given: URL?, made: URL?, pen: FileHandle?, work: AVAssetExportSession?

    func ask(_ m: [String: Any], _ done: @escaping Done) {
        let reply: Done = { v in DispatchQueue.main.async { done(v) } }
        queue.async {
            switch m["a"] as? String ?? "" {
            case "put": self.put(m["data"] as? String ?? "", first: (m["i"] as? Int ?? 0) == 0, ext: m["ext"] as? String == "mov" ? "mov" : "mp4", last: m["last"] as? Bool ?? false, reply)
            case "look": self.look(min(16, max(1, m["n"] as? Int ?? 8)), reply)
            case "cut": self.cut(from: m["from"] as? Double ?? 0, to: m["to"] as? Double ?? 0, speed: m["speed"] as? Double ?? 1, mute: m["mute"] as? Bool ?? false, reply)
            case "part": self.part(m["i"] as? Int ?? 0, reply)
            case "drop": self.drop(); reply([:])
            default: reply(["err": "none"])
            }
        }
    }

    private static func temp(_ ext: String) -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("blink-\(UUID().uuidString).\(ext)") }
    private func remove(_ u: inout URL?) { if let x = u { try? FileManager.default.removeItem(at: x) }; u = nil }

    private func put(_ data: String, first: Bool, ext: String, last: Bool, _ done: Done) {
        if first {
            drop()
            let u = Video.temp(ext)
            FileManager.default.createFile(atPath: u.path, contents: nil)
            given = u
            pen = try? FileHandle(forWritingTo: u)
        }
        guard let p = pen, let d = Data(base64Encoded: data), (try? p.write(contentsOf: d)) != nil else { drop(); done(["err": "lost"]); return }
        if last { try? p.close(); pen = nil }
        done(["ok": true])
    }

    private func asset() -> AVURLAsset? { given.map { AVURLAsset(url: $0, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]) } }

    /// Small stills along the video, for the strip that is cut on.
    private func look(_ n: Int, _ done: Done) {
        guard let a = asset() else { done(["err": "lost"]); return }
        let secs = CMTimeGetSeconds(a.duration)
        guard secs.isFinite, secs > 0 else { done(["err": "lost"]); return }
        let g = AVAssetImageGenerator(asset: a)
        g.appliesPreferredTrackTransform = true
        g.maximumSize = CGSize(width: 120, height: 160)
        g.requestedTimeToleranceBefore = CMTime(seconds: 0.4, preferredTimescale: 600)
        g.requestedTimeToleranceAfter = CMTime(seconds: 0.4, preferredTimescale: 600)
        let stills = (0..<n).map { i -> String in
            let t = CMTime(seconds: secs * (Double(i) + 0.5) / Double(n), preferredTimescale: 600)
            return (try? g.copyCGImage(at: t, actualTime: nil)).flatMap { UIImage(cgImage: $0).jpegData(compressionQuality: 0.6) }?.base64EncodedString() ?? ""
        }
        done(["secs": secs, "stills": stills])
    }

    private func cut(from: Double, to: Double, speed: Double, mute: Bool, _ done: @escaping Done) {
        remove(&made)
        let s = AVMutableComposition()
        guard let a = asset(), let v = a.tracks(withMediaType: .video).first, speed >= 0.25, speed <= 4,
              let nv = s.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { done(["err": "lost"]); return }
        let end = CMTimeGetSeconds(v.timeRange.end), start = max(0, min(from, end - 0.3)), stop = to > start ? min(to, end) : end
        let range = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), end: CMTime(seconds: stop, preferredTimescale: 600))
        guard (try? nv.insertTimeRange(range, of: v, at: .zero)) != nil else { done(["err": "lost"]); return }
        nv.preferredTransform = v.preferredTransform
        if !mute, let e = a.tracks(withMediaType: .audio).first, let ne = s.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) { try? ne.insertTimeRange(range, of: e, at: .zero) }
        if speed != 1 { s.scaleTimeRange(CMTimeRange(start: .zero, duration: s.duration), toDuration: CMTimeMultiplyByFloat64(s.duration, multiplier: 1 / speed)) }
        let secs = CMTimeGetSeconds(s.duration), out = Video.temp("mp4"), look = AVMutableVideoComposition(propertiesOf: s)
        look.frameDuration = CMTime(value: 1, timescale: 30)                      // twice as fast is not twice as many pictures
        guard let e = AVAssetExportSession(asset: s, presetName: AVAssetExportPreset1920x1080) else { done(["err": "busy"]); return }
        e.outputURL = out
        e.outputFileType = .mp4
        e.videoComposition = look
        e.audioTimePitchAlgorithm = .spectral                                     // voices keep their pitch
        e.shouldOptimizeForNetworkUse = true
        e.fileLengthLimit = Int64(secs * 620_000 + 400_000)                       // about 5 Mbit a second, like the camera's own
        work = e
        e.exportAsynchronously {
            self.queue.async {
                self.work = nil
                guard e.status == .completed else { print("BLINK cutting:", (e.error as NSError?)?.code ?? 0); try? FileManager.default.removeItem(at: out); done(["err": "busy"]); return }
                self.made = out
                let r = AVURLAsset(url: out), g = AVAssetImageGenerator(asset: r)
                g.appliesPreferredTrackTransform = true
                g.maximumSize = CGSize(width: 480, height: 854)
                let still = (try? g.copyCGImage(at: CMTime(seconds: 0.05, preferredTimescale: 600), actualTime: nil)).flatMap { UIImage(cgImage: $0).jpegData(compressionQuality: 0.74) } ?? Data()
                let box = r.tracks(withMediaType: .video).first.map { CGRect(origin: .zero, size: $0.naturalSize).applying($0.preferredTransform) } ?? .zero
                let size = (try? FileManager.default.attributesOfItem(atPath: out.path))?[.size] as? Int ?? 0
                done(["size": size, "w": Int(abs(box.width).rounded()), "h": Int(abs(box.height).rounded()), "secs": CMTimeGetSeconds(r.duration), "thumb": still.base64EncodedString()])
            }
        }
    }

    private func part(_ i: Int, _ done: Done) {
        let n = 768 * 1024
        guard i >= 0, let u = made, let h = try? FileHandle(forReadingFrom: u) else { done(["err": "lost"]); return }
        try? h.seek(toOffset: UInt64(i * n))
        let d = (try? h.read(upToCount: n)) ?? Data()
        try? h.close()
        done(["data": d.base64EncodedString()])
    }

    private func drop() {
        work?.cancelExport()
        try? pen?.close()
        pen = nil
        remove(&given)
        remove(&made)
    }
}

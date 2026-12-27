import AVFoundation
import UIKit

// Work on a video before it is sent: a shorter part of it, slower or faster, without its sound, with another sound under it. The phone writes a
// new file, so whatever was cut away never leaves it. It also takes the voice out of a video, for a sound of its own. The page hands the files
// over in pieces and takes the new one the same way: window.BLINK_APP.vid, used by web/src/app/cut.jsx.
final class Video {
    typealias Done = ([String: Any]) -> Void
    /// Puts a file into the phone's own photos (WebViewController).
    var store: (URL) -> Void = { _ in }
    private let queue = DispatchQueue(label: "blink.video", qos: .userInitiated)
    private var given: URL?, song: URL?, made: URL?, pen: FileHandle?, work: AVAssetExportSession?

    func ask(_ m: [String: Any], _ done: @escaping Done) {
        let reply: Done = { v in DispatchQueue.main.async { done(v) } }
        queue.async {
            switch m["a"] as? String ?? "" {
            case "put": self.put(m["data"] as? String ?? "", first: (m["i"] as? Int ?? 0) == 0, ext: m["ext"] as? String ?? "", last: m["last"] as? Bool ?? false, tune: m["tune"] as? Bool ?? false, reply)
            case "look": self.look(min(16, max(1, m["n"] as? Int ?? 8)), reply)
            case "cut": self.cut(from: m["from"] as? Double ?? 0, to: m["to"] as? Double ?? 0, speed: m["speed"] as? Double ?? 1, mute: m["mute"] as? Bool ?? false, tune: m["tune"] as? Double, rate: m["rate"] as? Double ?? 0, dye: m["dye"] as? [Double], over: (m["over"] as? String).flatMap { Data(base64Encoded: $0) }, reply)
            case "voice": self.voice(reply)
            case "keep": self.keep(made: m["made"] as? Bool ?? false, reply)
            case "part": self.part(m["i"] as? Int ?? 0, reply)
            case "drop": self.drop(); reply([:])
            default: reply(["err": "none"])
            }
        }
    }

    private static func temp(_ ext: String) -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("blink-\(UUID().uuidString).\(ext)") }
    private func remove(_ u: inout URL?) { if let x = u { try? FileManager.default.removeItem(at: x) }; u = nil }

    private func put(_ data: String, first: Bool, ext: String, last: Bool, tune: Bool, _ done: Done) {
        if first {
            if tune { try? pen?.close(); pen = nil; remove(&song) } else { drop() }
            let u = Video.temp(["mov", "mp3", "m4a", "wav"].contains(ext) ? ext : "mp4")
            FileManager.default.createFile(atPath: u.path, contents: nil)
            if tune { song = u } else { given = u }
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

    /// tune: where the other sound begins. It goes round until the video ends, a little lower than the video's own voice when that stays.
    /// rate: how many bytes a second the new file may have. The film of a gathering that goes into the phone's own photos may have twice as many as one that is sent.
    /// dye: the colours of a filter, three rows of four numbers as the page works them out (web/src/shared/picture.js), over: what was drawn on it, a clear PNG. Both become part of the pictures.
    private func cut(from: Double, to: Double, speed: Double, mute: Bool, tune: Double?, rate: Double, dye: [Double]?, over: Data?, _ done: @escaping Done) {
        remove(&made)
        let s = AVMutableComposition()
        guard let a = asset(), let v = a.tracks(withMediaType: .video).first, speed >= 0.25, speed <= 4,
              let nv = s.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { done(["err": "lost"]); return }
        defer { withExtendedLifetime(a) {} }                                      // a track is only good for as long as its file is held
        let end = CMTimeGetSeconds(v.timeRange.end), start = max(0, min(from, end - 0.3)), stop = to > start ? min(to, end) : end
        let range = CMTimeRange(start: CMTime(seconds: start, preferredTimescale: 600), end: CMTime(seconds: stop, preferredTimescale: 600))
        guard (try? nv.insertTimeRange(range, of: v, at: .zero)) != nil else { done(["err": "lost"]); return }
        // A phone held upright films lying down and says how the pictures are to be turned. A composition turns the pictures, but its frame stays as wide as the first one says: an upright video
        // came out half black, with its lower half gone (28 December 2026). So the frame is told what it looks like once it is turned, and the pictures begin at its corner
        let turn = v.preferredTransform, box = CGRect(origin: .zero, size: v.naturalSize).applying(turn)
        nv.preferredTransform = turn.concatenating(CGAffineTransform(translationX: -box.minX, y: -box.minY))
        s.naturalSize = CGSize(width: abs(box.width), height: abs(box.height))
        var voice = false
        if !mute, let e = a.tracks(withMediaType: .audio).first, let ne = s.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) { voice = (try? ne.insertTimeRange(range, of: e, at: .zero)) != nil }
        if speed != 1 { s.scaleTimeRange(CMTimeRange(start: .zero, duration: s.duration), toDuration: CMTimeMultiplyByFloat64(s.duration, multiplier: 1 / speed)) }
        let secs = CMTimeGetSeconds(s.duration), mix = tune.flatMap { under(s, at: $0, secs: secs, loud: voice ? 0.8 : 1) }
        if tune != nil && mix == nil { done(["err": "sound"]); return }
        let out = Video.temp("mp4"), rows = dye?.count == 12 ? dye : nil, sheet = over.flatMap { CIImage(data: $0, options: [.colorSpace: NSNull()]) }
        let look = rows == nil && sheet == nil ? AVMutableVideoComposition(propertiesOf: s) : AVMutableVideoComposition(asset: s) { r in r.finish(with: Video.painted(r.sourceImage, rows, sheet), context: Video.ink) }
        look.renderSize = s.naturalSize
        look.frameDuration = CMTime(value: 1, timescale: 30)                      // twice as fast is not twice as many pictures
        guard let e = AVAssetExportSession(asset: s, presetName: AVAssetExportPreset1920x1080) else { done(["err": "busy"]); return }
        e.outputURL = out
        e.outputFileType = .mp4
        e.videoComposition = look
        e.audioMix = mix
        e.audioTimePitchAlgorithm = .spectral                                     // voices keep their pitch
        e.shouldOptimizeForNetworkUse = true
        e.fileLengthLimit = Int64(secs * min(1_600_000, max(620_000, rate)) + 400_000)   // about 5 Mbit a second, like the camera's own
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

    private static let ink = CIContext(options: [.workingColorSpace: NSNull(), .cacheIntermediates: false])      // the numbers as they stand in the picture, as in the page
    private static func painted(_ i: CIImage, _ d: [Double]?, _ over: CIImage?) -> CIImage {
        var o = i
        let e = i.extent
        if let d = d {
            func row(_ n: Int) -> CIVector { CIVector(x: CGFloat(d[n * 4]), y: CGFloat(d[n * 4 + 1]), z: CGFloat(d[n * 4 + 2]), w: 0) }
            o = o.applyingFilter("CIColorMatrix", parameters: ["inputRVector": row(0), "inputGVector": row(1), "inputBVector": row(2), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1),
                "inputBiasVector": CIVector(x: CGFloat(d[3] / 255), y: CGFloat(d[7] / 255), z: CGFloat(d[11] / 255), w: 0)]).applyingFilter("CIColorClamp")
        }
        if let v = over, v.extent.width > 0, e.width > 0, e.height > 0 {        // the sheet is 9:16 and lies on what the page shows of the video: its middle, or all of its width when it is a wide one
            let tall = e.width / e.height > 9.0 / 16 && e.width / e.height < 0.8, w = tall ? e.height * 9 / 16 : e.width, k = w / v.extent.width
            o = v.transformed(by: CGAffineTransform(scaleX: k, y: k)).transformed(by: CGAffineTransform(translationX: e.midX - w / 2, y: e.midY - v.extent.height * k / 2)).composited(over: o)
        }
        return o.cropped(to: e)
    }

    /// The video as it was handed over goes into the phone's own photos: its parts are only put in order, no picture is written anew. So nothing of it is lost, and it takes a moment. made: the one that was cut last.
    private func keep(made ours: Bool, _ done: @escaping Done) {
        guard let a = ours ? made.map({ AVURLAsset(url: $0) }) : asset(), a.tracks(withMediaType: .video).first != nil, let e = AVAssetExportSession(asset: a, presetName: AVAssetExportPresetPassthrough) else { done(["err": "lost"]); return }
        let out = Video.temp("mp4")
        e.outputURL = out
        e.outputFileType = .mp4
        e.shouldOptimizeForNetworkUse = true
        work = e
        e.exportAsynchronously {
            self.queue.async {
                self.work = nil
                guard e.status == .completed else { print("BLINK keeping:", (e.error as NSError?)?.code ?? 0); try? FileManager.default.removeItem(at: out); done(["err": "busy"]); return }
                done(["ok": true])
                DispatchQueue.main.async { self.store(out) }
            }
        }
    }

    private func under(_ s: AVMutableComposition, at: Double, secs: Double, loud: Float) -> AVAudioMix? {
        func t(_ x: Double) -> CMTime { CMTime(seconds: x, preferredTimescale: 44100) }
        guard let a = song.map({ AVURLAsset(url: $0, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]) }), let e = a.tracks(withMediaType: .audio).first,
              let n = s.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) else { return nil }
        defer { withExtendedLifetime(a) {} }
        let end = CMTimeGetSeconds(e.timeRange.end), start = max(0, min(at, end - 0.3))
        var done = 0.0
        while done < secs - 0.02 {
            let part = min(end - start, secs - done)
            guard part > 0.02, (try? n.insertTimeRange(CMTimeRange(start: t(start), duration: t(part)), of: e, at: t(done))) != nil else { return nil }
            done += part
        }
        let p = AVMutableAudioMixInputParameters(track: n), m = AVMutableAudioMix()
        p.setVolume(loud, at: .zero)
        p.setVolumeRamp(fromStartVolume: loud, toEndVolume: 0, timeRange: CMTimeRange(start: t(max(0, secs - 0.35)), end: t(secs)))
        m.inputParameters = [p]
        return m
    }

    /// Only what is heard in the video, up to a minute.
    private func voice(_ done: @escaping Done) {
        remove(&made)
        let s = AVMutableComposition(), minute = CMTime(seconds: 60, preferredTimescale: 600)
        guard let a = asset(), let t = a.tracks(withMediaType: .audio).first else { done(["size": 0]); return }
        defer { withExtendedLifetime(a) {} }
        guard let n = s.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid),
              (try? n.insertTimeRange(CMTimeRange(start: t.timeRange.start, duration: CMTimeMinimum(t.timeRange.duration, minute)), of: t, at: .zero)) != nil,
              let e = AVAssetExportSession(asset: s, presetName: AVAssetExportPresetAppleM4A) else { done(["err": "busy"]); return }
        let out = Video.temp("m4a")
        e.outputURL = out
        e.outputFileType = .m4a
        work = e
        e.exportAsynchronously {
            self.queue.async {
                self.work = nil
                guard e.status == .completed else { print("BLINK voice:", (e.error as NSError?)?.code ?? 0); try? FileManager.default.removeItem(at: out); done(["err": "busy"]); return }
                self.made = out
                done(["size": (try? FileManager.default.attributesOfItem(atPath: out.path))?[.size] as? Int ?? 0, "secs": CMTimeGetSeconds(s.duration)])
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
        remove(&song)
        remove(&made)
    }
}

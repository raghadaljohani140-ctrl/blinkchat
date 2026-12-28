import AVFoundation

/// The microphone, for a voice note and for a sound of one's own (web/src/app/rec.jsx). In a page it takes up to a second before it hears anything, and the first word is lost; here it hears almost at once.
final class Ear {
    typealias Done = ([String: Any]) -> Void
    var busy: Bool { rec != nil }
    private var rec: AVAudioRecorder?, file: URL?

    func ask(_ m: [String: Any], _ done: @escaping Done) {      // always on the main queue
        switch m["a"] as? String ?? "" {
        case "start":
            AVAudioSession.sharedInstance().requestRecordPermission { ok in DispatchQueue.main.async { if ok { self.start(done) } else { done(["err": "denied"]) } } }
        case "level":
            rec?.updateMeters()
            done(["v": rec.map { pow(10, Double($0.peakPower(forChannel: 0)) / 20) * 1.8 } ?? 0])
        case "stop":
            let secs = rec?.currentTime ?? 0
            rec?.stop()
            let d = file.flatMap { try? Data(contentsOf: $0) } ?? Data()
            drop()
            done(["secs": secs, "data": d.base64EncodedString()])
        case "drop": drop(); done([:])
        default: done(["err": "none"])
        }
    }

    private func start(_ done: @escaping Done) {
        drop()
        let s = AVAudioSession.sharedInstance(), u = FileManager.default.temporaryDirectory.appendingPathComponent("blink-\(UUID().uuidString).m4a")
        do {
            try s.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP])     // the phone's own microphone: that of earphones needs a second to change over
            try? s.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try s.setActive(true)
            let r = try AVAudioRecorder(url: u, settings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 1, AVEncoderBitRateKey: 64000])
            r.isMeteringEnabled = true
            guard r.record() else { throw CocoaError(.fileWriteUnknown) }
            rec = r
            file = u
            done(["ok": true])
        } catch {
            print("BLINK ear:", (error as NSError).code)
            file = u
            drop()
            done(["err": "busy"])                       // then the page takes the microphone itself, as before
        }
    }

    private func drop() {
        rec?.stop()
        if rec != nil { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        rec = nil
        if let f = file { try? FileManager.default.removeItem(at: f) }
        file = nil
    }
}

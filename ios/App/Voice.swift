import AVFoundation
import Speech
import UIKit

/// The character that one can talk to (web/src/app/buddy.jsx): it hears what is said and makes words of it, and it says its answer aloud. Apple makes the words, which hears far better than the phone by itself
/// does; without a connection the phone does it. Nothing of it is kept.
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
    typealias Done = ([String: Any]) -> Void
    var tell: (([String: Any]) -> Void)?                        // to the page: what has been heard until now, how loud it is, and how far its own voice has come
    let wake = Wake()
    private let mouth = AVSpeechSynthesizer(), session = AVAudioSession.sharedInstance()
    private var engine: AVAudioEngine?, task: SFSpeechRecognitionTask?, want: SFSpeechAudioBufferRecognitionRequest?, heard = "", others: [String] = [], turn = 0, tries = 0
    private var raw = false, talked = 0.0, words: [String] = [], began = Date(), spoke = Date.distantPast, word = Date.distantPast, through: Date?, clock: Timer?, loud = Date.distantPast, floor: Float = 0.004
    private let line = DispatchQueue(label: "blink.voice")      // the sound comes on a thread of its own
    private var kept: [AVAudioPCMBuffer] = [], into: SFSpeechAudioBufferRecognitionRequest?

    override init() {
        super.init()
        mouth.delegate = self
        let c = NotificationCenter.default
        c.addObserver(self, selector: #selector(gone), name: UIApplication.didEnterBackgroundNotification, object: nil)
        c.addObserver(self, selector: #selector(gone), name: AVAudioSession.interruptionNotification, object: nil)
    }

    func ask(_ m: [String: Any], _ done: @escaping Done) {      // always on the main queue
        let lang = m["lang"] as? String ?? "ar-SA"
        if ["hear", "say"].contains(m["a"] as? String ?? "") { wake.stop() }
        switch m["a"] as? String ?? "" {
        case "hear": raw = m["raw"] as? Bool ?? false; hear(lang, m["words"] as? [String] ?? [], done)
        case "enough": enough(); done([:])
        case "stop": close(); done([:])
        case "say": say(m["text"] as? String ?? "", lang, her: m["her"] as? Bool ?? false, rate: m["rate"] as? Double ?? 1, pitch: m["pitch"] as? Double ?? 1); done([:])
        case "hush": mouth.stopSpeaking(at: .immediate); done([:])
        case "wait": if want != nil || mouth.isSpeaking { done(["err": "busy"]) } else { wake.wait(lang, m["words"] as? [String] ?? [], far: m["far"] as? Bool ?? false, raw: m["raw"] as? Bool ?? false, done) }
        case "got": wake.got(); done([:])
        case "nowait": wake.stop(); done([:])
        case "can": done(["hear": SFSpeechRecognizer(locale: Locale(identifier: lang)) != nil, "here": SFSpeechRecognizer(locale: Locale(identifier: lang))?.supportsOnDeviceRecognition ?? false, "voice": Self.voice(lang, her: false)?.name ?? ""])
        default: done(["err": "none"])
        }
    }

    // ---- what it hears
    private func hear(_ lang: String, _ words: [String], _ done: @escaping Done) {
        SFSpeechRecognizer.requestAuthorization { ok in
            guard ok == .authorized else { DispatchQueue.main.async { done(["err": "denied"]) }; return }
            self.session.requestRecordPermission { mic in DispatchQueue.main.async { if mic { self.open(lang, words, done) } else { done(["err": "denied"]) } } }
        }
    }

    private func open(_ lang: String, _ list: [String], _ done: @escaping Done) {
        close()
        mouth.stopSpeaking(at: .immediate)
        let r = SFSpeechRecognizer(locale: Locale(identifier: lang))                 // whether it is there it does not always know at once: it is asked all the same
        guard r != nil || raw else { done(["err": "none"]); return }             // whoever hears better can do without Apple
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers])     // whatever the page plays goes on as loud as before
            try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try session.setActive(true)
            let en = AVAudioEngine(), i = en.inputNode, f = i.outputFormat(forBus: 0)     // a new one each time: it keeps what the microphone was like when it was made
            guard f.sampleRate > 0, f.channelCount > 0 else { throw CocoaError(.fileReadUnknown) }
            line.sync { kept = []; into = nil }
            i.installTap(onBus: 0, bufferSize: 1024, format: nil) { [weak self] b, _ in self?.sound(b) }
            en.prepare()
            try en.start()
            engine = en
            words = Array(list.prefix(90))
            heard = ""
            others = []
            began = Date()
            spoke = .distantPast
            word = .distantPast
            through = nil
            talked = 0
            floor = 0.004
            tries = 0
            if let r = r { listen(r, here: !r.isAvailable && r.supportsOnDeviceRecognition) } else { want = SFSpeechAudioBufferRecognitionRequest() }
            clock?.invalidate()
            let c = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in self?.look() }
            RunLoop.main.add(c, forMode: .common)               // also while a finger turns the character round
            clock = c
            done(["ok": true])
        } catch {
            print("BLINK voice in:", (error as NSError).code)
            close()
            done(["err": "busy"])
        }
    }
    /// here: by the phone alone. What has been said until then is given to it again
    private func listen(_ r: SFSpeechRecognizer, here: Bool) {
        let q = SFSpeechAudioBufferRecognitionRequest()
        q.shouldReportPartialResults = true
        q.taskHint = .dictation
        q.contextualStrings = words
        q.requiresOnDeviceRecognition = here
        turn += 1
        let mine = turn
        want = q
        task = r.recognitionTask(with: q) { [weak self] x, e in DispatchQueue.main.async {
            guard let s = self, s.turn == mine, s.want != nil else { return }
            if let x = x {
                let t = x.bestTranscription.formattedString
                if !t.isEmpty {
                    if t != s.heard { s.word = Date() }
                    s.heard = t
                    s.others = x.transcriptions.dropFirst().prefix(4).map { $0.formattedString }
                    s.tell?(["k": "heard", "text": t])
                }
                if x.isFinal, !s.raw { s.end() }                  // with somebody else to write it down, Apple does not say when it is over
            } else if let e = e {
                print("BLINK voice:", (e as NSError).code, here ? "here" : "there")
                if !here, s.heard.isEmpty, r.supportsOnDeviceRecognition {
                    s.listen(r, here: true)
                    if s.through != nil { s.line.async { s.into?.endAudio(); s.into = nil } }
                } else if s.heard.isEmpty, s.through == nil, s.tries < 3 {         // it was not ready yet: what has been said is given to it again
                    s.tries += 1
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak s] in if let s = s, s.turn == mine, s.want != nil, s.through == nil { s.listen(r, here: false) } }
                } else if !s.raw { s.end() }
            }
        } }
        line.async { for b in self.kept { q.append(b) }; self.into = q }
    }
    private func sound(_ b: AVAudioPCMBuffer) {
        guard let c = b.copy() as? AVAudioPCMBuffer else { return }
        line.async { if self.kept.count < 1500 { self.kept.append(c) }; self.into?.append(c) }
        level(b)
    }
    /// Ten times a second: somebody who has said something and is silent for a moment is through
    private func look() {
        guard want != nil else { return }
        let now = Date()
        if let t = through { if now.timeIntervalSince(t) > 1.1 { end() }; return }       // the last word comes a little later, or not at all
        let since = now.timeIntervalSince(word), silent = now.timeIntervalSince(spoke)
        if raw, talked > 0.25, silent > 0.95 { enough(); return }                       // somebody who hears better writes it down: how loud it was says enough
        if heard.isEmpty { if now.timeIntervalSince(began) > 8, silent > 1.5 { enough() } else if now.timeIntervalSince(began) > 14 { enough() }; return }
        if (silent > 0.95 && since > 0.8) || since > 2.4 || now.timeIntervalSince(began) > 40 { enough() }
    }
    private func enough() {
        guard want != nil, through == nil else { return }
        through = Date()
        engine?.stop()
        if raw { end(); return }
        line.async { self.into?.endAudio(); self.into = nil }
    }
    private func end() {
        guard want != nil else { return }
        var v: [String: Any] = ["k": "end", "text": heard, "or": others]
        if raw, talked > 0.2 { v["pcm"] = Self.pcm(line.sync { kept }) }
        close()
        tell?(v)
    }
    /// What was said, as 16000 numbers a second, without the silence around it: for an ear that hears better still, where somebody has allowed it
    static func pcm(_ l: [AVAudioPCMBuffer]) -> String {
        guard let r = l.first?.format.sampleRate, r >= 8000 else { return "" }
        var x: [Float] = []
        for b in l { if let d = b.floatChannelData?[0] { x.append(contentsOf: UnsafeBufferPointer(start: d, count: Int(b.frameLength))) } }
        let k = r / 16000, n = Int(Double(x.count) / k)
        guard n > 3200 else { return "" }
        var o = [Int16](repeating: 0, count: n), most: Float = 0
        for i in 0..<n {
            let a = min(x.count - 1, Int(Double(i) * k)), b = min(x.count, max(a + 1, Int(Double(i + 1) * k)))
            var s: Float = 0
            for j in a..<b { s += x[j] }
            s /= Float(b - a)
            most = max(most, abs(s))
            o[i] = Int16(max(-1, min(1, s)) * 32767)
        }
        let low = Int16(max(120, min(1200, most * 32767 * 0.06)))
        guard let a = o.firstIndex(where: { $0 > low || $0 < -low }), let z = o.lastIndex(where: { $0 > low || $0 < -low }) else { return "" }
        let cut = Array(o[max(0, a - 5600)..<min(n, z + 6400)])
        return cut.withUnsafeBufferPointer { Data(buffer: $0) }.base64EncodedString()
    }
    private func close() {
        clock?.invalidate()
        clock = nil
        guard want != nil || engine != nil else { return }
        want = nil
        turn += 1
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        line.async { self.into = nil; self.kept = [] }
        task?.cancel()
        task = nil
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
    @objc private func gone() { DispatchQueue.main.async { if self.want != nil { self.end() }; self.mouth.stopSpeaking(at: .immediate) } }
    private func level(_ b: AVAudioPCMBuffer) {
        guard let d = b.floatChannelData?[0], b.frameLength > 0 else { return }
        var top: Float = 0, sum: Float = 0, n: Float = 0
        for k in stride(from: 0, to: Int(b.frameLength), by: 4) { top = max(top, abs(d[k])); sum += d[k] * d[k]; n += 1 }
        let v = min(1, Double(top) * 2.6), much = (sum / max(1, n)).squareRoot(), secs = Double(b.frameLength) / max(1, b.format.sampleRate)
        DispatchQueue.main.async { [weak self] in
            guard let s = self, s.want != nil else { return }
            s.floor = min(0.012, s.floor + (much - s.floor) * (much < s.floor ? 0.3 : 0.004))       // how loud it is around, without anybody speaking
            if much > max(0.0045, s.floor * 2.6) { s.spoke = Date(); s.talked += secs }
            guard Date().timeIntervalSince(s.loud) > 0.07 else { return }
            s.loud = Date()
            s.tell?(["k": "level", "v": v])
        }
    }

    // ---- what it says
    private static func voice(_ lang: String, her: Bool) -> AVSpeechSynthesisVoice? {
        let two = String(lang.prefix(2)), l = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix(two) }
        let fit = { (v: AVSpeechSynthesisVoice) -> Int in v.quality.rawValue * 4 + (v.gender == (her ? .female : .male) ? 6 : 0) + (v.language == lang ? 1 : 0) }
        return l.max { fit($0) < fit($1) } ?? AVSpeechSynthesisVoice(language: lang)
    }
    private func say(_ text: String, _ lang: String, her: Bool, rate: Double, pitch: Double) {
        close()
        mouth.stopSpeaking(at: .immediate)
        guard !text.isEmpty else { tell?(["k": "done"]); return }
        try? session.setCategory(.playback, mode: .default, options: [.duckOthers])
        try? session.setActive(true)
        let u = AVSpeechUtterance(string: text), v = Self.voice(lang, her: her)
        u.voice = v
        u.rate = AVSpeechUtteranceDefaultSpeechRate * Float(max(0.5, min(1.6, rate)))
        u.pitchMultiplier = Float(max(0.5, min(2, her && v?.gender != .female ? pitch * 1.35 : pitch)))   // no woman's voice on this phone: a higher one
        mouth.speak(u)
    }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) { tell?(["k": "said"]) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) { tell?(["k": "at", "i": r.location]) }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { over() }
    func speechSynthesizer(_ s: AVSpeechSynthesizer, didCancel u: AVSpeechUtterance) { over() }
    private func over() { DispatchQueue.main.async { if self.want == nil, !self.mouth.isSpeaking { try? self.session.setActive(false, options: .notifyOthersOnDeactivation) }; self.tell?(["k": "done"]) } }
}

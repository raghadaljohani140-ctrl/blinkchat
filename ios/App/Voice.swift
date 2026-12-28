import AVFoundation
import Speech
import UIKit

/// The character that one can talk to (web/src/app/buddy.jsx): it hears what is said and makes words of it, and it says its answer aloud. The phone makes the words itself where it knows the language, otherwise Apple does; nothing of it is kept.
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
    typealias Done = ([String: Any]) -> Void
    var tell: (([String: Any]) -> Void)?                        // to the page: what has been heard until now, how loud it is, and how far its own voice has come
    private let mouth = AVSpeechSynthesizer(), session = AVAudioSession.sharedInstance()
    private var engine: AVAudioEngine?, task: SFSpeechRecognitionTask?, want: SFSpeechAudioBufferRecognitionRequest?, quiet: DispatchWorkItem?, heard = "", turn = 0, loud = Date.distantPast

    override init() {
        super.init()
        mouth.delegate = self
        let c = NotificationCenter.default
        c.addObserver(self, selector: #selector(gone), name: UIApplication.didEnterBackgroundNotification, object: nil)
        c.addObserver(self, selector: #selector(gone), name: AVAudioSession.interruptionNotification, object: nil)
    }

    func ask(_ m: [String: Any], _ done: @escaping Done) {      // always on the main queue
        let lang = m["lang"] as? String ?? "ar-SA"
        switch m["a"] as? String ?? "" {
        case "hear": hear(lang, m["words"] as? [String] ?? [], done)
        case "enough": enough(); done([:])
        case "stop": close(); done([:])
        case "say": say(m["text"] as? String ?? "", lang, her: m["her"] as? Bool ?? false, rate: m["rate"] as? Double ?? 1, pitch: m["pitch"] as? Double ?? 1); done([:])
        case "hush": mouth.stopSpeaking(at: .immediate); done([:])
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

    private func open(_ lang: String, _ words: [String], _ done: @escaping Done) {
        close()
        mouth.stopSpeaking(at: .immediate)
        guard let r = SFSpeechRecognizer(locale: Locale(identifier: lang)), r.isAvailable else { done(["err": "none"]); return }
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .duckOthers])
            try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try session.setActive(true)
            let q = SFSpeechAudioBufferRecognitionRequest(), en = AVAudioEngine(), i = en.inputNode, f = i.outputFormat(forBus: 0)     // a new one each time: it keeps what the microphone was like when it was made
            guard f.sampleRate > 0, f.channelCount > 0 else { throw CocoaError(.fileReadUnknown) }
            q.shouldReportPartialResults = true
            q.contextualStrings = Array(words.prefix(90))
            if r.supportsOnDeviceRecognition { q.requiresOnDeviceRecognition = true }
            i.installTap(onBus: 0, bufferSize: 1024, format: nil) { [weak self] b, _ in q.append(b); self?.level(b) }
            en.prepare()
            try en.start()
            engine = en
            turn += 1
            let mine = turn
            want = q
            heard = ""
            task = r.recognitionTask(with: q) { [weak self] x, e in DispatchQueue.main.async {
                guard let s = self, s.turn == mine, s.want != nil else { return }
                if let x = x {
                    s.heard = x.bestTranscription.formattedString
                    s.tell?(["k": "heard", "text": s.heard])
                    if x.isFinal { s.end() } else { s.wait(1.25) }
                } else if e != nil { s.end() }
            } }
            wait(7)                                             // nobody says anything
            done(["ok": true])
        } catch {
            print("BLINK voice in:", (error as NSError).code)
            close()
            done(["err": "busy"])
        }
    }
    /// Somebody who has said something and is silent for a moment is through
    private func wait(_ s: Double) {
        quiet?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.enough() }
        quiet = w
        DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: w)
    }
    private func enough() {
        guard want != nil else { return }
        want?.endAudio()
        engine?.stop()
        quiet?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.end() }  // the last word comes a little later, or not at all
        quiet = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7, execute: w)
    }
    private func end() {
        guard want != nil else { return }
        let t = heard
        close()
        tell?(["k": "end", "text": t])
    }
    private func close() {
        quiet?.cancel()
        guard want != nil else { return }
        want = nil
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        task?.cancel()
        task = nil
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
    @objc private func gone() { DispatchQueue.main.async { if self.want != nil { self.end() }; self.mouth.stopSpeaking(at: .immediate) } }
    private func level(_ b: AVAudioPCMBuffer) {
        guard Date().timeIntervalSince(loud) > 0.07, let d = b.floatChannelData?[0], b.frameLength > 0 else { return }
        loud = Date()
        var top: Float = 0
        for k in stride(from: 0, to: Int(b.frameLength), by: 4) { top = max(top, abs(d[k])) }
        let v = min(1, Double(top) * 2.6)
        DispatchQueue.main.async { [weak self] in if self?.want != nil { self?.tell?(["k": "level", "v": v]) } }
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

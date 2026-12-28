import AVFoundation
import Speech
import UIKit

/// «يا سيف»: with the app open and the switch for it on (web/src/app/settings.jsx), it listens for its name, so that nobody has to touch anything. Only when somebody speaks are words made of it, by the phone alone wherever the phone can;
/// whether the name was among them the page says (web/src/app/wake.js). Nothing is kept. Whoever else needs the microphone gets it at once.
final class Wake {
    typealias Done = ([String: Any]) -> Void
    var tell: (([String: Any]) -> Void)?
    var busy: () -> Bool = { false }                            // the camera, or a voice note, has the microphone
    private(set) var on = false
    private let session = AVAudioSession.sharedInstance(), line = DispatchQueue(label: "blink.wake")
    private var engine: AVAudioEngine?, who: SFSpeechRecognizer?, task: SFSpeechRecognitionTask?, clock: Timer?, lang = "ar-SA", words: [String] = [], far = false, raw = false, asked = 0
    private var turn = 0, heard = "", others: [String] = [], mine = false, through: Date?, began = Date.distantPast, word = Date.distantPast, failed = 0, last = Date()
    private static var poor: Set<String> = []                   // languages this phone says it knows by itself, and does not
    // only on the line
    private var before: [AVAudioPCMBuffer] = [], kept: [AVAudioPCMBuffer] = [], into: SFSpeechAudioBufferRecognitionRequest?
    // how loud it is, only on the main queue
    private var floor: Float = 0.004, spoke = Date.distantPast, much = 0.0

    init() {
        let c = NotificationCenter.default
        for n in [UIApplication.didEnterBackgroundNotification, AVAudioSession.interruptionNotification, .AVAudioEngineConfigurationChange] {
            c.addObserver(forName: n, object: nil, queue: .main) { [weak self] m in
                guard let s = self, s.on, n != .AVAudioEngineConfigurationChange || (m.object as? AVAudioEngine) === s.engine else { return }
                s.rest()
            }
        }
    }

    func wait(_ lang: String, _ words: [String], far: Bool, raw: Bool, _ done: @escaping Done) {
        if on { self.raw = raw; done(["ok": true]); return }
        guard !busy(), UIApplication.shared.applicationState != .background else { done(["err": "busy"]); return }
        asked += 1
        let my = asked
        SFSpeechRecognizer.requestAuthorization { ok in
            guard ok == .authorized else { DispatchQueue.main.async { done(["err": "denied"]) }; return }
            self.session.requestRecordPermission { mic in DispatchQueue.main.async {
                guard mic else { done(["err": "denied"]); return }
                guard my == self.asked, !self.on, !self.busy() else { done(["err": "busy"]); return }
                self.lang = lang; self.words = Array(words.prefix(90)); self.far = far; self.raw = raw
                self.open(done)
            } }
        }
    }
    private var here: Bool { who?.supportsOnDeviceRecognition == true && !Self.poor.contains(lang) }

    private func open(_ done: @escaping Done) {
        who = SFSpeechRecognizer(locale: Locale(identifier: lang))
        guard who != nil else { done(["err": "none"]); return }
        guard here || far else { done(["err": "far"]); return }     // then what is said near the phone would go to Apple: that has to be allowed first
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers])
            try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try session.setActive(true)
            let en = AVAudioEngine(), i = en.inputNode, f = i.outputFormat(forBus: 0)
            guard f.sampleRate > 0, f.channelCount > 0 else { throw CocoaError(.fileReadUnknown) }
            line.sync { before = []; kept = []; into = nil }
            i.installTap(onBus: 0, bufferSize: 1024, format: nil) { [weak self] b, _ in
                #if DEBUG
                if self?.fed == true { return }
                #endif
                self?.sound(b)
            }
            en.prepare()
            try en.start()
            engine = en
            on = true
            mine = false
            floor = 0.004
            much = 0
            failed = 0
            last = Date()
            let c = Timer(timeInterval: 0.1, repeats: true) { [weak self] _ in self?.look() }
            RunLoop.main.add(c, forMode: .common)
            clock = c
            done(["ok": true, "here": here])
        } catch {
            print("BLINK wake in:", (error as NSError).code)
            on = true
            stop()
            done(["err": "busy"])
        }
    }

    /// The page has heard the name: the sentence goes on until it is over, and comes back whole
    func got() {
        guard on, task != nil, !mine else { return }
        mine = true
        line.async { if let b = self.kept.first { self.kept = Array(self.kept.suffix(Int(2 * b.format.sampleRate / Double(max(1, b.frameLength))))) } }     // what was said before the name is nobody's business
    }

    func stop() {
        asked += 1
        guard on else { return }
        on = false
        clock?.invalidate()
        clock = nil
        drop()
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        line.async { self.before = [] }
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
    /// It stops, and the page hears of it: it asks again when there is time for it
    func rest() { guard on else { return }; let m = mine; if m { over() } else { stop() }; tell?(["k": "slept"]) }

    private func drop() {
        turn += 1
        task?.cancel()
        task = nil
        through = nil
        mine = false
        heard = ""
        others = []
        line.async { self.into = nil; self.kept = [] }
    }

    #if DEBUG
    /// on the simulator, which has nobody to speak to it: a sound (WAV) comes as if it had been said
    private var fed = false
    func feed(_ wav: Data) {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("said.wav")
        guard (try? wav.write(to: u)) != nil, let f = try? AVAudioFile(forReading: u), let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)), (try? f.read(into: b)) != nil, let d = b.floatChannelData?[0] else { print("BLINK feed: no sound"); return }
        fed = true
        let step = 1024, n = Int(b.frameLength), rate = b.format.sampleRate
        func go(_ at: Int) {
            guard on, at < n + Int(rate * 3), let c = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: 1024) else { fed = false; return }
            c.frameLength = 1024
            for i in 0..<step { c.floatChannelData![0][i] = at + i < n ? d[at + i] : 0 }
            sound(c)
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(step) / rate) { go(at + step) }
        }
        go(0)
    }
    #endif

    func sound(_ b: AVAudioPCMBuffer) {
        guard let c = b.copy() as? AVAudioPCMBuffer, let d = c.floatChannelData?[0], c.frameLength > 0 else { return }
        line.async {
            if let q = self.into { q.append(c); if self.kept.count < 1500 { self.kept.append(c) } } else {
                self.before.append(c)                              // what came just before: the name begins before anybody has noticed that somebody speaks
                let most = max(4, Int(1.1 * c.format.sampleRate / Double(c.frameLength)))
                if self.before.count > most { self.before.removeFirst(self.before.count - most) }
            }
        }
        var sum: Float = 0, n: Float = 0
        for k in stride(from: 0, to: Int(c.frameLength), by: 4) { sum += d[k] * d[k]; n += 1 }
        let v = (sum / max(1, n)).squareRoot(), secs = Double(c.frameLength) / max(1, c.format.sampleRate)
        DispatchQueue.main.async {
            guard self.on else { return }
            self.last = Date()
            self.floor = min(0.012, self.floor + (v - self.floor) * (v < self.floor ? 0.3 : 0.004))
            if v > max(0.0045, self.floor * 2.6) { self.spoke = Date(); self.much += secs } else { self.much = max(0, self.much - secs * 0.5) }
        }
    }

    private func look() {
        guard on else { return }
        let now = Date()
        if busy() || now.timeIntervalSince(last) > 4 { rest(); return }                // somebody else has it, or nothing comes any more
        guard task != nil else { if much > 0.14, now.timeIntervalSince(spoke) < 0.3 { listen() }; return }
        if let t = through { if now.timeIntervalSince(t) > (mine ? 1.1 : 0.9) { over() }; return }
        let silent = now.timeIntervalSince(spoke), long = now.timeIntervalSince(began)
        if mine ? (silent > 0.95 && now.timeIntervalSince(word) > 0.8) || now.timeIntervalSince(word) > 2.6 || long > 20 : silent > 0.8 { end() }
        else if !mine, long > 8 { again() }                         // somebody goes on talking: what is over is forgotten, and it listens on
    }

    private func listen() {
        guard let r = who else { return }
        let q = SFSpeechAudioBufferRecognitionRequest(), alone = here
        q.shouldReportPartialResults = true
        q.taskHint = .dictation
        q.contextualStrings = words
        q.requiresOnDeviceRecognition = alone
        turn += 1
        let my = turn
        heard = ""
        others = []
        mine = false
        through = nil
        began = Date()
        word = began
        line.async { for b in self.before { q.append(b) }; self.kept = self.before; self.before = []; self.into = q }
        task = r.recognitionTask(with: q) { [weak self] x, e in DispatchQueue.main.async {
            guard let s = self, s.on, s.turn == my else { return }
            if let x = x {
                s.failed = 0
                let t = x.bestTranscription.formattedString
                if !t.isEmpty, t != s.heard {
                    s.word = Date()
                    s.heard = t
                    s.others = x.transcriptions.dropFirst().prefix(4).map { $0.formattedString }
                    s.tell?(["k": "near", "text": t, "or": s.others])
                }
                if x.isFinal { DispatchQueue.main.async { if s.turn == my { s.over() } } }
            } else if let e = e as NSError? {
                let c = e.code
                if c != 1110 { print("BLINK wake:", c, alone ? "here" : "there") }      // 1110: nobody said a word
                if c != 1110, s.heard.isEmpty {
                    s.failed += 1
                    if s.failed >= 3 {
                        s.failed = 0
                        if alone { Self.poor.insert(s.lang); if !s.far { s.stop(); s.tell?(["k": "far"]); return } } else { s.stop(); s.tell?(["k": "slept", "long": true]); return }
                    }
                }
                s.over()
            }
        } }
    }
    private func end() {
        guard through == nil else { return }
        through = Date()
        line.async { self.into?.endAudio(); self.into = nil }
    }
    private func again() {
        line.sync { before = Array(kept.suffix(kept.count / 6)) }    // a name that lies across the two is not lost
        drop()
        listen()
    }
    private func over() {
        guard mine else { drop(); much = 0; return }
        var v: [String: Any] = ["k": "called", "text": heard, "or": others]
        if raw { v["pcm"] = Voice.pcm(line.sync { kept }) }
        stop()
        tell?(v)
    }
}

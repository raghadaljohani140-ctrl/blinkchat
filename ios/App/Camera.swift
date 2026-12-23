import AVFoundation
import AVKit
import UIKit

// The phone's own camera, for the camera screen. Its live picture lies under the page, which is as clear as glass there (html.lens in the
// page's styles), so it never passes through the page: it opens at once and runs as smoothly as in the phone's own camera app.
// The page draws the buttons and asks for everything by message: window.BLINK_APP.cam, used by web/src/app/lens.js.
final class Camera: NSObject {
    typealias Done = ([String: Any]) -> Void
    final class Glass: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var picture: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }
    }

    let view = Glass()
    var tell: Done?                       // news for the page: a volume button was pressed, iOS ended the recording

    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label: "blink.camera", qos: .userInitiated)   // whatever touches the session happens here, in order
    private let photo = AVCapturePhotoOutput()
    private let movie = AVCaptureMovieFileOutput()
    private var eye: AVCaptureDeviceInput?
    private var ear: AVCaptureDeviceInput?
    private var side = ""
    private var base: CGFloat = 1         // the zoom that the phone's own camera app calls 1×
    private var photoDone: Done?
    private var recDone: Done?
    private var stopDone: Done?
    private var filming = false           // from the start of a recording until its file is ready
    private var unwanted = false          // the screen was left in the middle of a recording
    private var clip: [String: Any]?      // a finished recording that the page has not asked for yet
    private var file: URL?
    private var rest: DispatchWorkItem?   // turns the camera off a moment after it was last needed
    private var turn = 0
    private var keys: UIInteraction?
    private let saved = UserDefaults.standard

    override init() {
        super.init()
        view.backgroundColor = .black
        view.clipsToBounds = true
        view.isHidden = true
        view.picture.videoGravity = .resizeAspectFill
        view.picture.session = session
        session.automaticallyConfiguresApplicationAudioSession = false      // or opening the camera would stop the music that is playing
        let n = NotificationCenter.default
        n.addObserver(self, selector: #selector(front), name: UIApplication.didBecomeActiveNotification, object: nil)
        n.addObserver(self, selector: #selector(behind), name: UIApplication.didEnterBackgroundNotification, object: nil)
        n.addObserver(self, selector: #selector(broke), name: .AVCaptureSessionRuntimeError, object: session)
        n.addObserver(self, selector: #selector(moved), name: .AVCaptureDeviceSubjectAreaDidChange, object: nil)
        if #available(iOS 17.2, *) {                                        // the volume buttons press the shutter
            let i = AVCaptureEventInteraction { [weak self] e in
                if e.phase == .began { self?.tell?(["t": "down"]) } else if e.phase == .ended || e.phase == .cancelled { self?.tell?(["t": "up"]) }
            }
            i.isEnabled = false
            view.addInteraction(i)
            keys = i
        }
    }

    // MARK: what the page asks for (always on the main thread)

    func ask(_ m: [String: Any], _ done: @escaping Done) {
        switch m["a"] as? String ?? "" {
        case "open": open(m, done)
        case "warm": wake(); done([:])
        case "place": lay(m); done([:])
        case "close": close(m["keep"] as? Double ?? 0); done([:])
        case "photo": take(flash: m["flash"] as? Bool ?? false, mirror: m["mirror"] as? Bool ?? true, done)
        case "rec": record(flash: m["flash"] as? Bool ?? false, secs: m["secs"] as? Double ?? 30, done)
        case "stop": stop(done)
        case "part": part(m["i"] as? Int ?? 0, done)
        case "drop": queue.async { self.drop() }; done([:])
        case "zoom": zoom(m["z"] as? Double ?? 1); done([:])
        case "focus": focus(m["x"] as? Double ?? 0.5, m["y"] as? Double ?? 0.5); done([:])
        case "start": saved.set(m["on"] as? Bool ?? false, forKey: "cam.first"); done([:])
        default: done(["err": "none"])
        }
    }

    /// At launch, before the page is there: true when the app opens on the camera, which then shows at once where it was last time.
    func first() -> Bool {
        guard saved.bool(forKey: "cam.first"), allowed, let r = saved.array(forKey: "cam.rect") as? [Double], r.count == 4 else { return false }
        view.frame = CGRect(x: r[0], y: r[1], width: r[2], height: r[3])
        view.layer.cornerRadius = 18
        view.isHidden = false
        #if targetEnvironment(simulator)
        pretend("user")
        #endif
        wake(12)
        return true
    }

    private var allowed: Bool {
        #if targetEnvironment(simulator)
        return true
        #else
        return AVCaptureDevice.authorizationStatus(for: .video) == .authorized
        #endif
    }

    private func wake(_ secs: Double = 4) {
        guard allowed else { return }
        let to = saved.string(forKey: "cam.side") ?? "user"
        queue.async { if self.aim(self.side.isEmpty ? to : self.side) { self.hear(); self.run() } }
        sleep(after: secs)                                                  // unless the page opens it meanwhile
    }

    private func open(_ m: [String: Any], _ done: @escaping Done) {
        let to = m["side"] as? String ?? "user"
        guard lay(m) else { done(["err": "none"]); return }
        rest?.cancel()
        turn += 1
        let turning = !view.isHidden && !side.isEmpty && to != side
        saved.set(to, forKey: "cam.side")
        permit(.video) { ok in
            guard ok else { done(["err": "denied"]); return }
            self.view.isHidden = false
            self.freeze(false)
            self.shutterKeys(true)
            #if targetEnvironment(simulator)
            self.pretend(to)
            self.side = to
            done(["ok": true, "min": 0.5, "max": 8])
            #else
            if turning { UIView.transition(with: self.view, duration: 0.38, options: [.transitionFlipFromLeft, .allowUserInteraction], animations: nil) }
            self.queue.async {
                guard self.aim(to) else { self.answer(done, ["err": "none"]); return }
                self.hear()
                self.run()
                guard let d = self.eye?.device, self.session.isRunning else { self.answer(done, ["err": "none"]); return }
                self.answer(done, ["ok": true, "min": Double(d.minAvailableVideoZoomFactor / self.base), "max": min(Double(d.maxAvailableVideoZoomFactor / self.base), to == "user" ? 4 : 10)])
            }
            self.permit(.audio) { if $0 { self.queue.async { self.hear() } } }      // asked once, right after the camera, so the first video has sound
            #endif
        }
    }

    @discardableResult private func lay(_ m: [String: Any]) -> Bool {        // where the page has its picture
        let x = m["x"] as? Double ?? 0, y = m["y"] as? Double ?? 0, w = m["w"] as? Double ?? 0, h = m["h"] as? Double ?? 0
        guard w > 50, h > 50 else { return false }
        view.frame = CGRect(x: x, y: y, width: w, height: h)
        view.layer.cornerRadius = 18
        if m["tab"] as? Bool == true { saved.set([x, y, w, h], forKey: "cam.rect") }
        return true
    }

    private func close(_ keep: Double) {
        turn += 1
        let my = turn
        shutterKeys(false)
        queue.async { if self.filming { self.unwanted = true; if self.movie.isRecording { self.movie.stopRecording() } } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { if my == self.turn { self.view.isHidden = true } }   // the page has covered it by then
        sleep(after: max(0.5, keep))
    }

    private func sleep(after secs: Double) {
        rest?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.queue.async { self?.halt() } }
        rest = w
        DispatchQueue.main.asyncAfter(deadline: .now() + secs, execute: w)
    }

    private func permit(_ kind: AVMediaType, _ then: @escaping (Bool) -> Void) {
        #if targetEnvironment(simulator)
        then(true)
        #else
        switch AVCaptureDevice.authorizationStatus(for: kind) {
        case .authorized: then(true)
        case .notDetermined: AVCaptureDevice.requestAccess(for: kind) { ok in DispatchQueue.main.async { then(ok) } }
        default: then(false)
        }
        #endif
    }

    private func shutterKeys(_ on: Bool) { if #available(iOS 17.2, *) { (keys as? AVCaptureEventInteraction)?.isEnabled = on } }
    private func freeze(_ on: Bool) { view.picture.connection?.isEnabled = !on }                    // the picture stands still
    private func answer(_ done: Done?, _ v: [String: Any]) { DispatchQueue.main.async { done?(v) } }

    // MARK: the session (always on the queue)

    private static func find(_ side: String) -> AVCaptureDevice? {
        let kinds: [AVCaptureDevice.DeviceType] = side == "user" ? [.builtInWideAngleCamera] : [.builtInTripleCamera, .builtInDualWideCamera, .builtInWideAngleCamera]
        for k in kinds { if let d = AVCaptureDevice.default(k, for: .video, position: side == "user" ? .front : .back) { return d } }
        return nil
    }

    private func aim(_ to: String) -> Bool {
        if eye != nil && side == to { return true }
        guard !filming, let d = Camera.find(to), let i = try? AVCaptureDeviceInput(device: d) else { return eye != nil }
        session.beginConfiguration()
        let old = eye
        if let o = old { session.removeInput(o) }
        guard session.canAddInput(i) else {
            if let o = old, session.canAddInput(o) { session.addInput(o) }
            session.commitConfiguration()
            return old != nil
        }
        session.addInput(i)
        eye = i
        side = to
        for o in [photo, movie] as [AVCaptureOutput] where !session.outputs.contains(o) && session.canAddOutput(o) { session.addOutput(o) }
        session.sessionPreset = session.canSetSessionPreset(.hd1920x1080) ? .hd1920x1080 : .high
        for c in [photo.connection(with: .video), movie.connection(with: .video)] { if let c = c, c.isVideoOrientationSupported { c.videoOrientation = .portrait } }
        if let c = movie.connection(with: .video), c.isVideoStabilizationSupported { c.preferredVideoStabilizationMode = to == "user" ? .off : .standard }
        session.commitConfiguration()
        base = 1
        if d.constituentDevices.first?.deviceType == .builtInUltraWideCamera, let z = d.virtualDeviceSwitchOverVideoZoomFactors.first { base = CGFloat(truncating: z) }
        change { d in
            d.videoZoomFactor = max(d.minAvailableVideoZoomFactor, min(self.base, d.maxAvailableVideoZoomFactor))
            if d.isLowLightBoostSupported { d.automaticallyEnablesLowLightBoostWhenAvailable = true }
            self.settle(d)
        }
        return true
    }

    private func change(_ f: (AVCaptureDevice) -> Void) {
        guard let d = eye?.device, (try? d.lockForConfiguration()) != nil else { return }
        f(d)
        d.unlockForConfiguration()
    }

    /// Focus and light follow whatever is in the middle.
    private func settle(_ d: AVCaptureDevice) {
        let mid = CGPoint(x: 0.5, y: 0.5)
        if d.isFocusPointOfInterestSupported { d.focusPointOfInterest = mid }
        if d.isFocusModeSupported(.continuousAutoFocus) { d.focusMode = .continuousAutoFocus }
        if d.isExposurePointOfInterestSupported { d.exposurePointOfInterest = mid }
        if d.isExposureModeSupported(.continuousAutoExposure) { d.exposureMode = .continuousAutoExposure }
        d.isSubjectAreaChangeMonitoringEnabled = false
    }

    private func run() {
        guard !session.isRunning, eye != nil else { return }
        sound(true)
        session.startRunning()
    }

    private func halt() {
        if filming { return }
        lamp(false)
        if session.isRunning { session.stopRunning() }
        sound(false)
    }

    /// The microphone belongs to the camera while it is open, together with whatever music is playing.
    private func sound(_ on: Bool) {
        guard ear != nil else { return }
        let a = AVAudioSession.sharedInstance()
        if on {
            try? a.setCategory(.playAndRecord, mode: .videoRecording, options: [.mixWithOthers, .defaultToSpeaker, .allowBluetoothA2DP])
            try? a.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try? a.setActive(true)
        } else {
            try? a.setActive(false, options: .notifyOthersOnDeactivation)
        }
    }

    private func hear() {
        guard ear == nil, eye != nil, !filming, AVCaptureDevice.authorizationStatus(for: .audio) == .authorized,
              let d = AVCaptureDevice.default(for: .audio), let i = try? AVCaptureDeviceInput(device: d), session.canAddInput(i) else { return }
        ear = i
        sound(true)
        session.beginConfiguration()
        session.addInput(i)
        session.commitConfiguration()
    }

    private func lamp(_ on: Bool) { change { d in if d.hasTorch && d.isTorchModeSupported(on ? .on : .off) { d.torchMode = on ? .on : .off } } }

    @objc private func front() { if !view.isHidden { queue.async { self.sound(true); self.run() } } }
    @objc private func behind() { if view.isHidden { rest?.cancel(); queue.async { self.halt() } } }
    @objc private func broke(_ n: Notification) {
        print("BLINK camera:", (n.userInfo?[AVCaptureSessionErrorKey] as? NSError)?.code ?? 0)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.front() }
    }
    @objc private func moved() { queue.async { self.change(self.settle) } }

    // MARK: zoom, focus

    private func zoom(_ z: Double) { queue.async { self.change { d in d.videoZoomFactor = max(d.minAvailableVideoZoomFactor, min(CGFloat(z) * self.base, d.maxAvailableVideoZoomFactor)) } } }

    private func focus(_ x: Double, _ y: Double) {
        let p = view.picture.captureDevicePointConverted(fromLayerPoint: CGPoint(x: x * view.bounds.width, y: y * view.bounds.height))
        queue.async {
            self.change { d in
                if d.isFocusPointOfInterestSupported && d.isFocusModeSupported(.autoFocus) { d.focusPointOfInterest = p; d.focusMode = .autoFocus }
                if d.isExposurePointOfInterestSupported && d.isExposureModeSupported(.continuousAutoExposure) { d.exposurePointOfInterest = p; d.exposureMode = .continuousAutoExposure }
                d.isSubjectAreaChangeMonitoringEnabled = true              // back to the middle when the scene changes
            }
        }
    }

    // MARK: a photo

    private func take(flash: Bool, mirror: Bool, _ done: @escaping Done) {
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        #if targetEnvironment(simulator)
        done(["data": (Camera.pattern(side).jpegData(compressionQuality: 0.9).flatMap(Camera.tall) ?? Data()).base64EncodedString()])
        #else
        queue.async {
            guard self.session.isRunning, self.photoDone == nil, let c = self.photo.connection(with: .video), c.isActive else { self.answer(done, ["err": "busy"]); return }
            if c.isVideoMirroringSupported { c.automaticallyAdjustsVideoMirroring = false; c.isVideoMirrored = mirror && self.side == "user" }
            let s = self.photo.availablePhotoCodecTypes.contains(.jpeg) ? AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.jpeg]) : AVCapturePhotoSettings()
            if flash && self.photo.supportedFlashModes.contains(.on) { s.flashMode = .on }
            s.photoQualityPrioritization = .balanced
            if #available(iOS 18.0, *), self.photo.isShutterSoundSuppressionSupported { s.isShutterSoundSuppressionEnabled = true }
            self.photoDone = done
            self.photo.capturePhoto(with: s, delegate: self)
            let id = s.uniqueID
            self.photoID = id
            self.queue.asyncAfter(deadline: .now() + 7) { if self.photoID == id { self.developed(nil) } }     // never leaves the page waiting
        }
        #endif
    }
    private var photoID: Int64 = 0

    private func developed(_ picture: Data?) {                              // on the queue
        photoID = 0
        guard let done = photoDone else { return }
        photoDone = nil
        if let d = picture { answer(done, ["data": d.base64EncodedString()]); return }
        DispatchQueue.main.async { self.freeze(false); done(["err": "busy"]) }
    }

    /// 1080 × 1920, upright: what the page works with and what is sent.
    private static func tall(_ data: Data) -> Data? {
        guard let i = UIImage(data: data), i.size.width > 0, i.size.height > 0 else { return nil }
        let size = CGSize(width: 1080, height: 1920), k = max(size.width / i.size.width, size.height / i.size.height), f = UIGraphicsImageRendererFormat()
        f.scale = 1
        f.opaque = true
        f.preferredRange = .standard
        return UIGraphicsImageRenderer(size: size, format: f).jpegData(withCompressionQuality: 0.92) { _ in
            let w = i.size.width * k, h = i.size.height * k
            i.draw(in: CGRect(x: (size.width - w) / 2, y: (size.height - h) / 2, width: w, height: h))
        }
    }

    // MARK: a video

    private func record(flash: Bool, secs: Double, _ done: @escaping Done) {
        UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        #if targetEnvironment(simulator)
        queue.async { self.filming = true; self.answer(done, ["ok": true]) }
        #else
        queue.async {
            guard self.session.isRunning, !self.filming, let c = self.movie.connection(with: .video), c.isActive else { self.answer(done, ["err": "busy"]); return }
            self.hear()
            self.drop()
            if c.isVideoMirroringSupported { c.automaticallyAdjustsVideoMirroring = false; c.isVideoMirrored = false }
            if self.movie.availableVideoCodecTypes.contains(.h264) {        // plays on every phone and browser
                var o: [String: Any] = [AVVideoCodecKey: AVVideoCodecType.h264]
                if self.movie.supportedOutputSettingsKeys(for: c).contains(AVVideoCompressionPropertiesKey) { o[AVVideoCompressionPropertiesKey] = [AVVideoAverageBitRateKey: 4_500_000] }
                self.movie.setOutputSettings(o, for: c)
            }
            self.movie.maxRecordedDuration = CMTime(seconds: secs, preferredTimescale: 600)
            if flash { self.lamp(true) }
            self.filming = true
            self.unwanted = false
            self.recDone = done
            self.movie.startRecording(to: Camera.temp("mov"), recordingDelegate: self)
        }
        #endif
    }

    private func stop(_ done: @escaping Done) {
        queue.async {
            if let r = self.clip { self.clip = nil; self.answer(done, r); return }
            guard self.filming else { self.answer(done, ["err": "busy"]); return }
            self.stopDone = done
            #if targetEnvironment(simulator)
            self.wrap(FileManager.default.temporaryDirectory.appendingPathComponent("sample.mov"))
            #else
            if self.movie.isRecording { self.movie.stopRecording() }
            #endif
        }
    }

    private static func temp(_ ext: String) -> URL { FileManager.default.temporaryDirectory.appendingPathComponent("blink-\(UUID().uuidString).\(ext)") }

    /// The recording as an .mp4 that starts playing before it is all there, and a still of its beginning.
    private func wrap(_ u: URL) {
        let a = AVURLAsset(url: u), secs = CMTimeGetSeconds(a.duration)
        guard !unwanted, secs.isFinite, secs >= 0.6, let t = a.tracks(withMediaType: .video).first else { deliver([:], u); return }   // hardly held: no video
        let box = CGRect(origin: .zero, size: t.naturalSize).applying(t.preferredTransform), g = AVAssetImageGenerator(asset: a)
        g.appliesPreferredTrackTransform = true
        g.maximumSize = CGSize(width: 480, height: 854)
        let still = (try? g.copyCGImage(at: CMTime(seconds: 0.05, preferredTimescale: 600), actualTime: nil)).flatMap { UIImage(cgImage: $0).jpegData(compressionQuality: 0.74) } ?? Data()
        let out = Camera.temp("mp4"), about: [String: Any] = ["w": Int(abs(box.width).rounded()), "h": Int(abs(box.height).rounded()), "secs": secs, "thumb": still.base64EncodedString()]
        guard let e = AVAssetExportSession(asset: a, presetName: AVAssetExportPresetPassthrough) else { file = u; deliver(about, nil); return }
        e.outputURL = out
        e.outputFileType = .mp4
        e.shouldOptimizeForNetworkUse = true
        e.exportAsynchronously {
            self.queue.async {
                let fine = e.status == .completed
                self.file = fine ? out : u
                self.deliver(about, fine ? u : nil)
            }
        }
    }

    private func deliver(_ about: [String: Any], _ extra: URL?) {
        filming = false
        if let u = extra { try? FileManager.default.removeItem(at: u) }
        var r = about
        if about["err"] == nil { r["size"] = 0 }
        if !about.isEmpty, let u = file, let n = (try? FileManager.default.attributesOfItem(atPath: u.path))?[.size] as? Int { r["size"] = n }
        if unwanted {
            unwanted = false
            drop()
            if let d = stopDone { stopDone = nil; answer(d, ["size": 0]) }
            DispatchQueue.main.async { if self.view.isHidden { self.sleep(after: 0.3) } }
            return
        }
        if let d = stopDone { stopDone = nil; answer(d, r) } else { clip = r; answer(tell, ["t": "end"]) }
    }

    /// The page takes the file in pieces; each fits easily in one message.
    private func part(_ i: Int, _ done: @escaping Done) {
        queue.async {
            let n = 768 * 1024
            guard i >= 0, let u = self.file, let h = try? FileHandle(forReadingFrom: u) else { self.answer(done, ["err": "lost"]); return }
            try? h.seek(toOffset: UInt64(i * n))
            let d = (try? h.read(upToCount: n)) ?? Data()
            try? h.close()
            self.answer(done, ["data": d.base64EncodedString()])
        }
    }

    private func drop() {
        clip = nil
        if let u = file { file = nil; try? FileManager.default.removeItem(at: u) }
    }

    #if targetEnvironment(simulator)
    // a simulator has no camera: a drawn picture stands in for it, so that everything around it can be tried
    private var drawn: UIImageView?
    private func pretend(_ side: String) {
        drawn?.removeFromSuperview()
        let i = UIImageView(image: Camera.pattern(side))
        i.contentMode = .scaleAspectFill
        i.frame = view.bounds
        i.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(i)
        drawn = i
    }
    private static func pattern(_ side: String) -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 540, height: 960)).image { c in
            let colours = side == "user" ? [UIColor.systemTeal.cgColor, UIColor.systemIndigo.cgColor] : [UIColor.systemOrange.cgColor, UIColor.systemPurple.cgColor]
            if let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colours as CFArray, locations: nil) { c.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 540, y: 960), options: []) }
            UIColor.white.withAlphaComponent(0.85).setFill()
            c.cgContext.fillEllipse(in: CGRect(x: 145, y: 300, width: 250, height: 320))
            (side as NSString).draw(at: CGPoint(x: 200, y: 700), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 48), .foregroundColor: UIColor.white])
        }
    }
    #endif
}

extension Camera: AVCapturePhotoCaptureDelegate, AVCaptureFileOutputRecordingDelegate {
    // the picture stands still the moment the photo is taken, and the finished photo takes its place
    func photoOutput(_ output: AVCapturePhotoOutput, willCapturePhotoFor s: AVCaptureResolvedPhotoSettings) { if !s.isFlashEnabled { DispatchQueue.main.async { self.freeze(true) } } }
    func photoOutput(_ output: AVCapturePhotoOutput, didCapturePhotoFor s: AVCaptureResolvedPhotoSettings) { DispatchQueue.main.async { self.freeze(true) } }
    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto p: AVCapturePhoto, error: Error?) {
        let d = error == nil ? p.fileDataRepresentation().flatMap(Camera.tall) : nil
        queue.async { self.developed(d) }
    }

    func fileOutput(_ output: AVCaptureFileOutput, didStartRecordingTo u: URL, from c: [AVCaptureConnection]) {
        queue.async { let d = self.recDone; self.recDone = nil; self.answer(d, ["ok": true]) }
    }
    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo u: URL, from c: [AVCaptureConnection], error: Error?) {
        let fine = error == nil || (error as NSError?)?.userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool == true    // a full 30 seconds also comes as an "error"
        if !fine { print("BLINK recording:", (error as NSError?)?.code ?? 0) }
        queue.async {
            self.lamp(false)
            if let d = self.recDone { self.recDone = nil; self.filming = false; self.answer(d, ["err": "busy"]); return }                             // it never began
            if fine { self.wrap(u) } else { self.deliver(["err": "lost"], u) }
        }
    }
}

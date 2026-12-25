import AVFoundation
import CoreImage

// A film that goes on while the camera is turned round. The phone's own recorder ends the moment the camera changes; here every picture and every
// bit of sound is written as it comes, so the voice goes on, and the other camera's pictures follow as soon as they are there.
// Everything is called on one queue, in order (Camera.tape). Times are those of the pictures' clock.
final class Film {
    static let size = CGSize(width: 1080, height: 1920), kind = kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
    private static let steps = 6, frame = CMTime(value: 1, timescale: 30)

    let url: URL
    var began: (() -> Void)?              // the first picture is in
    var full: (() -> Void)?               // it is as long as it may get, or the phone could not go on writing

    private let writer: AVAssetWriter
    private let eye: AVAssetWriterInput
    private let door: AVAssetWriterInputPixelBufferAdaptor
    private let ear: AVAssetWriterInput?
    private let paint = CIContext(options: [.workingColorSpace: NSNull(), .cacheIntermediates: false])   // no colour is touched
    private let most: Double
    private var start = CMTime.invalid    // the first picture
    private var seen = CMTime.invalid     // the last one so far
    private var heard = CMTime.invalid    // how far the sound goes
    private var early: [(CMSampleBuffer, CMTime)] = []   // sound that came before the first picture did: a picture takes longer through the phone
    private var tone: CMAudioFormatDescription?
    private var last: CVPixelBuffer?
    private var still: CVPixelBuffer?     // what stands while the camera is turned
    private var held = CMTime.invalid     // since when it is
    private var haze = 0                  // pictures until everything is sharp again
    private var told = false
    private var until = CMTime.invalid    // when it was asked to end
    private var ended: ((Double) -> Void)?
    private var over = false

    /// sound: how the voice is to be written, or nothing when there is no microphone
    init(to file: URL, secs: Double, sound: [String: Any]?) throws {
        let w = try AVAssetWriter(outputURL: file, fileType: .mp4)
        w.shouldOptimizeForNetworkUse = true                                // it starts playing before it is all there
        let v = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,                         // plays on every phone and browser
            AVVideoWidthKey: Int(Film.size.width),
            AVVideoHeightKey: Int(Film.size.height),
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 4_500_000,
                AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
                AVVideoMaxKeyFrameIntervalDurationKey: 2,
                AVVideoAllowFrameReorderingKey: false
            ] as [String: Any]
        ])
        v.expectsMediaDataInRealTime = true
        let d = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: v, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: Film.kind,
            kCVPixelBufferWidthKey as String: Int(Film.size.width),
            kCVPixelBufferHeightKey as String: Int(Film.size.height),
            kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any]()
        ])
        guard w.canAdd(v) else { throw CocoaError(.fileWriteUnknown) }
        w.add(v)
        var a: AVAssetWriterInput?
        if let s = sound {
            let i = AVAssetWriterInput(mediaType: .audio, outputSettings: s)
            i.expectsMediaDataInRealTime = true
            if w.canAdd(i) { w.add(i); a = i }
        }
        guard w.startWriting() else { throw w.error ?? CocoaError(.fileWriteUnknown) }
        url = file
        most = secs
        writer = w
        eye = v
        door = d
        ear = a
    }

    // MARK: what comes from the camera and from the microphone

    func picture(_ p: CVPixelBuffer, at t: CMTime) {
        guard !over else { return }
        guard writer.status == .writing else { enough(); return }
        if held.isValid {
            if (t - held).seconds < 3 { return }                            // the other camera has not found its light yet
            hold(false)                                                     // nobody said so: it goes on all the same
        }
        if seen.isValid && t <= seen { return }
        guard eye.isReadyForMoreMediaData else { return }                   // the phone is behind: this one is left out
        let first = !seen.isValid
        if !start.isValid {
            start = t
            heard = t
            writer.startSession(atSourceTime: t)
        }
        guard let q = fit(p), door.append(q, withPresentationTime: t) else { if writer.status != .writing { enough() }; return }
        seen = t
        last = p
        if first {
            let e = early
            early = []
            for (b, at) in e { voice(b, at: at) }
            began?()
        }
        if ear != nil, (t - heard).seconds > 1, let f = tone ?? Film.plain { quiet(until: t - CMTime(value: 1, timescale: 2), f) }   // a mute microphone must not hold up the pictures
        if until.isValid && t >= until { close(); return }
        if (t - start).seconds >= most { enough() }
    }

    func voice(_ b: CMSampleBuffer, at t: CMTime) {
        guard !over, let ear = ear, writer.status == .writing else { return }
        guard seen.isValid else {
            early.append((b, t))
            if early.count > 140 { early.removeFirst() }
            return
        }
        if held.isValid, let s = still, (t - seen).seconds > 0.25, eye.isReadyForMoreMediaData, door.append(s, withPresentationTime: t) { seen = t }   // the film keeps its pulse
        let n = CMSampleBufferGetNumSamples(b)
        guard t >= start, n > 0, let f = CMSampleBufferGetFormatDescription(b), let d = CMAudioFormatDescriptionGetStreamBasicDescription(f)?.pointee, d.mSampleRate > 0 else { return }
        if let o = tone, let x = CMAudioFormatDescriptionGetStreamBasicDescription(o)?.pointee, x.mSampleRate != d.mSampleRate || x.mBytesPerFrame != d.mBytesPerFrame || x.mChannelsPerFrame != d.mChannelsPerFrame { return }
        tone = f
        if (t - heard).seconds > 0.03 { quiet(until: t, f) }                // a gap stays a gap: what follows is heard when it was said
        guard abs((t - heard).seconds) <= 0.03, ear.isReadyForMoreMediaData else { return }
        let rate = CMTimeScale(d.mSampleRate)
        var i = CMSampleTimingInfo(duration: CMTime(value: 1, timescale: rate), presentationTimeStamp: heard, decodeTimeStamp: .invalid), c: CMSampleBuffer?
        CMSampleBufferCreateCopyWithNewTiming(allocator: nil, sampleBuffer: b, sampleTimingEntryCount: 1, sampleTimingArray: &i, sampleBufferOut: &c)
        if let c = c, ear.append(c) { heard = heard + CMTime(value: CMTimeValue(n), timescale: rate) }
    }

    /// The camera is being turned: its last picture goes out of focus and stands until the other one's are there, and those come into focus. The voice goes on.
    func hold(_ on: Bool) {
        guard !over, seen.isValid, on != held.isValid else { return }
        if !on {
            held = .invalid
            still = nil
            haze = Film.steps
            return
        }
        held = seen
        guard let p = last else { return }
        last = nil
        for k in 1...Film.steps {
            guard eye.isReadyForMoreMediaData, let b = soft(p, Double(k) / Double(Film.steps)), door.append(b, withPresentationTime: seen + Film.frame) else { break }
            seen = seen + Film.frame
            still = b
        }
    }

    /// It ends now. What was taken until now may still be on its way through the phone: that is waited for, until close() is called.
    /// Gives the length in seconds: 0 when there is nothing worth keeping, less than 0 when the phone could not write it.
    func end(by now: CMTime, _ done: @escaping (Double) -> Void) {
        guard ended == nil, !over else { return }
        ended = done
        until = now
        if held.isValid || !seen.isValid || writer.status != .writing || (now - start).seconds < 0.7 { close() }
    }

    func close() {
        guard let done = ended, !over else { return }
        ended = nil
        over = true
        early = []
        guard writer.status == .writing, start.isValid, seen.isValid else {
            let lost = writer.status == .failed
            if writer.status == .writing { writer.cancelWriting() }
            done(lost ? -1 : 0)
            return
        }
        var stop = seen + Film.frame
        if held.isValid && heard > stop { stop = heard }                    // it ended while the camera was turning
        let secs = (stop - start).seconds
        if secs < 0.6 { writer.cancelWriting(); done(0); return }           // hardly held: it was meant as a photo
        if ear != nil, (stop - heard).seconds > 0.03, let f = tone ?? Film.plain { quiet(until: stop, f) }
        eye.markAsFinished()
        ear?.markAsFinished()
        writer.endSession(atSourceTime: stop)
        writer.finishWriting { done(self.writer.status == .completed ? secs : -1) }
    }

    private func enough() {
        if told { return }
        told = true
        full?()
    }

    // MARK: silence, where nothing was heard

    private static let plain: CMAudioFormatDescription? = {
        var d = AudioStreamBasicDescription(mSampleRate: 44100, mFormatID: kAudioFormatLinearPCM, mFormatFlags: kLinearPCMFormatFlagIsSignedInteger | kLinearPCMFormatFlagIsPacked, mBytesPerPacket: 2, mFramesPerPacket: 1, mBytesPerFrame: 2, mChannelsPerFrame: 1, mBitsPerChannel: 16, mReserved: 0)
        var f: CMAudioFormatDescription?
        CMAudioFormatDescriptionCreate(allocator: nil, asbd: &d, layoutSize: 0, layout: nil, magicCookieSize: 0, magicCookie: nil, extensions: nil, formatDescriptionOut: &f)
        return f
    }()

    private func quiet(until t: CMTime, _ f: CMAudioFormatDescription) {
        guard let ear = ear, let d = CMAudioFormatDescriptionGetStreamBasicDescription(f)?.pointee, d.mSampleRate > 0, d.mBytesPerFrame > 0 else { return }
        tone = tone ?? f
        var left = Int(((t - heard).seconds * d.mSampleRate).rounded())
        while left > 0 {
            let n = min(left, 4096), bytes = n * Int(d.mBytesPerFrame)
            var m: CMBlockBuffer?, s: CMSampleBuffer?
            guard ear.isReadyForMoreMediaData,
                  CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: bytes, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: bytes, flags: kCMBlockBufferAssureMemoryNowFlag, blockBufferOut: &m) == noErr, let o = m,
                  CMBlockBufferFillDataBytes(with: 0, blockBuffer: o, offsetIntoDestination: 0, dataLength: bytes) == noErr,
                  CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: nil, dataBuffer: o, formatDescription: f, sampleCount: n, presentationTimeStamp: heard, packetDescriptions: nil, sampleBufferOut: &s) == noErr, let q = s,
                  ear.append(q) else { return }
            heard = heard + CMTime(value: CMTimeValue(n), timescale: CMTimeScale(d.mSampleRate))
            left -= n
        }
    }

    // MARK: the pictures

    private func fit(_ p: CVPixelBuffer) -> CVPixelBuffer? {
        if haze > 0 {
            haze -= 1
            if let b = soft(p, Double(haze + 1) / Double(Film.steps + 1)) { return b }
        }
        if CVPixelBufferGetWidth(p) == Int(Film.size.width) && CVPixelBufferGetHeight(p) == Int(Film.size.height) && CVPixelBufferGetPixelFormatType(p) == Film.kind { return p }
        return draw(whole(p), like: p)
    }

    private func whole(_ p: CVPixelBuffer) -> CIImage {                     // the frame is always filled
        let i = CIImage(cvPixelBuffer: p), k = max(Film.size.width / i.extent.width, Film.size.height / i.extent.height)
        if k == 1 && i.extent.size == Film.size { return i }
        let s = i.transformed(by: CGAffineTransform(scaleX: k, y: k))
        return s.transformed(by: CGAffineTransform(translationX: (Film.size.width - s.extent.width) / 2 - s.extent.minX, y: (Film.size.height - s.extent.height) / 2 - s.extent.minY))
    }

    private func soft(_ p: CVPixelBuffer, _ k: Double) -> CVPixelBuffer? {  // k: 0 sharp … 1 as far out of focus as what the page lays over the camera
        let s = whole(p).cropped(to: CGRect(origin: .zero, size: Film.size)).transformed(by: CGAffineTransform(scaleX: 0.25, y: 0.25))
        let b = s.clampedToExtent().applyingGaussianBlur(sigma: 16 * k).cropped(to: s.extent)
        return draw(b.transformed(by: CGAffineTransform(scaleX: 4, y: 4)), like: p)
    }

    private func draw(_ i: CIImage, like p: CVPixelBuffer) -> CVPixelBuffer? {
        guard let pool = door.pixelBufferPool else { return nil }
        var b: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &b) == kCVReturnSuccess, let o = b else { return nil }
        CVBufferPropagateAttachments(p, o)
        paint.render(i, to: o, bounds: CGRect(origin: .zero, size: Film.size), colorSpace: nil)
        return o
    }
}

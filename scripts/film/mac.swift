// Beelden (00000.jpg, 00001.jpg, …) en een wav samen tot een mp4 (H.264 + AAC), enkel met wat macOS zelf heeft:
//   swiftc -O mac.swift -o mac && ./mac beelden/ muziek.wav film.mp4 [bitrate]
import AVFoundation
import CoreImage
let a = CommandLine.arguments; let dir = URL(fileURLWithPath: a[1]); let out = URL(fileURLWithPath: a[3]); let rate = a.count > 4 ? Int(a[4])! : 3_600_000
let names = try FileManager.default.contentsOfDirectory(atPath: dir.path).filter { $0.range(of: "^[0-9]{5}\\.jpg$", options: .regularExpression) != nil }.sorted()
for (i, n) in names.enumerated() where Int(n.prefix(5))! != i { print("beeld \(i) ontbreekt"); exit(1) }
try? FileManager.default.removeItem(at: out)
let w = try AVAssetWriter(outputURL: out, fileType: .mp4); w.shouldOptimizeForNetworkUse = true
let v = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 1920, AVVideoHeightKey: 1080,
  AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: rate, AVVideoMaxKeyFrameIntervalKey: 48, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoExpectedSourceFrameRateKey: 24]])
let px = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: v, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: 1920, kCVPixelBufferHeightKey as String: 1080])
let s = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 48000, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 160_000])
w.add(v); w.add(s)
let au = AVURLAsset(url: URL(fileURLWithPath: a[2])); let rd = try AVAssetReader(asset: au); let ao = AVAssetReaderTrackOutput(track: au.tracks(withMediaType: .audio)[0], outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM]); rd.add(ao); rd.startReading()
guard w.startWriting() else { print(w.error!); exit(1) }; w.startSession(atSourceTime: .zero)
let ci = CIContext(); let cs = CGColorSpace(name: CGColorSpace.sRGB)!; let g = DispatchGroup(); var i = 0
g.enter(); v.requestMediaDataWhenReady(on: DispatchQueue(label: "v")) { while v.isReadyForMoreMediaData { if i >= names.count { v.markAsFinished(); g.leave(); return }
  autoreleasepool { var b: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, px.pixelBufferPool!, &b); ci.render(CIImage(contentsOf: dir.appendingPathComponent(names[i]))!, to: b!, bounds: CGRect(x: 0, y: 0, width: 1920, height: 1080), colorSpace: cs); px.append(b!, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: 24)) }; i += 1 } }
g.enter(); s.requestMediaDataWhenReady(on: DispatchQueue(label: "a")) { while s.isReadyForMoreMediaData { guard let b = ao.copyNextSampleBuffer() else { s.markAsFinished(); g.leave(); return }; s.append(b) } }
g.wait(); w.endSession(atSourceTime: CMTime(value: CMTimeValue(names.count), timescale: 24)); let d = DispatchSemaphore(value: 0); w.finishWriting { d.signal() }; d.wait()
print(w.status == .completed ? "klaar: \(names.count) beelden, \(Double(names.count) / 24) s" : "fout: \(String(describing: w.error))")

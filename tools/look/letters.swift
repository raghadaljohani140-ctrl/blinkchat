// the same words in every font of a Mac that has Arabic letters of its own, as one picture
import AppKit
import CoreText
var L: [String] = []
for f in (CTFontManagerCopyAvailablePostScriptNames() as! [String]).sorted() { let font = CTFontCreateWithName(f as CFString, 100, nil); var u: [UniChar] = Array("سلا".utf16), g = [CGGlyph](repeating: 0, count: 3); if CTFontGetGlyphsForCharacters(font, &u, &g, 3) { L.append(f) } }
let cols = 4, cw = 420, ch = 130, rows = (L.count + cols - 1) / cols, W = cols * cw, H = rows * ch
let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: W, height: H)); ctx.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: 1))
func put(_ t: String, _ f: String, _ s: CGFloat, _ x: CGFloat, _ y: CGFloat) { let l = CTLineCreateWithAttributedString(NSAttributedString(string: t, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName(f as CFString, s, nil)])); ctx.textPosition = CGPoint(x: x, y: y); CTLineDraw(l, ctx) }
for (k, f) in L.enumerated() { let x = CGFloat((k % cols) * cw + 14), y = CGFloat(H - (k / cols + 1) * ch); put("السلا أ ب ج", f, 62, x, y + 52); put(f, "Helvetica", 14, x, y + 8) }
let png = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!, b = png.base64EncodedString(); print("::group::picture fonts.png"); var i = b.startIndex; while i < b.endIndex { let e = b.index(i, offsetBy: 4000, limitedBy: b.endIndex) ?? b.endIndex; print(b[i..<e]); i = e }; print("::endgroup::")

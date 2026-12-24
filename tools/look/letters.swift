// how wide the same words are in the letters that every iPhone and Mac has: used to find the size of words in a picture
import CoreText
import Foundation
let words = ["السلا", "ا", "ل", "السلام", "السلام عليكم", "أ ب ج", "أ", "Hello day"]
for f in ["GeezaPro", "GeezaPro-Bold", "AvenirNext-Regular", "AvenirNext-Medium", "AvenirNext-DemiBold", "AvenirNext-Bold", ".SFArabic-Bold", ".SFArabic-Semibold"] {
  let font = CTFontCreateWithName(f as CFString, 100, nil)
  print("FONT", f, CTFontCopyPostScriptName(font), CTFontGetAscent(font), CTFontGetDescent(font), CTFontGetLeading(font), CTFontGetCapHeight(font), CTFontGetXHeight(font), separator: "|")
  for w in words {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: w, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font]))
    let b = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
    let used = (CTLineGetGlyphRuns(line) as! [CTRun]).map { r in String(CTFontCopyPostScriptName((CTRunGetAttributes(r) as! [CFString: Any])[kCTFontAttributeName] as! CTFont)) }
    print("W", f, w, String(format: "%.2f", b.width), String(format: "%.2f", b.height), String(format: "%.2f", b.minY), Set(used).sorted().joined(separator: "+"), separator: "|")
  }
}

// which letters are these? the size of the same words in every font of a Mac that has Arabic letters of its own
import CoreText
import Foundation
let words = ["السلا", "السلام عليكم", "أ ب ج", "ا"]
for f in (CTFontManagerCopyAvailablePostScriptNames() as! [String]).sorted() {
  let font = CTFontCreateWithName(f as CFString, 100, nil); var u: [UniChar] = Array("سلا".utf16), g = [CGGlyph](repeating: 0, count: 3)
  if !CTFontGetGlyphsForCharacters(font, &u, &g, 3) { continue }
  var out = ["FONT", f, String(format: "%.1f+%.1f+%.1f", CTFontGetAscent(font), CTFontGetDescent(font), CTFontGetLeading(font))]
  for w in words {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: w, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font])), b = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds)
    out.append(String(format: "%.1f %.1f %.1f %.3f", b.width, b.height, b.minY, b.width / b.height))
  }
  print(out.joined(separator: "|"))
}

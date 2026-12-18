import AppKit
import PDFKit
let root=URL(fileURLWithPath:FileManager.default.currentDirectoryPath).appendingPathComponent("mac-app/output")
guard let document=PDFDocument(url:root.appendingPathComponent("real-source-regression.pdf")),let page=document.page(at:1) else{fatalError("Missing regression PDF")}
let image=page.thumbnail(of:NSSize(width:1000,height:1400),for:.mediaBox)
let data=NSBitmapImageRep(data:image.tiffRepresentation!)!.representation(using:.png,properties:[:])!
try data.write(to:root.appendingPathComponent("real-source-regression-page2.png"))
print("Rendered source annotations on page 2")

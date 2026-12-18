import Foundation
import PDFKit
import AppKit

struct SourceLine: Codable { let start: Int; let length: Int; let rect: [Double] }
struct SourcePart: Codable { let page: Int; let text: String; let rect: [Double]; let headingRect: [Double]?; let position: String }
struct SourceBlock: Codable { let id: String; let label: String; let kind: String; var parts: [SourcePart]; var pages: [Int] { Array(Set(parts.map(\.page))).sorted() }; var text: String { parts.map(\.text).joined(separator: "\n") } }
func rectArray(_ rect: CGRect) -> [Double] { [Double(rect.minX), Double(rect.minY), Double(rect.width), Double(rect.height)] }
func arrayRect(_ values: [Double]) -> CGRect { guard values.count == 4 else { return .zero }; return CGRect(x: values[0], y: values[1], width: values[2], height: values[3]) }
// These are location anchors, not semantic blocks. The planning pass selects
// complete ranges after reading the entire document, including page images.
func makeSourceBlocks(pages: [LecturePage], pdfURL: URL?) throws -> [SourceBlock] {
 let document = pdfURL.flatMap { PDFDocument(url: $0) }; var anchors = [SourceBlock]()
 for lecturePage in pages {
  let page = document?.page(at: lecturePage.number - 1); let media = page?.bounds(for: .mediaBox) ?? CGRect(x: 0,y:0,width:612,height:792)
  let string=lecturePage.text as NSString; let regex=try NSRegularExpression(pattern:"[^\\r\\n]+")
  let lines=regex.matches(in:lecturePage.text,range:NSRange(location:0,length:string.length))
  for (index,line) in lines.enumerated() {
   let value=string.substring(with:line.range);if value.trimmingCharacters(in:.whitespaces).isEmpty{continue}
   var bounds: CGRect? = nil
   if !lecturePage.ocr,let page,let selection=page.selection(for:line.range){let r=selection.bounds(for:page);if !r.isEmpty{bounds=r}}
   if bounds==nil {let hits=lecturePage.ocrLines.filter{NSIntersectionRange(NSRange(location:$0.start,length:$0.length),line.range).length>0};if !hits.isEmpty{bounds=hits.map{arrayRect($0.rect)}.reduce(CGRect.null){$0.union($1)}}}
   let fallback=CGRect(x:media.minX+18,y:media.maxY-CGFloat(index+1)*media.height/CGFloat(max(1,lines.count)),width:media.width-36,height:media.height/CGFloat(max(1,lines.count)))
   let rect=bounds ?? fallback;let id="p\(lecturePage.number)-r\(line.range.location)"
   anchors.append(SourceBlock(id:id,label:String(value.prefix(110)),kind:"anchor",parts:[SourcePart(page:lecturePage.number,text:value,rect:rectArray(rect),headingRect:bounds.map(rectArray),position:bounds == nil ? "estimated" : lecturePage.ocr ? "ocr":"text")]))
  }
  if lines.isEmpty {anchors.append(SourceBlock(id:"p\(lecturePage.number)-r0",label:"图像页",kind:"anchor",parts:[SourcePart(page:lecturePage.number,text:"[仅图像，以页面图像为准]",rect:rectArray(media),headingRect:nil,position:"page")]))}
 }
 guard !anchors.isEmpty,anchors.count<=2500 else{throw StudyError("原文过长或无法读取，请缩小页码范围。")};return anchors
}
func sourceImage(page: PDFPage, part: SourcePart) throws -> String {
 let raster = try pageRaster(page), media = page.bounds(for: .mediaBox), rect = arrayRect(part.rect).intersection(media)
 let sx = CGFloat(raster.width) / media.width, sy = CGFloat(raster.height) / media.height
 let crop = CGRect(x: (rect.minX - media.minX) * sx, y: (media.maxY - rect.maxY) * sy, width: rect.width * sx, height: rect.height * sy).integral.intersection(CGRect(x: 0, y: 0, width: raster.width, height: raster.height))
 guard let image = raster.cropping(to: crop), let data = NSBitmapImageRep(cgImage: image).representation(using: .jpeg, properties: [.compressionFactor: 0.85]) else { throw StudyError("无法读取原文片段图像。") }; return "data:image/jpeg;base64," + data.base64EncodedString()
}
func sourceBlockJSON(_ blocks: [SourceBlock]) throws -> [[String: Any]] { try JSONSerialization.jsonObject(with: JSONEncoder().encode(blocks)) as! [[String: Any]] }

func expandSourceBounds(_ original:[SourceBlock],anchors:[SourceBlock],document:PDFDocument?) -> [SourceBlock] {var blocks=original
 // Include the visual gap after a block's final text line: equations can live
 // in the image layer and therefore have no string or selectable bounds.
 for i in blocks.indices {blocks[i].parts=blocks[i].parts.map{part in
  let pageAnchors=anchors.flatMap(\.parts).filter{$0.page==part.page};let all=pageAnchors.map{arrayRect($0.rect)}.reduce(CGRect.null){$0.union($1)};let current=arrayRect(part.rect)
  let next=blocks.dropFirst(i+1).flatMap(\.parts).first{$0.page==part.page}
  let bottom=next.map{arrayRect($0.rect).maxY+2} ?? ((document?.page(at:part.page-1)?.bounds(for:.mediaBox).minY ?? 0)+12)
  let rect=CGRect(x:all.minX-4,y:min(current.minY-3,bottom),width:all.width+8,height:max(8,current.maxY+4-min(current.minY-3,bottom)))
  return SourcePart(page:part.page,text:part.text,rect:rectArray(rect),headingRect:part.headingRect,position:part.position)
 }}
 return blocks
}

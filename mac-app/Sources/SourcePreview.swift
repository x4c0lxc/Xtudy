import AppKit
import PDFKit
extension StudyApp {
 func sourcePreview(_ args:[String:Any]) throws -> [String:Any] {
  guard let id=args["courseID"] as? String,let index=args["itemIndex"] as? Int else{throw StudyError("知识点不存在。")}
  let course=try savedCourse(id),items=(course["sections"] as? [[String:Any]] ?? []).flatMap{$0["items"] as? [[String:Any]] ?? []}
  guard items.indices.contains(index) else{throw StudyError("知识点不存在。")}
  let item=items[index],data=try JSONSerialization.data(withJSONObject:course["sourceBlocks"] ?? []),blocks=(try? JSONDecoder().decode([SourceBlock].self,from:data)) ?? []
  let parts=blocks.first{$0.id == (item["blockID"] as? String)}?.parts ?? []
  let pages=Array(Set(parts.isEmpty ? (item["pages"] as? [Int] ?? []) : parts.map(\.page))).filter{$0>0}.sorted()
  guard let number=(args["page"] as? Int) ?? pages.first,pages.contains(number),let docID=course["documentID"] as? String,let document=PDFDocument(url:directory.appendingPathComponent("PDFs/\(docID).pdf")),let page=document.page(at:number-1) else{throw StudyError("该知识点没有对应页码，请重新按原文分析。")}
  let matching=parts.filter{$0.page==number};let hasRegion = !matching.isEmpty && page.rotation==0
  if hasRegion,args["fullPage"] as? Bool != true {
   let rect=matching.reduce(CGRect.null){$0.union(arrayRect($1.rect))}.intersection(page.bounds(for:.mediaBox))
   guard !rect.isNull,!rect.isEmpty else{throw StudyError("原文范围无效，请查看整页。")}
   let part=SourcePart(page:number,text:"",rect:rectArray(rect),headingRect:nil,position:"")
   return ["image":try sourceImage(page:page,part:part),"page":number,"pages":pages,"hasRegion":true,"fullPage":false]
  }
  guard let tiff=page.thumbnail(of:NSSize(width:1800,height:1800),for:.mediaBox).tiffRepresentation,let bitmap=NSBitmapImageRep(data:tiff),let jpeg=bitmap.representation(using:.jpeg,properties:[.compressionFactor:0.85]) else{throw StudyError("无法渲染原文 PDF。")}
  return ["image":"data:image/jpeg;base64,"+jpeg.base64EncodedString(),"page":number,"pages":pages,"hasRegion":hasRegion,"fullPage":true]
 }
}

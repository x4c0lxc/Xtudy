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

extension StudyApp {
 func documentPage(_ args:[String:Any]) throws -> [String:Any] {
  guard let id=args["courseID"] as? String,let number=args["page"] as? Int else{throw StudyError("原文页码无效。")}
  let course=try savedCourse(id)
  guard let docID=course["documentID"] as? String,let document=PDFDocument(url:directory.appendingPathComponent("PDFs/\(docID).pdf")),number>=1,number<=document.pageCount,let page=document.page(at:number-1),let cg=page.pageRef else{throw StudyError("原文 PDF 或页码无法读取。")}
  let media=cg.getBoxRect(.mediaBox),rotated=abs(cg.rotationAngle)%180==90
  let width=rotated ? media.height:media.width,height=rotated ? media.width:media.height
  guard width>0,height>0 else{throw StudyError("原文页面尺寸无效。")}
  let highQuality=args["highQuality"] as? Bool == true
  let scale=min(highQuality ? 3.2 : 2.2,(highQuality ? 2600 : 1800)/max(width,height)),w=max(1,Int(width*scale)),h=max(1,Int(height*scale)),canvas=CGRect(x:0,y:0,width:w,height:h)
  guard let context=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue) else{throw StudyError("无法渲染原文。")}
  context.setFillColor(CGColor(gray:1,alpha:1));context.fill(canvas)
  let baseTransform=cg.getDrawingTransform(.mediaBox,rect:CGRect(x:0,y:0,width:width,height:height),rotate:0,preserveAspectRatio:true)
  let transform=baseTransform.concatenating(CGAffineTransform(scaleX:CGFloat(w)/width,y:CGFloat(h)/height))
  context.concatenate(transform);context.drawPDFPage(cg)
  guard let raster=context.makeImage() else{throw StudyError("无法生成原文画面。")}
  var visible=canvas
  if args["fullPage"] as? Bool != true,let bytes=context.data?.assumingMemoryBound(to:UInt8.self){
   var left=w,right=0,top=h,bottom=0
   for y in 0..<h {for x in 0..<w {let i=(y*w+x)*4;if bytes[i]<245 || bytes[i+1]<245 || bytes[i+2]<245 {left=min(left,x);right=max(right,x);top=min(top,y);bottom=max(bottom,y)}}}
   if right>=left,bottom>=top {let padding=max(12,Int(Double(w)*0.02));visible=CGRect(x:max(0,left-padding),y:max(0,top-padding),width:min(w,right+padding+1)-max(0,left-padding),height:min(h,bottom+padding+1)-max(0,top-padding))}
  }
  guard let cropped=raster.cropping(to:visible) else{throw StudyError("无法生成原文画面。")}
  let bitmap=NSBitmapImageRep(cgImage:cropped)
  let png=highQuality ? bitmap.representation(using:.png,properties:[:]) : nil
  let usePNG=png.map{$0.count<=6_000_000} ?? false
  guard let image=usePNG ? png : bitmap.representation(using:.jpeg,properties:[.compressionFactor:highQuality ? 0.98 : 0.88]) else{
   throw StudyError("无法生成原文画面。")
  }
  let mime=usePNG ? "png" : "jpeg"
  let data=try JSONSerialization.data(withJSONObject:course["sourceBlocks"] ?? []),blocks=(try? JSONDecoder().decode([SourceBlock].self,from:data)) ?? []
  let items=(course["sections"] as? [[String:Any]] ?? []).flatMap{$0["items"] as? [[String:Any]] ?? []},live=Set(items.compactMap{$0["blockID"] as? String})
  var regions=[[String:Any]]()
  for block in blocks where live.contains(block.id){for part in block.parts where part.page==number{let transformed=arrayRect(part.rect).applying(transform);let pixel=CGRect(x:transformed.minX,y:CGFloat(h)-transformed.maxY,width:transformed.width,height:transformed.height);let rect=pixel.intersection(visible);if !rect.isNull && !rect.isEmpty {regions.append(["blockID":block.id,"label":block.label,"rect":[(rect.minX-visible.minX)/visible.width,(rect.minY-visible.minY)/visible.height,rect.width/visible.width,rect.height/visible.height]])}}}
  return ["image":"data:image/\(mime);base64,"+image.base64EncodedString(),"page":number,"pageCount":document.pageCount,"regions":regions]
 }
}

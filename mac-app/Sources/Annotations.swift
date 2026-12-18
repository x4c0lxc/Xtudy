import AppKit
import PDFKit
import WebKit
final class AnnotatedPDFView: PDFView {
 var onBlock: ((String)->Void)?
 override func mouseDown(with event:NSEvent) {
  let point=convert(event.locationInWindow,from:nil)
  if let page=page(for:point,nearest:false){let local=convert(point,to:page);if let annotation=page.annotations.reversed().first(where:{$0.bounds.contains(local) && ($0.userName ?? "").hasPrefix("LectureStudy:")}){onBlock?(String((annotation.userName ?? "").dropFirst(13)))}}
  super.mouseDown(with:event)
 }
}
func annotatedDocument(original:URL,course:[String:Any]) throws -> PDFDocument {
 guard let document=PDFDocument(url:original),let data=try? JSONSerialization.data(withJSONObject:course["sourceBlocks"] ?? []),let blocks=try? JSONDecoder().decode([SourceBlock].self,from:data) else{throw StudyError("请先按原文重新分析，再生成批注。")}
 let sections=course["sections"] as? [[String:Any]] ?? [];let items=sections.flatMap{$0["items"] as? [[String:Any]] ?? []}
 for block in blocks {guard let item=items.first(where:{$0["blockID"] as? String==block.id}) else{continue};let note=[item["title"],item["summary"],item["explanation"],item["difficulty"]].compactMap{$0 as? String}.joined(separator:"\n\n")
  for (index,part) in block.parts.enumerated(){guard let page=document.page(at:part.page-1) else{continue};let rect=arrayRect(part.rect).insetBy(dx:-4,dy:-3).intersection(page.bounds(for:.mediaBox));let box=PDFAnnotation(bounds:rect,forType:.square,withProperties:nil);box.color=NSColor.systemBlue.withAlphaComponent(0.45);let border=PDFBorder();border.lineWidth=1;box.border=border;box.userName="LectureStudy:"+block.id;box.contents=note;page.addAnnotation(box)
   if let quote=item["quote"] as? String,!quote.isEmpty,part.text.contains(quote),let pageText=page.string {let range=(pageText as NSString).range(of:quote);if range.location != NSNotFound,let selection=page.selection(for:range){for line in selection.selectionsByLine(){let mark=PDFAnnotation(bounds:line.bounds(for:page),forType:.highlight,withProperties:nil);mark.color=NSColor.systemYellow.withAlphaComponent(0.3);mark.contents=note;mark.userName="LectureStudy:"+block.id;page.addAnnotation(mark)}}}
   if index==0, let heading=part.headingRect {let highlight=PDFAnnotation(bounds:arrayRect(heading),forType:.highlight,withProperties:nil);highlight.color=NSColor.systemYellow.withAlphaComponent(0.3);highlight.userName="LectureStudy:"+block.id;highlight.contents=note;page.addAnnotation(highlight)}
   if index==0 {let sticky=PDFAnnotation(bounds:CGRect(x:max(0,rect.minX-24),y:rect.maxY-22,width:22,height:22),forType:.text,withProperties:nil);sticky.color=NSColor.systemBlue;sticky.userName="LectureStudy:"+block.id;sticky.contents=note;page.addAnnotation(sticky)}
  }
 };return document
}
extension StudyApp {
 func savedCourse(_ id:String) throws -> [String:Any] {guard let data=try? Data(contentsOf:directory.appendingPathComponent("study-state.json")),let state=try? jsonObject(data),let courses=state["courses"] as? [[String:Any]],let course=courses.first(where:{$0["id"] as? String==id}),let docID=course["documentID"] as? String,imports[docID] != nil else{throw StudyError("找不到对应课程原文。")};return course}
 func showAnnotated(courseID:String,blockID:String?) throws {
  let course=try savedCourse(courseID);let docID=course["documentID"] as! String;let document=try annotatedDocument(original:directory.appendingPathComponent("PDFs/\(docID).pdf"),course:course)
  if annotationWindow==nil {
   let split=NSSplitView(frame:NSRect(x:0,y:0,width:1200,height:860));split.isVertical=true;split.dividerStyle = .thin
   let pdf=AnnotatedPDFView(frame:NSRect(x:0,y:0,width:740,height:860));pdf.autoScales=true;pdf.displayMode = .singlePageContinuous
   let notes=WKWebView(frame:NSRect(x:0,y:0,width:460,height:860));notes.navigationDelegate=self
   split.addArrangedSubview(pdf);split.addArrangedSubview(notes);split.setPosition(740,ofDividerAt:0)
   let w=NSWindow(contentRect:split.frame,styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false);w.contentView=split;w.isReleasedWhenClosed=false;w.title="原文批注";w.center();annotationWindow=w;annotationPDF=pdf;annotationWeb=notes
   notes.loadFileURL(resources.appendingPathComponent("annotations.html"),allowingReadAccessTo:resources)
  }
  annotationCourse=course;annotationPDF?.document=document;annotationPDF?.onBlock={[weak self] id in self?.displayAnnotation(id)}
  let sections=course["sections"] as? [[String:Any]] ?? [];let first=sections.flatMap{$0["items"] as? [[String:Any]] ?? []}.first?["blockID"] as? String
  if let id=blockID ?? first {displayAnnotation(id);let data=try JSONSerialization.data(withJSONObject:course["sourceBlocks"] ?? []);let blocks=try JSONDecoder().decode([SourceBlock].self,from:data);if let part=blocks.first(where:{$0.id==id})?.parts.first,let page=document.page(at:part.page-1){annotationPDF?.go(to:page);annotationPDF?.go(to:arrayRect(part.rect),on:page)}}
  annotationWindow?.makeKeyAndOrderFront(nil)
 }
 func displayAnnotation(_ id:String){guard let course=annotationCourse,let sections=course["sections"] as? [[String:Any]],let item=sections.flatMap({$0["items"] as? [[String:Any]] ?? []}).first(where:{$0["blockID"] as? String==id}),let data=try? JSONSerialization.data(withJSONObject:item),let json=String(data:data,encoding:.utf8) else{return};annotationJSON=json;annotationWeb?.evaluateJavaScript("window.showNote && window.showNote(\(json));",completionHandler:nil)}
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){if webView===annotationWeb,let json=annotationJSON{webView.evaluateJavaScript("window.showNote(\(json));",completionHandler:nil)}}
 func exportAnnotated(courseID:String) throws {
  let course=try savedCourse(courseID);let document=try annotatedDocument(original:directory.appendingPathComponent("PDFs/\(course["documentID"] as! String).pdf"),course:course)
  let panel=NSSavePanel();panel.allowedContentTypes=[.pdf];panel.nameFieldStringValue=(course["title"] as? String ?? "讲义")+"-中文批注.pdf";panel.beginSheetModal(for:window){[weak self] response in if response == .OK,let url=panel.url{if !document.write(to:url){self?.event("error",["message":"无法保存批注 PDF。"])}else{self?.event("error",["message":"已导出原文批注 PDF。外部阅读器中的备注保留 LaTeX 源码；Xtudy批注面板可显示公式。"] )}}}
 }
}

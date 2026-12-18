import AppKit
import PDFKit
import WebKit

@MainActor final class ExamPDFRenderer: NSObject, WKNavigationDelegate {
 private let web:WKWebView
 private var loaded:CheckedContinuation<Void,Error>?
 override init() {
  let configuration=WKWebViewConfiguration()
  configuration.websiteDataStore = .nonPersistent()
  web=WKWebView(frame:NSRect(x:0,y:0,width:499,height:753),configuration:configuration)
  super.init()
  web.navigationDelegate=self
 }

 func render(_ markup:String,to url:URL) async throws {
  try await withCheckedThrowingContinuation { continuation in
   loaded=continuation
   web.loadHTMLString(markup,baseURL:nil)
  }
  let layout=try await web.callAsyncJavaScript("""
  await document.fonts.ready;
  const width=document.documentElement.clientWidth;
  const height=Math.ceil(document.body.getBoundingClientRect().bottom);
  const pageHeight=753;
  const blocks=[...document.querySelectorAll('section,article')]
    .map(node=>node.getBoundingClientRect().top).filter(top=>top>0);
  const textLines=[];
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  let node;
  while(node=walker.nextNode()){
   const range=document.createRange();range.selectNodeContents(node);
   for(const rect of range.getClientRects())if(rect.height)textLines.push(rect.bottom+2);
  }
  const breaks=[0];
  let start=0;
  while(start+pageHeight<height){
   const limit=start+pageHeight;
   const grouped=blocks.filter(top=>top>start+pageHeight*.46&&top<=limit);
   const lines=textLines.filter(bottom=>bottom>start+30&&bottom<=limit);
   start=grouped.length?Math.max(...grouped):lines.length?Math.max(...lines):limit;
   breaks.push(start);
  }
  breaks.push(height);
  return {width,height,breaks};
  """,arguments:[:],contentWorld:.page)
  guard let layout=layout as? [String:Any],let width=layout["width"] as? Double,
   let height=layout["height"] as? Double,let breaks=layout["breaks"] as? [Double],
   width>0,height>0,height<=40_000,breaks.count>=2,breaks.count<=80 else{
   throw StudyError("试卷排版尺寸无效或内容过长。")
  }
  var paper=CGRect(x:0,y:0,width:595.28,height:841.89)
  guard let output=CGContext(url as CFURL,mediaBox:&paper,nil) else{
   throw StudyError("无法生成可读取的 PDF。")
  }
  for (start,end) in zip(breaks,breaks.dropFirst()){
   let configuration=WKPDFConfiguration()
   configuration.rect=CGRect(x:0,y:start,width:width,height:end-start)
   let data=try await web.pdf(configuration:configuration)
   guard let provider=CGDataProvider(data:data as CFData),let source=CGPDFDocument(provider),
    let page=source.page(at:1) else{throw StudyError("无法渲染试卷 PDF。")}
   let media=page.getBoxRect(.mediaBox)
   guard media.width>0,media.height>0 else{throw StudyError("试卷页面尺寸无效。")}
   let scale=min((paper.width-96)/media.width,(paper.height-88)/753)
   output.beginPDFPage(nil)
   output.setFillColor(CGColor(gray:1,alpha:1));output.fill(paper)
   output.saveGState()
   output.translateBy(x:48,y:paper.height-44)
   output.scaleBy(x:scale,y:scale)
   output.translateBy(x:-media.minX,y:-media.maxY)
   output.drawPDFPage(page)
   output.restoreGState()
   output.endPDFPage()
  }
  output.closePDF()
  guard let pdf=PDFDocument(url:url),pdf.pageCount==breaks.count-1 else{throw StudyError("导出的 PDF 页数不正确。")}

 }

 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) {
  loaded?.resume();loaded=nil
 }
 func webView(_ webView:WKWebView,didFail navigation:WKNavigation!,withError error:Error){
  loaded?.resume(throwing:error);loaded=nil
 }
 func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
  loaded?.resume(throwing:error);loaded=nil
 }
}

func examEscape(_ value:String)->String {
 value.replacingOccurrences(of:"&",with:"&amp;").replacingOccurrences(of:"<",with:"&lt;")
  .replacingOccurrences(of:">",with:"&gt;").replacingOccurrences(of:"\"",with:"&quot;")
}

func examDocument(title:String,range:String,total:Int,label:String,content:String,fonts:String)->String {
 """
 <!doctype html><html lang="zh"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:;"><style>
 \(fonts)
 *{box-sizing:border-box} body{margin:0;font:11pt/1.58 -apple-system,"PingFang SC",sans-serif;color:#172130;background:white;overflow-wrap:anywhere}
 header{border-bottom:2px solid #203b59;padding-bottom:12pt;margin-bottom:16pt}
 header h1{margin:0;font-size:23pt;line-height:1.2}header p{margin:6pt 0 0;color:#47566a;font-size:10pt}
 section h2{font-size:13pt;border-bottom:1px solid #bcc7d5;color:#203b59;padding:7pt 0 5pt;margin:12pt 0 8pt;break-after:avoid}
 article{break-inside:avoid;padding:7pt 0;border-bottom:1px solid #e2e8ef}
 p{margin:5pt 0}pre{white-space:pre-wrap}table{max-width:100%;border-collapse:collapse}th,td{padding:3pt 5pt;border:1px solid #d4dae3}
 .question-heading{display:flex;justify-content:space-between;gap:12pt;color:#203b59}
 .question-heading span{font-size:9pt;color:#526176}
 .choices{margin:5pt 0;padding-left:21pt}.choices p{margin:2pt 0}.answer{background:#f1f4f8;padding:6pt 8pt;margin-top:7pt;color:#203b59}
 .writing-lines{position:relative;height:48pt;border-bottom:1px solid #d6dde8}.writing-lines::before{content:"";position:absolute;inset:23pt 0 auto;border-top:1px solid #d6dde8}
 .answer-line{min-height:23pt}
 .katex-display{overflow-wrap:anywhere;margin:7pt 0}
 </style></head><body><header><h1>\(examEscape(title)) · \(label)</h1><p>小节 \(examEscape(range))　|　总分 \(total) 分</p></header>\(content)</body></html>
 """
}

func examMathFonts(resources:URL) -> String {
 let vendor=resources.appendingPathComponent("vendor")
 guard let css=try? String(contentsOf:vendor.appendingPathComponent("katex.min.css"),encoding:.utf8),
  let regex=try? NSRegularExpression(pattern:#"url\((fonts/[A-Za-z0-9_.-]+\.woff2)\)"#) else{return ""}
 var embedded=css
 for match in regex.matches(in:css,range:NSRange(css.startIndex...,in:css)).reversed(){
  guard let range=Range(match.range,in:embedded),let path=Range(match.range(at:1),in:css),
   let font=try? Data(contentsOf:vendor.appendingPathComponent(String(css[path]))) else{continue}
  embedded.replaceSubrange(range,with:"url(data:font/woff2;base64,\(font.base64EncodedString()))")
 }
 return embedded
}

extension StudyApp {
 func exportLectureExam(_ args:[String:Any]) async throws -> [String:Any] {
  let title=try reviewString(args["title"],limit:300),range=try reviewString(args["range"],limit:300)
  let exam=try reviewString(args["exam"],limit:400_000),answers=try reviewString(args["answers"],limit:400_000)
  guard let total=args["totalPoints"] as? Int,(1...600).contains(total) else{throw StudyError("试卷总分无效。")}
  let panel=NSOpenPanel()
  panel.title="选择试卷和答案 PDF 的保存文件夹"
  panel.canChooseFiles=false;panel.canChooseDirectories=true;panel.canCreateDirectories=true
  let response=await withCheckedContinuation { resume in
   panel.beginSheetModal(for:window){resume.resume(returning:$0)}
  }
  guard response == .OK,let folder=panel.url else{return ["canceled":true]}
  let fm=FileManager.default
  let stage=fm.temporaryDirectory.appendingPathComponent("xtudy-exam-\(UUID().uuidString)",isDirectory:true)
  try fm.createDirectory(at:stage,withIntermediateDirectories:false)
  defer{try? fm.removeItem(at:stage)}
  let safeTitle=title.components(separatedBy:CharacterSet(charactersIn:"/:\\")).joined(separator:"-")
  let prefix=String(safeTitle.prefix(75))
  let fonts=examMathFonts(resources:resources)
  let renderer=ExamPDFRenderer()
  let documents=[("试卷",exam),("答案",answers)]
  for(label,body) in documents {
   try await renderer.render(examDocument(title:title,range:range,total:total,label:label,content:body,fonts:fonts),
    to:stage.appendingPathComponent(label+".pdf"))
  }
  var suffix=1
  var destinations=[URL]()
  repeat {
   let variant=suffix==1 ? "" : " (\(suffix))"
   destinations=documents.map{folder.appendingPathComponent(prefix+"-"+$0.0+variant+".pdf")}
   suffix+=1
  }while destinations.contains{fm.fileExists(atPath:$0.path)}
  var moved=[URL]()
  do{
   for((label,_),destination) in zip(documents,destinations) {
    try fm.moveItem(at:stage.appendingPathComponent(label+".pdf"),to:destination)
    moved.append(destination)
   }
  }catch{
   for url in moved{try? fm.removeItem(at:url)}
   throw error
  }
  return ["saved":true]
 }

 func chooseLectureExamStyle() async throws -> [String:Any] {
  let panel=NSOpenPanel()
  panel.title="选择往年真题 PDF";panel.allowedContentTypes=[.pdf];panel.allowsMultipleSelection=false
  let response=await withCheckedContinuation { resume in
   panel.beginSheetModal(for:window){resume.resume(returning:$0)}
  }
  guard response == .OK,let url=panel.url else{return ["canceled":true]}
  let text=try await Task.detached(priority:.userInitiated) {
   try originalLecturePages(at:url).map(\.text).joined(separator:"\n\n").trimmingCharacters(in:.whitespacesAndNewlines)
  }.value
  guard !text.isEmpty else{throw StudyError("未能从真题 PDF 读取内容。")}
  guard text.utf8.count<=24_000 else{throw StudyError("真题文本过长，请先把代表风格的页面保存为一份较短的 PDF。")}
  return ["name":url.lastPathComponent,"text":text]
 }
}

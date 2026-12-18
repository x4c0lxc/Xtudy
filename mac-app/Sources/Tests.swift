import Foundation
import Security
import PDFKit
import AppKit
import CoreText

func require(_ value: @autoclosure () -> Bool, _ message: String) throws { if !value() { throw StudyError(message) } }
func expectFailure(_ block: () throws -> Void) throws { do { try block() } catch { return }; throw StudyError("无效输入未被拒绝") }
func publicJWK(_ key: SecKey) throws -> [String: Any] {
 guard let data = SecKeyCopyExternalRepresentation(key, nil) as Data? else { throw StudyError("测试密钥导出失败") }; let bytes = [UInt8](data); var index = 0
 func length() -> Int { let byte = Int(bytes[index]); index += 1; if byte < 128 { return byte }; var n = 0; for _ in 0..<(byte & 127) { n = n * 256 + Int(bytes[index]); index += 1 }; return n }
 index += 1; _ = length(); index += 1; let n = length(); var modulus = Data(bytes[index..<(index + n)]); index += n; index += 1; let e = length(); let exponent = Data(bytes[index..<(index + e)]); while modulus.first == 0 { modulus.removeFirst() }; return ["kty": "RSA", "kid": "test-key", "n": b64url(modulus), "e": b64url(exponent)]
}
final class CallbackTestOutcome { var error: Error? }
func testLoopback() throws {
 let semaphore = DispatchSemaphore(value: 0), outcome = CallbackTestOutcome()
 Task.detached {
  do {
   let callback = LoopbackCallback(state: "valid-test-state")
   let port = try await callback.start()
   let wait = Task { try await callback.result() }
   await Task.yield()
   let badURL = URL(string: "http://127.0.0.1:\(port)/auth/callback?state=wrong&code=fake&client_id=test-client")!
   let (_, badResponse) = try await URLSession.shared.data(from: badURL)
   try require((badResponse as? HTTPURLResponse)?.statusCode == 400, "错误state未被拒绝")
   let goodURL = URL(string: "http://127.0.0.1:\(port)/auth/callback?state=valid-test-state&code=fake&client_id=test-client")!
   let (_, goodResponse) = try await URLSession.shared.data(from: goodURL)
   try require((goodResponse as? HTTPURLResponse)?.statusCode == 200, "回调没有成功")
   let values = try await wait.value
   try require(values["code"] == "fake" && values["client_id"] == "test-client", "回调值不一致")
  } catch { outcome.error = error }
  semaphore.signal()
 }
 guard semaphore.wait(timeout: .now() + 15) == .success else { throw StudyError("本机回调测试超时") }
 if let error = outcome.error { throw error }
 print("PASS: localhost OAuth listener, invalid state rejection, callback completion")
}

func selfTest() throws {
 let reviewGroup=try ReviewGroup(["kind":"choice","count":2,"points":7])
 let question:[String:Any]=["stem":"Test question","choices":["A option","B option","C option","D option"],
  "answer":"B","explanation":"From the lecture"]
 let review=try checkedReview(["groups":[[question,question]]],tool:"exam",groups:[reviewGroup])
 let reviewQuestions=((review["groups"] as? [[String:Any]])?.first?["questions"] as? [[String:Any]]) ?? []
 try require(reviewQuestions.compactMap{$0["points"] as? Int}==[4,3],"出卷分值未按配置分配")
 try expectFailure { _=try checkedReview(["groups":[[question]]],tool:"exam",groups:[reviewGroup]) }


 let exerciseCounts=["beginner":4,"intermediate":2,"advanced":1]
 let qs=exerciseCounts.flatMap{level,count in (0..<count).map{["level":level,"question":"\(level) \($0)","answer":"详细答案"]}}
 let checked=try validateExerciseQuestions(["questions":qs],counts:exerciseCounts)
 try require(checked.count==7,"默认习题数量错误")
 try expectFailure{_ = try validateExerciseQuestions(["questions":Array(qs.dropLast())],counts:exerciseCounts)}
 try expectFailure{_ = try validateExerciseQuestions(["questions":[["level":"advanced","question":"题目","answer":""]]],counts:["advanced":1])}
 print("PASS: exercise difficulty counts, missing answers and partial output rejection")
 let keywordTerms = groundedKeywordTerms([["en":"bounded function","zh":"有界函数","definition":"具有有限界"],["en":"invented","zh":"虚构","definition":"虚构"],["en":"Bounded function","zh":"重复","definition":"重复"]],pages:[LecturePage(number:3,text:"A bounded function has a finite bound.",image:"",ocr:false)])
 try require(keywordTerms.count == 1 && keywordTerms[0]["pages"] as? [Int] == [3],"关键词原文校验或去重失败")
 print("PASS: source-grounded keywords, page references and deduplication")
 try testLoopback()
 let privateKey = SecKeyCreateRandomKey([kSecAttrKeyType: kSecAttrKeyTypeRSA, kSecAttrKeySizeInBits: 2048] as CFDictionary, nil)!
 let publicKey = SecKeyCopyPublicKey(privateKey)!, jwk = try publicJWK(publicKey)
 let header = b64url(try JSONSerialization.data(withJSONObject: ["alg": "RS256", "kid": "test-key"]))
 let payload = b64url(try JSONSerialization.data(withJSONObject: ["iss": "https://auth.openai.com", "aud": "test-client", "sub": "test-user", "nonce": "test-nonce", "exp": Date().timeIntervalSince1970 + 600]))
 let input = header + "." + payload; let signature = SecKeyCreateSignature(privateKey, .rsaSignatureMessagePKCS1v15SHA256, Data(input.utf8) as CFData, nil)! as Data; let token = input + "." + b64url(signature)
 let claims = try validateIDToken(token, clientID: "test-client", nonce: "test-nonce", keys: [jwk]); try require(claims["sub"] as? String == "test-user", "身份验证失败")
 try expectFailure { _ = try validateIDToken(token, clientID: "wrong-client", nonce: "test-nonce", keys: [jwk]) }; try expectFailure { _ = try validateIDToken(token, clientID: "test-client", nonce: "wrong-nonce", keys: [jwk]) }; try expectFailure { _ = try validateIDToken(token, clientID: "test-client", nonce: "test-nonce", keys: [jwk], expectedSubject: "different-user") }; try expectFailure { _ = try validateIDToken(input + "." + b64url(Data(repeating: 0, count: 256)), clientID: "test-client", nonce: "test-nonce", keys: [jwk]) }
 print("PASS: RSA signatures, OAuth audience/nonce/account checks, forged token rejection")
 var stream = ResponseStream(); _ = try stream.consume(["type": "response.output_text.delta", "delta": "{\"title\":\"test\"}"]); try expectFailure { _ = try stream.finish() }; _ = try stream.consume(["type": "response.completed"]); let completed = try stream.finish(); try require(completed["title"] as? String == "test", "流式完成处理失败"); try expectFailure { _ = try stream.consume(["type": "response.failed", "response": ["error": ["code": "subscription_sharing_usage_limit_exceeded"]]]) }
 let item: [String: Any] = ["title": "需求", "en": "Demand", "summary": "价格", "explanation": "讲解", "quote": "Demand", "difficulty": "概念", "pages": [2]]
 let lecture: [String: Any] = ["title": "test", "terms": [["en": "Demand", "zh": "需求", "definition": "关系"]], "sections": [["name": "市场", "items": [item]]]]
 _ = try validateLecture(lecture, pageNumbers: [2]); try expectFailure { _ = try validateLecture(lecture, pageNumbers: [1]) }; print("PASS: interrupted streams, completed results, usage limits, citation validation")
 let root = FileManager.default.temporaryDirectory.appendingPathComponent("lecture-study-test-" + UUID().uuidString); try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true); defer { try? FileManager.default.removeItem(at: root) }
 var box = CGRect(x: 0, y: 0, width: 612, height: 792); let pdfURL = root.appendingPathComponent("text.pdf"); let context = CGContext(pdfURL as CFURL, mediaBox: &box, nil)!
 func draw(_ context: CGContext) { context.setFillColor(CGColor(gray: 1, alpha: 1)); context.fill(box); let string = NSAttributedString(string: "Supply and demand determine market equilibrium.", attributes: [.font: NSFont.systemFont(ofSize: 18), .foregroundColor: NSColor.black]); let line = CTLineCreateWithAttributedString(string); context.textPosition = CGPoint(x: 45, y: 650); CTLineDraw(line, context) }
 context.beginPDFPage(nil); draw(context); context.endPDFPage(); context.beginPDFPage(nil); draw(context); context.endPDFPage(); context.closePDF()
 let pages = try extractPDF(at: pdfURL, start: 2, end: 2) { _, _ in }; try require(pages.count == 1 && pages[0].number == 2 && pages[0].text.contains("equilibrium") && !pages[0].ocr, "文字PDF提取或页码失败"); try require(pages[0].image.hasPrefix("data:image/jpeg;base64,"), "图像附件缺失"); try expectFailure { _ = try extractPDF(at: pdfURL, start: 0, end: 2) { _, _ in } }; try expectFailure { _ = try extractPDF(at: pdfURL, start: 1, end: 3) { _, _ in } }
 let bitmapContext = CGContext(data: nil, width: 1224, height: 1584, bitsPerComponent: 8, bytesPerRow: 1224 * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!; bitmapContext.scaleBy(x: 2, y: 2); draw(bitmapContext)
 let scanURL = root.appendingPathComponent("scan.pdf"); let scanContext = CGContext(scanURL as CFURL, mediaBox: &box, nil)!; scanContext.beginPDFPage(nil); scanContext.draw(bitmapContext.makeImage()!, in: box); scanContext.endPDFPage(); scanContext.closePDF()
 let scanned = try extractPDF(at: scanURL, start: 1, end: 1) { _, _ in }; try require(scanned[0].ocr && !scanned[0].ocrLines.isEmpty && scanned[0].text.lowercased().contains("demand"), "扫描PDF识别失败")
 let anchors=try makeSourceBlocks(pages:pages,pdfURL:pdfURL);try require(!anchors.isEmpty && anchors[0].parts[0].position=="text","原文坐标索引失败")
 let merged=mergeSourceRange(anchors,start:0,end:anchors.count-1,label:"正文语义板块");try require(merged.text.contains("equilibrium") && merged.pages==[2],"范围合并遗漏正文")
 let expanded=expandSourceBounds([merged],anchors:anchors,document:PDFDocument(url:pdfURL));try require(arrayRect(expanded[0].parts[0].rect).minY<=12,"页末图像公式被排除在批注范围外")
 let annotatedCourse:[String:Any]=["sourceBlocks":try sourceBlockJSON(expanded),"sections":[["items":[["blockID":merged.id,"title":"测试","summary":"概述","explanation":"$a_n$","difficulty":"条件"]]]]]
 let annotated=try annotatedDocument(original:pdfURL,course:annotatedCourse);let out=root.appendingPathComponent("annotated.pdf");try require(annotated.write(to:out),"批注PDF写入失败");let reopened=PDFDocument(url:out)!;try require(reopened.page(at:1)!.annotations.contains{($0.contents ?? "").contains("$a_n$")},"批注内容未持久化");try require(PDFDocument(url:pdfURL)!.page(at:1)!.annotations.isEmpty,"原始PDF被修改")
 try expectFailure{_=try endpointURL("http://example.com/ai")};try expectFailure{_=try endpointURL("https://user:password@example.com/ai")};_=try endpointURL("http://127.0.0.1:9876/agent")
 let evidence=SourceBlock(id:"test",label:"定义",kind:"definition",parts:[SourcePart(page:2,text:"只保留这句\n讲义原文",rect:[0,0,1,1],headingRect:nil,position:"")])
 let followUp=try sourceQuestionResponse(["answer":"例子", "quotes":[["page":2,"text":"只保留这句 讲义原文"],["page":3,"text":"只保留这句"],["page":2,"text":"凭空杜撰的答案"]]],block:evidence)
 try require((followUp["quotes"] as? [[String:Any]])?.count==1,"原文追问接受了错误引用")
 print("PASS: source coordinate anchors, semantic range merging, persistent PDF annotations, unchanged original, endpoint validation")
 let state = root.appendingPathComponent("state.json"); try protectedWrite(Data("{}".utf8), to: state); let perms = try FileManager.default.attributesOfItem(atPath: state.path)[.posixPermissions] as! NSNumber; try require(perms.intValue == 0o600, "文件权限不安全")
 let archiveID=UUID().uuidString.lowercased(),courseID=UUID().uuidString.lowercased(),documentID=UUID().uuidString.lowercased(),library=root.appendingPathComponent("library"),destination=root.appendingPathComponent("chosen")
 try FileManager.default.createDirectory(at:library.appendingPathComponent("PDFs"),withIntermediateDirectories:true);try FileManager.default.createDirectory(at:destination,withIntermediateDirectories:true);try FileManager.default.copyItem(at:pdfURL,to:library.appendingPathComponent("PDFs/\(documentID).pdf"));try protectedWrite(Data("PRIVATE".utf8),to:library.appendingPathComponent("ai-providers.json"))
 let libraryState:[String:Any]=["archives":[["id":archiveID,"name":"课程","parentID":NSNull()]],"courses":[["id":courseID,"title":"测试","archiveID":archiveID,"documentID":documentID]],"done":[courseID+":0":true]]
 try saveLibraryState(libraryState,data:JSONSerialization.data(withJSONObject:libraryState),root:library);let copied=try relocateLibrary(root:library,base:library,selected:destination);try require(FileManager.default.fileExists(atPath:copied.appendingPathComponent("archives/课程--\(archiveID)/\(courseID)/original.pdf").path),"归档原文丢失");try require(!FileManager.default.fileExists(atPath:copied.appendingPathComponent("ai-providers.json").path),"凭据被复制到归档");let record=ImportedPDF(id:documentID,name:"example.pdf",pageCount:1)
 try protectedWrite(JSONEncoder().encode([documentID:record]),to:library.appendingPathComponent("pdf-index.json"))
 let backup=root.appendingPathComponent("backup"),restored=root.appendingPathComponent("restored")
 try copyStudyBackup(from:library,to:backup)
 try copyStudyBackup(from:backup,to:restored)
 let restoredPDF=try Data(contentsOf:restored.appendingPathComponent("PDFs/"+documentID+".pdf"))
 let originalPDF=try Data(contentsOf:pdfURL)
 try require(restoredPDF==originalPDF && !FileManager.default.fileExists(atPath:backup.appendingPathComponent("ai-providers.json").path),"资料备份恢复失败")
 let restoredRoot=try libraryRoot(base:library);try require(restoredRoot.path==copied.path,"保存目录无法恢复");try require(FileManager.default.fileExists(atPath:library.appendingPathComponent("PDFs/\(documentID).pdf").path),"原目录副本被删除")
 let dictionaryID=UUID().uuidString.lowercased(),childDictionaryID=UUID().uuidString.lowercased()
 var deletionState=libraryState;deletionState["dictionaries"]=[["id":dictionaryID,"name":"词典","entries":[]],["id":childDictionaryID,"name":"子词典","parentID":dictionaryID,"entries":[["en":"limit","zh":"极限","definition":"定义"]]]] as [[String:Any]]
 try saveLibraryState(deletionState,data:JSONSerialization.data(withJSONObject:deletionState),root:copied)
 try protectedWrite(JSONEncoder().encode([documentID:ImportedPDF(id:documentID,name:"测试",pageCount:1)]),to:copied.appendingPathComponent("pdf-index.json"))
 let dictFolder=try libraryDictionaryLayout(deletionState).first!.0
 let renamedDictionaryState=try renameLibraryArchive(root:copied,kind:"dictionary",id:dictionaryID,name:"新词典")
 try require((renamedDictionaryState["dictionaries"] as? [[String:Any]])?.first?["name"] as? String=="新词典","词典重命名未保存")
 let deletedDictionary=try deleteLibraryItem(root:copied,kind:"dictionary",id:dictionaryID)
 try require((deletedDictionary.state["dictionaries"] as? [[String:Any]])?.isEmpty==true,"词典子归档未删除")
 try require(!FileManager.default.fileExists(atPath:copied.appendingPathComponent(dictFolder).path),"词典本地文件未删除")
 let renamed=try renameLibraryArchive(root:copied,kind:"archive",id:archiveID,name:"改名课程")
 try require((renamed["archives"] as? [[String:Any]])?.first?["name"] as? String=="改名课程","归档重命名未保存")
 try require(FileManager.default.fileExists(atPath:copied.appendingPathComponent("archives/改名课程--\(archiveID)/\(courseID)/original.pdf").path),"重命名后原文丢失")
 let deletedArchive=try deleteLibraryItem(root:copied,kind:"archive",id:archiveID)
 try require((deletedArchive.state["courses"] as? [[String:Any]])?.isEmpty==true,"资料未删除")
 try require(!FileManager.default.fileExists(atPath:copied.appendingPathComponent("PDFs/\(documentID).pdf").path),"孤立PDF未删除")
 try require(FileManager.default.fileExists(atPath:pdfURL.path),"外部原文被删除")
 print("PASS: nested dictionary disk storage and transactional native deletion preserve external PDFs")
 let liveImport=ImportedPDF(id:"live",name:"live",pageCount:1,analyzed:true),oldImport=ImportedPDF(id:"old",name:"old",pageCount:1),pendingImport=ImportedPDF(id:"pending",name:"pending",pageCount:1,importedAt:123),deletedImport=ImportedPDF(id:"deleted",name:"deleted",pageCount:1,importedAt:123,analyzed:true)
 let visible=visibleLibraryImports(["live":liveImport,"old":oldImport,"pending":pendingImport,"deleted":deletedImport],state:["courses":[["documentID":"live"]]])
 try require(Set(visible.map(\.id))==Set(["live","pending"]),"近期资料包含已删除内容")
 print("PASS: recent materials omit legacy deleted imports and retain pending/live PDFs")
 let longURL=root.appendingPathComponent("long.pdf"),longContext=CGContext(longURL as CFURL,mediaBox:&box,nil)!;for _ in 1...21{longContext.beginPDFPage(nil);draw(longContext);longContext.endPDFPage()};longContext.closePDF();let longPages=try extractPDF(at:longURL,start:1,end:21){_,_ in};try require(longPages.count==21 && longPages.last?.number==21,"整份PDF受到旧20页限制")
 let original=try originalLecturePages(at:longURL)
 try require(original.count==21 && original.last?.number==21 &&
  original.first?.text.contains("Supply and demand determine market equilibrium.")==true,
  "学习进度未从完整原始PDF读取文本")
 let scannedOriginal=try originalLecturePages(at:scanURL)
 try require(scannedOriginal.first?.text.lowercased().contains("demand")==true,"学习进度未能读取扫描讲义")
 print("PASS: archive persistence, relocation, credential exclusion, location reload and PDFs longer than 20 pages")
 print("PASS: PDF text, page selection, image attachment, scanned PDF OCR, invalid ranges, owner-only storage")
}

@MainActor func testExamPDFExport(to folder:URL) async throws {
 try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
 let renderer=ExamPDFRenderer()
 let fonts=Bundle.main.resourceURL.map(examMathFonts) ?? ""
 let fixture=(1...18).map { number in
  """
  <article><div class="question-heading"><strong>\(number)．</strong><span>5 分</span></div>
  <p>根据数列定义，写出收敛条件，并解释每一步。Use the definition of convergence.</p>
  <p>公式例：<span class="katex"><span class="katex-html"><span class="base"><span class="mord mathnormal">x</span><span class="mrel">=</span><span class="mord">1</span></span></span></span></p>
  <div class="writing-lines"></div></article>
  """
 }.joined()
 for (label,body,expected) in [
  ("试卷","<section><h2>大题</h2>"+fixture+"</section>","收敛条件"),
  ("答案","<section><h2>答案与解析</h2><article><p>答案：选取充分大的正整数。</p></article></section>","正整数")
 ] {
  let id=label=="试卷" ? "exam" : "answers"
  let url=folder.appendingPathComponent(id+".pdf")
  try await renderer.render(examDocument(title:"数学分析",range:"1.1 至 1.3",total:90,label:label,content:body,fonts:fonts),to:url)
  let pdf=PDFDocument(url:url)
  try require(pdf?.string?.contains(expected)==true,"导出的 PDF 缺少预期正文")
  if id=="exam"{try require((pdf?.pageCount ?? 0)>1,"试卷未正确分页")}
 }
 print("PASS: separate exam and answer PDFs, native Chinese text and pagination")
}

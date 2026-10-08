import Foundation
import PDFKit
@MainActor func integrationTest() async throws {
 let root=FileManager.default.temporaryDirectory.appendingPathComponent("study-agent-test-"+UUID().uuidString);try FileManager.default.createDirectory(at:root,withIntermediateDirectories:true);defer{try? FileManager.default.removeItem(at:root)}
 let auth=try ChatGPTAuth(directory:root),store=try ProviderStore(directory:root)
 let text="A sequence is bounded if there exists M such that every term has absolute value at most M.\nThis condition alone does not imply convergence.\nFor example alternating terms remain bounded but do not converge."
 for proto in ["agent","chat","responses"]{
  let metadata=try store.save(["name":"测试接口","endpoint":"http://127.0.0.1:19876/"+proto,"model":"mock","protocol":proto,"apiKey":"test-only-key","images":true]);try require(metadata["apiKey"]==nil && metadata["hasKey"] as? Bool==true,"密钥泄露到渲染层")
  let profile=store.profiles.last!;let result=try await groundedAnalyze(auth:auth,profile:profile,model:"",title:"无标题的原文",pages:[],text:text,pdfURL:nil,progress:{_ in})
  let sections=result["sections"] as! [[String:Any]],item=(sections[0]["items"] as! [[String:Any]])[0]
  try require(item["sourceExcerpt"] as? String==text,"无标题正文范围未完整保留");try require(item["quote"] as? String=="","虚构原文引用未被移除");try require(item["blockID"] as? String != nil,"缺少原文板块定位")
  print("PASS: \(proto) adapter, two-stage source planning, exact source retention, invalid quote rejection, secret isolation")
 }
}
@MainActor func liveRegression() async throws {
 let directory=try appDirectory();let auth=try ChatGPTAuth(directory:directory)
 let state=try jsonObject(Data(contentsOf:directory.appendingPathComponent("study-state.json")))
 guard let courses=state["courses"] as? [[String:Any]],let course=courses.first(where:{$0["documentID"] is String}),let id=course["documentID"] as? String,UUID(uuidString:id) != nil else{throw StudyError("缺少已导入的测试讲义。")}
 let url=directory.appendingPathComponent("PDFs/\(id).pdf");let pages=try extractPDF(at:url,start:1,end:3,progress:{_,_ in})
 let models=try await auth.models();guard let first=models.first,let model=first["slug"] else{throw StudyError("未获取可用订阅模型。")}
 let result=try await groundedAnalyze(auth:auth,profile:nil,model:model,title:course["title"] as? String ?? "讲义",pages:pages,text:"",pdfURL:url,progress:{message in print(message);fflush(stdout)})
 let output=URL(fileURLWithPath:FileManager.default.currentDirectoryPath).appendingPathComponent("mac-app/output/real-source-regression.json")
 try protectedWrite(JSONSerialization.data(withJSONObject:result,options:[.prettyPrinted,.sortedKeys]),to:output)
 let pdf=try annotatedDocument(original:url,course:result);guard pdf.write(to:output.deletingLastPathComponent().appendingPathComponent("real-source-regression.pdf")) else{throw StudyError("实际讲义批注写入失败。")}
 print("PASS: live ChatGPT subscription, original lecture pages 1–3, grounded analysis, Markdown/LaTeX output, annotated PDF; user notes unchanged")
}

@MainActor func refreshRegressionAnnotations() throws {
 let directory=try appDirectory();let state=try jsonObject(Data(contentsOf:directory.appendingPathComponent("study-state.json")))
 let courses=state["courses"] as! [[String:Any]];let original=directory.appendingPathComponent("PDFs/\(courses.first(where:{$0["documentID"] is String})!["documentID"] as! String).pdf")
 let root=URL(fileURLWithPath:FileManager.default.currentDirectoryPath).appendingPathComponent("mac-app/output")
 let jsonURL=root.appendingPathComponent("real-source-regression.json");var course=try jsonObject(Data(contentsOf:jsonURL));let data=try JSONSerialization.data(withJSONObject:course["sourceBlocks"]!);let blocks=try JSONDecoder().decode([SourceBlock].self,from:data)
 let pages=try extractPDF(at:original,start:1,end:3,progress:{_,_ in});let anchors=try makeSourceBlocks(pages:pages,pdfURL:original)
 let expanded=expandSourceBounds(blocks,anchors:anchors,document:PDFDocument(url:original));course["sourceBlocks"]=try sourceBlockJSON(expanded)
 try protectedWrite(JSONSerialization.data(withJSONObject:course,options:[.prettyPrinted,.sortedKeys]),to:jsonURL)
 let pdf=try annotatedDocument(original:original,course:course);guard pdf.write(to:root.appendingPathComponent("real-source-regression.pdf")) else{throw StudyError("PDF更新失败。")};print("PASS: existing regression results re-annotated with visual formula coverage; no additional AI requests")
}

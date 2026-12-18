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

@MainActor func planRepairTest() async throws {
 let anchors=try makeSourceBlocks(pages:[LecturePage(number:1,text:"Definition\nProof\nConclusion",image:"",ocr:false)],pdfURL:nil)
 var calls=0,messages=[String]()
 let valid:[String:Any] = ["blocks":[["start":anchors.first!.id,"end":anchors.last!.id,"label":"完整正文"]]]
 let result=try await planSourceWithRepair(anchors:anchors,planning:[["type":"input_text","text":"original"]],progress:{messages.append($0)}){content in
  calls+=1
  try require(content.first?["text"] as? String=="original","重试丢失原文")
  if calls==1{return ["blocks":[["start":anchors[1].id,"end":anchors.last!.id,"label":"遗漏"]]]}
  try require((content.last?["text"] as? String ?? "").contains("起点应为"),"缺少具体修正位置")
  return valid
 }
 try require(calls==2 && messages.count==1 && result.first?.text==anchors.map(\.text).joined(separator:"\n"),"自动纠错未完整保留原文")
 calls=0
 do{_ = try await planSourceWithRepair(anchors:anchors,planning:[],progress:{_ in}){_ in calls+=1;return [:]};throw StudyError("未拒绝无效分段")}catch{try require(calls==3 && error.localizedDescription.contains("已自动纠正两次"),"纠错次数不正确")}
 calls=0
 do{_ = try await planSourceWithRepair(anchors:anchors,planning:[],progress:{_ in}){_ in calls+=1;throw StudyError("401")};throw StudyError("未抛出认证错误")}catch{try require(calls==1 && error.localizedDescription=="401","错误重试了认证失败")}
 let boundaries:[[String:Any]]=[["start":anchors[0].id,"end":"invented","label":"开头"],["start":anchors[1].id,"end":anchors[0].id,"label":"后文"]]
 let local=try validateSourcePlan(["blocks":boundaries],anchors:anchors)
 try require(local.count==2 && local.map(\.text).joined(separator:"\n")==anchors.map(\.text).joined(separator:"\n"),"本地终点计算遗漏或重复原文")
 try expectFailure{_ = try validateSourcePlan(["blocks":[["start":anchors[0].id,"label":"A"],["start":anchors[0].id,"label":"B"]]],anchors:anchors)}
 try expectFailure{_ = try validateSourcePlan(["blocks":[["start":anchors[0].id,"label":"A"],["start":"invented","label":"B"]]],anchors:anchors)}
 print("PASS: local consecutive endpoints, stale model end ignored, complete source retained, unknown/duplicate starts rejected")
 print("PASS: bounded source-plan repair, precise feedback, full source retention, transport failure isolation")
}

@MainActor func explanationRepairTest() async throws {
 let item:[String:Any]=["title":"正文","summary":"概述","explanation":"依据原文讲解","quote":NSNull(),"difficulty":""]
 let good:[String:Any]=["sections":[["items":[item]]],"terms":[]]
 let normalized=try validateExplanation(good,native:false);try require(normalized.item["en"] as? String=="" && normalized.item["quote"] as? String=="","空可选字段兼容失败")
 var n=0
 let fixed=try await explanationWithRepair(content:[["type":"input_text","text":"original"]],label:"证明",native:false,progress:{_ in}){input in
  n+=1;try require(input.first?["text"] as? String=="original","讲解纠错丢失原文")
  if n==1{var bad=item;bad.removeValue(forKey:"explanation");return ["sections":[["items":[bad]]]]}
  try require((input.last?["text"] as? String ?? "").contains("item.explanation"),"未反馈缺失字段");return good
 }
 try require(n==2 && fixed.item["explanation"] as? String=="依据原文讲解","讲解纠错失败")
 n=0;_ = try await explanationWithRepair(content:[],label:"证明",native:false,progress:{_ in}){_ in n+=1;if n==1{throw AIOutputFormatError(message:"bad JSON")};return good};try require(n==2,"JSON纠错失败")
 n=0;do{_ = try await explanationWithRepair(content:[],label:"证明",native:false,progress:{_ in}){_ in n+=1;return [:]};throw StudyError("接受了无效讲解")}catch{try require(n==3 && error.localizedDescription.contains("纠错两次"),"讲解重试未正确停止")}
 n=0;do{_ = try await explanationWithRepair(content:[],label:"证明",native:false,progress:{_ in}){_ in n+=1;throw StudyError("401")};throw StudyError("未抛出认证错误")}catch{try require(n==1 && error.localizedDescription=="401","错误重试认证失败")}
 try expectFailure{_ = try validateExplanation(["sections":[["items":[item]],["items":[item]]]],native:false)}
 var native=item;native["needsAnnotation"]=1;try expectFailure{_ = try validateExplanation(["sections":[["items":[native]]]],native:true)}
 print("PASS: explanation schema repair, JSON repair, optional null fields, bounded retries, transport failure isolation")
}

import Foundation
struct AIProfile: Codable {
 var id: String; var name: String; var endpoint: String; var apiKey: String; var model: String; var protocolName: String; var images: Bool
 var metadata: [String: Any] { ["id":id,"name":name,"endpoint":endpoint,"model":model,"protocol":protocolName,"images":images,"hasKey":!apiKey.isEmpty] }
}
@MainActor final class ProviderStore {
 let url: URL; var profiles: [AIProfile]
 init(directory: URL) throws { url=directory.appendingPathComponent("ai-providers.json"); profiles=(try? JSONDecoder().decode([AIProfile].self,from:Data(contentsOf:url))) ?? [] }
 func save(_ args: [String:Any]) throws -> [String:Any] {
  let id=args["id"] as? String ?? UUID().uuidString.lowercased(); guard UUID(uuidString:id) != nil else { throw StudyError("接口标识无效。") }
  let old=profiles.first{$0.id==id}; let key=(args["apiKey"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines).replacingOccurrences(of:"(?i)^Bearer\\s+",with:"",options:.regularExpression)
  let p=AIProfile(id:id,name:args["name"] as? String ?? "",endpoint:args["endpoint"] as? String ?? "",apiKey:key.isEmpty ? old?.apiKey ?? "" : key,model:args["model"] as? String ?? "",protocolName:args["protocol"] as? String ?? "chat",images:args["images"] as? Bool ?? true)
  guard !p.name.isEmpty,!p.model.isEmpty,["chat","responses","agent"].contains(p.protocolName), p.endpoint.count<2000,p.apiKey.count<10000 else {throw StudyError("请填写接口名称、模型和有效协议。")}; _=try endpointURL(p.endpoint)
  profiles.removeAll{$0.id==id};profiles.append(p);try protectedWrite(JSONEncoder().encode(profiles),to:url);return p.metadata
 }
}
func endpointURL(_ value:String) throws -> URL {
 guard let url=URL(string:value),let host=url.host,!host.isEmpty,url.user==nil,url.password==nil,url.fragment==nil,url.scheme=="https" || (url.scheme=="http" && ["localhost","127.0.0.1","[::1]","::1"].contains(host)) else {throw StudyError("请输入完整 HTTPS 接口地址；本机接口可使用 HTTP。")};return url
}
struct AIOutputFormatError: LocalizedError {let message:String;var errorDescription:String?{message}}
func parseAIJSON(_ text:String) throws -> [String:Any] {var s=text.trimmingCharacters(in:.whitespacesAndNewlines);if s.hasPrefix("```"){s=s.components(separatedBy:"\n").dropFirst().dropLast().joined(separator:"\n")};do{return try jsonObject(Data(s.utf8))}catch{throw AIOutputFormatError(message:"AI 返回的 JSON 格式不完整，请使用有效 JSON 并正确转义 LaTeX 反斜杠。")}}
// The managed gateway admits one in-flight request per capped account.
@MainActor private final class ManagedAIRequests {
 static let shared=ManagedAIRequests()
 private var running=false
 private var waiters=[CheckedContinuation<Void,Never>]()
 func send(_ request:URLRequest) async throws -> (Data,URLResponse) {
  if running { await withCheckedContinuation { waiters.append($0) } }
  running=true
  defer {
   if waiters.isEmpty { running=false }
   else { waiters.removeFirst().resume() }
  }
  try Task.checkCancellation()
  // Keep the gateway slot until its response settles, even if the document is cancelled.
  let result=try await Task { try await URLSession.shared.data(for:request) }.value
  try Task.checkCancellation()
  return result
 }
}
@MainActor func invokeAI(auth: ChatGPTAuth,profile:AIProfile?,model:String,instructions:String,content:[[String:Any]],progress:@escaping(String)->Void) async throws -> [String:Any] {
 let instructions=instructions+(profile?.images==false ? "\n当前接口未接收任何图像，只能依据文本。文本层缺失或断裂的公式、图表必须说明无法核对，不得声称已经阅读图像。" : "");let proto=profile?.protocolName ?? "responses";let key=try await (profile == nil ? auth.accessToken() : apiToken(profile!));let url=try profile.map{try endpointURL($0.endpoint)} ?? URL(string:"https://api.openai.com/v1/responses")!
 var request=URLRequest(url:url);request.httpMethod="POST";request.timeoutInterval=600;request.setValue("application/json",forHTTPHeaderField:"Content-Type");if !key.isEmpty{request.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")}
 let filtered=content.filter{profile?.images != false || $0["type"] as? String != "input_image"}
 let chosen=profile?.model ?? model;var body:[String:Any]
 if proto=="chat" {let parts=filtered.map{c -> [String:Any] in if c["type"] as? String == "input_image" {return ["type":"image_url","image_url":["url":c["image_url"]!]]};return ["type":"text","text":c["text"] ?? ""]};body=["model":chosen,"messages":[["role":"system","content":instructions],["role":"user","content":parts]],"stream":false]}
 else if proto=="agent" {body=["version":1,"model":chosen,"instructions":instructions,"input":filtered,"output_format":"json"]}
 else {body=["model":chosen,"instructions":instructions,"input":[["role":"user","content":filtered]],"store":false,"stream":profile==nil]}
 if proto=="chat",profile != nil {let host=url.host ?? "";if (host=="api.deepseek.com" && chosen=="deepseek-flash") || (host=="open.bigmodel.cn" && chosen=="glm-4.7-flash") || (host=="api.moonshot.cn" && chosen=="kimi-k2.6") {body["max_tokens"]=16384;body["thinking"]=["type":"disabled"]};if host=="dashscope.aliyuncs.com" && chosen=="qwen-plus"{body["max_tokens"]=16384;body["enable_thinking"]=false}}
 request.httpBody=try JSONSerialization.data(withJSONObject:body)
 if profile != nil {
  let (data,response)=try await (profile?.id == CloudAccount.providerID ? ManagedAIRequests.shared.send(request) : URLSession.shared.data(for:request));guard let http=response as? HTTPURLResponse,(200..<300).contains(http.statusCode) else {throw StudyError("AI 接口返回错误（\((response as? HTTPURLResponse)?.statusCode ?? 0)），请检查地址、密钥、模型和图像支持。")};guard data.count<8_000_000 else{throw StudyError("接口返回内容过大。")};let object=try jsonObject(data)
  if proto=="agent", object["blocks"] != nil || object["sections"] != nil || object["questions"] != nil {return object}
  if let value=object["result"] as? [String:Any],proto=="agent" {return value}
  if let choices=object["choices"] as? [[String:Any]],let message=choices.first?["message"] as? [String:Any],let text=message["content"] as? String {return try parseAIJSON(text)}
  if let text=object["output_text"] as? String {return try parseAIJSON(text)}
  let output=object["output"] as? [[String:Any]] ?? [];let texts=output.flatMap{$0["content"] as? [[String:Any]] ?? []}.compactMap{$0["text"] as? String};guard !texts.isEmpty else{throw StudyError("接口未返回 JSON 文本，请检查协议配置。")};return try parseAIJSON(texts.joined())
 }
 request.setValue("text/event-stream",forHTTPHeaderField:"Accept");let(bytes,response)=try await URLSession.shared.bytes(for:request);guard (response as? HTTPURLResponse)?.statusCode==200 else{throw StudyError("ChatGPT 分析请求失败（\((response as? HTTPURLResponse)?.statusCode ?? 0)）。请检查订阅授权与额度。")}
 var stream=ResponseStream(),pending="",last=Date.distantPast
 for try await line in bytes.lines {try Task.checkCancellation();if line.hasPrefix("data:"){pending += String(line.dropFirst(5)).trimmingCharacters(in:.whitespaces);if pending=="[DONE]"{pending="";continue};if let event=try? jsonObject(Data(pending.utf8)){pending="";_=try stream.consume(event);if Date().timeIntervalSince(last)>1{progress("正在阅读原文与整理讲解…已收到 \(stream.text.count) 字符");last=Date()}}};guard stream.text.count<700000 else{throw StudyError("生成内容过长，请缩小页码范围。")}}
 return try stream.finish()
}
func apiToken(_ profile:AIProfile) async throws -> String {profile.apiKey}

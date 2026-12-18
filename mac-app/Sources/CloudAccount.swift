import Foundation
import Security
@MainActor final class CloudAccount {
 static let shared=CloudAccount();static let providerID="09000000-0000-4000-8000-000000000001"
 private var restored=false
 private let sessionAccount="xtudy-cloud-session"
 private func sessionQuery()->[String:Any]{[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.eric.xtudy.cloud.preview",kSecAttrAccount as String:sessionAccount]}
 private func savedToken()->String?{var q=sessionQuery();q[kSecReturnData as String]=true;q[kSecMatchLimit as String]=kSecMatchLimitOne;var value:CFTypeRef?;guard SecItemCopyMatching(q as CFDictionary,&value)==errSecSuccess,let data=value as? Data else{return nil};return String(data:data,encoding:.utf8)}
 private func storeToken(_ value:String?){let q=sessionQuery();SecItemDelete(q as CFDictionary);if let value=value{var entry=q;entry[kSecValueData as String]=Data(value.utf8);entry[kSecAttrAccessible as String]=kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;SecItemAdd(entry as CFDictionary,nil)}}
 var token="";var user:[String:Any]?;var task="";var model="deepseek-flash"
 let base:String = { guard let url=Bundle.main.url(forResource:"cloud-config",withExtension:"json"),let data=try? Data(contentsOf:url),let object=try? JSONSerialization.jsonObject(with:data) as? [String:Any],let endpoint=object["endpoint"] as? String,(try? endpointURL(endpoint)) != nil else{return "http://127.0.0.1:18790"};return endpoint.trimmingCharacters(in:CharacterSet(charactersIn:"/")) }()
 var profile:AIProfile? {profile(taskID:task)}
 func profile(taskID:String)->AIProfile? {token.isEmpty ? nil : AIProfile(id:Self.providerID,name:model,endpoint:base+"/chat/completions?task="+taskID,apiKey:token,model:model,protocolName:"chat",images:false)}
 func call(_ action:String,_ args:[String:Any]) async throws -> [String:Any] {
  if action=="cloudStatus" {if !restored{restored=true;if let saved=savedToken(){token=saved;do{let result=try await call("cloudMe",[:]);user=result["user"] as? [String:Any];model=result["model"] as? String ?? model}catch{token="";user=nil;restored=false}}};return ["user":user as Any? ?? NSNull(),"local":base.hasPrefix("http://127.0.0.1")]}
  if action=="cloudBegin" {guard !token.isEmpty else{throw StudyError("请先登录 Xtudy。")};task=UUID().uuidString;return ["task":task]}
  let route:[String:String] = ["cloudSendCode":"send-code","cloudRegister":"register","cloudLogin":"login","cloudLogout":"logout","cloudUsage":"usage","cloudProfile":"profile","cloudMe":"me","cloudRecoveryCode":"recovery-code","cloudRecoverPassword":"recover-password"]
  guard let route=route[action] else{throw StudyError("无效的账号操作。")}
  let suffix=action=="cloudUsage" ? (args["monthly"] as? Bool == true ? "?monthly=1" : args["task"] as? Bool == true ? "?task="+task : "") : ""
  let recovering=["cloudRecoveryCode","cloudRecoverPassword"].contains(action)
  let endpoint=recovering && base.hasSuffix("/functions/v1/xtudy") ? base+"-recovery" : base
  var request=URLRequest(url:URL(string:endpoint+"/"+route+suffix)!);request.timeoutInterval=20
  if action != "cloudUsage" && action != "cloudMe" {request.httpMethod="POST";request.httpBody=try JSONSerialization.data(withJSONObject:args);request.setValue("application/json",forHTTPHeaderField:"Content-Type")}
  if !token.isEmpty && !["cloudRecoveryCode","cloudRecoverPassword"].contains(action){request.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")}
  let data:Data;let response:URLResponse
  do{(data,response)=try await URLSession.shared.data(for:request)}catch let error as URLError {
   switch error.code {
   case .notConnectedToInternet: throw StudyError("当前离线，可以继续阅读本地资料。联网后再试。")
   case .timedOut: throw StudyError("账户服务响应超时，请稍后重试。")
   case .secureConnectionFailed, .serverCertificateUntrusted: throw StudyError("未能建立安全连接，请检查系统时间和网络代理后重试。")
   default: throw StudyError("暂时无法连接账户服务，请检查网络后重试。")
   }
  }
  let object=try jsonObject(data);guard let http=response as? HTTPURLResponse,(200..<300).contains(http.statusCode) else{if (response as? HTTPURLResponse)?.statusCode==401 && !["cloudRecoveryCode","cloudRecoverPassword"].contains(action){storeToken(nil);token="";user=nil};throw StudyError((object["error"] as? [String:Any])?["message"] as? String ?? "账号服务请求失败。")}
  if let access=object["token"] as? String{token=access;user=object["user"] as? [String:Any];model=object["model"] as? String ?? model;storeToken(args["keepLogin"] as? Bool == true ? access : nil)}
  if action=="cloudProfile"{user=object["user"] as? [String:Any]}
  if action=="cloudLogout"{token="";user=nil;storeToken(nil)}
  var safe=object;safe.removeValue(forKey:"token");return safe
 }
}

import Foundation
import Security
import CryptoKit
import Network
import AppKit

struct StudyError: LocalizedError { let message: String; init(_ message: String) { self.message = message }; var errorDescription: String? { message } }
func b64url(_ data: Data) -> String { data.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
func unb64(_ value: String) -> Data? { var s = value.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/"); s += String(repeating: "=", count: (4 - s.count % 4) % 4); return Data(base64Encoded: s) }
func randomSecret() throws -> String { var bytes = [UInt8](repeating: 0, count: 32); guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { throw StudyError("无法生成安全的登录请求。") }; return b64url(Data(bytes)) }
func jsonObject(_ data: Data) throws -> [String: Any] { guard let object = try JSONSerialization.jsonObject(with: data) as? [String: Any] else { throw StudyError("服务返回的内容格式不正确。") }; return object }
func formBody(_ fields: [String: String]) -> Data { var c = URLComponents(); c.queryItems = fields.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }; return Data((c.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8) }
func protectedWrite(_ data: Data, to url: URL) throws { try data.write(to: url, options: .atomic); try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path) }
func appDirectory() throws -> URL { let base = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("XtudySubscriptionLocal", isDirectory: true); try FileManager.default.createDirectory(at: base, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700]); try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: base.path); return base }

struct Account: Codable {
 var clientID: String; var subject: String; var email: String; var accessToken: String?; var refreshToken: String?; var idToken: String?; var expiresAt: Double; var earliestRefreshAt: Double?; var scopes: [String]
 var sharing: Bool { scopes.contains("chatgpt.tokens.use.direct") && scopes.contains("resource.invoke") && accessToken != nil }
}
struct AuthStore: Codable { var hostID: String; var activeClientID: String?; var accounts: [Account] }

func derLength(_ n: Int) -> Data { if n < 128 { return Data([UInt8(n)]) }; var value = n, bytes = [UInt8](); while value > 0 { bytes.insert(UInt8(value & 255), at: 0); value >>= 8 }; return Data([0x80 | UInt8(bytes.count)] + bytes) }
func der(_ tag: UInt8, _ data: Data) -> Data { Data([tag]) + derLength(data.count) + data }
func derInteger(_ value: Data) -> Data { var bytes = value; while bytes.count > 1 && bytes.first == 0 { bytes.removeFirst() }; if let first = bytes.first, first & 0x80 != 0 { bytes.insert(0, at: 0) }; return der(0x02, bytes) }
func rsaKey(_ jwk: [String: Any]) throws -> SecKey { guard jwk["kty"] as? String == "RSA", let n = jwk["n"] as? String, let e = jwk["e"] as? String, let modulus = unb64(n), let exponent = unb64(e) else { throw StudyError("登录签名密钥无效。") }; let encoded = der(0x30, derInteger(modulus) + derInteger(exponent)); var error: Unmanaged<CFError>?; guard let key = SecKeyCreateWithData(encoded as CFData, [kSecAttrKeyType: kSecAttrKeyTypeRSA, kSecAttrKeyClass: kSecAttrKeyClassPublic] as CFDictionary, &error) else { throw StudyError("无法校验登录签名。") }; return key }
func validateIDToken(_ token: String, clientID: String, nonce: String, keys: [[String: Any]], expectedSubject: String? = nil) throws -> [String: Any] {
 let parts = token.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
 guard parts.count == 3, let headerData = unb64(parts[0]), let payloadData = unb64(parts[1]), let signature = unb64(parts[2]) else { throw StudyError("登录身份令牌无效。") }
 let header = try jsonObject(headerData), payload = try jsonObject(payloadData)
 guard header["alg"] as? String == "RS256", let kid = header["kid"] as? String, let jwk = keys.first(where: { $0["kid"] as? String == kid }) else { throw StudyError("登录签名算法或密钥不受支持。") }
 let key = try rsaKey(jwk); let message = Data((parts[0] + "." + parts[1]).utf8)
 guard SecKeyVerifySignature(key, .rsaSignatureMessagePKCS1v15SHA256, message as CFData, signature as CFData, nil) else { throw StudyError("登录签名验证失败。") }
 let audience = payload["aud"] as? [String] ?? [payload["aud"] as? String ?? ""]
 guard payload["iss"] as? String == "https://auth.openai.com", audience.contains(clientID), let exp = payload["exp"] as? Double, exp > Date().timeIntervalSince1970, payload["nonce"] as? String == nonce, let sub = payload["sub"] as? String, !sub.isEmpty else { throw StudyError("登录身份验证失败，请重新登录。") }
 if audience.count > 1 && payload["azp"] as? String != clientID { throw StudyError("登录受众验证失败。") }
 if let nbf = payload["nbf"] as? Double, nbf > Date().timeIntervalSince1970 + 60 { throw StudyError("登录令牌尚未生效。") }
 if let expectedSubject, expectedSubject != sub { throw StudyError("返回的账号与所选账号不同，请添加新账号。") }
 return payload
}

final class LoopbackCallback {
 private var listener: NWListener?; private var continuation: CheckedContinuation<[String: String], Error>?; private var readyContinuation: CheckedContinuation<UInt16, Error>?; private var timeout: DispatchWorkItem?; private let lock = NSLock(); private var started = false; private let expectedState: String
 init(state: String) { expectedState = state }
 func start() async throws -> UInt16 {
  let parameters = NWParameters.tcp; parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
  let l = try NWListener(using: parameters); listener = l
  return try await withCheckedThrowingContinuation { c in
   readyContinuation = c
   l.stateUpdateHandler = { [weak self] state in guard let self else { return }; if case .ready = state { self.lock.lock(); let c = self.readyContinuation; self.readyContinuation = nil; self.started = true; self.lock.unlock(); if let port = l.port?.rawValue { c?.resume(returning: port) } else { c?.resume(throwing: StudyError("无法建立本机登录回调。")) } }; if case .failed = state { self.fail(StudyError("无法启动本机登录回调。")) } }
   l.newConnectionHandler = { [weak self] connection in connection.start(queue: .global()); self?.read(connection, buffer: Data()) }
   l.start(queue: .global())
  }
 }
 private func read(_ connection: NWConnection, buffer: Data) {
  connection.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] data, _, complete, error in
   guard let self else { connection.cancel(); return }; var bytes = buffer; if let data { bytes.append(data) }
   guard bytes.count < 32000 else { connection.cancel(); return }
   guard let raw = String(data: bytes, encoding: .utf8), raw.contains("\r\n\r\n") else { if complete || error != nil { connection.cancel() } else { self.read(connection, buffer: bytes) }; return }
   let target = raw.components(separatedBy: "\r\n").first?.split(separator: " ").dropFirst().first.map(String.init) ?? ""
   guard raw.hasPrefix("GET "), let components = URLComponents(string: "http://127.0.0.1" + target), components.path == "/auth/callback" else { self.reply(connection, status: "404 Not Found", message: "Not found"); return }
   var values = [String: String](); for item in components.queryItems ?? [] { if values[item.name] != nil { self.reply(connection, status: "400 Bad Request", message: "Invalid callback"); return }; values[item.name] = item.value ?? "" }
   guard values["state"] == self.expectedState else { self.reply(connection, status: "400 Bad Request", message: "Invalid state. Return to the app and try again."); return }
   self.reply(connection, status: "200 OK", message: "Authorization received. Return to Lecture Study to check the connection result.")
   self.lock.lock(); let c = self.continuation; self.continuation = nil; self.lock.unlock(); c?.resume(returning: values); self.stop()
  }
 }
 private func reply(_ connection: NWConnection, status: String, message: String) { let html = "<!doctype html><html><meta charset='utf-8'><body style='font:18px system-ui;padding:50px'>\(message)</body></html>"; let data = Data(html.utf8); let header = "HTTP/1.1 \(status)\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(data.count)\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n"; connection.send(content: Data(header.utf8) + data, completion: .contentProcessed { _ in connection.cancel() }) }
 func result() async throws -> [String: String] { try await withCheckedThrowingContinuation { c in lock.lock(); continuation = c; lock.unlock(); let work = DispatchWorkItem { [weak self] in self?.fail(StudyError("登录等待超时，请重新点击登录。")) }; timeout = work; DispatchQueue.global().asyncAfter(deadline: .now() + 300, execute: work) } }
 func fail(_ error: Error) { lock.lock(); let c = continuation, r = readyContinuation; continuation = nil; readyContinuation = nil; lock.unlock(); c?.resume(throwing: error); r?.resume(throwing: error); stop() }
 func stop() { timeout?.cancel(); listener?.cancel(); listener = nil }
}

@MainActor final class ChatGPTAuth {
 var store: AuthStore; let url: URL; private var callback: LoopbackCallback?; private var loginRunning = false; private var signingOut = false; private var refreshTask: Task<String, Error>?
 init(directory: URL) throws { url = directory.appendingPathComponent("chatgpt-accounts.json"); if let data = try? Data(contentsOf: url) { store = try JSONDecoder().decode(AuthStore.self, from: data) } else { store = AuthStore(hostID: "urn:uuid:" + UUID().uuidString.lowercased(), activeClientID: nil, accounts: []); try protectedWrite(JSONEncoder().encode(store), to: url) } }
 var active: Account? { store.accounts.first { $0.clientID == store.activeClientID } }
 func save() throws { try protectedWrite(JSONEncoder().encode(store), to: url) }
 func status() -> [String: Any] { ["connected": active?.accessToken != nil, "sharing": active?.sharing ?? false, "activeClientID": store.activeClientID ?? "", "email": active?.email ?? "", "accounts": store.accounts.map { ["clientID": $0.clientID, "email": $0.email, "connected": $0.accessToken != nil] }] }
 func switchAccount(_ id: String) throws { guard store.accounts.contains(where: { $0.clientID == id }) else { throw StudyError("账号不存在。") }; guard !loginRunning && !signingOut && refreshTask == nil else { throw StudyError("请等待账号操作完成。") }; store.activeClientID = id; try save() }
 func cancelSignIn() { callback?.fail(StudyError("已取消登录。")); callback = nil }
 func signIn(newAccount: Bool) async throws {
  guard !loginRunning && !signingOut && refreshTask == nil else { throw StudyError("已有登录正在进行，请在浏览器完成或取消。") }; loginRunning = true; defer { loginRunning = false; callback?.stop(); callback = nil }
  let old = newAccount ? nil : active; let state = try randomSecret(), nonce = try randomSecret(), verifier = try randomSecret(); let listener = LoopbackCallback(state: state); callback = listener; let port = try await listener.start(); let redirect = "http://127.0.0.1:\(port)/auth/callback"
  var fields = ["client_id": old?.clientID ?? "dynamic_agent_client", "ext_agent_host_id": store.hostID, "response_type": "code", "redirect_uri": redirect, "scope": "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct", "resource": "https://api.openai.com/v1", "state": state, "nonce": nonce, "code_challenge_method": "S256", "code_challenge": b64url(Data(SHA256.hash(data: Data(verifier.utf8))))]
  if let old { if let token = old.idToken { fields["id_token_hint"] = token }; if !old.email.isEmpty { fields["login_hint"] = old.email } } else { fields["agent_name_hint"] = "Xtudy Lecture Study" }
  var components = URLComponents(string: "https://auth.openai.com/api/accounts/authorize")!; components.queryItems = fields.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) }
  // Install the callback continuation before opening the browser.
  let task = Task { try await listener.result() }; await Task.yield()
  guard let authorizationURL = components.url, NSWorkspace.shared.open(authorizationURL) else { listener.fail(StudyError("无法打开系统浏览器。")); _ = try? await task.value; throw StudyError("无法打开系统浏览器。") }
  let values = try await task.value
  if let error = values["error"] { throw StudyError(error == "access_denied" ? "你取消了授权，或账号尚未开放订阅接入。" : "授权未完成，请重试。") }
  guard let code = values["code"], !code.isEmpty else { throw StudyError("授权回调没有返回登录代码。") }
  let client = values["client_id"] ?? old?.clientID ?? ""
  guard !client.isEmpty, client != "dynamic_agent_client", old == nil || old?.clientID == client else { throw StudyError("账号注册未完成，或客户端身份不一致。") }
  // Keep the issued registration ID even if the one-use code subsequently expires.
  if old == nil && !store.accounts.contains(where: { $0.clientID == client }) { store.accounts.append(Account(clientID: client, subject: "", email: "待验证账号", accessToken: nil, refreshToken: nil, idToken: nil, expiresAt: 0, scopes: [])); try save() }
  let tokens = try await tokenRequest(["grant_type": "authorization_code", "client_id": client, "code": code, "code_verifier": verifier, "redirect_uri": redirect, "resource": "https://api.openai.com/v1"])
  guard let idToken = tokens["id_token"] as? String, let access = tokens["access_token"] as? String else { throw StudyError("服务未返回完整凭据。") }
  let (jwksData, response) = try await URLSession.shared.data(from: URL(string: "https://auth.openai.com/.well-known/jwks.json")!); guard (response as? HTTPURLResponse)?.statusCode == 200, let keys = try jsonObject(jwksData)["keys"] as? [[String: Any]] else { throw StudyError("无法读取官方登录验证密钥。") }
  let claims = try validateIDToken(idToken, clientID: client, nonce: nonce, keys: keys, expectedSubject: old?.subject.isEmpty == false ? old?.subject : nil)
  let scopes = (tokens["scope"] as? String ?? "").split(separator: " ").map(String.init)
  let account = Account(clientID: client, subject: claims["sub"] as! String, email: claims["email"] as? String ?? "ChatGPT 账号", accessToken: access, refreshToken: tokens["refresh_token"] as? String, idToken: idToken, expiresAt: Date().timeIntervalSince1970 + (tokens["expires_in"] as? Double ?? 3600), earliestRefreshAt: tokens["earliest_refresh_at"] as? Double, scopes: scopes)
  if let i = store.accounts.firstIndex(where: { $0.clientID == client }) { store.accounts[i] = account } else { store.accounts.append(account) }; store.activeClientID = client; try save()
 }
 private func tokenRequest(_ fields: [String: String]) async throws -> [String: Any] { var request = URLRequest(url: URL(string: "https://auth.openai.com/api/accounts/oauth/token")!); request.httpMethod = "POST"; request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type"); request.httpBody = formBody(fields); request.timeoutInterval = 60; let (data, response) = try await URLSession.shared.data(for: request); guard (response as? HTTPURLResponse)?.statusCode == 200 else { let code = (try? jsonObject(data)["error"] as? String) ?? ""; throw StudyError(code == "invalid_grant" ? "登录授权已过期，请重新登录。" : "无法完成账号授权，请检查网络和账号资格。") }; return try jsonObject(data) }
 func accessToken() async throws -> String {
  guard !signingOut else { throw StudyError("正在退出账号，请等待完成。") }
  if let task = refreshTask { return try await task.value }
  guard let account = active, account.sharing, let access = account.accessToken else { throw StudyError("请先登录 ChatGPT，并允许使用订阅额度。") }
  if account.expiresAt > Date().timeIntervalSince1970 + 120 { return access }
  if let earliest = account.earliestRefreshAt, earliest > Date().timeIntervalSince1970, account.expiresAt > Date().timeIntervalSince1970 + 10 { return access }
  guard let refresh = account.refreshToken else { throw StudyError("登录已过期，请重新登录。") }
  let task = Task<String, Error> { @MainActor in let tokens = try await self.tokenRequest(["grant_type": "refresh_token", "client_id": account.clientID, "refresh_token": refresh, "resource": "https://api.openai.com/v1"]); guard let token = tokens["access_token"] as? String, let replacement = tokens["refresh_token"] as? String, let index = self.store.accounts.firstIndex(where: { $0.clientID == account.clientID }) else { throw StudyError("无法续期登录，请重新登录。") }; self.store.accounts[index].accessToken = token; self.store.accounts[index].refreshToken = replacement; self.store.accounts[index].expiresAt = Date().timeIntervalSince1970 + (tokens["expires_in"] as? Double ?? 3600); self.store.accounts[index].earliestRefreshAt = tokens["earliest_refresh_at"] as? Double; if let scope = tokens["scope"] as? String { self.store.accounts[index].scopes = scope.split(separator: " ").map(String.init) }; try self.save(); guard self.store.accounts[index].sharing else { throw StudyError("订阅使用权限已撤销，请重新授权。") }; return token }
  refreshTask = task; defer { refreshTask = nil }; return try await task.value
 }
 func models() async throws -> [[String: String]] { let token = try await accessToken(); var request = URLRequest(url: URL(string: "https://api.openai.com/v1/models")!); request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization"); request.timeoutInterval = 45; let (data, response) = try await URLSession.shared.data(for: request); guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw StudyError("无法读取订阅模型。请检查网络、订阅资格，或重新登录。") }; let list = try jsonObject(data)["models"] as? [[String: Any]] ?? []; return list.filter { $0["visibility"] as? String == "list" }.compactMap { m in guard let slug = m["slug"] as? String else { return nil }; return ["slug": slug, "name": m["display_name"] as? String ?? slug] } }
 func signOut() async throws {
  guard !loginRunning && !signingOut && refreshTask == nil else { throw StudyError("请等待登录操作完成。") }; guard let account = active, let index = store.accounts.firstIndex(where: { $0.clientID == account.clientID }) else { return }; signingOut = true; defer { signingOut = false }; var revoked = account.refreshToken == nil
  if let refresh = account.refreshToken { do { let (discovery, _) = try await URLSession.shared.data(from: URL(string: "https://auth.openai.com/.well-known/openid-configuration")!); guard let endpoint = try jsonObject(discovery)["revocation_endpoint"] as? String, let url = URL(string: endpoint), url.scheme == "https", url.host == "auth.openai.com" else { throw StudyError("撤销地址无效。") }; for attempt in 0..<2 { var request = URLRequest(url: url); request.httpMethod = "POST"; request.httpBody = formBody(["token": refresh, "token_type_hint": "refresh_token", "client_id": account.clientID]); request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type"); request.timeoutInterval = 15; if let (_, response) = try? await URLSession.shared.data(for: request), (response as? HTTPURLResponse)?.statusCode == 200 { revoked = true; break }; if attempt == 0 { try? await Task.sleep(nanoseconds: 1_000_000_000) } } } catch {} }
  store.accounts[index].accessToken = nil; store.accounts[index].refreshToken = nil; store.accounts[index].idToken = nil; store.accounts[index].scopes = []; store.accounts[index].expiresAt = 0; try save(); if !revoked { throw StudyError("已在本机退出。未能确认远程授权撤销，你可以在 ChatGPT 设置中断开此应用。") }
 }
}

import AppKit
import Sparkle
import WebKit
import PDFKit
import UniformTypeIdentifiers

final class StudyWebView: WKWebView {
 var onPDFDrop: ((URL) -> Void)?
 override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation { let urls = sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []; return urls.contains { $0.pathExtension.lowercased() == "pdf" } ? .copy : [] }
 override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation { draggingEntered(sender) }
 override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool { true }
 override func performDragOperation(_ sender: NSDraggingInfo) -> Bool { let urls = sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []; guard let url = urls.first(where: { $0.pathExtension.lowercased() == "pdf" }) else { return false }; onPDFDrop?(url); return true }
}

@MainActor final class StudyApp: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, SPUUpdaterDelegate {
 var updater: SPUUpdater!;var updateDriver:XtudyUpdateDriver!
 var exerciseConfigWindow:NSWindow?; var exerciseConfigWeb:WKWebView?; var exerciseConfiguration:[String:Any]=[:]
 var providers: ProviderStore!; var annotationWindow: NSWindow?; var annotationPDF: AnnotatedPDFView?; var annotationWeb: WKWebView?; var annotationCourse: [String:Any]?; var annotationJSON: String?; var window: NSWindow!; var web: StudyWebView!; var auth: ChatGPTAuth!; var directory: URL!; var credentialsDirectory: URL!; var resources: URL!; var imports = [String: ImportedPDF](); var pdfWindow: NSWindow?; var pdfView: PDFView?; var analyzeTask: Task<Void, Never>?; var analyzing = false; var webReady = false; var pendingPDF: ImportedPDF?
 func applicationDidFinishLaunching(_ notification: Notification) {
  do { directory = try appDirectory(); credentialsDirectory = directory; auth = try ChatGPTAuth(directory: directory); providers = try ProviderStore(directory: directory); directory = try libraryRoot(base: credentialsDirectory); resources = Bundle.main.resourceURL!; let importURL = directory.appendingPathComponent("pdf-index.json"); if let data = try? Data(contentsOf: importURL) { imports = try JSONDecoder().decode([String: ImportedPDF].self, from: data) }; try FileManager.default.createDirectory(at: directory.appendingPathComponent("PDFs"), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700]) } catch { showAlert("无法读取本机学习记录：\(error.localizedDescription)"); NSApp.terminate(nil); return }
  updateDriver=XtudyUpdateDriver(owner:self);updater=SPUUpdater(hostBundle:Bundle.main,applicationBundle:Bundle.main,userDriver:updateDriver,delegate:self)
  do {try updater.start();updater.automaticallyChecksForUpdates=Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool != true;updater.automaticallyDownloadsUpdates=false;DispatchQueue.main.async { [weak self] in if Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool != true {self?.updater.checkForUpdatesInBackground()} }} catch { NSLog("Updater failed: %@",error.localizedDescription) }
  NSApp.setActivationPolicy(.regular); setupMenu()
  let config = WKWebViewConfiguration(); config.userContentController.add(self, name: "study"); config.preferences.javaScriptCanOpenWindowsAutomatically = false
  if let state = try? String(contentsOf: directory.appendingPathComponent("study-state.json"), encoding: .utf8), let data = try? JSONSerialization.data(withJSONObject: [state]), let encoded = String(data: data, encoding: .utf8) { config.userContentController.addUserScript(WKUserScript(source: "window.studySavedState=\(encoded)[0];", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
  web = StudyWebView(frame: .zero, configuration: config); web.navigationDelegate = self; web.registerForDraggedTypes([.fileURL]); web.onPDFDrop = { [weak self] url in self?.importPDF(url) }
  window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 850), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false); window.title = "Xtudy · 资料预习"; window.minSize = NSSize(width: 820, height: 600); window.contentView = web; window.isReleasedWhenClosed = false; window.center(); window.setFrameAutosaveName("LectureStudyMain"); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
  web.loadFileURL(resources.appendingPathComponent("index.html"), allowingReadAccessTo: resources)
 }
 func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
 func applicationWillTerminate(_ notification: Notification) { analyzeTask?.cancel(); auth?.cancelSignIn() }
 func application(_ application: NSApplication, open urls: [URL]) { if let url = urls.first(where: { $0.pathExtension.lowercased() == "pdf" }) { importPDF(url) } }
 private func setupMenu() {
  let menu = NSMenu(); let appItem = NSMenuItem(); menu.addItem(appItem); let appMenu = NSMenu(); appItem.submenu = appMenu; appMenu.addItem(withTitle: "关于Xtudy", action: #selector(about), keyEquivalent: ""); appMenu.addItem(withTitle: "检查更新…", action: #selector(checkUpdates), keyEquivalent: "").target = self; appMenu.addItem(.separator()); appMenu.addItem(withTitle: "AI 与账号…", action: #selector(accountMenu), keyEquivalent: ",").target = self; appMenu.addItem(.separator()); appMenu.addItem(withTitle: "退出Xtudy", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
  let file = NSMenuItem(); menu.addItem(file); let fileMenu = NSMenu(title: "文件"); file.submenu = fileMenu; fileMenu.addItem(withTitle: "导入 PDF…", action: #selector(choosePDF), keyEquivalent: "o").target = self
  let edit = NSMenuItem(); menu.addItem(edit); let editMenu = NSMenu(title: "编辑"); edit.submenu = editMenu; editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z"); editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x"); editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c"); editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v"); editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
  let view = NSMenuItem(); menu.addItem(view); let viewMenu = NSMenu(title: "显示"); view.submenu = viewMenu; viewMenu.addItem(withTitle: "放大文字", action: #selector(zoomIn), keyEquivalent: "+").target = self; viewMenu.addItem(withTitle: "缩小文字", action: #selector(zoomOut), keyEquivalent: "-").target = self; NSApp.mainMenu = menu
 }
 @objc func checkUpdates() { if Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool == true { event("updateStatus",["message":"0.9.0 本机测试版已暂停在线更新。"]); return };updater.checkForUpdates() }
 func updaterShouldPromptForPermissionToCheck(forUpdates updater: SPUUpdater) -> Bool { false }
 func updater(_ updater: SPUUpdater, didFindValidUpdate item: SUAppcastItem) { event("updateStatus", ["stage":"downloading", "message":"发现新版本，正在自动下载…"]) }
 func updater(_ updater: SPUUpdater, didDownloadUpdate item: SUAppcastItem) { event("updateStatus", ["stage":"ready", "message":"更新已下载，准备自动安装并重启"]) }

 func updaterDidNotFindUpdate(_ updater: SPUUpdater) { event("updateStatus", ["stage":"current", "message":"当前已是最新版本"]) }
 func updater(_ updater: SPUUpdater, didAbortWithError error: Error) { event("updateStatus", ["stage":"error", "message":"暂时无法检查或下载更新，稍后自动重试"]) }
 @objc func about() { NSApp.orderFrontStandardAboutPanel(options: [.applicationName: "Xtudy", .applicationVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "未知版本", .credits: NSAttributedString(string: "英文 PDF 讲义 · 中文预习 · ChatGPT 订阅登录")]) }
 @objc func accountMenu() { event("openAccounts", [:]) }
 @objc func zoomIn() { web.pageZoom = min(2, web.pageZoom + 0.1) }
 @objc func zoomOut() { web.pageZoom = max(0.8, web.pageZoom - 0.1) }
 @objc func choosePDF() { if analyzing { event("showAnalysis", [:]); return }; let panel = NSOpenPanel(); panel.allowedContentTypes = [.pdf]; panel.allowsMultipleSelection = false; panel.canChooseDirectories = false; panel.message = "选择 PDF 资料"; panel.beginSheetModal(for: window) { [weak self] result in if result == .OK, let url = panel.url { self?.importPDF(url) } } }
 func importPDF(_ url: URL) {
  guard directory != nil else { return }; if analyzing { event("error", ["message": "请先等待当前分析完成，再导入另一份讲义。"]); return }
  do { guard url.isFileURL, url.pathExtension.lowercased() == "pdf" else { throw StudyError("请选择 PDF 文件。") }; let attrs = try FileManager.default.attributesOfItem(atPath: url.path); guard (attrs[.size] as? NSNumber)?.intValue ?? 0 <= 200 * 1024 * 1024 else { throw StudyError("PDF 大于200MB，请先压缩或拆分。") }; guard let document = PDFDocument(url: url), !document.isLocked, document.pageCount > 0 else { throw StudyError("无法打开 PDF。密码保护的文件请先解锁。") }; let id = UUID().uuidString.lowercased(); let target = directory.appendingPathComponent("PDFs/\(id).pdf"); try FileManager.default.copyItem(at: url, to: target); try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: target.path); let item = ImportedPDF(id: id, name: url.deletingPathExtension().lastPathComponent, pageCount: document.pageCount, importedAt: Date().timeIntervalSince1970 * 1000); imports[id] = item; try protectedWrite(JSONEncoder().encode(imports), to: directory.appendingPathComponent("pdf-index.json")); if webReady { event("pdfImported", ["id": id, "name": item.name, "pageCount": item.pageCount]) } else { pendingPDF = item } } catch { event("error", ["message": error.localizedDescription]); if !webReady { showAlert(error.localizedDescription) } }
 }
 func showPDF(id: String, page: Int) throws {
  guard let metadata = imports[id], page >= 1, page <= metadata.pageCount, let document = PDFDocument(url: directory.appendingPathComponent("PDFs/\(id).pdf")), let destination = document.page(at: page - 1) else { throw StudyError("原文 PDF 或页码无法读取。") }
  if pdfWindow == nil { let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 780, height: 900), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false); w.isReleasedWhenClosed = false; let view = PDFView(frame: .zero); view.autoScales = true; view.displayMode = .singlePageContinuous; w.contentView = view; w.center(); pdfView = view; pdfWindow = w }
  pdfWindow?.title = "\(metadata.name) · 第 \(page) 页"; pdfView?.document = document; pdfView?.go(to: destination); pdfWindow?.makeKeyAndOrderFront(nil)
 }
 func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) { if let url = navigationAction.request.url, url.isFileURL, url.standardizedFileURL.path.hasPrefix(resources.path + "/") { decisionHandler(.allow) } else { decisionHandler(.cancel) } }
 func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
  guard message.frameInfo.isMainFrame, let frameURL = message.frameInfo.request.url, frameURL.isFileURL, frameURL.standardizedFileURL.path.hasPrefix(resources.path + "/"), let payload = message.body as? [String: Any], let id = payload["id"] as? String, UUID(uuidString: id) != nil, let action = payload["action"] as? String else { return }
  if ["analyze","generateExercises"].contains(action) && analyzeTask != nil { reply(id, error: "当前已有分析正在进行。",target:message.webView); return }
  if message.webView === exerciseConfigWeb && !["exerciseConfig","setExerciseConfig","providers","models","signIn","saveProvider"].contains(action) { reply(id,error:"配置窗口不支持此操作。",target:message.webView); return }
  let args = payload["args"] as? [String: Any] ?? [:]
  let task = Task { @MainActor in do { let result = try await self.perform(action, args: args); self.reply(id, result: result, target: message.webView) } catch { self.reply(id, error: error is CancellationError || (error as NSError).code == NSURLErrorCancelled ? "已取消本次分析，现有学习记录不受影响。" : error.localizedDescription, target: message.webView) } }
  if ["analyze","generateExercises"].contains(action) && !analyzing { analyzeTask = task }
 }
 func perform(_ action: String, args: [String: Any]) async throws -> Any {
  var args=args;if ["analyze","generateExercises"].contains(action){args["providerID"]=CloudAccount.providerID;args["model"]=CloudAccount.shared.model}
  if ["analyze","generateExercises"].contains(action) && CloudAccount.shared.token.isEmpty {throw StudyError("请先登录 Xtudy 后使用 AI 功能。")}
  switch action {
  case "cloudStatus","cloudSendCode","cloudRegister","cloudLogin","cloudLogout","cloudUsage","cloudBegin","cloudProfile":
   if ["cloudLogin","cloudRegister","cloudLogout"].contains(action) && analyzing {throw StudyError("请等待当前分析完成再切换账号。")};let result=try await CloudAccount.shared.call(action,args);providers.profiles.removeAll{$0.id==CloudAccount.providerID};if let p=CloudAccount.shared.profile{providers.profiles.append(p)};return result
  case "openExerciseConfig": throw StudyError("此版本默认使用 DeepSeek。")
  case "exerciseConfig": return exerciseConfiguration
  case "setExerciseConfig": exerciseConfiguration=args; event("exerciseConfig",args); return ["saved":true]
  case "generateExercises": return try await generateExercises(args)
  case "appInfo": return ["version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "", "build": Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""]
  case "checkUpdates": checkUpdates(); return ["stage":"checking", "message":"正在检查新版本…"]
  case "ready": webReady = true; if let pdf = pendingPDF { pendingPDF = nil; event("pdfImported", ["id": pdf.id, "name": pdf.name, "pageCount": pdf.pageCount]) }; return auth.status()
  case "deleteArchive":
   guard !analyzing else{throw StudyError("请等待当前分析完成。")};guard pdfWindow?.isVisible != true,annotationWindow?.isVisible != true else{throw StudyError("请先关闭原文窗口再删除归档。")};guard let kind=args["kind"] as? String,let target=args["id"] as? String else{throw StudyError("删除目标无效。")};let deleted=try deleteLibraryItem(root:directory,kind:kind,id:target);imports=deleted.imports;var response:[String:Any]=["state":deleted.state,"documentIDs":Array(imports.keys)];if let warning=deleted.warning{response["warning"]=warning};return response
  case "recentDocuments":
   let saved=(try? jsonObject(Data(contentsOf:directory.appendingPathComponent("study-state.json")))) ?? [:]
   let visible=visibleLibraryImports(imports,state:saved)
   let rows:[[String:Any]]=visible.compactMap { pdf in
    let file=directory.appendingPathComponent("PDFs/\(pdf.id).pdf");guard let attrs=try? FileManager.default.attributesOfItem(atPath:file.path) else{return nil}
    let date=pdf.importedAt ?? (attrs[.creationDate] as? Date ?? Date.distantPast).timeIntervalSince1970 * 1000
    return ["id":pdf.id,"name":pdf.name,"pageCount":pdf.pageCount,"importedAt":date]
   };return rows.sorted{($0["importedAt"] as? Double ?? 0)>($1["importedAt"] as? Double ?? 0)}
  case "documentPage": return try documentPage(args)
  case "sourcePreview": return try sourcePreview(args)
  case "pdfCover":
   guard let id=args["id"] as? String,UUID(uuidString:id) != nil,imports[id] != nil,let document=PDFDocument(url:directory.appendingPathComponent("PDFs/\(id).pdf")),let page=document.page(at:0),let tiff=page.thumbnail(of:NSSize(width:540,height:720),for:.cropBox).tiffRepresentation,let image=NSBitmapImageRep(data:tiff),let data=image.representation(using:.jpeg,properties:[.compressionFactor:0.82]) else{throw StudyError("无法读取PDF封面。")};return ["image":"data:image/jpeg;base64,"+data.base64EncodedString()]
  case "renameArchive":
   guard !analyzing,pdfWindow?.isVisible != true,annotationWindow?.isVisible != true else{throw StudyError("请先结束分析并关闭原文窗口。")};guard let kind=args["kind"] as? String,let id=args["id"] as? String,let name=args["name"] as? String else{throw StudyError("重命名参数无效。")};return ["state":try renameLibraryArchive(root:directory,kind:kind,id:id,name:name)]
  case "libraryInfo": return ["path":directory.path]
  case "chooseLibrary":
   guard !analyzing else{throw StudyError("请等待当前分析完成。")};if pdfWindow?.isVisible==true || annotationWindow?.isVisible==true{throw StudyError("请先关闭原文窗口再移动资料目录。")};let panel=NSOpenPanel();panel.title="选择资料归档保存目录";panel.canChooseDirectories=true;panel.canChooseFiles=false;panel.canCreateDirectories=true;guard panel.runModal() == .OK,let selected=panel.url else{return ["canceled":true]};directory=try relocateLibrary(root:directory,base:credentialsDirectory,selected:selected);return ["path":directory.path]
  case "saveState": guard let state = args["state"] as? String, state.utf8.count < 15_000_000, let data = state.data(using: .utf8), let object = try? jsonObject(data), object["courses"] is [[String: Any]] else { throw StudyError("学习记录格式无效。") }; try saveLibraryState(object,data:data,root:directory);let live=Set((object["courses"] as? [[String:Any]] ?? []).compactMap{$0["documentID"] as? String});var changed=false;for id in Array(imports.keys) where live.contains(id) && imports[id]?.analyzed != true{imports[id]?.analyzed=true;changed=true};if changed{try protectedWrite(JSONEncoder().encode(imports),to:directory.appendingPathComponent("pdf-index.json"))}; return ["saved": true]
  case "choosePDF": choosePDF(); return ["opened": true]
  case "showPDF": guard let id = args["id"] as? String, let page = args["page"] as? Int else { throw StudyError("原文页码无效。") }; try showPDF(id: id, page: page); return ["opened": true]
  case "providers": return providers.profiles.map(\.metadata)
  case "saveProvider": throw StudyError("此版本由 Xtudy 管理 AI 接口，不支持自定义配置。")
  case "showAnnotated": guard let id=args["courseID"] as? String else{throw StudyError("课程无效。")};try showAnnotated(courseID:id,blockID:args["blockID"] as? String);return ["opened":true]
  case "exportAnnotated": guard let id=args["courseID"] as? String else{throw StudyError("课程无效。")};try exportAnnotated(courseID:id);return ["opened":true]
  case "status": return auth.status()
  case "signIn": guard !analyzing else { throw StudyError("分析期间请勿切换账号。") }; try await auth.signIn(newAccount: args["newAccount"] as? Bool ?? false); return auth.status()
  case "cancelSignIn": auth.cancelSignIn(); return ["cancelled": true]
  case "switchAccount": guard !analyzing, let id = args["id"] as? String else { throw StudyError("请等待分析完成再切换账号。") }; try auth.switchAccount(id); return auth.status()
  case "signOut": guard !analyzing else { throw StudyError("请等待分析完成再退出。") }; try await auth.signOut(); return auth.status()
  case "models": return try await auth.models()
  case "usage": NSWorkspace.shared.open(URL(string: "https://chatgpt.com/settings/usage")!); return ["opened": true]
  case "cancelAnalysis": analyzeTask?.cancel(); return ["cancelled": true]
  case "analyze":
   guard !analyzing else { throw StudyError("当前已有分析正在进行。") }; analyzing = true; defer { analyzing = false; analyzeTask = nil }
   guard let model = args["model"] as? String else { throw StudyError("请选择模型。") }; let title = args["title"] as? String ?? ""; let text = args["text"] as? String ?? ""; let documentID = args["documentID"] as? String; var pages = [LecturePage]()
   let providerID=args["providerID"] as? String ?? "subscription"
   let profile=providers.profiles.first{$0.id==providerID};guard providerID=="subscription" || profile != nil else{throw StudyError("所选 AI 接口不存在，请重新选择。")}
   if profile==nil{_ = try await auth.accessToken()}
   if let id = documentID { guard imports[id] != nil, let start = args["start"] as? Int, let end = args["end"] as? Int else { throw StudyError("请重新导入 PDF 并选择页码。") }; let pdfURL = directory.appendingPathComponent("PDFs/\(id).pdf"); event("progress", ["message": "正在本机读取 PDF…"])
    pages = try await withCheckedThrowingContinuation { continuation in DispatchQueue.global(qos: .userInitiated).async { do { let result = try extractPDF(at: pdfURL, start: start, end: end) { current, total in Task { @MainActor in self.event("progress", ["message": "正在读取第 \(current) / \(total) 页，扫描页将自动识别文字…"]) } }; continuation.resume(returning: result) } catch { continuation.resume(throwing: error) } } }; try Task.checkCancellation()
   }
   event("progress", ["message": "正在读取完整原文结构，等待分析…"])
   var result: [String:Any]
   if args["mode"] as? String == "keywords" { result = try await keywordAnalyze(auth: auth, profile: profile, model: model, title: title, pages: pages, text: text, userLanguage: args["userLanguage"] as? String ?? "中文") { message in self.event("progress", ["message": message]) } } else { result = try await groundedAnalyze(auth: auth, profile: profile, model: model, title: title, pages: pages, text: text, pdfURL: documentID.map{directory.appendingPathComponent("PDFs/\($0).pdf")}, documentMode: args["documentMode"] as? String ?? "foreign", userLanguage: args["userLanguage"] as? String ?? "中文") { message in self.event("progress", ["message": message]) } }; try Task.checkCancellation(); if let id = documentID { result["documentID"] = id; result["pageRange"] = pages.map(\.number) }; return result
  default: throw StudyError("不支持的操作。")
  }
 }
 func reply(_ id: String, result: Any? = nil, error: String? = nil, target:WKWebView? = nil) { var envelope: [String: Any] = ["id": id]; if let error { envelope["error"] = error } else { envelope["result"] = result ?? [:] }; if let data = try? JSONSerialization.data(withJSONObject: envelope), let json = String(data: data, encoding: .utf8) { (target ?? web).evaluateJavaScript("window.studyReceive(\(json));", completionHandler: nil) } }
 func event(_ name: String, _ data: [String: Any]) { guard web != nil, let bytes = try? JSONSerialization.data(withJSONObject: ["name": name, "data": data]), let json = String(data: bytes, encoding: .utf8) else { return }; web.evaluateJavaScript("window.studyEvent?.(\(json));", completionHandler: nil) }
 func showAlert(_ text: String) { let alert = NSAlert(); alert.messageText = "Xtudy"; alert.informativeText = text; alert.runModal() }
}

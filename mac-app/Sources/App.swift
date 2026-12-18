import AppKit
import Sparkle
import WebKit
import PDFKit
import UniformTypeIdentifiers

final class StudyWebView: WKWebView {
 var onPDFDrop: (([URL]) -> Void)?
 override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation { let urls = sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []; return urls.contains { $0.pathExtension.lowercased() == "pdf" } ? .copy : [] }
 override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation { draggingEntered(sender) }
 override func prepareForDragOperation(_ sender: NSDraggingInfo) -> Bool { true }
 override func performDragOperation(_ sender: NSDraggingInfo) -> Bool { let urls = sender.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []; let pdfs = urls.filter { $0.pathExtension.lowercased() == "pdf" }; guard !pdfs.isEmpty else { return false }; onPDFDrop?(pdfs); return true }
}

@MainActor final class StudyApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate, SPUUpdaterDelegate {
 var updater: SPUUpdater!;var updateDriver:XtudyUpdateDriver!
 var exerciseConfigWindow:NSWindow?; var exerciseConfigWeb:WKWebView?; var exerciseConfiguration:[String:Any]=[:]
 var providers: ProviderStore!; var annotationWindow: NSWindow?; var annotationPDF: AnnotatedPDFView?; var annotationWeb: WKWebView?; var annotationCourse: [String:Any]?; var annotationJSON: String?; var window: NSWindow!; var web: StudyWebView!; var auth: ChatGPTAuth!; var directory: URL!; var credentialsDirectory: URL!; var resources: URL!; var imports = [String: ImportedPDF](); var pdfWindow: NSWindow?; var pdfView: PDFView?; var analyzeTask: Task<Void, Never>?; var documentTasks = [String: Task<Void, Never>](); var analyzing: Bool { analyzeTask != nil || !documentTasks.isEmpty }; var webReady = false; var importQueue = [(id: String, url: URL)](); var importingPDFs = false; var importEvents = [[String: Any]]()
 func applicationDidFinishLaunching(_ notification: Notification) {
  do { directory = try appDirectory(); credentialsDirectory = directory; auth = try ChatGPTAuth(directory: directory); providers = try ProviderStore(directory: directory); directory = try libraryRoot(base: credentialsDirectory); resources = Bundle.main.resourceURL!.resolvingSymlinksInPath().standardizedFileURL; let importURL = directory.appendingPathComponent("pdf-index.json"); if let data = try? Data(contentsOf: importURL) { imports = try JSONDecoder().decode([String: ImportedPDF].self, from: data) }; try FileManager.default.createDirectory(at: directory.appendingPathComponent("PDFs"), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700]) } catch { showAlert("无法读取本机学习记录：\(error.localizedDescription)"); NSApp.terminate(nil); return }
  updateDriver=XtudyUpdateDriver(owner:self);updater=SPUUpdater(hostBundle:Bundle.main,applicationBundle:Bundle.main,userDriver:updateDriver,delegate:self)
  do {try updater.start();updater.automaticallyChecksForUpdates=Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool != true;updater.automaticallyDownloadsUpdates=false;DispatchQueue.main.async { [weak self] in if Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool != true {self?.updater.checkForUpdatesInBackground()} }} catch { NSLog("Updater failed: %@",error.localizedDescription) }
  NSApp.setActivationPolicy(.regular); setupMenu()
  let config = WKWebViewConfiguration(); config.userContentController.add(self, name: "study"); config.preferences.javaScriptCanOpenWindowsAutomatically = false
  if let state = try? String(contentsOf: directory.appendingPathComponent("study-state.json"), encoding: .utf8), let data = try? JSONSerialization.data(withJSONObject: [state]), let encoded = String(data: data, encoding: .utf8) { config.userContentController.addUserScript(WKUserScript(source: "window.studySavedState=\(encoded)[0];", injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
  web = StudyWebView(frame: .zero, configuration: config); web.navigationDelegate = self; web.registerForDraggedTypes([.fileURL]); web.onPDFDrop = { [weak self] urls in self?.enqueuePDFs(urls) }
  window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 850), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false); window.title = "Xtudy Preview · 资料预习"; window.minSize = NSSize(width: 820, height: 600); window.contentView = web; window.delegate = self; window.isReleasedWhenClosed = false; window.center(); window.setFrameAutosaveName("LectureStudyMain"); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
  // WebKit's under-page color alone leaves an opaque white page base on macOS.
  web.underPageBackgroundColor = .clear
  let backgroundSetters = ["setDrawsBackground:", "_setDrawsBackground:"]
  if backgroundSetters.contains(where: { web.responds(to: NSSelectorFromString($0)) }) {
   web.setValue(false, forKey: "drawsBackground")
   window.isOpaque = false
   window.backgroundColor = .clear
  }
  web.loadFileURL(resources.appendingPathComponent("index.html"), allowingReadAccessTo: resources)
 }
 func windowDidExitFullScreen(_ notification: Notification) {
  event("readerFullscreenExited", [:])
 }
 func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
 func applicationWillTerminate(_ notification: Notification) { analyzeTask?.cancel(); documentTasks.values.forEach { $0.cancel() }; auth?.cancelSignIn() }
 func application(_ application: NSApplication, open urls: [URL]) { enqueuePDFs(urls.filter { $0.pathExtension.lowercased() == "pdf" }) }
 private func setupMenu() {
  let menu = NSMenu(); let appItem = NSMenuItem(); menu.addItem(appItem); let appMenu = NSMenu(); appItem.submenu = appMenu; appMenu.addItem(withTitle: "关于Xtudy", action: #selector(about), keyEquivalent: ""); appMenu.addItem(withTitle: "检查更新…", action: #selector(checkUpdates), keyEquivalent: "").target = self; appMenu.addItem(.separator()); appMenu.addItem(withTitle: "AI 与账号…", action: #selector(accountMenu), keyEquivalent: ",").target = self; appMenu.addItem(.separator()); appMenu.addItem(withTitle: "退出Xtudy", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
  let file = NSMenuItem(); menu.addItem(file); let fileMenu = NSMenu(title: "文件"); file.submenu = fileMenu; fileMenu.addItem(withTitle: "导入 PDF…", action: #selector(choosePDF), keyEquivalent: "o").target = self
  let edit = NSMenuItem(); menu.addItem(edit); let editMenu = NSMenu(title: "编辑"); edit.submenu = editMenu; editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z"); editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x"); editMenu.addItem(withTitle: "复制", action: #selector(NSText.copy(_:)), keyEquivalent: "c"); editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v"); editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
  let view = NSMenuItem(); menu.addItem(view); let viewMenu = NSMenu(title: "显示"); view.submenu = viewMenu; viewMenu.addItem(withTitle: "放大文字", action: #selector(zoomIn), keyEquivalent: "+").target = self; viewMenu.addItem(withTitle: "缩小文字", action: #selector(zoomOut), keyEquivalent: "-").target = self; NSApp.mainMenu = menu
 }
 @objc func checkUpdates() { if Bundle.main.infoDictionary?["XtudyLocalTest"] as? Bool == true { event("updateStatus",["message":"预览版使用独立安装包更新。"]); return };updater.checkForUpdates() }
 func updaterShouldPromptForPermissionToCheck(forUpdates updater: SPUUpdater) -> Bool { false }
 func updater(_ updater: SPUUpdater, didFindValidUpdate item: SUAppcastItem) { event("updateStatus", ["stage":"downloading", "message":"发现新版本，正在自动下载…"]) }
 func updater(_ updater: SPUUpdater, didDownloadUpdate item: SUAppcastItem) { event("updateStatus", ["stage":"ready", "message":"更新已下载，准备自动安装并重启"]) }

 func updaterDidNotFindUpdate(_ updater: SPUUpdater) { event("updateStatus", ["stage":"current", "message":"当前已是最新版本"]) }
 func updater(_ updater: SPUUpdater, didAbortWithError error: Error) { event("updateStatus", ["stage":"error", "message":"暂时无法检查或下载更新，稍后自动重试"]) }
 @objc func about() { NSApp.orderFrontStandardAboutPanel(options: [.applicationName: "Xtudy", .applicationVersion: Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "未知版本", .credits: NSAttributedString(string: "英文 PDF 讲义 · 中文预习 · ChatGPT 订阅登录")]) }
 @objc func accountMenu() { event("openAccounts", [:]) }
 @objc func zoomIn() { web.pageZoom = min(2, web.pageZoom + 0.1) }
 @objc func zoomOut() { web.pageZoom = max(0.8, web.pageZoom - 0.1) }
 @objc func choosePDF() {
  let panel = NSOpenPanel()
  panel.allowedContentTypes = [.pdf]
  panel.allowsMultipleSelection = true
  panel.canChooseDirectories = false
  panel.message = "选择一份或多份 PDF"
  panel.beginSheetModal(for: window) { [weak self] result in
   if result == .OK { self?.enqueuePDFs(panel.urls, fromPicker: true) }
  }
 }
 func enqueuePDFs(_ urls: [URL], fromPicker: Bool = false) {
  guard directory != nil, !urls.isEmpty else { return }
  let jobs = urls.map { (id: UUID().uuidString.lowercased(), url: $0) }
  importQueue.append(contentsOf: jobs)
  emitImport(["phase":"queued", "fromPicker":fromPicker, "items":jobs.map { ["id":$0.id, "name":$0.url.deletingPathExtension().lastPathComponent] }])
  guard !importingPDFs else { return }
  importingPDFs = true
  Task { await processPDFQueue() }
 }
 private func emitImport(_ data: [String: Any]) {
  if webReady { event("pdfImportQueue", data) } else { importEvents.append(data) }
 }
 private func processPDFQueue() async {
  defer { importingPDFs = false }
  while !importQueue.isEmpty {
   let job = importQueue.removeFirst()
   let name = job.url.deletingPathExtension().lastPathComponent
   let target = directory.appendingPathComponent("PDFs/\(job.id).pdf")
   emitImport(["phase":"copying", "id":job.id])
   do {
    let pageCount = try await Task.detached(priority: .userInitiated) {
     guard job.url.isFileURL, job.url.pathExtension.lowercased() == "pdf" else { throw StudyError("请选择 PDF 文件。") }
     let attrs = try FileManager.default.attributesOfItem(atPath: job.url.path)
     guard (attrs[.size] as? NSNumber)?.intValue ?? 0 <= 200 * 1024 * 1024 else { throw StudyError("PDF 大于200MB，请先压缩或拆分。") }
     guard let pdf = PDFDocument(url: job.url), !pdf.isLocked, pdf.pageCount > 0 else { throw StudyError("无法打开 PDF。密码保护的文件请先解锁。") }
     try FileManager.default.copyItem(at: job.url, to: target)
     try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: target.path)
     return pdf.pageCount
    }.value
    imports[job.id] = ImportedPDF(id: job.id, name: name, pageCount: pageCount, importedAt: Date().timeIntervalSince1970 * 1000)
    try protectedWrite(JSONEncoder().encode(imports), to: directory.appendingPathComponent("pdf-index.json"))
    emitImport(["phase":"ready", "id":job.id, "name":name, "pageCount":pageCount])
   } catch {
    imports.removeValue(forKey: job.id)
    try? FileManager.default.removeItem(at: target)
    emitImport(["phase":"failed", "id":job.id, "message":error.localizedDescription])
   }
  }
 }
 func showPDF(id: String, page: Int) throws {
  guard let metadata = imports[id], page >= 1, page <= metadata.pageCount, let document = PDFDocument(url: directory.appendingPathComponent("PDFs/\(id).pdf")), let destination = document.page(at: page - 1) else { throw StudyError("原文 PDF 或页码无法读取。") }
  if pdfWindow == nil { let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 780, height: 900), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false); w.isReleasedWhenClosed = false; let view = PDFView(frame: .zero); view.autoScales = true; view.displayMode = .singlePageContinuous; w.contentView = view; w.center(); pdfView = view; pdfWindow = w }
  pdfWindow?.title = "\(metadata.name) · 第 \(page) 页"; pdfView?.document = document; pdfView?.go(to: destination); pdfWindow?.makeKeyAndOrderFront(nil)
 }
 func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) { if let url = navigationAction.request.url, url.isFileURL, url.resolvingSymlinksInPath().standardizedFileURL.path.hasPrefix(resources.path + "/") { decisionHandler(.allow) } else { decisionHandler(.cancel) } }
 func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
  guard message.frameInfo.isMainFrame, let frameURL = message.frameInfo.request.url, frameURL.isFileURL, frameURL.resolvingSymlinksInPath().standardizedFileURL.path.hasPrefix(resources.path + "/"), let payload = message.body as? [String: Any], let id = payload["id"] as? String, UUID(uuidString: id) != nil, let action = payload["action"] as? String else { return }
  if message.webView === exerciseConfigWeb && !["exerciseConfig","setExerciseConfig","providers","models","signIn","saveProvider"].contains(action) { reply(id,error:"配置窗口不支持此操作。",target:message.webView); return }
  var args = payload["args"] as? [String: Any] ?? [:]
  let jobID = action == "analyze" ? (args["jobID"] as? String ?? id) : nil
  if let jobID {
   guard UUID(uuidString:jobID) != nil, documentTasks[jobID] == nil, documentTasks.count < 3, analyzeTask == nil else {
    reply(id,error:"分析任务已在运行或已达并行上限。",target:message.webView); return
   }
   if args["jobID"] != nil { args["jobID"] = jobID }
  }
  let exclusiveAnalysis=["generateExercises","lectureReview","sourceQuestion"].contains(action)
  if exclusiveAnalysis && analyzing {
   reply(id,error:"请等待当前文档分析完成。",target:message.webView); return
  }
  let task = Task { @MainActor in
   defer {
    if let jobID { self.documentTasks.removeValue(forKey:jobID) }
    if exclusiveAnalysis { self.analyzeTask = nil }
   }
   do {
    let result = try await self.perform(action,args:args)
    self.reply(id,result:result,target:message.webView)
   } catch {
    let cancelled = error is CancellationError || (error as NSError).code == NSURLErrorCancelled
    self.reply(id,error:cancelled ? "已取消本次分析，现有学习记录不受影响。" : error.localizedDescription,target:message.webView)
   }
  }
  if let jobID { documentTasks[jobID] = task }
  if exclusiveAnalysis { analyzeTask = task }
 }
 func perform(_ action: String, args: [String: Any]) async throws -> Any {
  var args=args
  if action == "generateExercises" {
   args["providerID"]=CloudAccount.providerID
   args["model"]=CloudAccount.shared.model
   guard !CloudAccount.shared.token.isEmpty else { throw StudyError("请先登录 Xtudy 后使用 AI 功能。") }
  }
  switch action {
  case "cloudRecoveryCode","cloudRecoverPassword","cloudStatus","cloudSendCode","cloudRegister","cloudLogin","cloudLogout","cloudUsage","cloudBegin","cloudProfile":
   if ["cloudLogin","cloudRegister","cloudLogout"].contains(action) && analyzing {throw StudyError("请等待当前分析完成再切换账号。")};let result=try await CloudAccount.shared.call(action,args);providers.profiles.removeAll{$0.id==CloudAccount.providerID};if let p=CloudAccount.shared.profile{providers.profiles.append(p)};return result
  case "openExerciseConfig": throw StudyError("此版本默认使用 DeepSeek。")
  case "exerciseConfig": return exerciseConfiguration
  case "setExerciseConfig": exerciseConfiguration=args; event("exerciseConfig",args); return ["saved":true]
  case "generateExercises": return try await generateExercises(args)
  case "appInfo": return ["version": Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "", "build": Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? ""]
  case "checkUpdates": checkUpdates(); return ["stage":"checking", "message":"正在检查新版本…"]
  case "ready":
   webReady = true
   let saved = (try? jsonObject(Data(contentsOf: directory.appendingPathComponent("study-state.json")))) ?? [:]
   let filed = Set((saved["courses"] as? [[String: Any]] ?? []).compactMap { $0["documentID"] as? String })
   let pending = imports.values.filter {
    $0.analyzed != true && !filed.contains($0.id) && FileManager.default.fileExists(atPath: directory.appendingPathComponent("PDFs/\($0.id).pdf").path)
   }.sorted { ($0.importedAt ?? 0) < ($1.importedAt ?? 0) }
   if !pending.isEmpty {
    event("pdfImportQueue", ["phase":"restored","items":pending.map { ["id":$0.id,"name":$0.name,"pageCount":$0.pageCount] }])
   }
   for data in importEvents { event("pdfImportQueue", data) }
   importEvents.removeAll()
   return auth.status()
  case "deleteArchive":
   guard !analyzing, !importingPDFs else{throw StudyError("请等待当前分析和导入完成。")};guard pdfWindow?.isVisible != true,annotationWindow?.isVisible != true else{throw StudyError("请先关闭原文窗口再删除归档。")};guard let kind=args["kind"] as? String,let target=args["id"] as? String else{throw StudyError("删除目标无效。")};let deleted=try deleteLibraryItem(root:directory,kind:kind,id:target);imports=deleted.imports;var response:[String:Any]=["state":deleted.state,"documentIDs":Array(imports.keys)];if let warning=deleted.warning{response["warning"]=warning};return response
  case "recentDocuments":
   let saved=(try? jsonObject(Data(contentsOf:directory.appendingPathComponent("study-state.json")))) ?? [:]
   let visible=visibleLibraryImports(imports,state:saved)
   let rows:[[String:Any]]=visible.compactMap { pdf in
    let file=directory.appendingPathComponent("PDFs/\(pdf.id).pdf");guard let attrs=try? FileManager.default.attributesOfItem(atPath:file.path) else{return nil}
    let date=pdf.importedAt ?? (attrs[.creationDate] as? Date ?? Date.distantPast).timeIntervalSince1970 * 1000
    return ["id":pdf.id,"name":pdf.name,"pageCount":pdf.pageCount,"importedAt":date]
   };return rows.sorted{($0["importedAt"] as? Double ?? 0)>($1["importedAt"] as? Double ?? 0)}
  case "saveReviewKit":
   guard let html=args["html"] as? String,html.utf8.count<=2_000_000 else {throw StudyError("复习包内容过多。")}
   let panel=NSSavePanel();panel.allowedContentTypes=[.html];panel.nameFieldStringValue="Xtudy-离线复习.html"
   guard panel.runModal() == .OK,let url=panel.url else{return ["canceled":true]}
   try protectedWrite(Data(html.utf8),to:url)
   return ["saved":true]
  case "sourceQuestion": return try await askSourceQuestion(args)
  case "lectureReview": return try await generateLectureReview(args)
  case "chooseLectureExamStyle": return try await chooseLectureExamStyle()
  case "exportLectureExam": return try await exportLectureExam(args)
  case "documentIndex", "lectureProgressSource":
   guard let id=args["documentID"] as? String, UUID(uuidString:id) != nil, let imported=imports[id] else {
    throw StudyError("原始讲义已不存在或无法读取。")
   }
   let url=directory.appendingPathComponent("PDFs/\(id).pdf")
   let result=try await Task.detached(priority:.userInitiated){
    try originalLecturePages(at:url)
   }.value
   return ["name":imported.name,"pages":result.map{["number":$0.number,"text":$0.text]}]
  case "documentPage": return try documentPage(args)
  case "sourcePreview": return try sourcePreview(args)
  case "pdfCover":
   guard let id=args["id"] as? String,UUID(uuidString:id) != nil,imports[id] != nil,let document=PDFDocument(url:directory.appendingPathComponent("PDFs/\(id).pdf")),let page=document.page(at:0),let tiff=page.thumbnail(of:NSSize(width:540,height:720),for:.cropBox).tiffRepresentation,let image=NSBitmapImageRep(data:tiff),let data=image.representation(using:.jpeg,properties:[.compressionFactor:0.82]) else{throw StudyError("无法读取PDF封面。")};return ["image":"data:image/jpeg;base64,"+data.base64EncodedString()]
  case "renameArchive":
   guard !analyzing,pdfWindow?.isVisible != true,annotationWindow?.isVisible != true else{throw StudyError("请先结束分析并关闭原文窗口。")};guard let kind=args["kind"] as? String,let id=args["id"] as? String,let name=args["name"] as? String else{throw StudyError("重命名参数无效。")};return ["state":try renameLibraryArchive(root:directory,kind:kind,id:id,name:name)]
  case "backupLibrary", "restoreLibraryCopy":
   guard !analyzing, !importingPDFs else { throw StudyError("请等待导入和分析完成。") }
   let restore = action == "restoreLibraryCopy"
   let panel = NSOpenPanel()
   panel.canChooseDirectories = true
   panel.canChooseFiles = false
   panel.title = restore ? "选择 Xtudy 备份文件夹" : "选择备份保存位置"
   guard panel.runModal() == .OK, let url = panel.url else { return ["canceled":true] }
   let folder = (restore ? credentialsDirectory : url).appendingPathComponent("Xtudy-Library-" + UUID().uuidString)
   try copyStudyBackup(from:restore ? url : directory,to:folder)
   if restore { try protectedWrite(JSONSerialization.data(withJSONObject:["path":folder.path]),to:credentialsDirectory.appendingPathComponent("library-location.json")) }
   return ["path":folder.path]
  case "libraryInfo": return ["path":directory.path]
  case "chooseLibrary":
   guard !analyzing, !importingPDFs else{throw StudyError("请等待当前分析和导入完成。")};if pdfWindow?.isVisible==true || annotationWindow?.isVisible==true{throw StudyError("请先关闭原文窗口再移动资料目录。")};let panel=NSOpenPanel();panel.title="选择资料归档保存目录";panel.canChooseDirectories=true;panel.canChooseFiles=false;panel.canCreateDirectories=true;guard panel.runModal() == .OK,let selected=panel.url else{return ["canceled":true]};directory=try relocateLibrary(root:directory,base:credentialsDirectory,selected:selected);return ["path":directory.path]
  case "saveState": guard let state = args["state"] as? String, state.utf8.count < 15_000_000, let data = state.data(using: .utf8), let object = try? jsonObject(data), object["courses"] is [[String: Any]] else { throw StudyError("学习记录格式无效。") }; try saveLibraryState(object,data:data,root:directory);let live=Set((object["courses"] as? [[String:Any]] ?? []).compactMap{$0["documentID"] as? String});var changed=false;for id in Array(imports.keys) where live.contains(id) && imports[id]?.analyzed != true{imports[id]?.analyzed=true;changed=true};if changed{try protectedWrite(JSONEncoder().encode(imports),to:directory.appendingPathComponent("pdf-index.json"))}; return ["saved": true]
  case "workspaceBackdrop":
   guard let amount = args["transparency"] as? Double, amount.isFinite, (0...100).contains(amount) else {
    throw StudyError("背景透明度无效。")
   }
   let dark = args["dark"] as? Bool == true
   let canvas = dark ? NSColor(srgbRed: 17/255, green: 23/255, blue: 34/255, alpha: 1)
                     : NSColor(srgbRed: 244/255, green: 246/255, blue: 250/255, alpha: 1)
   window.titlebarAppearsTransparent = amount > 0
   window.backgroundColor = canvas.withAlphaComponent(1 - amount / 100)
   return ["applied": true]
  case "readerFullscreen":
   if let enabled = args["enabled"] as? Bool, window.styleMask.contains(.fullScreen) != enabled {
    window.toggleFullScreen(nil)
   }
   return ["accepted":true]
  case "removePendingPDF":
   guard let id=args["id"] as? String, UUID(uuidString:id) != nil,
    let pdf=imports[id], pdf.analyzed != true else { throw StudyError("这份资料已分析或已移除。") }
   guard !analyzing else { throw StudyError("请等分析结束后再删除导入副本。") }
   let state=(try? jsonObject(Data(contentsOf:directory.appendingPathComponent("study-state.json")))) ?? [:]
   guard !(state["courses"] as? [[String:Any]] ?? []).contains(where:{$0["documentID"] as? String == id}) else {
    throw StudyError("这份资料已有学习记录，请从资料菜单管理。")
   }
   let file=directory.appendingPathComponent("PDFs/\(id).pdf")
   let staged=file.deletingLastPathComponent().appendingPathComponent(".removed-\(UUID().uuidString)")
   let fm=FileManager.default
   let exists=fm.fileExists(atPath:file.path)
   if exists { try fm.moveItem(at:file,to:staged) }
   var updated=imports
   updated.removeValue(forKey:id)
   do { try protectedWrite(JSONEncoder().encode(updated),to:directory.appendingPathComponent("pdf-index.json")) }
   catch {
    if exists { try fm.moveItem(at:staged,to:file) }
    throw error
   }
   imports=updated
   if exists { try? fm.removeItem(at:staged) }
   return ["removed":true]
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
  case "cancelAnalysis":
   if let jobID=args["jobID"] as? String { documentTasks[jobID]?.cancel() }
   else if documentTasks.count == 1 { documentTasks.values.first?.cancel() }
   else { analyzeTask?.cancel() }
   return ["cancelled":true]
  case "analysisHistory":
   return AnalysisRecord.history(directory: directory)
  case "analyze":
   let record = try AnalysisRecord(directory: directory, args: args)
   do {
   guard let model = args["model"] as? String else { throw StudyError("请选择模型。") }; let title = args["title"] as? String ?? ""; let text = args["text"] as? String ?? ""; let documentID = args["documentID"] as? String; var pages = [LecturePage]()
   let providerID=args["providerID"] as? String ?? "subscription"
   let profile: AIProfile?
   if providerID == CloudAccount.providerID {
    guard let managed=CloudAccount.shared.profile(taskID:UUID().uuidString) else { throw StudyError("请先登录 Xtudy 后使用 AI 功能。") }
    profile=managed
   } else if providerID == "subscription" {
    profile=nil
   } else {
    throw StudyError("所选 AI 接口不存在，请重新选择。")
   }
   let progress: (String) -> Void = { message in
    if let jobID=args["jobID"] as? String { self.event("analysisProgress",["jobID":jobID,"message":message]) }
    else { self.event("progress",["message":message]) }
   }
   if profile==nil{_ = try await auth.accessToken()}
   if let id = documentID { guard imports[id] != nil, let start = args["start"] as? Int, let end = args["end"] as? Int else { throw StudyError("请重新导入 PDF 并选择页码。") }; let pdfURL = directory.appendingPathComponent("PDFs/\(id).pdf"); progress("正在本机读取 PDF…")
    pages = try await withCheckedThrowingContinuation { continuation in DispatchQueue.global(qos: .userInitiated).async { do { let result = try extractPDF(at: pdfURL, start: start, end: end) { current, total in Task { @MainActor in progress("正在读取第 \(current) / \(total) 页，扫描页将自动识别文字…") } }; continuation.resume(returning: result) } catch { continuation.resume(throwing: error) } } }; try Task.checkCancellation()
   }
   progress("正在读取完整原文结构，等待分析…")
   var result: [String:Any]
   if args["mode"] as? String == "keywords" { result = try await keywordAnalyze(auth: auth, profile: profile, model: model, title: title, pages: pages, text: text, userLanguage: args["userLanguage"] as? String ?? "中文") { message in progress(message) } } else { result = try await groundedAnalyze(auth: auth, profile: profile, model: model, title: title, pages: pages, text: text, pdfURL: documentID.map{directory.appendingPathComponent("PDFs/\($0).pdf")}, documentMode: args["documentMode"] as? String ?? "foreign", userLanguage: args["userLanguage"] as? String ?? "中文", record: record) { message in progress(message) } }; try Task.checkCancellation(); if let id = documentID { result["documentID"] = id; result["pageRange"] = pages.map(\.number) }
   try record.note("分析结果已生成", state: "completed")
   record.clearCheckpoint()
   return result
   } catch {
    try? record.note(Task.isCancelled ? "分析已取消" : error.localizedDescription, state: Task.isCancelled ? "cancelled" : "failed")
    throw error
   }
  default: throw StudyError("不支持的操作。")
  }
 }
 func reply(_ id: String, result: Any? = nil, error: String? = nil, target:WKWebView? = nil) { var envelope: [String: Any] = ["id": id]; if let error { envelope["error"] = error } else { envelope["result"] = result ?? [:] }; if let data = try? JSONSerialization.data(withJSONObject: envelope), let json = String(data: data, encoding: .utf8) { (target ?? web).evaluateJavaScript("window.studyReceive(\(json));", completionHandler: nil) } }
 func event(_ name: String, _ data: [String: Any]) { guard web != nil, let bytes = try? JSONSerialization.data(withJSONObject: ["name": name, "data": data]), let json = String(data: bytes, encoding: .utf8) else { return }; web.evaluateJavaScript("window.studyEvent?.(\(json));", completionHandler: nil) }
 func showAlert(_ text: String) { let alert = NSAlert(); alert.messageText = "Xtudy"; alert.informativeText = text; alert.runModal() }
}

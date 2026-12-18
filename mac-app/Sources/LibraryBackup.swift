import Foundation

// Rebuild derived archive folders from the saved library. Only indexed PDFs
// and learning records belong in a portable backup.
func copyStudyBackup(from source: URL, to destination: URL) throws {
 let fm = FileManager.default
 let source = source.resolvingSymlinksInPath().standardizedFileURL
 func readURL(_ name: String) throws -> URL {
  let url = source.appendingPathComponent(name)
  guard url.resolvingSymlinksInPath().standardizedFileURL.path == url.standardizedFileURL.path else {
   throw StudyError("备份中包含外部文件引用。")
  }
  return url
 }
 let data = try Data(contentsOf: readURL("study-state.json"))
 let state = try jsonObject(data)
 guard data.count < 15_000_000, let courses = state["courses"] as? [[String:Any]] else { throw StudyError("无效的学习记录。") }
 _ = try libraryArchiveLayout(state)
 _ = try libraryDictionaryLayout(state)
 let index = try readURL("pdf-index.json")
 let records = fm.fileExists(atPath:index.path) ? try JSONDecoder().decode([String:ImportedPDF].self, from: Data(contentsOf:index)) : [:]
 let required = courses.compactMap { $0["documentID"] as? String }
 guard required.allSatisfy({records[$0] != nil}) else { throw StudyError("备份缺少讲义对应的 PDF 索引。") }
 let stage = destination.deletingLastPathComponent().appendingPathComponent(".xtudy-" + UUID().uuidString)
 try fm.createDirectory(at:stage, withIntermediateDirectories:false, attributes:[.posixPermissions:0o700])
 defer { try? fm.removeItem(at:stage) }
 try fm.createDirectory(at:stage.appendingPathComponent("PDFs"), withIntermediateDirectories:false)
 for (id,record) in records {
  guard UUID(uuidString:id) != nil, record.id == id else { throw StudyError("PDF 索引无效。") }
  let name = "PDFs/" + id + ".pdf"
  try fm.copyItem(at:readURL(name), to:stage.appendingPathComponent(name))
 }
 try protectedWrite(JSONEncoder().encode(records), to:stage.appendingPathComponent("pdf-index.json"))
 try saveLibraryState(state,data:data,root:stage)
 try fm.moveItem(at:stage,to:destination)
}

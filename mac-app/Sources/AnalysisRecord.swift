import Foundation
import CryptoKit

@MainActor final class AnalysisRecord {
 private let logURL: URL
 private let checkpointURL: URL
 private(set) var checkpoint: [String: Any]
 private var log: [String: Any]

 static func folder(_ directory: URL) -> URL {
  directory.appendingPathComponent("AnalysisRecords", isDirectory: true)
 }

 init(directory: URL, args: [String: Any]) throws {
  let folder = Self.folder(directory)
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
  let settings = args.filter { ["documentID","start","end","text","title","model","providerID","mode","documentMode","userLanguage"].contains($0.key) }
  let bytes = try JSONSerialization.data(withJSONObject: settings, options: .sortedKeys)
  let fingerprint = SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
  let id = (args["jobID"] as? String).flatMap(UUID.init(uuidString:))?.uuidString ?? UUID().uuidString
  logURL = folder.appendingPathComponent(id + ".json")
  checkpointURL = folder.appendingPathComponent(fingerprint + ".checkpoint")
  checkpoint = Self.read(checkpointURL) ?? [:]
  log = Self.read(logURL) ?? ["id": id, "title": args["title"] as? String ?? "", "entries": [[String: Any]]()]
  try note(checkpoint.isEmpty ? "开始分析" : "继续分析，读取已保存的结果", state: "running")
 }

 private static func read(_ url: URL) -> [String: Any]? {
  guard let data = try? Data(contentsOf: url) else { return nil }
  return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
 }

 static func history(directory: URL) -> [[String: Any]] {
  let files = (try? FileManager.default.contentsOfDirectory(at: folder(directory), includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
  return files.filter { $0.pathExtension == "json" }.sorted {
   let first = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
   let second = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
   return first > second
  }.prefix(100).compactMap(read)
 }

 func note(_ message: String, state: String = "running") throws {
  let time = Date().timeIntervalSince1970 * 1000
  var entries = log["entries"] as? [[String: Any]] ?? []
  entries.append(["time": time, "message": message])
  log["entries"] = entries
  log["state"] = state
  try JSONSerialization.data(withJSONObject: log).write(to: logURL, options: .atomic)
 }

 func save(_ value: Any, for key: String) throws {
  checkpoint[key] = value
  try JSONSerialization.data(withJSONObject: checkpoint).write(to: checkpointURL, options: .atomic)
 }

 func clearCheckpoint() {
  try? FileManager.default.removeItem(at: checkpointURL)
 }
}

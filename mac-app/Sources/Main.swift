import AppKit
@main @MainActor struct Launcher {
 static func main() async {
  if CommandLine.arguments.contains("--refresh-regression-annotations") {do{try refreshRegressionAnnotations();exit(0)}catch{fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}}
  if CommandLine.arguments.contains("--live-regression") {do{try await liveRegression();exit(0)}catch{fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}}
  if CommandLine.arguments.contains("--plan-repair-test") {do{try await planRepairTest();try await explanationRepairTest();exit(0)}catch{fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}}
  if CommandLine.arguments.contains("--integration-test") {do{try await integrationTest();exit(0)}catch{fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}}
  if let flag=CommandLine.arguments.firstIndex(of:"--exam-export-test"),CommandLine.arguments.indices.contains(flag+1) {
   do {try await testExamPDFExport(to:URL(fileURLWithPath:CommandLine.arguments[flag+1]));exit(0)}
   catch {fputs("FAIL: \(error.localizedDescription)\n",stderr);exit(1)}
  }
  if CommandLine.arguments.contains("--self-test") { do { try selfTest(); exit(0) } catch { fputs("FAIL: \(error.localizedDescription)\n", stderr); exit(1) } }
  let application = NSApplication.shared; let delegate = StudyApp(); application.delegate = delegate
  withExtendedLifetime(delegate) { application.run() }
 }
}

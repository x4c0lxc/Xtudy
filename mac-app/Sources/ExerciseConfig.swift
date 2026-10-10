import AppKit
import WebKit
extension StudyApp {
 func openExerciseConfig(_ args:[String:Any]) throws {
  exerciseConfiguration=args
  if let w=exerciseConfigWindow {w.makeKeyAndOrderFront(nil);return}
  let configuration=WKWebViewConfiguration();configuration.userContentController.add(self,name:"study")
  let view=WKWebView(frame:.zero,configuration:configuration);view.navigationDelegate=self
  let w=NSWindow(contentRect:NSRect(x:0,y:0,width:580,height:760),styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false);w.isReleasedWhenClosed=false;w.title="Xtudy · 习题 AI 配置";w.contentView=view;w.center();exerciseConfigWindow=w;exerciseConfigWeb=view
  view.loadFileURL(resources.appendingPathComponent("exercise-config.html"),allowingReadAccessTo:resources);w.makeKeyAndOrderFront(nil)
 }
}

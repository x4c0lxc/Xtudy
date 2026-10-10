import AppKit
import Sparkle
import WebKit
@MainActor final class XtudyUpdateDriver:NSObject,SPUUserDriver {
 weak var owner:StudyApp?;var panel:NSWindow?;let label=NSTextField(labelWithString:"");let progress=NSProgressIndicator();var expected:UInt64=0,received:UInt64=0;var install:(()->Void)?;var timer:Timer?;var installing=false
 init(owner:StudyApp){self.owner=owner;super.init()}
 func show(_ message:String,fraction:Double?=nil){if panel==nil{let w=NSWindow(contentRect:NSRect(x:0,y:0,width:460,height:230),styleMask:[.titled,.closable,.miniaturizable],backing:.buffered,defer:false);w.title="Xtudy 更新器";w.isReleasedWhenClosed=false;let title=NSTextField(labelWithString:"Xtudy 更新器");title.font = .boldSystemFont(ofSize:24);title.frame=NSRect(x:28,y:168,width:400,height:35);label.frame=NSRect(x:28,y:110,width:400,height:45);label.lineBreakMode = .byWordWrapping;progress.frame=NSRect(x:28,y:78,width:400,height:14);progress.minValue=0;progress.maxValue=1;let hint=NSTextField(wrappingLabelWithString:"从 GitHub 下载并校验，完成后自动安装并重启。学习记录与 AI 配置会保留。");hint.frame=NSRect(x:28,y:18,width:400,height:45);hint.font = .systemFont(ofSize:12);hint.textColor = .secondaryLabelColor;[title,label,progress,hint].forEach{w.contentView?.addSubview($0)};w.center();panel=w};label.stringValue=message;progress.isIndeterminate=fraction==nil;if let fraction{progress.stopAnimation(nil);progress.doubleValue=fraction}else{progress.startAnimation(nil)};panel?.makeKeyAndOrderFront(nil)}
 func show(_ request:SPUUpdatePermissionRequest,reply:@escaping(SUUpdatePermissionResponse)->Void){reply(SUUpdatePermissionResponse(automaticUpdateChecks:true,sendSystemProfile:false))}
 func showUserInitiatedUpdateCheck(cancellation:@escaping()->Void){show("正在检查新版本…")}
 func showUpdateFound(with appcastItem:SUAppcastItem,state:SPUUserUpdateState,reply:@escaping(SPUUserUpdateChoice)->Void){show("发现 \(appcastItem.displayVersionString)，正在下载…");reply(.install)}
 func showUpdateReleaseNotes(with downloadData:SPUDownloadData){}
 func showUpdateReleaseNotesFailedToDownloadWithError(_ error:Error){}
 func showUpdateNotFoundWithError(_ error:Error,acknowledgement:@escaping()->Void){panel?.orderOut(nil);acknowledgement()}
 func showUpdaterError(_ error:Error,acknowledgement:@escaping()->Void){show("更新失败：\(error.localizedDescription)。可在设置中重新检查更新。");acknowledgement()}
 func showDownloadInitiated(cancellation:@escaping()->Void){expected=0;received=0;show("正在下载新版本…")}
 func showDownloadDidReceiveExpectedContentLength(_ expectedContentLength:UInt64){expected=expectedContentLength}
 func showDownloadDidReceiveData(ofLength length:UInt64){received+=length;show("正在下载新版本…",fraction:expected>0 ? min(1,Double(received)/Double(expected)):nil)}
 func showDownloadDidStartExtractingUpdate(){show("正在校验并解压更新…")}
 func showExtractionReceivedProgress(_ progress:Double){show("正在解压更新…",fraction:progress)}
 func showReady(toInstallAndRelaunch reply:@escaping(SPUUserUpdateChoice)->Void){install={reply(.install)};attemptInstall()}
 func attemptInstall(){guard let install,!installing else{return};if owner?.analyzing==true{show("更新已下载，当前分析完成后自动安装…");if timer==nil{timer=Timer.scheduledTimer(withTimeInterval:1,repeats:true){[weak self]_ in Task{@MainActor in self?.attemptInstall()}}};return};timer?.invalidate();timer=nil;installing=true;show("正在保存学习记录…");Task{@MainActor in do{if let owner,owner.webReady{let result=try await owner.web.callAsyncJavaScript("return await persist()",arguments:[:],in:nil,contentWorld:.page);guard let saved=result as? [String:Any],saved["saved"] as? Bool==true else{throw StudyError("更新前保存失败。")}};installing=false;if owner?.analyzing==true{attemptInstall();return};self.install=nil;show("正在安装更新，即将重新启动…");install()}catch{installing=false;self.install=nil;show("学习记录保存失败，暂未安装更新。请检查保存目录后在设置中重试。")}}}
 func showInstallingUpdate(withApplicationTerminated applicationTerminated:Bool,retryTerminatingApplication:@escaping()->Void){show("正在安装更新，即将重新启动…")}
 func showUpdateInstalledAndRelaunched(_ relaunched:Bool,acknowledgement:@escaping()->Void){panel?.orderOut(nil);acknowledgement()}
 func dismissUpdateInstallation(){panel?.orderOut(nil)}
}

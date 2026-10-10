#!/usr/bin/env python3
"""Upload verified build artifacts to a draft release; --publish makes it public."""
import pathlib,subprocess,json,hashlib,urllib.parse,plistlib,sys,shutil,os,tempfile
root=pathlib.Path(__file__).resolve().parent.parent
cli=os.environ.get('LECTURE_GH_CLI') or shutil.which('gh')
if not cli:sys.exit('Install GitHub CLI and run gh auth login first.')
repo='x4c0lxc/lecture-study-releases'
def gh(*args):return subprocess.check_output([cli,*args],text=True).strip()
version=json.loads((root/'windows-app/package.json').read_text())['version']
assert plistlib.loads((root/'mac-app/Info.plist').read_bytes())['CFBundleShortVersionString']==version
win=root/'windows-app/output';mac=root/f'mac-app/output/updates-{version}'
files={f'Xtudy-{version}-Windows-x64-Setup.exe':win/f'Xtudy-{version}-Windows-x64-Setup.exe',f'Xtudy-{version}-Windows-x64-Setup.exe.blockmap':win/f'Xtudy-{version}-Windows-x64-Setup.exe.blockmap','latest.yml':win/'latest.yml',f'Xtudy-{version}-Mac-AppleSilicon.dmg':mac/f'Xtudy-{version}-Mac-AppleSilicon.dmg','appcast.xml':mac/'appcast.xml','UserGuide-zh-CN.md':root/'docs/课前-用户使用指南.md'}
assert all(p.is_file() for p in files.values()),'Build both applications and generate signed appcast first.'
output=root/'output';output.mkdir(exist_ok=True)
sums=output/f'SHA256SUMS-{version}.txt';sums.write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+name+'\n' for name,p in files.items()));files['SHA256SUMS.txt']=sums
notes=output/f'release-{version}.md';notes.write_text(f'Xtudy {version}：新增习题模块，复用预习资料树与内嵌 PDF，点击蓝色板块，依据原文和已有预习注解生成入门4题、中等2题、进阶1题；按难度分类，中等/进阶默认折叠，可按指定数量继续生成，答案弹窗显示。题目按资料与板块保存在本地。独立 AI 配置窗口支持订阅与 API。\n\n两端每次启动检测 GitHub 新版本，有更新即显示独立更新器，自动下载、校验、安装并重启，正在分析时等待任务完成。旧版本仍用原有方式升级到0.8.0。\n\nWindows 10/11 x64 / Mac Apple Silicon。保留学习记录和 AI 配置。Windows 已完成构建与自动检查，尚未在真实 Windows 设备执行安装及更新测试。\n\n安装包、更新清单、用户指南和校验文件见附件。Mac 更新包有 Sparkle EdDSA 签名；Windows 尚未商业代码签名，Mac 尚未 Apple 公证。\n')
probe=subprocess.run([cli,'release','view','v'+version,'--repo',repo,'--json','apiUrl,isDraft'],capture_output=True,text=True)
if probe.returncode:
 gh('release','create','v'+version,'--repo',repo,'--title','Xtudy '+version,'--notes-file',str(notes),'--target','main','--draft')
 probe=subprocess.run([cli,'release','view','v'+version,'--repo',repo,'--json','apiUrl,isDraft'],check=True,capture_output=True,text=True)
info=json.loads(probe.stdout)
refresh_docs='--refresh-docs' in sys.argv
assert info['isDraft'] or refresh_docs,'Refusing to overwrite an already published release.'
if refresh_docs:files={k:v for k,v in files.items() if k in ('UserGuide-zh-CN.md','SHA256SUMS.txt')}
release={'id':info['apiUrl'].rsplit('/',1)[-1]}
token=gh('auth','token')
for name,p in files.items():
 assets=json.loads(gh('release','view','v'+version,'--repo',repo,'--json','assets'))['assets']
 for a in assets:
  if a['name']==name:gh('api','--method','DELETE',a['apiUrl'].replace('https://api.github.com/',''))
 url=f'https://uploads.github.com/repos/{repo}/releases/{release["id"]}/assets?name='+urllib.parse.quote(name)
 config='header = "Authorization: Bearer '+token+'"\n'
 result=subprocess.run(['curl','--http1.1','--silent','--show-error','--fail-with-body','--connect-timeout','20','--max-time','600','--config','-','--header','Content-Type: application/octet-stream','--data-binary','@'+str(p),url],input=config,text=True,capture_output=True)
 if result.returncode:
  print('Direct upload connection failed; retrying with GitHub CLI:',name,flush=True)
  with tempfile.TemporaryDirectory(prefix='xtudy-release-') as stage:
   upload=pathlib.Path(stage)/name;shutil.copyfile(p,upload)
   gh('release','upload','v'+version,'--repo',repo,str(upload),'--clobber')
  uploaded=json.loads(gh('api',f'repos/{repo}/releases/{release["id"]}/assets'))
  a=next(asset for asset in uploaded if asset['name']==name)
 else:a=json.loads(result.stdout)
 assert a['name']==name and a['size']==p.stat().st_size and a['digest']=='sha256:'+hashlib.sha256(p.read_bytes()).hexdigest()
 print('Verified upload:',name,flush=True)
if '--publish' in sys.argv:print(gh('release','edit','v'+version,'--repo',repo,'--draft=false','--latest'))
elif refresh_docs:print('Updated user guide and checksums; installer and update manifests retained.')
else:print('Draft uploaded; review before publishing.')

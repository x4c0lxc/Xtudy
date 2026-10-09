#!/usr/bin/env python3
"""Upload verified build artifacts to a draft release; --publish makes it public."""
import pathlib,subprocess,json,hashlib,urllib.parse,plistlib,sys,shutil,os
root=pathlib.Path(__file__).resolve().parent.parent
cli=os.environ.get('LECTURE_GH_CLI') or shutil.which('gh')
if not cli:sys.exit('Install GitHub CLI and run gh auth login first.')
repo='x4c0lxc/lecture-study-releases'
def gh(*args):return subprocess.check_output([cli,*args],text=True).strip()
version=json.loads((root/'windows-app/package.json').read_text())['version']
assert plistlib.loads((root/'mac-app/Info.plist').read_bytes())['CFBundleShortVersionString']==version
win=root/'windows-app/output';mac=root/f'mac-app/output/updates-{version}'
files={f'LectureStudy-{version}-Windows-x64-Setup.exe':win/f'LectureStudy-{version}-Windows-x64-Setup.exe',f'LectureStudy-{version}-Windows-x64-Setup.exe.blockmap':win/f'LectureStudy-{version}-Windows-x64-Setup.exe.blockmap','latest.yml':win/'latest.yml',f'LectureStudy-{version}-Mac-AppleSilicon.dmg':mac/f'LectureStudy-{version}-Mac-AppleSilicon.dmg','appcast.xml':mac/'appcast.xml','UserGuide-zh-CN.md':root/'docs/课前-用户使用指南.md'}
assert all(p.is_file() for p in files.values()),'Build both applications and generate signed appcast first.'
output=root/'output';output.mkdir(exist_ok=True)
sums=output/f'SHA256SUMS-{version}.txt';sums.write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+name+'\n' for name,p in files.items()));files['SHA256SUMS.txt']=sums
notes=output/f'release-{version}.md';notes.write_text(f'课前 {version}：新增设置页、主题预览、四家 API 快捷接入、用户语言资料模式、嵌套归档树、颜色标记和右键资料管理；PDF 默认第 1 页至最后一页，保留联网自动更新。\n\nWindows 10/11 x64 / Mac Apple Silicon。更新保留学习记录和 AI 配置。0.3.x 用户需要手动安装一次支持更新的版本。\n\nWindows 安装包、Mac DMG、更新清单、用户指南和校验文件见附件。Mac 更新包有 Sparkle EdDSA 签名；Windows 尚未进行商业代码签名，Mac 尚未 Apple 公证。\n')
probe=subprocess.run([cli,'release','view','v'+version,'--repo',repo,'--json','apiUrl,isDraft'],capture_output=True,text=True)
if probe.returncode:
 gh('release','create','v'+version,'--repo',repo,'--title','课前 '+version,'--notes-file',str(notes),'--target','main','--draft')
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
 if result.returncode:sys.exit('Upload failed for '+name+'; draft retained, rerun to retry.')
 a=json.loads(result.stdout);assert a['name']==name and a['size']==p.stat().st_size and a['digest']=='sha256:'+hashlib.sha256(p.read_bytes()).hexdigest()
 print('Verified upload:',name,flush=True)
if '--publish' in sys.argv:print(gh('release','edit','v'+version,'--repo',repo,'--draft=false','--latest'))
elif refresh_docs:print('Updated user guide and checksums; installer and update manifests retained.')
else:print('Draft uploaded; review before publishing.')

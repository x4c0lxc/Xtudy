# Xtudy · Lecture Study

PDF 资料预习助手，支持专业词汇、中文知识框架、待办勾选、Markdown/LaTeX、原文定位和 PDF 批注导出。

分析先通读所选原文与图像，规划完整板块，再围绕每个范围解释。标题只用于定位，题目与解法、跨页续文按内容关系处理。分段校验失败时反馈具体位置并最多自动重新规划两次，仍失败时停止生成，保持原文完整性要求。

## 项目结构

- `mac-app/`：Swift + AppKit/WebKit、PDFKit 和 Vision，Apple Silicon 原生应用。
- `windows-app/`：Electron、PDF.js、Tesseract 和 pdf-lib，Windows 10/11 x64。
- `docs/课前-用户使用指南.md`：中文用户指南。

## 本地开发

Mac：`cd mac-app`，`npm ci`，`npm test`，`./build.sh`。

Windows：`cd windows-app`，`npm ci`，`npm run sync-ui`，`node scripts/prepare-ocr.mjs`，`npm test`，`npm start`。`npm run dist:win` 生成可解压运行目录；生成安装包使用 `npx electron-builder --win nsis --x64 --publish never`。

Windows UI 由 Mac 的共用界面同步，并保留 Windows 连接桥与 PDF 阅读器。各版 AI 接口支持 Chat Completions、Responses 和 Agent JSON；用户需自行配置密钥或完成支持的订阅授权。

## 发布与更新

当前版本 0.7.4。两版启动后检查公开发布仓库，自动下载更高正式版本，退出时安装。运行期间约每 6 小时检查，可手动检查更新。0.3.x 用户需要先手动安装一次 0.4.0。发布文件与签名流程见 `docs/版本发布与自动更新.md`。

## 数据

用户讲义、学习记录和凭据保存在应用数据目录，未包含在仓库中。Windows 凭据使用系统加密保护，Mac 凭据存于受本机文件权限保护的文件。生成预习时，所选原文及启用的图像会发送给用户选择的 AI 服务。

第三方渲染组件许可见 `mac-app/Resources/ThirdPartyLicenses/`；OCR 语言数据许可见 `windows-app/resources/ocr/LICENSE.txt`。

## 0.6.0 新功能

- 设置页面、浅色/深色预览选择，账号与 AI 统一管理。
- ChatGPT 订阅入口保留，DeepSeek / GLM / Kimi / Qwen 快捷入口只填写 Key，高级 API/Agent 配置仍可用。
- 外语资料与用户语言资料模式：先完整定位原文；同语言资料只为难点注解，简单部分保留原文。
- 命名和嵌套归档、资料树、颜色标记、完成后灰色、右键移动和删除。
- 自定义本地资料保存目录，复制迁移学习记录和原文，凭据不迁入归档。
- PDF 默认第1页至末页，移除旧20页数量限制；仍保留正文容量与模型请求限制。

## 0.7.0 新功能

资料与词典归档树在所有页面常驻；词典支持子归档。右键归档可以导入 PDF、移动、标记颜色或删除归档及对应本地文件。设置支持叉号和 Esc 退出，版本更新移入设置。点击 Logo 或“Xtudy”进入空白首页。

## 0.7.1 新功能

侧栏按当前模式显示：主页独立归档、预习资料归档、词典归档、设置分类。主页使用 PDF 第一页封面展示最近导入资料，支持加入独立主页归档并继续预习。归档右键支持重命名；预习与词典归档同步重命名本地文件夹。

## 0.7.2 新功能

主页侧栏改为预习、词典模式入口；词典词条右键支持删除和颜色标记。主页近期资料列表排除已删除资料与旧版本遗留的无效导入副本，保留新导入的待分析 PDF。

## 0.7.3 · Xtudy

应用正式更名 Xtudy，保留原数据与自动更新标识。新增页面过渡动画；预习专业词汇支持单词右键加入词典或移动归档；已归档词条禁用重复添加。词典增加背词模式，按来源资料分组，英文常显、中文释义点击揭示。

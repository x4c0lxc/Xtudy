# 课前 · Lecture Study

英文 PDF 讲义预习助手，支持专业词汇、中文知识框架、待办勾选、Markdown/LaTeX、原文定位和 PDF 批注导出。

分析先通读所选原文与图像，规划完整板块，再围绕每个范围解释。标题只用于定位，题目与解法、跨页续文按内容关系处理。

## 项目结构

- `mac-app/`：Swift + AppKit/WebKit、PDFKit 和 Vision，Apple Silicon 原生应用。
- `windows-app/`：Electron、PDF.js、Tesseract 和 pdf-lib，Windows 10/11 x64。
- `docs/课前-用户使用指南.md`：中文用户指南。

## 本地开发

Mac：`cd mac-app`，`npm ci`，`npm test`，`./build.sh`。

Windows：`cd windows-app`，`npm ci`，`npm run sync-ui`，`node scripts/prepare-ocr.mjs`，`npm test`，`npm start`。`npm run dist:win` 生成可解压运行目录；生成安装包使用 `npx electron-builder --win nsis --x64 --publish never`。

Windows UI 由 Mac 的共用界面同步，并保留 Windows 连接桥与 PDF 阅读器。各版 AI 接口支持 Chat Completions、Responses 和 Agent JSON；用户需自行配置密钥或完成支持的订阅授权。

## 发布与更新

当前版本 0.3.3。安装包通过 GitHub Releases 分发，不放进源码仓库。目前客户端尚未接入自动更新；发布源码或创建 Release 本身不会让已有客户端自动升级。

## 数据

用户讲义、学习记录和凭据保存在应用数据目录，未包含在仓库中。Windows 凭据使用系统加密保护，Mac 凭据存于受本机文件权限保护的文件。生成预习时，所选原文及启用的图像会发送给用户选择的 AI 服务。

第三方渲染组件许可见 `mac-app/Resources/ThirdPartyLicenses/`；OCR 语言数据许可见 `windows-app/resources/ocr/LICENSE.txt`。

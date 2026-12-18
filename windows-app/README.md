# 课前 Windows 版

Mac 版源码保持在 ../mac-app。本目录复用其 HTML/CSS/JavaScript、Markdown 和 LaTeX 渲染，替换原生系统功能为 Electron、PDF.js、Tesseract 和 pdf-lib。

目标：Windows 10/11 x64。解压整个发布目录后双击“课前.exe”，不要单独移动 exe。无需安装 Node.js。首次在“设置 → 账号与 AI”配置自己的接口或登录支持的 ChatGPT 账号。API 与订阅的可用额度取决于各自服务。

支持 PDF 导入、选页、文字提取、本机中英文扫描识别、原文范围核对、中文讲解、待办勾选、公式渲染、原文定位和导出批注副本。范围规划先读取正文与页面图像，再分析每个完整范围；程序拒绝有缺口、重叠或未知锚点的结果。标题仅用于定位。AI 的内容仍需要学习者结合原文核对。

数据位于 %APPDATA%\LectureStudyWindows。API 密钥和登录凭据使用 Electron safeStorage 在 Windows 上加密，不能直接复制 Mac 凭据文件。导出的 PDF 包含标准批注；应用内侧栏支持 Markdown/LaTeX，其他 PDF 阅读器的批注弹窗显示文本。

开发：npm ci；npm run sync-ui；node scripts/prepare-ocr.mjs；npm start。
验证：npm test；npx electron scripts/runtime-smoke.cjs。
打包：npm run dist:win。构建输出为 output/win-unpacked，分发时必须包含整个目录。

发布包未做商业代码签名。Mac 上完成共享逻辑与 Chromium 阅读测试，Windows 的系统凭据、浏览器登录和实际运行仍需在 Windows 电脑验证。

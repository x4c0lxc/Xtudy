# 课前 · Mac 版

本地 macOS 应用，用 ChatGPT 订阅授权分析英文 PDF 讲义，生成中文专业词汇、可勾选知识框架、详细讲解和难点说明。

## 使用

1. 双击 `output/课前.app`。
2. 在侧栏「ChatGPT 账号」点击 Continue with ChatGPT，在系统浏览器选择账号并授权订阅额度。
3. 拖入 PDF，或点击「导入 PDF」；选择本节课的文件页码，默认第 1 页到最后一页，可自行调整范围。
4. 点击生成；完成后点击知识点阅读，点击空心圆标记完成。知识点底部的页码按钮打开原文 PDF。

文字版 PDF 自动提取文字；文字较少的扫描页使用 Apple Vision 在本机识别。分析时会附上所有选中页的图像，以帮助模型理解公式、图表和 OCR 误差。图像理解能力依赖所选账号模型，请核对重要公式。扫描页 OCR 不能保证完全准确。

模型列表来自已授权账号，不固定写死模型。订阅额度与接入资格由 OpenAI 决定；本应用不切换到付费 API，不收集账号密码，不读取其他应用登录凭据。

## 保存位置

`~/Library/Application Support/LectureStudy/`

- `study-state.json`：课程、勾选进度与模型偏好。
- `pdf-index.json` 和 `PDFs/`：已导入的 PDF 本机副本，方便原文件移动后仍能对照。
- `chatgpt-accounts.json`：受保护的本机账号凭据，文件权限 0600、目录权限 0700。不要分享此文件。

退出登录会尝试撤销远程可续期会话并清除本机令牌，保留账号注册映射。管理订阅额度按钮打开 ChatGPT 官方设置。

## 构建与验证

此构建面向 Apple Silicon，macOS 13 及以上。不依赖完整 Xcode、Node 服务或 Electron。

```sh
./build.sh
./output/课前.app/Contents/MacOS/LectureStudy --self-test
```

使用系统 Swift、AppKit、WebKit、PDFKit、Vision、Security、Network 和 CryptoKit。构建脚本对应用做本机 ad hoc 签名；此版本未做 Developer ID 签名、公证或 App Store 发布。

自动验证包括本机 OAuth 回调、错误 state 拒绝、JWT 签名、受众、nonce、伪造令牌拒绝、流式完整性、订阅限额错误、页码依据、文字 PDF、扫描 PDF OCR、无效页码及存储权限。真实 OAuth 授权和订阅推理必须由本人登录后验证，自动测试不会代替用户授权或消耗订阅。

官方协议依据：
- https://developers.openai.com/siwc/token-sharing-open-source/sign-in
- https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference
- https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions

网页版保留在相邻 `study-workspace/`，Mac 版独立运行，不需要打开网页。


新版支持离线 Markdown/LaTeX 排版、原文范围规划、PDF 中文批注，以及 ChatGPT 订阅/API/Agent 切换。详见 [API-AGENT.md](API-AGENT.md)。

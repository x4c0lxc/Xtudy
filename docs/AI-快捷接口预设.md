# AI 快捷接口预设

0.6.0 的快捷接入使用官方中国区 OpenAI 兼容 Chat Completions，用户只输入 API Key。

| 服务商 | 模型 | 完整请求地址 | 图像 |
|---|---|---|---|
| DeepSeek | deepseek-flash | https://api.deepseek.com/chat/completions | 支持 |
| 智谱 GLM | glm-4.7-flash | https://open.bigmodel.cn/api/paas/v4/chat/completions | 不支持 |
| Kimi | kimi-k2.6 | https://api.moonshot.cn/v1/chat/completions | 支持 |
| Qwen | qwen-plus | https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions | 不支持 |

各预设配置 16384 输出 token，上述 DeepSeek、GLM、Kimi 关闭 thinking，Qwen 关闭 enable_thinking，便于稳定返回结构化分析；自定义接口不强加这些参数。模型或区域可在高级配置中更改。文字模型通过本机文字提取/OCR 分析，无法辨认的公式必须明确说明，不能声称看过图像。

配置依据（2026-10-09核查）：
- [DeepSeek 首次调用](https://api-docs.deepseek.com/guides/codex)
- [DeepSeek 思考模式](https://api-docs.deepseek.com/guides/thinking_mode/)
- [GLM-4.7-Flash](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.7-flash)
- [Kimi K2.6](https://platform.kimi.com/docs/guide/kimi-k2-6-quickstart)
- [Qwen OpenAI 兼容接口](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)

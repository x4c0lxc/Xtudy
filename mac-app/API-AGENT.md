# AI 接口与原文分析

在「AI 与账号」添加接口。使用完整 POST 地址，例如 `https://api.openai.com/v1/responses`、供应商的 `/v1/chat/completions` 或本机 `http://127.0.0.1:端口/agent`。模型名称使用服务商提供的 ID。API 与 ChatGPT 订阅分别计费。ChatGPT 登录凭据只用于官方订阅接口，不会发送至自定义地址。

支持三种协议：

- **Chat Completions**：发送 `model`、`messages`（system 指令及 user 多模态 content）、`stream:false`。响应读取 `choices[0].message.content` 中的 JSON 文本。
- **Responses**：发送 `model`、`instructions`、`input`、`store:false`、`stream:false`。响应读取 `output_text`，或 `output[].content[].text` 中的 JSON 文本。
- **Agent JSON**：发送下述自定义对象。Agent 可以使用内部工具与任意模型，但必须依据输入原文返回规定 JSON。

```json
{
  "version": 1,
  "model": "你的模型或Agent ID",
  "instructions": "本次任务规则及JSON要求",
  "input": [
    {"type": "input_text", "text": "任务、原文行ID及完整正文"},
    {"type": "input_image", "image_url": "data:image/jpeg;base64,..."}
  ],
  "output_format": "json"
}
```

API Key 可为空（适用于不需鉴权的本机服务）；填写时以 `Authorization: Bearer KEY` 发送。只接受 HTTPS，localhost/127.0.0.1/::1 允许 HTTP。编辑时密钥留空表示保留原密钥；已保存密钥不会返回网页界面。凭据文件仅当前本机用户可读取，并非钥匙串存储。

## 两阶段契约

第一阶段读取所选全部页面正文及图像，判断语义完整板块；行 ID 只是坐标锚点。标题、Example 不是固定分割规则。跨页的论证、定义与解释、题目与解法按内容关系归入完整范围。

Agent 返回：

```json
{"blocks":[{"start":"p1-r0","end":"p2-r120","label":"板块名","reason":"为何该段原文构成完整板块"}]}
```

所有范围必须按原顺序连续覆盖输入行，不能重叠、遗漏、重排或使用未知 ID。程序验证不通过会停止生成，保留旧笔记。

第二阶段分别发送已确认板块的**实际原文全文**、片段图像及同页核对图像。Agent 返回：

```json
{
  "title":"课程中文名称",
  "subtitle":"主题",
  "terms":[{"en":"term","zh":"译名","definition":"解释"}],
  "sections":[{"name":"板块", "items":[{
    "title":"中文板块名称", "en":"英文名称",
    "summary":"简短概述", "explanation":"依据原文的Markdown讲解",
    "quote":"准确原文引用或空字符串",
    "difficulty":"难点和前提", "pages":[1,2]
  }]}]
}
```

每次返回一个 item；terms 可以为空。公式用 `$...$`、`$$...$$`、`\(...\)`、`\[...\]`，JSON 反斜杠须转义。补充说明明确标为“补充理解”。图像无法辨认时指出不确定性，不能猜公式。

Agent 可直接返回上述 JSON，也可放在 `result` 对象或 `output_text` JSON 字符串。自定义接口需返回完整非流式响应。

程序绑定本机原文 ID、页码、坐标、完整摘录，并移除未在原文中找到的短引文。该检查验证出处范围，不是对模型推理正确性的证明。请结合原文检查结论。关闭图像支持的模型只收到文字；PDF 文本层缺失的公式与图表可能无法识别，数学讲义建议使用支持图像的模型。

## 阅读和批注

生成后点击「原文批注」，左侧为 PDF，右侧为相应板块的中文讲解。点击蓝色范围框、黄色原文标记或便笺切换解释。批注范围依据 PDF 文本坐标或 OCR 坐标；无法取得坐标时为估计位置。原文件保持不变。

「导出批注 PDF」生成新文件，保留注释和备注文字。普通 PDF 阅读器通常不能在便笺内渲染 LaTeX，会显示公式源码；课前的右侧讲解面板可显示排版公式。

旧版本生成的笔记可以直接显示 Markdown/LaTeX，但需要点击「重新按原文分析」才能得到新版原文范围及批注。分析成功后替换旧笔记并重置勾选进度；失败或取消保留旧笔记。

## 验证

```sh
npm ci
npm test
./build.sh
output/课前.app/Contents/MacOS/LectureStudy --self-test
```

协议与原文流程回归使用本机模拟服务（不消耗真实 AI 额度）：

```sh
python3 scripts/mock-agent.py
# 另一个终端：
output/课前.app/Contents/MacOS/LectureStudy --integration-test
```

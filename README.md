# Gomoku Agent

这是一个用于测试 DeepSeek 棋盘推理能力的五子棋教学项目。

当前版本使用 15×15 棋盘和五连胜规则。前端只负责绘制棋盘、收集用户落子和显示结果。服务端把棋盘与消息历史发送给配置的 DeepSeek 模型，模型直接返回一个 JSON 坐标。项目没有工具定义，也没有本地 AI 算法。

## 项目分工

- `src/game.js` 负责五子棋规则、胜负判断和合法性验证
- `src/agent.js` 负责浏览器端消息历史和 Agent API 客户端
- `src/app.js` 负责页面交互和棋盘渲染
- `server.mjs` 负责读取密钥、调用 DeepSeek、解析 JSON 和检查落子坐标

服务端的坐标检查用于保护游戏状态。它不会替模型决定落子，也不包含 Minimax 或其他本地棋力算法。

## Agent 流程

```text
用户点击棋盘
  ↓
app.js 把当前棋盘加入 messages
  ↓
浏览器 POST /api/agent/move
  ↓
server.mjs 发送 messages 给配置的 DeepSeek 模型
  ↓
DeepSeek 分析进攻、防守和棋形
  ↓
DeepSeek 返回 JSON { row, col, reason }
  ↓
server.mjs 检查坐标范围和目标格是否为空
  ↓
合法时返回 move，非法时发送纠正消息并重试
  ↓
app.js 执行 O 的落子并更新页面
```

## 当前模型

当前本地 `.env` 配置如下：

```env
DEEPSEEK_MODEL=deepseek-flash
```

服务端还会发送：

```json
{
  "thinking": { "type": "enabled" },
  "reasoning_effort": "max",
  "max_tokens": 120000,
  "response_format": { "type": "json_object" }
}
```

## 本地运行

1. 复制 `.env.example` 为 `.env`
2. 在 `.env` 中填写 `DEEPSEEK_API_KEY`
3. 启动服务器

```powershell
npm start
```

然后打开 <http://localhost:3000>。

## GitHub Pages

GitHub Pages 只能托管静态文件，不能运行 `server.mjs`。当前版本用于本地调试，密钥保留在本地服务端，不会发送到浏览器代码中。

不要把 `DEEPSEEK_API_KEY` 放进前端 JavaScript。你之前发送过的密钥已经暴露，正式使用前应重新生成。

## Pro 对 Flash 对局脚本

`server/deepseek-agent.mjs` 把一次模型决策抽象成 `DeepSeekAgent` 类。网页服务和对局脚本都复用这个类。

对局脚本会创建两个 Agent：

- Pro 使用 `deepseek-v4-pro`
- Flash 使用 `deepseek-flash`

脚本进行 10 局对局，并在奇数局让 Pro 先手，在偶数局让 Flash 先手。每一步都会记录模型、坐标、简短理由和格式重试次数，最后统计双方胜局、和棋、总落子数和重试次数。

```powershell
npm run match
```

也可以调整局数：

```powershell
node scripts/agent-match.mjs --games=10
```

本地调试默认使用非思考模式。对局前可以单独设置：

```powershell
$env:PRO_THINKING = "enabled"
$env:PRO_REASONING_EFFORT = "high"
node scripts/agent-match.mjs --games=10
```

开启 Pro 思考模式会明显增加对局时间和 API 消耗。单次模型请求超时默认是 180000 毫秒。

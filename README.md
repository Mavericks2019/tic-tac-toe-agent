# Tic-Tac-Toe Agent

这是一个只调用 DeepSeek 的井字棋 Agent 教学项目。

## 项目分工

- `src/game.js` 只负责井字棋规则和合法性验证
- `src/agent.js` 负责消息历史、`choose_move` 工具和 Agent 循环
- `server.mjs` 读取 DeepSeek key，并代理 Chat Completions 请求
- `src/app.js` 负责页面交互

项目不包含本地 Minimax 或其他本地 AI 算法。模型的每次落子都来自 DeepSeek。

## Agent 流程

```text
用户点击棋盘
  ↓
app.js 生成当前棋盘
  ↓
agent.js 加入 system 和 user 消息
  ↓
server.mjs 把 messages + choose_move 工具发送给 DeepSeek
  ↓
DeepSeek 返回 assistant tool_call
  ↓
agent.js 解析 row 和 col
  ↓
game.js 只验证位置是否合法
  ↓
加入 tool 验证结果
  ↓
返回 DeepSeek 的落子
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

GitHub Pages 只能托管静态文件，不能运行 `server.mjs`。因此公网页面需要一个单独的 DeepSeek 后端代理，否则页面可以打开，但点击棋盘时会提示代理不可用。

不要把 `DEEPSEEK_API_KEY` 放进前端 JavaScript。

# Tic-Tac-Toe Agent

这是一个用原生 JavaScript 编写的井字棋 AI 教学项目。

## 目标

- `src/game.js` 只负责井字棋规则
- `src/local-ai.js` 提供无需 API 的 Minimax AI
- `src/agent.js` 负责消息历史、工具定义和结构化动作解析
- `server.mjs` 只负责保护 DeepSeek key，并代理 Chat Completions 请求
- `src/app.js` 负责页面交互

## 本地运行

1. 复制 `.env.example` 为 `.env`
2. 在 `.env` 中填写 `DEEPSEEK_API_KEY`
3. 启动服务器

```powershell
npm start
```

然后打开 <http://localhost:3000>。

页面默认可以使用 Local Minimax 模式。切换到 DeepSeek Agent 模式后，浏览器请求本地 `/api/chat`，服务器再使用 `.env` 中的 key 请求 DeepSeek。

## GitHub Pages

GitHub Pages 只能托管静态文件。为了不泄露 key，前端代码没有放置 DeepSeek key。

- Local Minimax 模式可以直接部署到 GitHub Pages
- DeepSeek Agent 模式需要一个单独的后端代理
- 部署代理时，把 `DEEPSEEK_API_KEY` 配置在代理平台的 Secret 中
- 再在页面运行前设置 `window.TICTACTOE_AGENT_ENDPOINT` 指向代理的 `/api/chat`

## 上面的 Agent 流程

每次 DeepSeek 请求都包含：

```text
system 系统规则
user 当前棋盘和任务
assistant 模型返回的 choose_move 工具调用
tool 棋盘程序验证后的结果
```

模型只能返回结构化的 `choose_move` 工具调用。浏览器使用 `game.js` 验证坐标是否合法，然后把验证结果作为 `tool` 消息加入历史。

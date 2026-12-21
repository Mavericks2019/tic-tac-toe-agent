# Tic-Tac-Toe Agent

这是一个用原生 JavaScript 编写的井字棋 AI 教学项目。

## 目标

- `src/game.js` 只负责井字棋规则
- `src/local-ai.js` 提供无需 API 的 Minimax AI
- `src/agent.js` 负责消息历史、工具定义和 Agent 循环
- `server.mjs` 只负责保护 DeepSeek key，并代理 Chat Completions 请求
- `src/app.js` 负责页面交互

## Agent 工具循环

DeepSeek 先调用 `get_best_move`。浏览器执行这个工具里的本地 Minimax 算法，然后返回工具结果。

```text
system 系统规则
user 当前棋盘
assistant 调用 get_best_move
tool 本地 Minimax 推荐位置
assistant 调用 choose_move
tool 检查坐标是否合法
```

DeepSeek 负责根据工具结果做最终选择，`game.js` 负责规则验证。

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

## 公网地址

https://mavericks2019.github.io/tic-tac-toe-agent/

公网页面默认选择 DeepSeek Agent。由于 GitHub Pages 没有后端，DeepSeek 代理不可用时会自动使用本地 Minimax 继续游戏。

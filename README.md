# 点亮 · 光遇玩家交友社区

非官方玩家社区，与网易、thatgamecompany 无关。

一个网站整合三种玩法：

- **搭子广场**：每位玩家一张交友卡（翼数、在线时段、想找什么、好友码），可按标签筛选、搜索，一键复制好友码。
- **完整社区**：注册登录、个人主页、发动态、点赞、评论、关注、私信、拉黑、举报。
- **随机遇见**：点亮蜡烛随机匹配一位旅人（光遇全平台互通）。

## 运行

零依赖，Python 3 标准库 + SQLite：

```bash
python3 app.py            # 默认 http://localhost:8765
PORT=8080 python3 app.py  # 换端口
SEED_DEMO=1 python3 app.py  # 首次启动写入示例卡和示例动态（仅预览用）
```

环境变量：`PORT`、`DB_PATH`（SQLite 文件路径）、`ADMIN_TOKEN`（管理员删动态时在请求头带 `X-Admin-Token`）、`SEED_DEMO`。

## 前端结构

- `index.html`：语义化页面骨架，不含内联事件与内联样式。
- `static/app.css`：响应式样式（桌面 / 平板 / 手机三档；手机端底部导航、底部抽屉弹窗、支持 `prefers-reduced-motion`）。
- `static/app.js`：`data-action` 事件委托、hash 路由、弹窗栈（焦点陷阱 / ESC 关闭 / 滚动锁定）、表单校验与按钮加载态、草稿保留、私信轮询。
- 静态资源由 `app.py` 的 `/static/*` 路由提供（文件名白名单，防路径穿越）。

## 安全设计

- 密码 PBKDF2 哈希存储，会话 Cookie 为 HttpOnly。
- 公开资料、动态、评论禁止留手机号，只交换游戏好友码。
- 注册、发帖、评论、私信均有限流；可拉黑、举报。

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

- `index.html`：语义化页面骨架，不含内联事件与内联样式；`<head>` 内联一小段脚本在首屏渲染前确定主题，避免深色模式闪白。
- `static/app.css`：设计令牌 + 响应式样式（桌面 / 平板 / 手机三档；手机端底部导航、底部抽屉弹窗、支持 `prefers-reduced-motion`）。支持两套外观：「晨光」浅色与 `html[data-theme="dark"]`「夜航」深色（首屏插画同步切换为星空与月亮）。
- `static/app.js`：`data-action` 事件委托、hash 路由、弹窗栈（焦点陷阱 / ESC 关闭 / 滚动锁定 / 焦点归还）、表单校验与按钮加载态、草稿保留、私信轮询、主题菜单（顶栏图标弹出「跟随系统 / 晨光 / 夜航」三选一，`localStorage["dianliang:theme"]` 存 `system|light|dark`，默认跟随系统，系统外观变化时实时切换）。
- 静态资源由 `app.py` 的 `/static/*` 路由提供（文件名白名单，防路径穿越）。

## 主要接口

- 广场：`GET /api/cards`（标签、关键词、分页）
- 随机遇见：`GET /api/match?exclude=...`（返回 `pool` 表示剩余可遇人数）
- 动态：`GET /api/posts`、`GET /api/posts/<id>`（单条动态 + 评论）、`POST /api/posts`、`DELETE /api/posts/<id>`、点赞、评论
- 用户：`GET /api/users/<id>`、`GET /api/users/<id>/follows`（关注者 / 关注列表）
- 私信：`GET /api/conversations`、`GET /api/messages/<uid>`、`POST /api/messages/<uid>`
- 通知：`GET /api/notifications`（点赞 / 评论通知可点开对应动态）
- 屏蔽：登录后动态流、评论、广场、随机遇见都会过滤掉双向拉黑的用户

## 安全设计

- 密码 PBKDF2 哈希存储，会话 Cookie 为 HttpOnly。
- 公开资料、动态、评论禁止留手机号，只交换游戏好友码。
- 注册、发帖、评论、私信均有限流；可拉黑、举报。

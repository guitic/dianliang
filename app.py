#!/usr/bin/env python3
"""点亮 · 光遇玩家交友社区（非官方）
一个网站整合三种形态：搭子广场 + 完整社区（账号/动态/关注/私信）+ 随机遇见。
Python 标准库 + SQLite，零依赖。部署时可用环境变量切换端口与数据库路径。
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = os.environ.get("DB_PATH", str(ROOT / "dianliang.db"))
PORT = int(os.environ.get("PORT", "8765"))
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "")
SEED_DEMO = os.environ.get("SEED_DEMO", "") == "1"

PLATFORMS = ["iOS", "安卓官服", "安卓渠道服", "PC", "Switch"]
TAGS = ["固玩", "监护", "崽崽", "跑图搭子", "互心互火", "弹琴", "拍照", "萌新求带", "带萌新", "献祭搭子"]
PHONE_RE = re.compile(r"1[3-9]\d{9}")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")

# 简单限流：key -> [时间戳...]
_rate = {}
# 匿名只读响应缓存：key -> (过期时间, bytes)
_cache = {}


def rate_ok(key, limit, window):
    now = time.time()
    hits = [t for t in _rate.get(key, []) if now - t < window]
    if len(hits) >= limit:
        _rate[key] = hits
        return False
    hits.append(now)
    _rate[key] = hits
    return True


def db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA busy_timeout=5000")
    return conn


def init_db():
    conn = db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            salt TEXT NOT NULL,
            nickname TEXT NOT NULL,
            platform TEXT NOT NULL DEFAULT 'iOS',
            wings INTEGER NOT NULL DEFAULT 0,
            online_time TEXT NOT NULL DEFAULT '',
            tags TEXT NOT NULL DEFAULT '[]',
            intro TEXT NOT NULL DEFAULT '',
            friend_code TEXT NOT NULL DEFAULT '',
            avatar_color TEXT NOT NULL DEFAULT '#2e6f73',
            created_at INTEGER NOT NULL,
            last_seen INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS sessions(
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS posts(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            content TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS comments(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            content TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS likes(
            post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            PRIMARY KEY(post_id, user_id)
        );
        CREATE TABLE IF NOT EXISTS follows(
            follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            PRIMARY KEY(follower_id, followee_id)
        );
        CREATE TABLE IF NOT EXISTS blocks(
            blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            PRIMARY KEY(blocker_id, blocked_id)
        );
        CREATE TABLE IF NOT EXISTS messages(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            content TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            read_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(id DESC);
        CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
        CREATE INDEX IF NOT EXISTS idx_likes_post ON likes(post_id);
        CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee_id);
        CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, receiver_id);
        CREATE INDEX IF NOT EXISTS idx_messages_unread ON messages(receiver_id, read_at);
        CREATE TABLE IF NOT EXISTS reports(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_id INTEGER,
            target_type TEXT NOT NULL,
            target_id INTEGER NOT NULL,
            reason TEXT NOT NULL DEFAULT '',
            created_at INTEGER NOT NULL
        );
        """
    )
    conn.commit()
    if SEED_DEMO and conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"] == 0:
        seed_demo(conn)
    conn.close()


def hash_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000).hex()


def make_user(conn, username, password, profile):
    salt = secrets.token_hex(16)
    cur = conn.execute(
        """INSERT INTO users(username,password_hash,salt,nickname,platform,wings,online_time,
           tags,intro,friend_code,avatar_color,created_at,last_seen)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            username.lower(), hash_password(password, salt), salt,
            profile["nickname"], profile["platform"], profile["wings"], profile["online_time"],
            json.dumps(profile["tags"], ensure_ascii=False), profile["intro"],
            profile["friend_code"], profile["avatar_color"], int(time.time()), int(time.time()),
        ),
    )
    return cur.lastrowid


def seed_demo(conn):
    demo = [
        ("demo_yunye", "云野的风", "iOS", 10, "晚上 8 点后", ["固玩", "跑图搭子"],
         "老玩家，跑图路线熟，喜欢慢慢飞不赶时间。想找个能长期一起跑图聊天的固玩。（示例卡）",
         "SKY-DEMO-0001", "#2e6f73"),
        ("demo_xiagu", "霞谷滑雪人", "安卓官服", 8, "周末全天", ["拍照", "弹琴"],
         "霞谷常驻，爱拍照爱弹琴，曲库不小。欢迎来听歌，也欢迎教我新曲子。（示例卡）",
         "SKY-DEMO-0002", "#d96f4e"),
        ("demo_mengxin", "刚出晨岛", "iOS", 3, "晚上 9 点后", ["萌新求带", "崽崽"],
         "刚玩两周，雨林还不敢一个人去。想找个耐心的监护，教我跑图和献祭。（示例卡）",
         "SKY-DEMO-0003", "#e8a33d"),
        ("demo_mutu", "墓土巡逻队", "安卓渠道服", 11, "深夜", ["献祭搭子", "带萌新"],
         "每周献祭不落，墓土闭着眼走。萌新跟紧我，别怕冥龙。（示例卡）",
         "SKY-DEMO-0004", "#5b5f97"),
        ("demo_huxin", "互心小能手", "PC", 9, "每天早上", ["互心互火"],
         "稳定互心互火，每天早上上线点火送心，从不拖欠。来几个长期互心的朋友。（示例卡）",
         "SKY-DEMO-0005", "#8a7ca8"),
        ("demo_jinge", "禁阁读书人", "iOS", 10, "下午", ["固玩", "拍照"],
         "喜欢在禁阁和云巢挂机看风景，偶尔跑图。想找个安静的搭子，一起看日落。（示例卡）",
         "SKY-DEMO-0006", "#3f7d5c"),
    ]
    ids = []
    for username, nick, plat, wings, online, tags, intro, code, color in demo:
        ids.append(make_user(conn, username, "demo1234", {
            "nickname": nick, "platform": plat, "wings": wings, "online_time": online,
            "tags": tags, "intro": intro, "friend_code": code, "avatar_color": color,
        }))
    posts = [
        (0, "今晚 8 点云野跑图，缺一个搭子，路线我带，慢慢飞不赶时间。想来的私信我。（示例动态）"),
        (1, "霞谷的日落永远看不腻。今天在终点弹了一小时琴，有陌生人坐下来听完了整首。（示例动态）"),
        (3, "周日献祭组队，还差两个人。萌新也可以来，我带路，保证把你送到终点。（示例动态）"),
        (2, "第一次去雨林，被淋到只剩一格能量，是路过的大佬牵着我走完的。光遇的人真的好好。（示例动态）"),
    ]
    for idx, content in posts:
        conn.execute("INSERT INTO posts(user_id,content,created_at) VALUES(?,?,?)",
                     (ids[idx], content, int(time.time()) - idx * 3600))
    conn.execute("INSERT OR IGNORE INTO follows VALUES(?,?)", (ids[0], ids[1]))
    conn.execute("INSERT OR IGNORE INTO follows VALUES(?,?)", (ids[2], ids[3]))
    conn.commit()


def clean_profile(data):
    nickname = str(data.get("nickname", "")).strip()[:20]
    if not nickname:
        raise ValueError("昵称不能为空")
    platform = data.get("platform", "iOS")
    if platform not in PLATFORMS:
        platform = "iOS"
    try:
        wings = max(0, min(15, int(data.get("wings", 0))))
    except (TypeError, ValueError):
        wings = 0
    tags = [t for t in data.get("tags", []) if t in TAGS][:4]
    intro = str(data.get("intro", "")).strip()[:200]
    online_time = str(data.get("online_time", "")).strip()[:30]
    friend_code = str(data.get("friend_code", "")).strip()[:64]
    color = str(data.get("avatar_color", "#2e6f73"))
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        color = "#2e6f73"
    for text in (nickname, intro, online_time, friend_code):
        if PHONE_RE.search(text):
            raise ValueError("公开资料里不要留手机号，只留游戏好友码就好")
    return {
        "nickname": nickname, "platform": platform, "wings": wings,
        "online_time": online_time, "tags": tags, "intro": intro,
        "friend_code": friend_code, "avatar_color": color,
    }


def public_users(conn, rows, viewer_id=None):
    """批量组装用户卡片：一次查完关注数/关注状态，避免逐人查库（N+1）。"""
    rows = list(rows)
    if not rows:
        return []
    ids = [r["id"] for r in rows]
    marks = ",".join("?" * len(ids))
    followers = {r["followee_id"]: r["c"] for r in conn.execute(
        f"SELECT followee_id, COUNT(*) c FROM follows WHERE followee_id IN ({marks}) GROUP BY followee_id", ids)}
    following_counts = {r["follower_id"]: r["c"] for r in conn.execute(
        f"SELECT follower_id, COUNT(*) c FROM follows WHERE follower_id IN ({marks}) GROUP BY follower_id", ids)}
    following_set, blocked_set = set(), set()
    if viewer_id:
        following_set = {r["followee_id"] for r in conn.execute(
            f"SELECT followee_id FROM follows WHERE follower_id=? AND followee_id IN ({marks})",
            [viewer_id] + ids)}
        blocked_set = {r["blocked_id"] for r in conn.execute(
            f"SELECT blocked_id FROM blocks WHERE blocker_id=? AND blocked_id IN ({marks})",
            [viewer_id] + ids)}
    return [{
        "id": r["id"], "nickname": r["nickname"], "platform": r["platform"],
        "wings": r["wings"], "online_time": r["online_time"],
        "tags": json.loads(r["tags"]), "intro": r["intro"],
        "friend_code": r["friend_code"], "avatar_color": r["avatar_color"],
        "followers": followers.get(r["id"], 0),
        "following_count": following_counts.get(r["id"], 0),
        "is_following": r["id"] in following_set,
        "is_blocked": r["id"] in blocked_set,
        "is_me": viewer_id == r["id"],
    } for r in rows]


def public_user(conn, row, viewer_id=None):
    return public_users(conn, [row], viewer_id)[0]


def posts_dict(conn, rows, viewer_id=None):
    """批量组装动态：作者、点赞数、评论数各一次查询。"""
    rows = list(rows)
    if not rows:
        return []
    author_ids = list({r["user_id"] for r in rows})
    marks = ",".join("?" * len(author_ids))
    authors = {u["id"]: u for u in public_users(conn, conn.execute(
        f"SELECT * FROM users WHERE id IN ({marks})", author_ids).fetchall(), viewer_id)}
    post_ids = [r["id"] for r in rows]
    pmarks = ",".join("?" * len(post_ids))
    likes = {r["post_id"]: r["c"] for r in conn.execute(
        f"SELECT post_id, COUNT(*) c FROM likes WHERE post_id IN ({pmarks}) GROUP BY post_id", post_ids)}
    comments = {r["post_id"]: r["c"] for r in conn.execute(
        f"SELECT post_id, COUNT(*) c FROM comments WHERE post_id IN ({pmarks}) GROUP BY post_id", post_ids)}
    liked_set = set()
    if viewer_id:
        liked_set = {r["post_id"] for r in conn.execute(
            f"SELECT post_id FROM likes WHERE user_id=? AND post_id IN ({pmarks})",
            [viewer_id] + post_ids)}
    return [{
        "id": r["id"], "content": r["content"], "created_at": r["created_at"],
        "author": authors[r["user_id"]],
        "likes": likes.get(r["id"], 0), "liked": r["id"] in liked_set,
        "comments": comments.get(r["id"], 0),
        "is_mine": viewer_id == r["user_id"],
    } for r in rows]


def post_dict(conn, row, viewer_id=None):
    return posts_dict(conn, [row], viewer_id)[0]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    # ---------- 工具 ----------
    def send_json(self, obj, status=200, extra_headers=None):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra_headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def send_cached(self, key, producer, ttl=5):
        now = time.time()
        hit = _cache.get(key)
        if hit and hit[0] > now:
            body = hit[1]
        else:
            body = json.dumps(producer(), ensure_ascii=False).encode()
            _cache[key] = (now + ttl, body)
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        if length > 64_000:
            raise ValueError("内容太长了")
        raw = self.rfile.read(length) if length else b"{}"
        return json.loads(raw.decode() or "{}")

    def current_user(self, conn):
        cookie = self.headers.get("Cookie", "")
        m = re.search(r"session=([A-Za-z0-9_\-]+)", cookie)
        if not m:
            return None
        token_hash = hashlib.sha256(m.group(1).encode()).hexdigest()
        row = conn.execute(
            """SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
               WHERE s.token_hash=? AND s.expires>?""",
            (token_hash, int(time.time())),
        ).fetchone()
        return row

    def require_user(self, conn):
        user = self.current_user(conn)
        if not user:
            self.send_json({"error": "先登录再操作"}, 401)
        return user

    def start_session(self, conn, user_id):
        token = secrets.token_urlsafe(32)
        conn.execute("INSERT INTO sessions VALUES(?,?,?)",
                     (hashlib.sha256(token.encode()).hexdigest(), user_id,
                      int(time.time()) + 30 * 86400))
        conn.execute("UPDATE users SET last_seen=? WHERE id=?", (int(time.time()), user_id))
        conn.commit()
        return {"Set-Cookie": f"session={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={30*86400}"}

    # ---------- 路由 ----------
    def do_GET(self):
        parsed = urlparse(self.path)
        path, qs = parsed.path, parse_qs(parsed.query)
        if path in ("/", "/index.html"):
            data = (ROOT / "index.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        conn = db()
        try:
            self.route_get(conn, path, qs)
        except Exception as e:  # noqa: BLE001
            self.send_json({"error": str(e)}, 400)
        finally:
            conn.close()

    def route_get(self, conn, path, qs):
        me = self.current_user(conn)
        my_id = me["id"] if me else None

        if path == "/api/me":
            if not me:
                return self.send_json({"user": None})
            unread = conn.execute(
                "SELECT COUNT(*) c FROM messages WHERE receiver_id=? AND read_at IS NULL", (my_id,)
            ).fetchone()["c"]
            return self.send_json({"user": public_user(conn, me, my_id), "unread": unread})

        if path == "/api/stats":
            return self.send_cached("stats", lambda: {
                "users": conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
                "posts": conn.execute("SELECT COUNT(*) c FROM posts").fetchone()["c"],
            })

        if path == "/api/cards":
            tag = qs.get("tag", [""])[0]
            platform = qs.get("platform", [""])[0]
            q = qs.get("q", [""])[0].strip()

            def compute_cards():
                rows = conn.execute(
                    "SELECT * FROM users ORDER BY last_seen DESC, id DESC LIMIT 200").fetchall()
                picked = []
                for row in rows:
                    if platform and row["platform"] != platform:
                        continue
                    if tag and tag not in json.loads(row["tags"]):
                        continue
                    if q and q not in row["nickname"] and q not in row["intro"]:
                        continue
                    if my_id and conn.execute(
                            "SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?",
                            (my_id, row["id"])).fetchone():
                        continue
                    picked.append(row)
                    if len(picked) >= 60:
                        break
                return {"cards": public_users(conn, picked, my_id)}

            if my_id:
                return self.send_json(compute_cards())
            return self.send_cached(f"cards:{tag}:{platform}:{q}", compute_cards)

        m = re.fullmatch(r"/api/users/(\d+)", path)
        if m:
            row = conn.execute("SELECT * FROM users WHERE id=?", (int(m.group(1)),)).fetchone()
            if not row:
                return self.send_json({"error": "这个人不存在"}, 404)
            posts = conn.execute(
                "SELECT * FROM posts WHERE user_id=? ORDER BY id DESC LIMIT 30", (row["id"],)).fetchall()
            return self.send_json({
                "user": public_user(conn, row, my_id),
                "posts": posts_dict(conn, posts, my_id),
            })

        if path == "/api/match":
            if not me:
                return self.send_json({"error": "登录后才能随机遇见"}, 401)
            exclude = {int(x) for x in qs.get("exclude", [""])[0].split(",") if x.isdigit()}
            rows = conn.execute("SELECT * FROM users WHERE id!=?", (my_id,)).fetchall()
            pool = []
            for row in rows:
                if row["id"] in exclude:
                    continue
                if conn.execute("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) "
                                "OR (blocker_id=? AND blocked_id=?)",
                                (my_id, row["id"], row["id"], my_id)).fetchone():
                    continue
                pool.append(row)
            if not pool:
                return self.send_json({"user": None, "message": "现在还没有其他旅人，晚点再来点亮蜡烛吧"})
            same = [r for r in pool if r["platform"] == me["platform"]]
            # 优先同平台（能直接加好友），同平台没人时全池随机
            chosen = secrets.choice(same) if same and secrets.randbelow(10) < 8 else secrets.choice(pool)
            return self.send_json({"user": public_user(conn, chosen, my_id)})

        if path == "/api/posts":
            rows = conn.execute("SELECT * FROM posts ORDER BY id DESC LIMIT 50").fetchall()
            if my_id:
                return self.send_json({"posts": posts_dict(conn, rows, my_id)})
            return self.send_cached("posts", lambda: {"posts": posts_dict(conn, rows, None)})

        m = re.fullmatch(r"/api/posts/(\d+)/comments", path)
        if m:
            rows = conn.execute(
                "SELECT * FROM comments WHERE post_id=? ORDER BY id", (int(m.group(1)),)).fetchall()
            out = []
            for r in rows:
                author = conn.execute("SELECT * FROM users WHERE id=?", (r["user_id"],)).fetchone()
                out.append({"id": r["id"], "content": r["content"], "created_at": r["created_at"],
                            "author": public_user(conn, author, my_id)})
            return self.send_json({"comments": out})

        if path == "/api/conversations":
            if not me:
                return self.send_json({"error": "先登录"}, 401)
            rows = conn.execute(
                """SELECT * FROM messages WHERE sender_id=? OR receiver_id=?
                   ORDER BY id DESC LIMIT 500""", (my_id, my_id)).fetchall()
            seen, convs = set(), []
            for r in rows:
                other = r["receiver_id"] if r["sender_id"] == my_id else r["sender_id"]
                if other in seen:
                    continue
                seen.add(other)
                other_row = conn.execute("SELECT * FROM users WHERE id=?", (other,)).fetchone()
                if not other_row:
                    continue
                unread = conn.execute(
                    "SELECT COUNT(*) c FROM messages WHERE sender_id=? AND receiver_id=? AND read_at IS NULL",
                    (other, my_id)).fetchone()["c"]
                convs.append({"user": public_user(conn, other_row, my_id),
                              "last": r["content"], "created_at": r["created_at"], "unread": unread})
            return self.send_json({"conversations": convs})

        m = re.fullmatch(r"/api/messages/(\d+)", path)
        if m:
            if not me:
                return self.send_json({"error": "先登录"}, 401)
            other = int(m.group(1))
            rows = conn.execute(
                """SELECT * FROM messages WHERE (sender_id=? AND receiver_id=?)
                   OR (sender_id=? AND receiver_id=?) ORDER BY id LIMIT 200""",
                (my_id, other, other, my_id)).fetchall()
            conn.execute("UPDATE messages SET read_at=? WHERE sender_id=? AND receiver_id=? AND read_at IS NULL",
                         (int(time.time()), other, my_id))
            conn.commit()
            return self.send_json({"messages": [
                {"id": r["id"], "mine": r["sender_id"] == my_id, "content": r["content"],
                 "created_at": r["created_at"]} for r in rows]})

        return self.send_json({"error": "找不到这个地址"}, 404)

    def do_POST(self):
        path = urlparse(self.path).path
        conn = db()
        try:
            data = self.read_json()
            self.route_post(conn, path, data)
        except ValueError as e:
            self.send_json({"error": str(e)}, 400)
        except Exception as e:  # noqa: BLE001
            self.send_json({"error": str(e)}, 400)
        finally:
            conn.close()

    def route_post(self, conn, path, data):
        ip = self.client_address[0]

        if path == "/api/register":
            if not rate_ok(f"reg:{ip}", 5, 3600):
                return self.send_json({"error": "注册太频繁，歇一会儿"}, 429)
            username = str(data.get("username", "")).strip()
            password = str(data.get("password", ""))
            if not USERNAME_RE.match(username):
                raise ValueError("用户名要 3-20 位字母、数字或下划线")
            if len(password) < 6:
                raise ValueError("密码至少 6 位")
            if conn.execute("SELECT 1 FROM users WHERE username=?", (username.lower(),)).fetchone():
                raise ValueError("这个用户名被占用了，换一个")
            profile = clean_profile(data)
            uid = make_user(conn, username, password, profile)
            conn.commit()
            headers = self.start_session(conn, uid)
            row = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
            return self.send_json({"user": public_user(conn, row, uid)}, extra_headers=headers)

        if path == "/api/login":
            if not rate_ok(f"login:{ip}", 20, 3600):
                return self.send_json({"error": "尝试太多次，歇一会儿"}, 429)
            username = str(data.get("username", "")).strip().lower()
            password = str(data.get("password", ""))
            row = conn.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
            if not row or not hmac.compare_digest(
                    hash_password(password, row["salt"]), row["password_hash"]):
                raise ValueError("用户名或密码不对")
            headers = self.start_session(conn, row["id"])
            return self.send_json({"user": public_user(conn, row, row["id"])}, extra_headers=headers)

        if path == "/api/logout":
            cookie = self.headers.get("Cookie", "")
            m = re.search(r"session=([A-Za-z0-9_\-]+)", cookie)
            if m:
                conn.execute("DELETE FROM sessions WHERE token_hash=?",
                             (hashlib.sha256(m.group(1).encode()).hexdigest(),))
                conn.commit()
            return self.send_json({"ok": True},
                                  extra_headers={"Set-Cookie": "session=; Path=/; Max-Age=0"})

        me = self.require_user(conn)
        if not me:
            return
        my_id = me["id"]

        if path == "/api/me":
            profile = clean_profile(data)
            conn.execute(
                """UPDATE users SET nickname=?,platform=?,wings=?,online_time=?,tags=?,
                   intro=?,friend_code=?,avatar_color=? WHERE id=?""",
                (profile["nickname"], profile["platform"], profile["wings"], profile["online_time"],
                 json.dumps(profile["tags"], ensure_ascii=False), profile["intro"],
                 profile["friend_code"], profile["avatar_color"], my_id))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id=?", (my_id,)).fetchone()
            return self.send_json({"user": public_user(conn, row, my_id)})

        m = re.fullmatch(r"/api/follow/(\d+)", path)
        if m:
            target = int(m.group(1))
            if target == my_id:
                raise ValueError("不能关注自己")
            exists = conn.execute("SELECT 1 FROM follows WHERE follower_id=? AND followee_id=?",
                                  (my_id, target)).fetchone()
            if exists:
                conn.execute("DELETE FROM follows WHERE follower_id=? AND followee_id=?", (my_id, target))
            else:
                conn.execute("INSERT OR IGNORE INTO follows VALUES(?,?)", (my_id, target))
            conn.commit()
            return self.send_json({"following": not exists})

        m = re.fullmatch(r"/api/block/(\d+)", path)
        if m:
            target = int(m.group(1))
            if target == my_id:
                raise ValueError("不能拉黑自己")
            exists = conn.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?",
                                  (my_id, target)).fetchone()
            if exists:
                conn.execute("DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?", (my_id, target))
            else:
                conn.execute("INSERT OR IGNORE INTO blocks VALUES(?,?)", (my_id, target))
                conn.execute("DELETE FROM follows WHERE follower_id=? AND followee_id=?", (my_id, target))
            conn.commit()
            return self.send_json({"blocked": not exists})

        if path == "/api/posts":
            if not rate_ok(f"post:{my_id}", 10, 3600):
                return self.send_json({"error": "发太快了，歇一会儿"}, 429)
            content = str(data.get("content", "")).strip()[:500]
            if not content:
                raise ValueError("写点什么再发")
            if PHONE_RE.search(content):
                raise ValueError("动态里不要留手机号，只留游戏好友码就好")
            cur = conn.execute("INSERT INTO posts(user_id,content,created_at) VALUES(?,?,?)",
                               (my_id, content, int(time.time())))
            conn.commit()
            row = conn.execute("SELECT * FROM posts WHERE id=?", (cur.lastrowid,)).fetchone()
            return self.send_json({"post": post_dict(conn, row, my_id)})

        m = re.fullmatch(r"/api/posts/(\d+)/like", path)
        if m:
            pid = int(m.group(1))
            exists = conn.execute("SELECT 1 FROM likes WHERE post_id=? AND user_id=?",
                                  (pid, my_id)).fetchone()
            if exists:
                conn.execute("DELETE FROM likes WHERE post_id=? AND user_id=?", (pid, my_id))
            else:
                conn.execute("INSERT OR IGNORE INTO likes VALUES(?,?)", (pid, my_id))
            conn.commit()
            count = conn.execute("SELECT COUNT(*) c FROM likes WHERE post_id=?", (pid,)).fetchone()["c"]
            return self.send_json({"liked": not exists, "likes": count})

        m = re.fullmatch(r"/api/posts/(\d+)/comments", path)
        if m:
            if not rate_ok(f"comment:{my_id}", 30, 3600):
                return self.send_json({"error": "评论太快了"}, 429)
            content = str(data.get("content", "")).strip()[:300]
            if not content:
                raise ValueError("写点什么再发")
            if PHONE_RE.search(content):
                raise ValueError("评论里不要留手机号")
            conn.execute("INSERT INTO comments(post_id,user_id,content,created_at) VALUES(?,?,?,?)",
                         (int(m.group(1)), my_id, content, int(time.time())))
            conn.commit()
            return self.send_json({"ok": True})

        m = re.fullmatch(r"/api/messages/(\d+)", path)
        if m:
            if not rate_ok(f"msg:{my_id}", 60, 3600):
                return self.send_json({"error": "私信发太快了"}, 429)
            target = int(m.group(1))
            if target == my_id:
                raise ValueError("不能给自己发私信")
            if conn.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?",
                            (target, my_id)).fetchone():
                raise ValueError("对方已把你拉黑，私信发不过去")
            if conn.execute("SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?",
                            (my_id, target)).fetchone():
                raise ValueError("你拉黑了对方，先解除拉黑再聊")
            content = str(data.get("content", "")).strip()[:500]
            if not content:
                raise ValueError("写点什么再发")
            conn.execute(
                "INSERT INTO messages(sender_id,receiver_id,content,created_at) VALUES(?,?,?,?)",
                (my_id, target, content, int(time.time())))
            conn.commit()
            return self.send_json({"ok": True})

        if path == "/api/report":
            conn.execute(
                "INSERT INTO reports(reporter_id,target_type,target_id,reason,created_at) VALUES(?,?,?,?,?)",
                (my_id, str(data.get("target_type", "user"))[:20],
                 int(data.get("target_id", 0)), str(data.get("reason", ""))[:200], int(time.time())))
            conn.commit()
            return self.send_json({"ok": True})

        return self.send_json({"error": "找不到这个地址"}, 404)

    def do_DELETE(self):
        path = urlparse(self.path).path
        conn = db()
        try:
            m = re.fullmatch(r"/api/posts/(\d+)", path)
            if not m:
                return self.send_json({"error": "找不到这个地址"}, 404)
            me = self.current_user(conn)
            is_admin = ADMIN_TOKEN and self.headers.get("X-Admin-Token") == ADMIN_TOKEN
            row = conn.execute("SELECT * FROM posts WHERE id=?", (int(m.group(1)),)).fetchone()
            if not row:
                return self.send_json({"error": "动态不存在"}, 404)
            if not is_admin and (not me or me["id"] != row["user_id"]):
                return self.send_json({"error": "只能删自己的动态"}, 403)
            conn.execute("DELETE FROM posts WHERE id=?", (row["id"],))
            conn.commit()
            return self.send_json({"ok": True})
        finally:
            conn.close()


if __name__ == "__main__":
    init_db()
    print(f"点亮 running on http://0.0.0.0:{PORT}  db={DB_PATH}")
    class Server(ThreadingHTTPServer):
        daemon_threads = True
        request_queue_size = 256
        allow_reuse_address = True

    Server(("0.0.0.0", PORT), Handler).serve_forever()

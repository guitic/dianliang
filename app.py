#!/usr/bin/env python3
"""点亮 · 光遇玩家交友社区（非官方）
一个网站整合三种形态：搭子广场 + 完整社区（账号/动态/关注/私信）+ 随机遇见。
Python 标准库 + SQLite，零依赖。部署时可用环境变量切换端口与数据库路径。
"""
import base64
import hashlib
import random
import struct
import zlib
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
STATIC_DIR = (ROOT / "static").resolve()
STATIC_TYPES = {
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
}
DB_PATH = os.environ.get("DB_PATH", str(ROOT / "dianliang.db"))
PORT = int(os.environ.get("PORT", "8765"))
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "")
ADMIN_USERNAMES = {u.strip() for u in os.environ.get("ADMIN_USERNAMES", "").split(",") if u.strip()}
SEED_DEMO = os.environ.get("SEED_DEMO", "") == "1"

TAGS = ["固玩", "监护", "崽崽", "跑图搭子", "互心互火", "弹琴", "拍照", "萌新求带", "带萌新", "献祭搭子"]
PHONE_RE = re.compile(r"1[3-9]\d{9}")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")
BANNED_WORDS = ["加微信", "微信号", "加qq", "qq号", "代充", "刷钻", "刷单", "兼职赚钱",
                "博彩", "赌博", "裸聊", "约炮", "出售账号", "卖号", "低价充值"]


def check_content(text):
    low = str(text).lower().replace(" ", "")
    if PHONE_RE.search(str(text)):
        raise ValueError("不要留手机号，只留游戏好友码就好")
    if any(w in low for w in BANNED_WORDS):
        raise ValueError("内容里有不合适推广信息，改一下再发")


def notify(conn, user_id, actor_id, kind, post_id=None):
    if user_id and actor_id and user_id != actor_id:
        conn.execute(
            "INSERT INTO notifications(user_id,actor_id,kind,post_id,created_at) VALUES(?,?,?,?,?)",
            (user_id, actor_id, kind, post_id, int(time.time())))


def valid_image(data_url, max_len=700_000):
    if not data_url:
        return ""
    if len(data_url) > max_len or not re.match(r"data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$", data_url):
        raise ValueError("图片太大了或格式不对，换一张试试")
    return data_url


# ---------- 自绘图形验证码（注册用，零依赖 PNG） ----------
_CAPTCHA_FONT = {
    "A": "01110 10001 10001 11111 10001 10001 10001",
    "B": "11110 10001 10001 11110 10001 10001 11110",
    "C": "01110 10001 10000 10000 10000 10001 01110",
    "D": "11100 10010 10001 10001 10001 10010 11100",
    "E": "11111 10000 10000 11110 10000 10000 11111",
    "F": "11111 10000 10000 11110 10000 10000 10000",
    "G": "01110 10001 10000 10111 10001 10001 01111",
    "H": "10001 10001 10001 11111 10001 10001 10001",
    "J": "00111 00010 00010 00010 00010 10010 01100",
    "K": "10001 10010 10100 11000 10100 10010 10001",
    "M": "10001 11011 10101 10101 10001 10001 10001",
    "N": "10001 11001 10101 10011 10001 10001 10001",
    "P": "11110 10001 10001 11110 10000 10000 10000",
    "Q": "01110 10001 10001 10001 10101 10010 01101",
    "R": "11110 10001 10001 11110 10100 10010 10001",
    "S": "01111 10000 10000 01110 00001 00001 11110",
    "T": "11111 00100 00100 00100 00100 00100 00100",
    "U": "10001 10001 10001 10001 10001 10001 01110",
    "V": "10001 10001 10001 10001 10001 01010 00100",
    "W": "10001 10001 10001 10101 10101 10101 01010",
    "X": "10001 01010 00100 00100 00100 01010 10001",
    "Y": "10001 01010 00100 00100 00100 00100 00100",
    "Z": "11111 00001 00010 00100 01000 10000 11111",
    "2": "01110 10001 00001 00010 00100 01000 11111",
    "3": "11111 00010 00100 00010 00001 10001 01110",
    "4": "00010 00110 01010 10010 11111 00010 00010",
    "5": "11111 10000 11110 00001 00001 10001 01110",
    "6": "00110 01000 10000 11110 10001 10001 01110",
    "7": "11111 00001 00010 00100 01000 01000 01000",
    "8": "01110 10001 10001 01110 10001 10001 01110",
    "9": "01110 10001 10001 01111 00001 00010 01100",
}
_captchas = {}  # token -> (code, 过期时间)


def _png_bytes(w, h, pixels):
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + bytes(pixels[y * w * 3:(y + 1) * w * 3]) for y in range(h))
    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw))
            + chunk(b"IEND", b""))


def make_captcha():
    code = "".join(secrets.choice(list(_CAPTCHA_FONT)) for _ in range(4))
    w, h, scale = 150, 50, 4
    bg = (247, 243, 234)
    pixels = bytearray(bytes(bg) * w * h)
    rnd = random.Random(secrets.randbits(32))

    def put(x, y, color):
        if 0 <= x < w and 0 <= y < h:
            i = (y * w + x) * 3
            pixels[i:i + 3] = bytes(color)

    colors = [(38, 64, 74), (46, 111, 115), (122, 82, 40), (70, 60, 110)]
    for idx, ch in enumerate(code):
        rows = _CAPTCHA_FONT[ch].split()
        ox = 12 + idx * 34 + rnd.randint(-2, 2)
        oy = 10 + rnd.randint(-3, 3)
        color = colors[idx % len(colors)]
        for ry, row in enumerate(rows):
            for rx, bit in enumerate(row):
                if bit == "1":
                    for dy in range(scale):
                        for dx in range(scale):
                            put(ox + rx * scale + dx, oy + ry * scale + dy, color)
    for _ in range(3):  # 干扰线
        y0, y1 = rnd.randint(0, h - 1), rnd.randint(0, h - 1)
        color = (190, 175, 150)
        for x in range(w):
            put(x, y0 + (y1 - y0) * x // w, color)
    for _ in range(160):  # 噪点
        put(rnd.randint(0, w - 1), rnd.randint(0, h - 1), (200, 188, 165))
    token = secrets.token_urlsafe(16)
    now = time.time()
    for t in [t for t, (_, exp) in _captchas.items() if exp < now]:
        del _captchas[t]
    _captchas[token] = (code, now + 300)
    img = base64.b64encode(_png_bytes(w, h, pixels)).decode()
    return {"captcha_token": token, "captcha_image": "data:image/png;base64," + img}


def check_captcha(token, answer):
    item = _captchas.pop(str(token or ""), None)
    if not item or item[1] < time.time():
        return False
    return hmac.compare_digest(item[0], str(answer or "").strip().upper())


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
            platform TEXT NOT NULL DEFAULT '',
            wings INTEGER NOT NULL DEFAULT 0,
            online_time TEXT NOT NULL DEFAULT '',
            tags TEXT NOT NULL DEFAULT '[]',
            intro TEXT NOT NULL DEFAULT '',
            friend_code TEXT NOT NULL DEFAULT '',
            avatar_color TEXT NOT NULL DEFAULT '#2e6f73',
            created_at INTEGER NOT NULL,
            last_seen INTEGER NOT NULL DEFAULT 0,
            profile_complete INTEGER NOT NULL DEFAULT 1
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
        CREATE TABLE IF NOT EXISTS notifications(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            actor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            kind TEXT NOT NULL,
            post_id INTEGER,
            created_at INTEGER NOT NULL,
            read_at INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read_at);
        CREATE TABLE IF NOT EXISTS stats_daily(
            day TEXT PRIMARY KEY,
            views INTEGER NOT NULL DEFAULT 0,
            registers INTEGER NOT NULL DEFAULT 0
        );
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
    cols = [r[1] for r in conn.execute("PRAGMA table_info(users)")]
    for col, ddl in [("profile_complete", "INTEGER NOT NULL DEFAULT 1"),
                     ("banned", "INTEGER NOT NULL DEFAULT 0"),
                     ("avatar_image", "TEXT NOT NULL DEFAULT ''")]:
        if col not in cols:
            conn.execute(f"ALTER TABLE users ADD COLUMN {col} {ddl}")
    pcols = [r[1] for r in conn.execute("PRAGMA table_info(posts)")]
    if "image" not in pcols:
        conn.execute("ALTER TABLE posts ADD COLUMN image TEXT NOT NULL DEFAULT ''")
    conn.commit()

    if SEED_DEMO and conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"] == 0:
        seed_demo(conn)
    conn.close()


def hash_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000).hex()


def make_user(conn, username, password, profile, profile_complete=1):
    salt = secrets.token_hex(16)
    cur = conn.execute(
        """INSERT INTO users(username,password_hash,salt,nickname,wings,online_time,
           tags,intro,friend_code,avatar_color,created_at,last_seen,profile_complete)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            username.lower(), hash_password(password, salt), salt,
            profile["nickname"], profile["wings"], profile["online_time"],
            json.dumps(profile["tags"], ensure_ascii=False), profile["intro"],
            profile["friend_code"], profile["avatar_color"], int(time.time()), int(time.time()), profile_complete,
        ),
    )
    return cur.lastrowid


def seed_demo(conn):
    demo = [
        ("demo_yunye", "云野的风", 10, "晚上 8 点后", ["固玩", "跑图搭子"],
         "老玩家，跑图路线熟，喜欢慢慢飞不赶时间。想找个能长期一起跑图聊天的固玩。（示例卡）",
         "SKY-DEMO-0001", "#2e6f73"),
        ("demo_xiagu", "霞谷滑雪人", 8, "周末全天", ["拍照", "弹琴"],
         "霞谷常驻，爱拍照爱弹琴，曲库不小。欢迎来听歌，也欢迎教我新曲子。（示例卡）",
         "SKY-DEMO-0002", "#d96f4e"),
        ("demo_mengxin", "刚出晨岛", 3, "晚上 9 点后", ["萌新求带", "崽崽"],
         "刚玩两周，雨林还不敢一个人去。想找个耐心的监护，教我跑图和献祭。（示例卡）",
         "SKY-DEMO-0003", "#e8a33d"),
        ("demo_mutu", "墓土巡逻队", 11, "深夜", ["献祭搭子", "带萌新"],
         "每周献祭不落，墓土闭着眼走。萌新跟紧我，别怕冥龙。（示例卡）",
         "SKY-DEMO-0004", "#5b5f97"),
        ("demo_huxin", "互心小能手", 9, "每天早上", ["互心互火"],
         "稳定互心互火，每天早上上线点火送心，从不拖欠。来几个长期互心的朋友。（示例卡）",
         "SKY-DEMO-0005", "#8a7ca8"),
        ("demo_jinge", "禁阁读书人", 10, "下午", ["固玩", "拍照"],
         "喜欢在禁阁和云巢挂机看风景，偶尔跑图。想找个安静的搭子，一起看日落。（示例卡）",
         "SKY-DEMO-0006", "#3f7d5c"),
    ]
    ids = []
    for username, nick, wings, online, tags, intro, code, color in demo:
        ids.append(make_user(conn, username, "demo1234", {
            "nickname": nick, "wings": wings, "online_time": online,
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
    try:
        wings = max(0, min(15, int(data.get("wings", 0))))
    except (TypeError, ValueError):
        wings = 0
    tags = [t for t in data.get("tags", []) if t in TAGS][:4]
    if not tags:
        raise ValueError("请选择标签")
    intro = str(data.get("intro", "")).strip()[:200]
    online_time = str(data.get("online_time", "")).strip()[:30]
    friend_code = str(data.get("friend_code", "")).strip().upper().replace(" ", "")
    if re.fullmatch(r"[A-Z0-9]{12}", friend_code):
        friend_code = f"{friend_code[:4]}-{friend_code[4:8]}-{friend_code[8:]}"
    if not friend_code:
        raise ValueError("好友码不能为空")
    if not re.fullmatch(r"[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}", friend_code):
        raise ValueError("好友码格式错误")
    color = str(data.get("avatar_color", "#2e6f73"))
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        color = "#2e6f73"
    for text in (nickname, intro, online_time, friend_code):
        check_content(text)
    avatar_image = valid_image(str(data.get("avatar_image", "")), 300_000)
    return {
        "nickname": nickname, "wings": wings,
        "online_time": online_time, "tags": tags, "intro": intro,
        "friend_code": friend_code, "avatar_color": color, "avatar_image": avatar_image,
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
        "id": r["id"], "nickname": r["nickname"],
        "wings": r["wings"], "online_time": r["online_time"],
        "tags": json.loads(r["tags"]), "intro": r["intro"],
        "friend_code": r["friend_code"], "avatar_color": r["avatar_color"],
        "followers": followers.get(r["id"], 0),
        "following_count": following_counts.get(r["id"], 0),
        "is_following": r["id"] in following_set,
        "is_blocked": r["id"] in blocked_set,
        "is_me": viewer_id == r["id"],
        "profile_complete": bool(r["profile_complete"]),
        "avatar_image": r["avatar_image"],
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
        "id": r["id"], "content": r["content"], "image": r["image"], "created_at": r["created_at"],
        "author": authors[r["user_id"]],
        "likes": likes.get(r["id"], 0), "liked": r["id"] in liked_set,
        "comments": comments.get(r["id"], 0),
        "is_mine": viewer_id == r["user_id"],
    } for r in rows]


def post_dict(conn, row, viewer_id=None):
    return posts_dict(conn, [row], viewer_id)[0]


def comments_list(conn, post_id, viewer_id=None):
    """按时间顺序列出评论；登录用户看不到被自己拉黑或拉黑了自己的人。"""
    sql = ("SELECT c.* FROM comments c JOIN users u ON u.id=c.user_id "
           "WHERE c.post_id=? AND u.banned=0")
    args = [post_id]
    if viewer_id:
        sql += (" AND c.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?)"
                " AND c.user_id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?)")
        args += [viewer_id, viewer_id]
    rows = conn.execute(sql + " ORDER BY c.id", args).fetchall()
    if not rows:
        return []
    author_ids = list({r["user_id"] for r in rows})
    marks = ",".join("?" * len(author_ids))
    authors = {u["id"]: u for u in public_users(conn, conn.execute(
        f"SELECT * FROM users WHERE id IN ({marks})", author_ids).fetchall(), viewer_id)}
    return [{"id": r["id"], "content": r["content"], "created_at": r["created_at"],
             "author": authors[r["user_id"]]} for r in rows if r["user_id"] in authors]


def blocked_between(conn, a, b):
    return conn.execute(
        "SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)",
        (a, b, b, a)).fetchone() is not None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def real_ip(self):
        cf = self.headers.get("CF-Connecting-IP", "")
        if cf:
            return cf.strip()
        xff = self.headers.get("X-Forwarded-For", "")
        if xff:
            return xff.split(",")[0].strip()
        return self.headers.get("X-Real-IP") or self.client_address[0]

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
        if length > 900_000:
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

    def serve_static(self, path):
        """只读提供 static/ 下的前端资源（文件名白名单，禁止路径穿越）。"""
        name = path[len("/static/"):]
        if not re.fullmatch(r"[A-Za-z0-9_\-]+(?:\.[A-Za-z0-9]+)+", name):
            return self.send_json({"error": "找不到这个地址"}, 404)
        target = (STATIC_DIR / name).resolve()
        if target.parent != STATIC_DIR or not target.is_file():
            return self.send_json({"error": "找不到这个地址"}, 404)
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", STATIC_TYPES.get(target.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    # ---------- 路由 ----------
    def do_GET(self):
        parsed = urlparse(self.path)
        path, qs = parsed.path, parse_qs(parsed.query)
        if path.startswith("/static/"):
            return self.serve_static(path)
        if path in ("/", "/index.html"):
            try:
                c = db()
                c.execute("INSERT INTO stats_daily(day,views) VALUES(date('now','+8 hours'),1) "
                          "ON CONFLICT(day) DO UPDATE SET views=views+1")
                c.commit(); c.close()
            except Exception:
                pass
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
        ip = self.real_ip()
        me = self.current_user(conn)
        my_id = me["id"] if me else None

        if path == "/api/captcha":
            if not rate_ok(f"captcha:{ip}", 120, 3600):
                return self.send_json({"error": "刷新太频繁，歇一会儿"}, 429)
            return self.send_json(make_captcha())
        if path == "/api/me":
            if not me:
                return self.send_json({"user": None})
            unread = conn.execute(
                "SELECT COUNT(*) c FROM messages WHERE receiver_id=? AND read_at IS NULL", (my_id,)
            ).fetchone()["c"]
            notif = conn.execute(
                "SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read_at IS NULL",
                (my_id,)).fetchone()["c"]
            return self.send_json({"user": public_user(conn, me, my_id), "unread": unread,
                                   "notif_unread": notif})

        if path == "/api/stats":
            return self.send_cached("stats", lambda: {
                "users": conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
                "posts": conn.execute("SELECT COUNT(*) c FROM posts").fetchone()["c"],
            })

        if path == "/api/cards":
            tag = qs.get("tag", [""])[0]
            q = qs.get("q", [""])[0].strip()
            offset = max(0, int(qs.get("offset", ["0"])[0] or 0)) if qs.get("offset", ["0"])[0].isdigit() else 0

            def compute_cards():
                rows = conn.execute(
                    "SELECT * FROM users WHERE profile_complete=1 AND banned=0 AND friend_code!='' AND tags!='[]' ORDER BY last_seen DESC, id DESC LIMIT 500").fetchall()
                picked = []
                for row in rows:
                    if tag and tag not in json.loads(row["tags"]):
                        continue
                    if q and q not in row["nickname"] and q not in row["intro"]:
                        continue
                    if my_id and conn.execute(
                            "SELECT 1 FROM blocks WHERE blocker_id=? AND blocked_id=?",
                            (my_id, row["id"])).fetchone():
                        continue
                    picked.append(row)
                page = picked[offset:offset + 60]
                return {"cards": public_users(conn, page, my_id),
                        "has_more": len(picked) > offset + 60}

            if my_id:
                return self.send_json(compute_cards())
            return self.send_cached(f"cards:{tag}:{q}:{offset}", compute_cards)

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

        m = re.fullmatch(r"/api/users/(\d+)/follows", path)
        if m:
            uid = int(m.group(1))
            if not conn.execute("SELECT 1 FROM users WHERE id=?", (uid,)).fetchone():
                return self.send_json({"error": "这个人不存在"}, 404)
            followers = conn.execute(
                "SELECT u.* FROM follows f JOIN users u ON u.id=f.follower_id "
                "WHERE f.followee_id=? AND u.banned=0 ORDER BY u.last_seen DESC, u.id DESC LIMIT 100",
                (uid,)).fetchall()
            following = conn.execute(
                "SELECT u.* FROM follows f JOIN users u ON u.id=f.followee_id "
                "WHERE f.follower_id=? AND u.banned=0 ORDER BY u.last_seen DESC, u.id DESC LIMIT 100",
                (uid,)).fetchall()
            return self.send_json({
                "followers": public_users(conn, followers, my_id),
                "following": public_users(conn, following, my_id),
            })

        if path == "/api/match":
            if not me:
                return self.send_json({"error": "登录后才能随机遇见"}, 401)
            exclude = {int(x) for x in qs.get("exclude", [""])[0].split(",") if x.isdigit()}
            rows = conn.execute("SELECT * FROM users WHERE id!=? AND profile_complete=1 AND banned=0 AND friend_code!='' AND tags!='[]'", (my_id,)).fetchall()
            pool = []
            for row in rows:
                if row["id"] in exclude:
                    continue
                if blocked_between(conn, my_id, row["id"]):
                    continue
                pool.append(row)
            if not pool:
                return self.send_json({"user": None, "pool": 0,
                                       "message": "现在还没有其他旅人，晚点再来点亮蜡烛吧"})
            chosen = secrets.choice(pool)
            return self.send_json({"user": public_user(conn, chosen, my_id), "pool": len(pool) - 1})

        if path == "/api/posts":
            before = qs.get("before", [""])[0]
            q = qs.get("q", [""])[0].strip()
            sql = "SELECT p.* FROM posts p JOIN users u ON u.id=p.user_id WHERE u.banned=0"
            args = []
            if my_id:
                # 双向屏蔽：看不到自己拉黑的人，也看不到拉黑了自己的人
                sql += (" AND p.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id=?)"
                        " AND p.user_id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id=?)")
                args += [my_id, my_id]
            if before.isdigit():
                sql += " AND p.id<?"; args.append(int(before))
            if q:
                sql += " AND (p.content LIKE ? OR u.nickname LIKE ?)"
                args += [f"%{q}%", f"%{q}%"]
            sql += " ORDER BY p.id DESC LIMIT 51"
            rows = conn.execute(sql, args).fetchall()
            has_more = len(rows) > 50
            rows = rows[:50]
            if my_id or q or before:
                return self.send_json({"posts": posts_dict(conn, rows, my_id), "has_more": has_more})
            return self.send_cached("posts", lambda: {"posts": posts_dict(conn, rows, None),
                                                      "has_more": has_more})

        m = re.fullmatch(r"/api/posts/(\d+)", path)
        if m:
            pid = int(m.group(1))
            row = conn.execute(
                "SELECT p.* FROM posts p JOIN users u ON u.id=p.user_id WHERE p.id=? AND u.banned=0",
                (pid,)).fetchone()
            if not row or (my_id and blocked_between(conn, my_id, row["user_id"])):
                return self.send_json({"error": "动态不存在或已被删除"}, 404)
            return self.send_json({
                "post": post_dict(conn, row, my_id),
                "comments": comments_list(conn, pid, my_id),
            })

        m = re.fullmatch(r"/api/posts/(\d+)/comments", path)
        if m:
            return self.send_json({"comments": comments_list(conn, int(m.group(1)), my_id)})

        if path == "/api/notifications":
            if not me:
                return self.send_json({"error": "先登录"}, 401)
            rows = conn.execute(
                "SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50",
                (my_id,)).fetchall()
            out = []
            for r in rows:
                actor = conn.execute("SELECT * FROM users WHERE id=?", (r["actor_id"],)).fetchone()
                if not actor:
                    continue
                out.append({"id": r["id"], "kind": r["kind"], "post_id": r["post_id"],
                            "created_at": r["created_at"], "read": bool(r["read_at"]),
                            "actor": public_user(conn, actor, my_id)})
            conn.execute("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",
                         (int(time.time()), my_id))
            conn.commit()
            return self.send_json({"notifications": out})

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
        ip = self.real_ip()

        if path == "/api/register":
            if not rate_ok(f"reg:{ip}", 5, 3600):
                return self.send_json({"error": "注册太频繁，歇一会儿"}, 429)
            if not check_captcha(data.get("captcha_token"), data.get("captcha_code")):
                raise ValueError("验证码不对或已过期，点图片换一张再试")
            username = str(data.get("username", "")).strip()
            password = str(data.get("password", ""))
            if not USERNAME_RE.match(username):
                raise ValueError("用户名要 3-20 位字母、数字或下划线")
            if username.lower() in {"wwq", "admin", "administrator", "root", "system", "dianliang"}:
                raise ValueError("这个用户名不能用，换一个")
            if len(password) < 6:
                raise ValueError("密码至少 6 位")
            if conn.execute("SELECT 1 FROM users WHERE username=?", (username.lower(),)).fetchone():
                raise ValueError("这个用户名被占用了，换一个")
            profile = {"nickname": username[:20], "wings": 0, "online_time": "",
                       "tags": [], "intro": "", "friend_code": "", "avatar_color": "#2e6f73"}
            uid = make_user(conn, username, password, profile, profile_complete=0)
            conn.execute("INSERT INTO stats_daily(day,registers) VALUES(date('now','+8 hours'),1) "
                         "ON CONFLICT(day) DO UPDATE SET registers=registers+1")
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
            if row and row["banned"]:
                raise ValueError("这个账号已被封禁")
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

        if path.startswith("/api/admin/"):
            me_admin = self.current_user(conn)
            is_admin_user = me_admin and me_admin["username"] in ADMIN_USERNAMES
            if not is_admin_user and (not ADMIN_TOKEN or self.headers.get("X-Admin-Token") != ADMIN_TOKEN):
                return self.send_json({"error": "管理员口令不对"}, 403)
            if path == "/api/admin/overview":
                reports = [dict(r) for r in conn.execute(
                    "SELECT * FROM reports ORDER BY id DESC LIMIT 50")]
                users = [dict(r) for r in conn.execute(
                    "SELECT id,username,nickname,wings,banned,profile_complete,created_at "
                    "FROM users ORDER BY id DESC LIMIT 50")]
                posts = [dict(r) for r in conn.execute(
                    "SELECT p.id,p.content,p.created_at,u.nickname FROM posts p "
                    "JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 30")]
                daily = [dict(r) for r in conn.execute(
                    "SELECT * FROM stats_daily ORDER BY day DESC LIMIT 7")]
                totals = {
                    "users": conn.execute("SELECT COUNT(*) c FROM users").fetchone()["c"],
                    "posts": conn.execute("SELECT COUNT(*) c FROM posts").fetchone()["c"],
                    "reports": conn.execute("SELECT COUNT(*) c FROM reports").fetchone()["c"],
                }
                return self.send_json({"reports": reports, "users": users, "posts": posts,
                                       "daily": daily, "totals": totals})
            if path == "/api/admin/delete-post":
                conn.execute("DELETE FROM posts WHERE id=?", (int(data.get("post_id", 0)),))
            elif path == "/api/admin/ban-user":
                uid = int(data.get("user_id", 0))
                conn.execute("UPDATE users SET banned=1 WHERE id=?", (uid,))
                conn.execute("DELETE FROM sessions WHERE user_id=?", (uid,))
            elif path == "/api/admin/unban-user":
                conn.execute("UPDATE users SET banned=0 WHERE id=?", (int(data.get("user_id", 0)),))
            elif path == "/api/admin/dismiss-report":
                conn.execute("DELETE FROM reports WHERE id=?", (int(data.get("report_id", 0)),))
            else:
                return self.send_json({"error": "找不到这个地址"}, 404)
            conn.commit()
            return self.send_json({"ok": True})

        me = self.require_user(conn)
        if not me:
            return
        my_id = me["id"]

        if path == "/api/me":
            profile = clean_profile(data)
            conn.execute(
                """UPDATE users SET nickname=?,wings=?,online_time=?,tags=?,
                   intro=?,friend_code=?,avatar_color=?,avatar_image=?,profile_complete=1 WHERE id=?""",
                (profile["nickname"], profile["wings"], profile["online_time"],
                 json.dumps(profile["tags"], ensure_ascii=False), profile["intro"],
                 profile["friend_code"], profile["avatar_color"], profile["avatar_image"], my_id))
            conn.commit()
            row = conn.execute("SELECT * FROM users WHERE id=?", (my_id,)).fetchone()
            return self.send_json({"user": public_user(conn, row, my_id)})

        if path == "/api/change-password":
            old_pw = str(data.get("old_password", ""))
            new_pw = str(data.get("new_password", ""))
            if len(new_pw) < 6:
                raise ValueError("新密码至少 6 位")
            if not hmac.compare_digest(hash_password(old_pw, me["salt"]), me["password_hash"]):
                raise ValueError("原密码不对")
            salt = secrets.token_hex(16)
            conn.execute("UPDATE users SET password_hash=?,salt=? WHERE id=?",
                         (hash_password(new_pw, salt), salt, my_id))
            # 其他设备全部下线，只保留当前会话
            cookie = self.headers.get("Cookie", "")
            m = re.search(r"session=([A-Za-z0-9_\-]+)", cookie)
            keep = hashlib.sha256(m.group(1).encode()).hexdigest() if m else ""
            conn.execute("DELETE FROM sessions WHERE user_id=? AND token_hash!=?", (my_id, keep))
            conn.commit()
            return self.send_json({"ok": True})

        if path == "/api/delete-account":
            pw = str(data.get("password", ""))
            if not hmac.compare_digest(hash_password(pw, me["salt"]), me["password_hash"]):
                raise ValueError("密码不对，账号没有删除")
            conn.execute("DELETE FROM users WHERE id=?", (my_id,))
            conn.commit()
            return self.send_json({"ok": True},
                                  extra_headers={"Set-Cookie": "session=; Path=/; Max-Age=0"})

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
                notify(conn, target, my_id, "follow")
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
            image = valid_image(str(data.get("image", "")))
            if not content and not image:
                raise ValueError("写点什么再发")
            check_content(content)
            cur = conn.execute("INSERT INTO posts(user_id,content,image,created_at) VALUES(?,?,?,?)",
                               (my_id, content, image, int(time.time())))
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
                prow = conn.execute("SELECT user_id FROM posts WHERE id=?", (pid,)).fetchone()
                if prow:
                    notify(conn, prow["user_id"], my_id, "like", pid)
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
            check_content(content)
            conn.execute("INSERT INTO comments(post_id,user_id,content,created_at) VALUES(?,?,?,?)",
                         (int(m.group(1)), my_id, content, int(time.time())))
            prow = conn.execute("SELECT user_id FROM posts WHERE id=?", (int(m.group(1)),)).fetchone()
            if prow:
                notify(conn, prow["user_id"], my_id, "comment", int(m.group(1)))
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
            low = content.lower().replace(" ", "")
            if any(w in low for w in BANNED_WORDS):
                raise ValueError("内容里有不合适推广信息，改一下再发")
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

#!/usr/bin/env python3
"""P0 安全与契约回归测试（验收用）。

设计意图：这些用例描述的是「修复后应满足的行为」，在当前代码上运行应当失败；
每修完一项 P0，对应用例就应转绿。修完全部 P0 后本文件应 100% 通过。

运行（在项目根目录或任意目录均可）：
    python "团队技术提升方案/验收测试/test_p0_security.py"

约束：
- 只使用 Python 标准库，不需要安装任何依赖。
- 使用临时 SQLite 数据库 + 进程内启动 ThreadingHTTPServer，不读写 dianliang.db。
- 不依赖浏览器，纯 HTTP 断言 + 一条静态扫描（守住前端内联事件 XSS 入口）。
"""
import hashlib
import http.client as httpclient
import json
import os
import re
import secrets
import socket
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
TMP_DIR = tempfile.mkdtemp(prefix="dianliang_test_")
os.environ["DB_PATH"] = os.path.join(TMP_DIR, "test.db")
os.environ.pop("ADMIN_TOKEN", None)
os.environ.pop("ADMIN_USERNAMES", None)   # 不配置：验证「默认配置」下的行为
sys.path.insert(0, str(ROOT))

import app  # noqa: E402

app.init_db()


class _Server(app.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def _free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


PORT = _free_port()
SERVER = _Server(("127.0.0.1", PORT), app.Handler)
threading.Thread(target=SERVER.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{PORT}"


def http(method, path, body=None, headers=None, raw=False, timeout=10):
    data = None
    h = dict(headers or {})
    if body is not None:
        data = body if raw else json.dumps(body).encode()
        h.setdefault("Content-Type", "application/json")
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, dict(resp.headers), resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read().decode("utf-8", "replace")


def seed_user(username, password="pass1234", profile_complete=1):
    conn = app.db()
    uid = app.make_user(conn, username, password, {
        "nickname": username, "wings": 3, "online_time": "晚上", "tags": ["固玩"],
        "intro": "测试用户", "friend_code": f"CODE-{username}", "avatar_color": "#2e6f73",
    }, profile_complete=profile_complete)
    conn.commit()
    conn.close()
    return uid


def make_session(uid):
    token = "tok_" + secrets.token_hex(16)
    conn = app.db()
    conn.execute("INSERT INTO sessions VALUES(?,?,?)",
                 (hashlib.sha256(token.encode()).hexdigest(), uid, int(time.time()) + 3600))
    conn.commit()
    conn.close()
    return token


def error_text(body):
    try:
        obj = json.loads(body)
    except Exception:
        return body
    err = obj.get("error") if isinstance(obj, dict) else None
    if isinstance(err, dict):
        return str(err.get("message", ""))
    return str(err or "")


class P0SecurityRegressionTest(unittest.TestCase):
    maxDiff = None

    # ---------- P0-1 默认管理员用户名提权 ----------
    def test_01_default_admin_username_cannot_escalate(self):
        """默认配置下，注册/占用用户名 wwq 不应自动获得管理员权限。"""
        uid = seed_user("wwq")
        token = make_session(uid)
        st, _, body = http("POST", "/api/admin/overview", {},
                           {"Cookie": f"session={token}"})
        self.assertEqual(
            st, 403,
            f"默认配置下用户名 wwq 不应自动成为管理员（实际 {st}）：{body[:160]}")

    # ---------- P0-4 请求体解析 ----------
    def test_02_malformed_json_does_not_leak_internals(self):
        """非对象 JSON 请求体应返回干净的 400，不能泄露 Python 异常文本。"""
        st, _, body = http("POST", "/api/login", b"[]", raw=True)
        self.assertEqual(st, 400)
        msg = error_text(body)
        for leak in ("attribute", "object has no", "nonetype", "foreign key", "sqlite", "traceback"):
            self.assertNotIn(leak, msg.lower(), f"错误信息泄露内部细节：{msg!r}")

    def test_03_null_tags_returns_clean_400(self):
        """tags 传 null 应返回干净的 400，而不是 'NoneType' object is not iterable。"""
        uid = seed_user("tag_tester")
        token = make_session(uid)
        st, _, body = http("POST", "/api/me",
                           {"nickname": "ok", "tags": None},
                           {"Cookie": f"session={token}"})
        self.assertEqual(st, 400)
        msg = error_text(body)
        self.assertNotIn("nonetype", msg.lower(), f"错误信息泄露内部细节：{msg!r}")
        self.assertNotIn("iterable", msg.lower(), f"错误信息泄露内部细节：{msg!r}")

    def test_04_negative_content_length_is_rejected(self):
        """Content-Length 为负数时应立即 4xx，不能挂起工作线程等待连接关闭。"""
        conn = httpclient.HTTPConnection("127.0.0.1", PORT, timeout=2)
        conn.putrequest("POST", "/api/login")
        conn.putheader("Content-Type", "application/json")
        conn.putheader("Content-Length", "-1")
        conn.endheaders()
        status = None
        try:
            resp = conn.getresponse()
            status = resp.status
            resp.read()
        except (TimeoutError, socket.timeout):
            self.fail("Content-Length=-1 时服务端挂起（read(-1) 阻塞工作线程），2 秒内无响应")
        except Exception as e:  # noqa: BLE001
            self.fail(f"Content-Length=-1 时连接异常断开而非返回 4xx：{type(e).__name__}: {e}")
        finally:
            conn.close()
        self.assertIn(status, (400, 411, 413), f"期望 4xx，实际 {status}")

    # ---------- P1-4 资源不存在语义 ----------
    def test_05_nonexistent_targets_return_404(self):
        """对不存在的动态/用户做点赞、关注、评论、私信，应返回 404 而非 400 FK 报错。"""
        uid = seed_user("target_tester")
        token = make_session(uid)
        cookie = {"Cookie": f"session={token}"}
        cases = [
            ("like 不存在动态", "POST", "/api/posts/999999/like", {}),
            ("follow 不存在用户", "POST", "/api/follow/999999", {}),
            ("评论不存在动态", "POST", "/api/posts/999999/comments", {"content": "hi"}),
            ("私信不存在用户", "POST", "/api/messages/999999", {"content": "hi"}),
        ]
        for name, method, path, payload in cases:
            with self.subTest(name=name):
                st, _, body = http(method, path, payload, cookie)
                self.assertEqual(st, 404, f"{name}: 期望 404，实际 {st} {body[:120]}")
                self.assertNotIn("foreign key", body.lower())

    # ---------- P0-3 限流绕过 ----------
    def test_06_rate_limit_not_bypassable_by_spoofed_xff(self):
        """伪造 X-Forwarded-For 不应绕过基于 IP 的登录限流。"""
        codes = []
        for i in range(25):
            st, _, _ = http("POST", "/api/login",
                            {"username": "no_such_user_rate", "password": "x"},
                            {"X-Forwarded-For": f"203.0.113.{i + 1}"})
            codes.append(st)
        self.assertIn(429, codes,
                      f"25 次伪造不同 X-Forwarded-For 的登录尝试均未被限流：{codes}")

    # ---------- P1-5 GET 无副作用 ----------
    def test_07_get_notifications_has_no_side_effect(self):
        """GET /api/notifications 不应修改已读状态（已读应走显式 POST）。"""
        uid_a = seed_user("notif_receiver")
        uid_b = seed_user("notif_actor")
        tok_b = make_session(uid_b)
        st, _, _ = http("POST", f"/api/follow/{uid_a}", {}, {"Cookie": f"session={tok_b}"})
        self.assertEqual(st, 200)
        tok_a = make_session(uid_a)
        cookie = {"Cookie": f"session={tok_a}"}
        st1, _, b1 = http("GET", "/api/notifications", None, cookie)
        st2, _, b2 = http("GET", "/api/notifications", None, cookie)
        self.assertEqual((st1, st2), (200, 200))
        n1 = json.loads(b1).get("notifications", [])
        n2 = json.loads(b2).get("notifications", [])
        self.assertTrue(n1 and n2, "通知列表不应为空")
        self.assertFalse(n1[0]["read"])
        self.assertFalse(n2[0]["read"], "连续两次 GET 后 read 由 false 变成 true：GET 产生了写副作用")

    # ---------- P0-2 前端 XSS 入口 ----------
    def test_08_no_esc_inside_inline_handler_string(self):
        """index.html 的内联 onclick 里不得用 esc() 结果拼 JS 字符串（实体会被浏览器解码）。"""
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        bad = re.findall(r'onclick="[^"]*\$\{esc\(', html)
        self.assertEqual(
            bad, [],
            "内联事件处理器中拼接 esc() 结果仍可被 &#39; 实体解码闭合 JS 字符串（存储型 XSS）：\n  "
            + "\n  ".join(bad[:3]))

    # ---------- P1-6 安全响应头 ----------
    def test_09_security_headers_present(self):
        """HTML 响应应带基础安全响应头。"""
        st, headers, _ = http("GET", "/")
        self.assertEqual(st, 200)
        lower = {k.lower(): v for k, v in headers.items()}
        self.assertEqual(lower.get("x-content-type-options"), "nosniff")
        self.assertIn("content-security-policy", lower)
        self.assertIn("referrer-policy", lower)
        self.assertIn("x-frame-options", lower)


if __name__ == "__main__":
    try:
        unittest.main(verbosity=2)
    finally:
        SERVER.shutdown()

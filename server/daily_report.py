#!/usr/bin/env python3
"""Shared store for the daily-report app. Listens on localhost only."""

from __future__ import annotations

import json
import os
import re
import secrets
import sys
import tempfile
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "8796"))
ROOT = Path(os.environ.get("DATA_DIR", "/var/lib/daily-report"))
STATE_PATH = ROOT / "state.json"
UPLOAD_DIR = ROOT / "uploads"
LOCK_PATH = ROOT / ".lock"
MAX_BYTES = 100 * 1024 * 1024
MAX_FILES = 20
SPEECH_MAX = 3 * 1024 * 1024
MODEL_DIR = ROOT / "models" / "faster-whisper-small"
CN = timezone(timedelta(hours=8))
BLOCKED_EXT = {
    ".html",
    ".htm",
    ".svg",
    ".js",
    ".mjs",
    ".xhtml",
    ".php",
    ".phtml",
    ".exe",
    ".sh",
    ".cgi",
    ".xml",
    ".shtml",
}

file_lock = threading.Lock()
token_lock = threading.Lock()
speech_lock = threading.Lock()
speech_model = None
TOKENS: dict[str, dict[str, str | None]] = {}


def now_iso() -> str:
    return datetime.now(CN).isoformat()


def today() -> str:
    return datetime.now(CN).date().isoformat()


def shift(day: str, delta: int) -> str:
    base = datetime.fromisoformat(day).date()
    return (base + timedelta(days=delta)).isoformat()


def at(day: str, hour: int, minute: int) -> str:
    return datetime.fromisoformat(f"{day}T{hour:02d}:{minute:02d}:00").replace(tzinfo=CN).isoformat()


def seed_state() -> dict:
    day0 = today()
    day1 = shift(day0, -1)
    employees = [
        {"id": "emp-liu", "name": "刘飞飞", "active": True},
        {"id": "emp-fu", "name": "付迎迎", "active": True},
        {"id": "emp-he", "name": "何远涛", "active": True},
        {"id": "emp-zhan", "name": "詹静静", "active": True},
    ]

    def report(employee_id: str, day: str, tasks: str, summary: str, plan: str, score: int, review: str | None, hour: int) -> dict:
        submitted = at(day, hour, 10)
        reviewed = review is not None
        return {
            "id": f"{employee_id}:{day}",
            "employeeId": employee_id,
            "date": day,
            "tasks": tasks,
            "summary": summary,
            "plan": plan,
            "selfScore": score,
            "review": (review or "").strip() if reviewed else "",
            "reviewedAt": at(day, 16, 0) if reviewed else None,
            "attachments": [],
            "submittedAt": submitted,
            "updatedAt": submitted,
        }

    reports = [
        report("emp-liu", day0, "整理今天要跟进的事项，并把日报里的附件试传一张。", "名单和字段已经按现在的用法对齐。", "根据审阅再改一版说明。", 8, None, 9),
        report("emp-fu", day0, "核对今天的到店安排，把需要同步的事项写进日报。", "上午的安排已经记清。下午补一张现场照片。", "明天按审阅意见调整顺序。", 7, None, 9),
        report("emp-liu", day1, "把昨天没收口的两件事写清楚，并确认空评语也算审过。", "空评语的那份用来对照锁定。保存之后当天不能再改。", "今天开始按这个规则填写。", 8, "", 9),
        report("emp-he", day1, "把首页需要的姓名和身份整理成登录前就能选的名单。", "四位同事的名字已经放进默认名单。", "等上级确认还要不要加人。", 9, "名单就用这四位。", 10),
        report("emp-zhan", day1, "看过填写说明，把不清楚的地方记下来。", "任务、总结、计划和自评分这四项够用。", "明天按这个格式交第一份。", 8, "按这四项写就行。", 10),
    ]
    admin = {"id": "admin", "name": "管理员"}
    managers = [
        {
            "id": "mgr-lead",
            "name": "主管",
            "employeeIds": [item["id"] for item in employees],
        }
    ]
    passwords = {admin["id"]: INITIAL_PASSWORD}
    for person in [*managers, *employees]:
        passwords[person["id"]] = INITIAL_PASSWORD
    return {
        "admin": admin,
        "managers": managers,
        "employees": employees,
        "reports": reports,
        "passwords": passwords,
    }


def ensure_dirs() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def load_state() -> dict:
    ensure_dirs()
    if not STATE_PATH.exists():
        state = seed_state()
        save_state(state)
        return state
    data = json.loads(STATE_PATH.read_text(encoding="utf-8"))
    data.setdefault("employees", [])
    data.setdefault("reports", [])
    for report in data["reports"]:
        report.setdefault("attachments", [])
        report.setdefault("reviewAttachments", [])
    before = json.dumps(data, ensure_ascii=False, sort_keys=True)
    ensure_roles(data)
    ensure_passwords(data)
    if json.dumps(data, ensure_ascii=False, sort_keys=True) != before:
        save_state(data)
    return data


def save_state(state: dict) -> None:
    ensure_dirs()
    temporary = STATE_PATH.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(STATE_PATH)


def mutate(changer):
    with file_lock:
        state = load_state()
        result = changer(state)
        save_state(state)
        return result


DEFAULT_ADMIN_NAME = "管理员"
SEEDED_MANAGER_NAME = "主管"
SEEDED_MANAGER_EMPLOYEES = ["刘飞飞", "付迎迎", "何远涛", "詹静静"]
INITIAL_PASSWORD = "123456"


def ensure_roles(data: dict) -> dict:
    admin = data.get("admin")
    if not isinstance(admin, dict) or not str(admin.get("name", "")).strip():
        data["admin"] = {"id": "admin", "name": DEFAULT_ADMIN_NAME}
    else:
        data["admin"] = {"id": str(admin.get("id") or "admin"), "name": str(admin["name"]).strip()}
    if not isinstance(data.get("managers"), list):
        by_name = {
            item["name"]: item["id"]
            for item in data.get("employees", [])
            if isinstance(item, dict) and item.get("name") and item.get("id")
        }
        data["managers"] = [
            {
                "id": "mgr-lead",
                "name": SEEDED_MANAGER_NAME,
                "employeeIds": [by_name[name] for name in SEEDED_MANAGER_EMPLOYEES if name in by_name],
            }
        ]
    else:
        cleaned = []
        for item in data["managers"]:
            if not isinstance(item, dict):
                continue
            name = str(item.get("name", "")).strip()
            if not name:
                continue
            ids = [value for value in item.get("employeeIds") or [] if isinstance(value, str) and value]
            cleaned.append({"id": str(item.get("id") or f"mgr-{secrets.token_hex(4)}"), "name": name, "employeeIds": ids})
        data["managers"] = cleaned
    return data


def person_ids(data: dict) -> list[str]:
    ids = [data["admin"]["id"]]
    ids.extend(item["id"] for item in data.get("managers", []) if item.get("id"))
    ids.extend(item["id"] for item in data.get("employees", []) if isinstance(item, dict) and item.get("id"))
    return ids


def ensure_passwords(data: dict) -> dict:
    legacy = data.get("password")
    raw = data.get("passwords")
    first = not isinstance(raw, dict)
    passwords: dict[str, str] = {}
    if isinstance(raw, dict):
        for key, value in raw.items():
            if isinstance(key, str) and isinstance(value, str) and value:
                passwords[key] = value
    admin_id = data["admin"]["id"]
    if first and isinstance(legacy, str) and legacy:
        passwords[admin_id] = legacy
    for person_id in person_ids(data):
        passwords.setdefault(person_id, INITIAL_PASSWORD)
    data["passwords"] = passwords
    data.pop("password", None)
    return data


def account_password(state: dict, person_id: str) -> str:
    value = (state.get("passwords") or {}).get(person_id)
    if isinstance(value, str) and value:
        return value
    return INITIAL_PASSWORD


def passwords_match(given: str, expected: str) -> bool:
    return secrets.compare_digest(given, expected)


def session_person_id(session: dict, state: dict) -> str | None:
    if session.get("role") == "admin":
        return state["admin"]["id"]
    if session.get("role") == "manager":
        return session.get("managerId")
    if session.get("role") == "employee":
        return session.get("employeeId")
    return None


def public_manager(manager: dict, with_assignments: bool = True) -> dict:
    payload = {"id": manager["id"], "name": manager["name"]}
    if with_assignments:
        payload["employeeIds"] = list(manager.get("employeeIds") or [])
    return payload


def assigned_ids(state: dict, session: dict) -> set[str]:
    manager = next((item for item in state.get("managers", []) if item["id"] == session.get("managerId")), None)
    if not manager:
        return set()
    return {item for item in manager.get("employeeIds") or [] if isinstance(item, str)}


def public_employee(employee: dict) -> dict:
    return {"id": employee["id"], "name": employee["name"], "active": bool(employee.get("active", True))}


def public_report(report: dict) -> dict:
    return {
        "id": report["id"],
        "employeeId": report["employeeId"],
        "date": report["date"],
        "tasks": report["tasks"],
        "summary": report["summary"],
        "plan": report["plan"],
        "selfScore": report["selfScore"],
        "review": report["review"],
        "reviewedAt": report["reviewedAt"],
        "attachments": report.get("attachments") or [],
        "reviewAttachments": report.get("reviewAttachments") or [],
        "submittedAt": report["submittedAt"],
        "updatedAt": report["updatedAt"],
    }


def view_for(session: dict, state: dict) -> dict:
    ensure_roles(state)
    employees = [public_employee(item) for item in state["employees"]]
    reports = [public_report(item) for item in state["reports"]]
    managers = [public_manager(item) for item in state["managers"]]
    if session["role"] == "employee":
        reports = [item for item in reports if item["employeeId"] == session["employeeId"]]
        managers = []
    elif session["role"] == "manager":
        allowed = assigned_ids(state, session)
        employees = [item for item in employees if item["id"] in allowed]
        reports = [item for item in reports if item["employeeId"] in allowed]
        managers = [item for item in managers if item["id"] == session.get("managerId")]
        for manager in managers:
            manager["employeeIds"] = [item for item in manager["employeeIds"] if item in allowed]
    return {"employees": employees, "reports": reports, "managers": managers, "adminName": state["admin"]["name"]}


def active_named(state: dict, name: str) -> dict | None:
    for employee in state["employees"]:
        if employee.get("active", True) and employee["name"] == name:
            return employee
    return None


def issue_token(session: dict) -> str:
    token = secrets.token_urlsafe(32)
    with token_lock:
        TOKENS[token] = session
    return token


def same_person(left: dict, right: dict) -> bool:
    if left.get("role") != right.get("role"):
        return False
    if left.get("role") == "admin":
        return True
    if left.get("role") == "manager":
        return left.get("managerId") == right.get("managerId")
    return left.get("employeeId") == right.get("employeeId")


def drop_other_tokens_for_person(keep: str, session: dict) -> None:
    with token_lock:
        for token, stored in list(TOKENS.items()):
            if token != keep and same_person(stored, session):
                del TOKENS[token]


def read_token(header: str | None) -> dict | None:
    if not header or not header.startswith("Bearer "):
        return None
    token = header[7:].strip()
    with token_lock:
        session = TOKENS.get(token)
        return dict(session) if session else None


def safe_ext(filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    if not re.fullmatch(r"\.[a-z0-9]{1,8}", suffix):
        return ".bin"
    if suffix in BLOCKED_EXT:
        raise ValueError("不支持这种文件。请换一个格式。")
    return suffix


def display_name(filename: str) -> str:
    name = Path(filename.replace("\\", "/")).name.strip() or "未命名文件"
    return name[:80]


class Handler(BaseHTTPRequestHandler):
    server_version = "daily-report"

    def log_message(self, fmt: str, *args) -> None:
        return

    def send_json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_body(self) -> bytes:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length < 0 or length > MAX_BYTES + 1024 * 1024:
            raise ValueError("文件太大。单个文件不能超过 100MB。")
        return self.rfile.read(length) if length else b""

    def read_json(self) -> dict:
        raw = self.read_body()
        if not raw:
            return {}
        value = json.loads(raw.decode("utf-8"))
        if not isinstance(value, dict):
            raise ValueError("请求格式不对。")
        return value

    def session(self) -> dict | None:
        return read_token(self.headers.get("Authorization"))

    def require(self, role: str | None = None, roles: tuple[str, ...] | None = None) -> dict | None:
        session = self.session()
        if not session:
            self.send_json(401, {"error": "请重新登录。"})
            return None
        allowed = roles if roles is not None else ((role,) if role else None)
        if allowed and session["role"] not in allowed:
            self.send_json(403, {"error": "没有权限做这件事。"})
            return None
        return session

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            self.send_json(200, {"ok": True})
            return
        if path == "/api/roster":
            state = load_state()
            roster = [public_employee(item) for item in state["employees"] if item.get("active", True)]
            managers = [public_manager(item, with_assignments=False) for item in state["managers"]]
            self.send_json(200, {"employees": roster, "managers": managers, "adminName": state["admin"]["name"]})
            return
        if path == "/api/state":
            session = self.require()
            if not session:
                return
            self.send_json(200, view_for(session, load_state()))
            return
        if path.startswith("/uploads/"):
            self.serve_upload(path[len("/uploads/") :])
            return
        self.send_json(404, {"error": "找不到这个地址。"})

    def serve_upload(self, name: str) -> None:
        safe = Path(unquote(name)).name
        if safe != name or safe in {"", ".", ".."}:
            self.send_json(404, {"error": "找不到这个文件。"})
            return
        target = UPLOAD_DIR / safe
        if not target.is_file():
            self.send_json(404, {"error": "找不到这个文件。"})
            return
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "private, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        try:
            if path == "/api/login":
                self.login()
            elif path == "/api/reports":
                self.save_report()
            elif path == "/api/employees":
                self.add_employee()
            elif path == "/api/managers":
                self.add_manager()
            elif path == "/api/password":
                self.change_password()
            elif path == "/api/speech":
                self.transcribe_speech()
            elif match := re.fullmatch(r"/api/reports/([^/]+)/review", path):
                self.save_review(unquote(match.group(1)))
            elif match := re.fullmatch(r"/api/reports/([^/]+)/review-attachments", path):
                self.add_review_attachment(unquote(match.group(1)))
            elif match := re.fullmatch(r"/api/reports/([^/]+)/attachments", path):
                self.add_attachment(unquote(match.group(1)))
            elif match := re.fullmatch(r"/api/employees/([^/]+)/remove", path):
                self.remove_employee(unquote(match.group(1)))
            elif match := re.fullmatch(r"/api/managers/([^/]+)/remove", path):
                self.remove_manager(unquote(match.group(1)))
            elif match := re.fullmatch(r"/api/managers/([^/]+)/assignments", path):
                self.set_assignments(unquote(match.group(1)))
            else:
                self.send_json(404, {"error": "找不到这个地址。"})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except json.JSONDecodeError:
            self.send_json(400, {"error": "请求格式不对。"})

    def do_DELETE(self) -> None:
        path = self.path.split("?", 1)[0]
        review_match = re.fullmatch(r"/api/reports/([^/]+)/review-attachments/([^/]+)", path)
        match = review_match or re.fullmatch(r"/api/reports/([^/]+)/attachments/([^/]+)", path)
        if not match:
            self.send_json(404, {"error": "找不到这个地址。"})
            return
        try:
            if review_match:
                self.remove_review_attachment(unquote(match.group(1)), unquote(match.group(2)))
            else:
                self.remove_attachment(unquote(match.group(1)), unquote(match.group(2)))
        except ValueError as error:
            self.send_json(400, {"error": str(error)})

    def login(self) -> None:
        body = self.read_json()
        password = str(body.get("password", ""))
        role = body.get("role")
        name = str(body.get("name", "")).strip()
        state = load_state()
        if role == "admin":
            admin_name = state["admin"]["name"]
            if name != admin_name:
                raise ValueError("请使用管理员账号。")
            person_id = state["admin"]["id"]
            session = {"role": "admin", "name": admin_name, "employeeId": None, "managerId": None}
        elif role == "manager":
            manager = next((item for item in state["managers"] if item["name"] == name), None)
            if not manager:
                raise ValueError("请从名单里选择上级。")
            person_id = manager["id"]
            session = {"role": "manager", "name": manager["name"], "employeeId": None, "managerId": manager["id"]}
        elif role == "employee":
            employee = active_named(state, name)
            if not employee:
                raise ValueError("请从名单里选择员工。")
            person_id = employee["id"]
            session = {"role": "employee", "name": employee["name"], "employeeId": employee["id"], "managerId": None}
        else:
            raise ValueError("请选择身份。")
        if not passwords_match(password, account_password(state, person_id)):
            self.send_json(401, {"error": "密码不正确。"})
            return
        token = issue_token(session)
        self.send_json(200, {"token": token, "role": session["role"], "name": session["name"], "employeeId": session["employeeId"]})

    def save_report(self) -> None:
        session = self.require("employee")
        if not session:
            return
        body = self.read_json()
        tasks = str(body.get("tasks", "")).strip()
        summary = str(body.get("summary", "")).strip()
        plan = str(body.get("plan", "")).strip()
        score = body.get("selfScore")
        if not tasks or not summary or not plan:
            raise ValueError("请把今日工作完成情况、今日总结和反馈、明日计划都填写完整。")
        if not isinstance(score, int) or isinstance(score, bool) or score < 0 or score > 10:
            raise ValueError("自评分需要是 0 到 10 的整数。")
        day = today()
        employee_id = session["employeeId"]

        def change(state: dict) -> dict:
            existing = next((item for item in state["reports"] if item["employeeId"] == employee_id and item["date"] == day), None)
            if existing and existing.get("reviewedAt"):
                raise ValueError("上级已审阅，今天的日报不能再修改。")
            stamp = now_iso()
            report = {
                "id": f"{employee_id}:{day}",
                "employeeId": employee_id,
                "date": day,
                "tasks": tasks,
                "summary": summary,
                "plan": plan,
                "selfScore": score,
                "review": "",
                "reviewedAt": None,
                "attachments": list(existing.get("attachments") or []) if existing else [],
                "reviewAttachments": list(existing.get("reviewAttachments") or []) if existing else [],
                "submittedAt": existing["submittedAt"] if existing else stamp,
                "updatedAt": stamp,
            }
            if existing:
                state["reports"] = [report if item["id"] == existing["id"] else item for item in state["reports"]]
            else:
                state["reports"].insert(0, report)
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def save_review(self, report_id: str) -> None:
        session = self.require("manager")
        if not session:
            return
        text = str(self.read_json().get("review", "")).strip()

        def change(state: dict) -> dict:
            existing = next((item for item in state["reports"] if item["id"] == report_id), None)
            if not existing or existing["employeeId"] not in assigned_ids(state, session):
                raise ValueError("找不到这份日报。")
            existing["review"] = text
            existing["reviewedAt"] = now_iso()
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def add_employee(self) -> None:
        session = self.require("admin")
        if not session:
            return
        name = str(self.read_json().get("name", "")).strip()
        if not name:
            raise ValueError("请填写姓名。")
        if len(name) > 20:
            raise ValueError("姓名请控制在 20 个字以内。")

        def change(state: dict) -> dict:
            existing = next((item for item in state["employees"] if item["name"] == name), None)
            if existing and existing.get("active", True):
                raise ValueError("已经有这位员工。")
            if existing:
                existing["active"] = True
                state["passwords"].setdefault(existing["id"], INITIAL_PASSWORD)
            else:
                employee_id = f"emp-{secrets.token_hex(4)}"
                state["employees"].append({"id": employee_id, "name": name, "active": True})
                state["passwords"][employee_id] = INITIAL_PASSWORD
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def remove_employee(self, employee_id: str) -> None:
        session = self.require("admin")
        if not session:
            return

        def change(state: dict) -> dict:
            existing = next((item for item in state["employees"] if item["id"] == employee_id and item.get("active", True)), None)
            if not existing:
                raise ValueError("找不到这位员工。")
            existing["active"] = False
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def add_manager(self) -> None:
        session = self.require("admin")
        if not session:
            return
        name = str(self.read_json().get("name", "")).strip()
        if not name:
            raise ValueError("请填写姓名。")
        if len(name) > 20:
            raise ValueError("姓名请控制在 20 个字以内。")

        def change(state: dict) -> dict:
            if name == state["admin"]["name"] or any(item["name"] == name for item in state["managers"]):
                raise ValueError("已经有这个姓名。")
            manager_id = f"mgr-{secrets.token_hex(4)}"
            state["managers"].append({"id": manager_id, "name": name, "employeeIds": []})
            state["passwords"][manager_id] = INITIAL_PASSWORD
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def remove_manager(self, manager_id: str) -> None:
        session = self.require("admin")
        if not session:
            return

        def change(state: dict) -> dict:
            if not any(item["id"] == manager_id for item in state["managers"]):
                raise ValueError("找不到这位上级。")
            state["managers"] = [item for item in state["managers"] if item["id"] != manager_id]
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def set_assignments(self, manager_id: str) -> None:
        session = self.require("admin")
        if not session:
            return
        requested = self.read_json().get("employeeIds")
        if not isinstance(requested, list) or not all(isinstance(item, str) for item in requested):
            raise ValueError("请选择负责的员工。")

        def change(state: dict) -> dict:
            manager = next((item for item in state["managers"] if item["id"] == manager_id), None)
            if not manager:
                raise ValueError("找不到这位上级。")
            active = {item["id"] for item in state["employees"] if item.get("active", True)}
            known = {item["id"] for item in state["employees"]}
            chosen = [item for item in requested if item in active]
            kept = [item for item in manager.get("employeeIds") or [] if item in known and item not in active]
            manager["employeeIds"] = list(dict.fromkeys([*chosen, *kept]))
            return view_for(session, state)

        self.send_json(200, mutate(change))

    def change_password(self) -> None:
        session = self.require()
        if not session:
            return
        body = self.read_json()
        current = str(body.get("current", ""))
        nxt = str(body.get("next", "")).strip()
        if len(nxt) < 4 or len(nxt) > 64:
            raise ValueError("新密码需要 4 到 64 个字符。")
        token = self.headers.get("Authorization", "")[7:].strip()

        def change(state: dict) -> dict:
            person_id = session_person_id(session, state)
            if not person_id:
                raise ValueError("请重新登录。")
            current_password = account_password(state, person_id)
            if not passwords_match(current, current_password):
                raise ValueError("当前密码不正确。")
            if passwords_match(nxt, current_password):
                raise ValueError("新密码和当前密码一样。")
            state["passwords"][person_id] = nxt
            return {"ok": True}

        result = mutate(change)
        drop_other_tokens_for_person(token, session)
        self.send_json(200, result)

    def own_report(self, state: dict, session: dict, report_id: str) -> dict:
        report = next((item for item in state["reports"] if item["id"] == report_id), None)
        if not report or report["employeeId"] != session["employeeId"]:
            raise ValueError("找不到这份日报。")
        if report.get("reviewedAt"):
            raise ValueError("上级已审阅，不能再改附件。")
        return report

    def transcribe_speech(self) -> None:
        session = self.require("manager")
        if not session:
            return
        content_type = self.headers.get("Content-Type", "")
        if "audio/wav" not in content_type and "application/octet-stream" not in content_type:
            raise ValueError("请发送语音。")
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length > SPEECH_MAX:
            raise ValueError("语音太长。请说短一些再试。")
        payload = self.read_body()
        if len(payload) < 1000:
            raise ValueError("没有听清，请再说一次。")
        try:
            text = transcribe_wav(payload)
        except ValueError:
            raise
        except Exception as error:
            sys.stderr.write(f"speech failed: {type(error).__name__}\n")
            self.send_json(500, {"error": "语音没有识别成功。"})
            return
        self.send_json(200, {"text": text})

    def add_attachment(self, report_id: str) -> None:
        session = self.require("employee")
        if not session:
            return
        content_type = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in content_type:
            raise ValueError("请选择一个文件。")
        body = self.read_body()
        filename, payload, mime = one_file(body, content_type)
        attachment, target = store_upload(filename, payload, mime)

        def change(state: dict) -> dict:
            report = self.own_report(state, session, report_id)
            files = list(report.get("attachments") or [])
            if len(files) >= MAX_FILES:
                raise ValueError("一份日报最多 20 个附件。")
            files.append(attachment)
            report["attachments"] = files
            report["updatedAt"] = now_iso()
            return view_for(session, state)

        try:
            self.send_json(200, mutate(change))
        except Exception:
            target.unlink(missing_ok=True)
            raise

    def remove_attachment(self, report_id: str, file_id: str) -> None:
        session = self.require("employee")
        if not session:
            return
        removed: dict | None = None

        def change(state: dict) -> dict:
            nonlocal removed
            report = self.own_report(state, session, report_id)
            kept = []
            for item in report.get("attachments") or []:
                if item.get("id") == file_id:
                    removed = item
                else:
                    kept.append(item)
            if removed is None:
                raise ValueError("找不到这个附件。")
            report["attachments"] = kept
            report["updatedAt"] = now_iso()
            return view_for(session, state)

        result = mutate(change)
        if removed and removed.get("stored"):
            (UPLOAD_DIR / Path(str(removed["stored"])).name).unlink(missing_ok=True)
        self.send_json(200, result)

    def add_review_attachment(self, report_id: str) -> None:
        session = self.require("manager")
        if not session:
            return
        content_type = self.headers.get("Content-Type", "")
        if "multipart/form-data" not in content_type:
            raise ValueError("请选择一个文件。")
        body = self.read_body()
        filename, payload, mime = one_file(body, content_type)
        attachment, target = store_upload(filename, payload, mime)

        def change(state: dict) -> dict:
            report = self.assigned_report(state, session, report_id)
            files = list(report.get("reviewAttachments") or [])
            if len(files) >= MAX_FILES:
                raise ValueError("一份审阅最多 20 个附件。")
            files.append(attachment)
            report["reviewAttachments"] = files
            report["updatedAt"] = now_iso()
            return view_for(session, state)

        try:
            self.send_json(200, mutate(change))
        except Exception:
            target.unlink(missing_ok=True)
            raise

    def remove_review_attachment(self, report_id: str, file_id: str) -> None:
        session = self.require("manager")
        if not session:
            return
        removed: dict | None = None

        def change(state: dict) -> dict:
            nonlocal removed
            report = self.assigned_report(state, session, report_id)
            kept = []
            for item in report.get("reviewAttachments") or []:
                if item.get("id") == file_id:
                    removed = item
                else:
                    kept.append(item)
            if removed is None:
                raise ValueError("找不到这个附件。")
            report["reviewAttachments"] = kept
            report["updatedAt"] = now_iso()
            return view_for(session, state)

        result = mutate(change)
        if removed and removed.get("stored"):
            (UPLOAD_DIR / Path(str(removed["stored"])).name).unlink(missing_ok=True)
        self.send_json(200, result)

    def assigned_report(self, state: dict, session: dict, report_id: str) -> dict:
        report = next((item for item in state["reports"] if item["id"] == report_id), None)
        if not report or report["employeeId"] not in assigned_ids(state, session):
            raise ValueError("找不到这份日报。")
        return report


def store_upload(filename: str, payload: bytes, mime: str) -> tuple[dict, Path]:
    if not payload:
        raise ValueError("请选择一个文件。")
    if len(payload) > MAX_BYTES:
        raise ValueError("文件太大。单个文件不能超过 100MB。")
    stored = secrets.token_hex(16) + safe_ext(filename)
    target = UPLOAD_DIR / stored
    target.write_bytes(payload)
    attachment = {
        "id": secrets.token_hex(8),
        "name": display_name(filename),
        "mime": mime or "application/octet-stream",
        "size": len(payload),
        "url": f"/uploads/{stored}",
        "stored": stored,
    }
    return attachment, target


def one_file(body: bytes, content_type: str) -> tuple[str, bytes, str]:
    match = re.search(r'boundary=(?:"([^"]+)"|([^;]+))', content_type)
    if not match:
        raise ValueError("请选择一个文件。")
    boundary = (match.group(1) or match.group(2)).strip().encode("utf-8", "replace")
    chunks = body.split(b"--" + boundary)
    for chunk in chunks[1:]:
        if chunk.startswith(b"--"):
            break
        if chunk.startswith(b"\r\n"):
            chunk = chunk[2:]
        if chunk.endswith(b"\r\n"):
            chunk = chunk[:-2]
        header_blob, sep, data = chunk.partition(b"\r\n\r\n")
        if not sep:
            continue
        headers = header_blob.decode("utf-8", "replace")
        if 'name="file"' not in headers and "name=file" not in headers:
            continue
        filename = "未命名文件"
        found = re.search(r'filename="([^"]*)"', headers)
        if found:
            filename = found.group(1)
        mime_match = re.search(r"Content-Type:\s*([^\r\n]+)", headers, re.I)
        mime = mime_match.group(1).strip() if mime_match else "application/octet-stream"
        return filename, data, mime
    raise ValueError("请选择一个文件。")


def ensure_model():
    global speech_model
    if speech_model is not None:
        return speech_model
    if not (MODEL_DIR / "model.bin").is_file():
        raise ValueError("语音识别暂时不可用。")
    from faster_whisper import WhisperModel

    speech_model = WhisperModel(str(MODEL_DIR), device="cpu", compute_type="int8", cpu_threads=2)
    return speech_model


def transcribe_wav(payload: bytes) -> str:
    if payload[:4] != b"RIFF" or b"WAVE" not in payload[:12]:
        raise ValueError("请发送语音。")
    with speech_lock:
        model = ensure_model()
        descriptor, path = tempfile.mkstemp(prefix="review-speech-", suffix=".wav")
        try:
            with os.fdopen(descriptor, "wb") as handle:
                handle.write(payload)
            segments, _info = model.transcribe(
                path,
                language="zh",
                task="transcribe",
                beam_size=1,
                vad_filter=False,
                condition_on_previous_text=False,
                temperature=0.0,
                without_timestamps=True,
            )
            return "".join(segment.text for segment in segments).strip()
        finally:
            Path(path).unlink(missing_ok=True)


def main() -> None:
    ensure_dirs()
    load_state()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.serve_forever()


if __name__ == "__main__":
    main()

"""Secure Healthcare Portal: Flask API (app.py)
Put this file in the SAME folder as index.html, style.css and app.js, then run:
    pip install flask cryptography
    python app.py
and open http://127.0.0.1:5000
Everything security-related runs here on the server: password hashing, TOTP (MFA),
lockout, RBAC, AES-256-GCM encryption, RSA signatures and the audit log.
Data lives in memory only, so it resets whenever you restart the server."""
import os, hmac, hashlib, struct, time, secrets, json
from functools import wraps
from flask import Flask, request, session, jsonify, send_from_directory
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import hashes
from cryptography.exceptions import InvalidSignature, InvalidTag

BASE = os.path.dirname(os.path.abspath(__file__))
app = Flask(__name__, static_folder=None)
app.secret_key = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax")
DEMO_OTP = os.environ.get("DEMO_OTP", "1") == "1"   # set DEMO_OTP=0 to hide the fake "phone"

MAX_FAILS, LOCK_SECONDS = 5, 15 * 60
ROLES = {"doctor": {"label": "طبيب", "perm": ["read", "write"]},
         "nurse":  {"label": "ممرضة", "perm": []},
         "admin":  {"label": "مدير نظام", "perm": ["users", "audit"]}}

# ---------- crypto helpers ----------
def hash_pw(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 100_000)

def hotp(secret, counter, digits=6):
    h = hmac.new(secret, struct.pack(">Q", counter), hashlib.sha1).digest()
    o = h[-1] & 0x0F
    return str((struct.unpack(">I", h[o:o+4])[0] & 0x7FFFFFFF) % 10**digits).zfill(digits)

def totp(secret, shift=0):
    return hotp(secret, int(time.time() // 30) + shift)

# ---------- in-memory "database" ----------
USERS, ACCTS = {}, {}
for uid, name, role, pw in [("dr_ahmad", "د. أحمد", "doctor", "Dr@Ahmad#2026!"),
                            ("nurse_sara", "الممرضة سارة", "nurse", "Nurse#Sara2026!"),
                            ("admin_omar", "المدير عمر", "admin", "Admin#Omar2026!")]:
    salt = os.urandom(16)
    USERS[uid] = {"name": name, "role": role}
    ACCTS[uid] = {"salt": salt, "hash": hash_pw(pw, salt), "secret": os.urandom(20), "fails": 0, "until": 0}

VAULT = AESGCM(AESGCM.generate_key(bit_length=256))   # key that encrypts the patient records
SIGN_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PATIENTS, LOGS = {}, []

def seal(d):
    iv = os.urandom(12)
    return iv, VAULT.encrypt(iv, json.dumps(d).encode(), None)

def unseal(p):
    return json.loads(VAULT.decrypt(p["iv"], p["ct"], None).decode())

for pid, name, age, data in [
    (1, "أحمد علي", 45, {"dx": "ارتفاع ضغط الدم", "meds": "Amlodipine 5mg", "notes": "مراجعة بعد أسبوعين"}),
    (2, "ليلى حسن", 32, {"dx": "سكري النوع الثاني", "meds": "Metformin 500mg", "notes": "فحص HbA1c الشهر القادم"}),
    (3, "خالد يوسف", 58, {"dx": "التهاب مفاصل", "meds": "Ibuprofen 400mg", "notes": "علاج طبيعي"})]:
    iv, ct = seal(data)
    PATIENTS[pid] = {"id": pid, "name": name, "age": age, "iv": iv, "ct": ct}

# ---------- utilities ----------
def log(user, action, result, ok):
    LOGS.insert(0, {"t": time.strftime("%H:%M:%S"), "u": user, "a": action, "r": result, "ok": ok})
    del LOGS[200:]

def fail(uid, why):
    """Count a failed attempt. Returns True if this attempt locked the account."""
    a = ACCTS[uid]; a["fails"] += 1
    if a["fails"] >= MAX_FAILS:
        a["until"] = time.time() + LOCK_SECONDS; a["fails"] = 0
        log(uid, "login", "ACCOUNT LOCKED", False); return True
    log(uid, "login", why, False); return False

def me_payload(uid):
    u = USERS[uid]
    return {"id": uid, "name": u["name"], "role": u["role"], "label": ROLES[u["role"]]["label"], "perm": ROLES[u["role"]]["perm"]}

def login_required(f):
    @wraps(f)
    def w(*a, **k):
        if "user" not in session: return jsonify(error="login required"), 401
        return f(*a, **k)
    return w

def need(perm):
    def deco(f):
        @wraps(f)
        @login_required
        def w(*a, **k):
            uid = session["user"]
            if perm not in ROLES[USERS[uid]["role"]]["perm"]:
                log(uid, "ACCESS " + request.path, "Permission denied", False)
                return jsonify(error="Permission denied"), 403
            return f(*a, **k)
        return w
    return deco

def body(): return request.get_json(silent=True) or {}

# ---------- static files ----------
@app.get("/")
def index(): return send_from_directory(BASE, "index.html")

@app.get("/<any('style.css','app.js'):f>")
def static_files(f): return send_from_directory(BASE, f)

# ---------- auth ----------
@app.post("/api/login")
def login():
    d = body(); uid = str(d.get("username", "")).strip(); pw = str(d.get("password", ""))
    a = ACCTS.get(uid)
    if a and a["until"] > time.time():
        log(uid, "login", "blocked: locked", False)
        return jsonify(error="locked", retry=int(a["until"] - time.time())), 423
    if not a or not hmac.compare_digest(hash_pw(pw, a["salt"]), a["hash"]):
        if a:
            if fail(uid, "bad password"): return jsonify(error="locked", retry=LOCK_SECONDS), 423
        else: log(uid or "unknown", "login", "unknown user", False)
        return jsonify(error="invalid"), 401
    session.clear(); session["pending"] = uid
    return jsonify(step=2, name=USERS[uid]["name"])

@app.get("/api/demo/otp")
def demo_otp():
    """DEMO ONLY: plays the role of the authenticator app on the user's phone."""
    uid = session.get("pending")
    if not DEMO_OTP or not uid: return jsonify(error="n/a"), 404
    return jsonify(code=totp(ACCTS[uid]["secret"]), remaining=30 - int(time.time()) % 30)

@app.post("/api/otp")
def otp():
    uid = session.get("pending")
    if not uid: return jsonify(error="start with password"), 401
    a = ACCTS[uid]
    if a["until"] > time.time(): return jsonify(error="locked", retry=int(a["until"] - time.time())), 423
    code = str(body().get("code", ""))
    if any(hmac.compare_digest(code, totp(a["secret"], s)) for s in (0, -1)):
        a["fails"] = 0; session.clear(); session["user"] = uid
        log(uid, "login", "password+OTP", True)
        return jsonify(user=me_payload(uid))
    if fail(uid, "bad OTP"):
        session.clear(); return jsonify(error="locked", retry=LOCK_SECONDS), 423
    return jsonify(error="invalid", left=MAX_FAILS - a["fails"]), 401

@app.post("/api/logout")
def logout():
    log(session.get("user", "-"), "logout", "", True); session.clear(); return jsonify(ok=True)

@app.get("/api/me")
def me():
    uid = session.get("user")
    return jsonify(user=me_payload(uid) if uid else None)

# ---------- patient records (RBAC) ----------
@app.get("/api/patients")
@login_required
def patients():
    can_read = "read" in ROLES[USERS[session["user"]]["role"]]["perm"]
    return jsonify([{"id": p["id"], "age": p["age"], "name": p["name"] if can_read else None} for p in PATIENTS.values()])

@app.get("/api/patients/<int:pid>")
@need("read")
def get_patient(pid):
    p = PATIENTS.get(pid)
    if not p: return jsonify(error="not found"), 404
    log(session["user"], "READ", f"record #{pid}", True)
    return jsonify(id=pid, name=p["name"], age=p["age"], data=unseal(p), cipher=p["ct"].hex()[:120])

@app.put("/api/patients/<int:pid>")
@need("write")
def put_patient(pid):
    p = PATIENTS.get(pid); d = body()
    if not p: return jsonify(error="not found"), 404
    data = {k: str(d.get(k, ""))[:500] for k in ("dx", "meds", "notes")}
    p["iv"], p["ct"] = seal(data)
    log(session["user"], "WRITE", f"record #{pid}", True)
    return jsonify(ok=True)

# ---------- encryption and signatures ----------
@app.post("/api/crypto/encrypt")
@login_required
def encrypt():
    d = body(); text = str(d.get("text", ""))[:5000]; pw = str(d.get("password", ""))
    if not pw: return jsonify(error="password required"), 400
    salt, iv = os.urandom(16), os.urandom(12)
    key = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 100_000)
    ct = AESGCM(key).encrypt(iv, text.encode(), None)
    log(session["user"], "encrypt", "AES-256-GCM", True)
    return jsonify(salt=salt.hex(), iv=iv.hex(), cipher=ct.hex())

@app.post("/api/crypto/decrypt")
@login_required
def decrypt():
    d = body()
    try:
        salt, iv, ct = (bytes.fromhex(str(d[k])) for k in ("salt", "iv", "cipher"))
        key = hashlib.pbkdf2_hmac("sha256", str(d.get("password", "")).encode(), salt, 100_000)
        text = AESGCM(key).decrypt(iv, ct, None).decode()
    except (InvalidTag, ValueError, KeyError):
        log(session["user"], "decrypt", "wrong key", False)
        return jsonify(error="bad decrypt"), 400
    log(session["user"], "decrypt", "correct key", True)
    return jsonify(text=text)

@app.post("/api/sign")
@login_required
def sign():
    sig = SIGN_KEY.sign(str(body().get("text", "")).encode(), padding.PKCS1v15(), hashes.SHA256())
    log(session["user"], "sign", "RSA-2048", True)
    return jsonify(signature=sig.hex())

@app.post("/api/verify")
@login_required
def verify():
    d = body()
    try:
        SIGN_KEY.public_key().verify(bytes.fromhex(str(d.get("signature", ""))), str(d.get("text", "")).encode(), padding.PKCS1v15(), hashes.SHA256())
        ok = True
    except (InvalidSignature, ValueError): ok = False
    log(session["user"], "verify", "OK" if ok else "tampered", ok)
    return jsonify(valid=ok)

# ---------- admin ----------
@app.get("/api/users")
@need("users")
def users():
    now = time.time()
    return jsonify([{"id": uid, "name": u["name"], "label": ROLES[u["role"]]["label"], "fails": ACCTS[uid]["fails"],
                     "locked": max(0, int(ACCTS[uid]["until"] - now))} for uid, u in USERS.items()])

@app.post("/api/users/<uid>/unlock")
@need("users")
def unlock(uid):
    if uid not in ACCTS: return jsonify(error="not found"), 404
    ACCTS[uid]["until"] = 0; ACCTS[uid]["fails"] = 0
    log(session["user"], "unlock", uid, True)
    return jsonify(ok=True)

@app.get("/api/audit")
@need("audit")
def audit(): return jsonify(LOGS)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)

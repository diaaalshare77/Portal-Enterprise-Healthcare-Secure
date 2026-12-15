"""Report 4: account lockout after 5 failed attempts. Run: python3 lockout_demo.py"""
MAX, LOCK = 5, 900
users = {"dr.ahmad": {"pw": "Correct#Pass1", "fails": 0, "locked_until": 0}}

def login(u, pw, now):
    r = users[u]
    if now < r["locked_until"]:
        return f"LOCKED (retry in {int(r['locked_until']-now)}s)"
    if pw == r["pw"]:
        r["fails"] = 0
        return "SUCCESS"
    r["fails"] += 1
    if r["fails"] >= MAX:
        r["locked_until"] = now + LOCK
        return "FAILED -> ACCOUNT LOCKED 15 min"
    return f"FAILED ({r['fails']}/{MAX})"

if __name__ == "__main__":
    t = 1000
    for i, g in enumerate(["a", "b", "c", "d", "e", "Correct#Pass1"], 1):
        print(f"Attempt {i}: {g:<14} -> {login('dr.ahmad', g, t)}")
        t += 1

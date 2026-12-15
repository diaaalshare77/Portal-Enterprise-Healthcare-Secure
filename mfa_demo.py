"""Report 4: password hashing with salt + TOTP (RFC 6238). Standard library only.
Run: python3 mfa_demo.py"""
import hmac, hashlib, struct, time, base64, os, secrets

def hotp(secret, counter, digits=6):
    h = hmac.new(secret, struct.pack(">Q", counter), hashlib.sha1).digest()
    o = h[-1] & 0x0F
    code = (struct.unpack(">I", h[o:o+4])[0] & 0x7FFFFFFF) % (10 ** digits)
    return str(code).zfill(digits)

def totp(secret, step=30, t=None):
    t = time.time() if t is None else t
    return hotp(secret, int(t // step))

def hash_password(pw, salt=None):
    salt = salt or os.urandom(16)
    return salt, hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 200_000)

def verify(pw, salt, stored):
    return hmac.compare_digest(hash_password(pw, salt)[1], stored)

if __name__ == "__main__":
    # Registration
    secret = secrets.token_bytes(20)
    salt, stored = hash_password("Dr@Ahmad#2026!")
    print("Secret (base32):", base64.b32encode(secret).decode())
    print("Salt (hex):     ", salt.hex())
    print("Hash (hex):     ", stored.hex())

    # Login step 1: password
    print("\n[Step 1] Password correct? ", verify("Dr@Ahmad#2026!", salt, stored))
    print("[Step 1] Wrong password?   ", verify("123456", salt, stored))

    # Login step 2: OTP
    otp = totp(secret)
    print("\n[Step 2] Generated OTP:", otp)
    print("[Step 2] User enters", otp, "->", "ACCESS GRANTED" if totp(secret) == otp else "DENIED")
    print("[Step 2] User enters 000000 ->", "ACCESS GRANTED" if totp(secret) == "000000" else "ACCESS DENIED")

    # RFC 6238 test vector
    rfc = b"12345678901234567890"
    print("\nRFC6238 test (t=59, 8 digits):", hotp(rfc, 59 // 30, 8), "(expected 94287082)")

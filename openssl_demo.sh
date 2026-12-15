#!/bin/bash
# Report 3: OpenSSL file encryption, hashing and digital signature
# Run:  bash openssl_demo.sh
set -e
cd "$(mktemp -d)"
KEY="Str0ng#Key2026"   # lab only. In production use: -pass file:keyfile

echo "Patient: Ahmad Ali | Diagnosis: Hypertension | Medication: Amlodipine 5mg" > patient.txt
echo "--- Original ---"; cat patient.txt

echo; echo "--- 1) Encrypt (AES-256-CBC) ---"
openssl enc -aes-256-cbc -salt -pbkdf2 -in patient.txt -out patient.enc -pass pass:$KEY
xxd patient.enc | head -5

echo; echo "--- 2) Decrypt with correct key ---"
openssl enc -d -aes-256-cbc -pbkdf2 -in patient.enc -out patient.dec -pass pass:$KEY
cat patient.dec

echo; echo "--- 3) Decrypt with wrong key ---"
openssl enc -d -aes-256-cbc -pbkdf2 -in patient.enc -pass pass:wrongkey 2>&1 | head -2 || true

echo; echo "--- 4) SHA-256: original vs decrypted ---"
sha256sum patient.txt patient.dec

echo; echo "--- 5) RSA-2048 digital signature ---"
openssl genrsa -out priv.pem 2048 2>/dev/null
openssl rsa -in priv.pem -pubout -out pub.pem 2>/dev/null
openssl dgst -sha256 -sign priv.pem -out patient.sig patient.txt
openssl dgst -sha256 -verify pub.pem -signature patient.sig patient.txt

echo; echo "--- 6) Tamper test ---"
echo "x" >> patient.txt
openssl dgst -sha256 -verify pub.pem -signature patient.sig patient.txt || true

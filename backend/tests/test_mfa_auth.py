from __future__ import annotations

import time
import pyotp
import pytest

from app.core.mfa import (
    decrypt_totp_secret,
    encrypt_totp_secret,
    generate_recovery_codes,
    generate_totp_secret,
    hash_recovery_code,
    validate_new_password,
    verify_recovery_code,
    verify_totp_code,
)


def test_totp_window_and_replay():
    secret = generate_totp_secret()
    totp = pyotp.TOTP(secret)
    now = int(time.time())

    # Current step accepted
    ok, step = verify_totp_code(secret, totp.at(now), last_step=None)
    assert ok is True
    assert step is not None

    # Replay same step rejected
    ok_replay, _ = verify_totp_code(secret, totp.at(now), last_step=step)
    assert ok_replay is False

    # +-1 step accepted
    ok_prev, _ = verify_totp_code(secret, totp.at(now - 30), last_step=None)
    assert ok_prev is True

    # +-2 step rejected
    ok_far, _ = verify_totp_code(secret, totp.at(now - 60), last_step=None)
    assert ok_far is False

    # Wrong code rejected
    ok_bad, _ = verify_totp_code(secret, "000000", last_step=None)
    assert ok_bad is False


def test_recovery_codes_generation_and_verification():
    codes = generate_recovery_codes(10)
    assert len(codes) == 10
    assert len(set(codes)) == 10
    hashed = hash_recovery_code(codes[0])
    assert verify_recovery_code(codes[0], hashed) is True
    assert verify_recovery_code("WRONG-CODE1", hashed) is False


def test_password_policy():
    assert validate_new_password("short", "admin") is not None
    assert validate_new_password("admin123", "admin") is not None
    assert validate_new_password("MyAdminPass12345!", "admin") is not None  # contains username
    assert validate_new_password("A" * 73, "user1") is not None  # > 72 bytes
    assert validate_new_password("ValidStr0ngPass!99", "admin") is None


def test_fernet_roundtrip(monkeypatch):
    from cryptography.fernet import Fernet
    from app.core import config

    key = Fernet.generate_key().decode()
    monkeypatch.setattr(config.get_settings(), "mfa_enc_key", key)
    secret = generate_totp_secret()
    enc = encrypt_totp_secret(secret)
    assert enc != secret
    assert decrypt_totp_secret(enc) == secret

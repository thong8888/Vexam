from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import LicenseState


# ===== VEXAM PUBLIC KEY (Ed25519) =====
# This public key is embedded in the binary — private key stays offline
# Replace VEXAM_PUBLIC_KEY_HEX below after generating with scripts/generate_license.py
VEXAM_PUBLIC_KEY_HEX = "18e39ed390dc5122ef26abdb18e3fffb91b2ed01e2a9ea5fc60da40181a4395d"

KEY_PREFIX = "VEXAM-"
TRIAL_DAYS = 30


def _get_public_key():
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    return Ed25519PublicKey.from_public_bytes(bytes.fromhex(VEXAM_PUBLIC_KEY_HEX))


def _decode_license_key(raw_key: str) -> dict:
    """Decode and verify a VEXAM- prefixed license key."""
    import base64, json
    if not raw_key.startswith(KEY_PREFIX):
        raise ValueError("Invalid key prefix")
    b64 = raw_key[len(KEY_PREFIX):]
    # Split into payload.signature (last 88 chars = 64 bytes base64)
    # Format: base64(payload_json) + "." + base64url(signature)
    parts = b64.rsplit(".", 1)
    if len(parts) != 2:
        raise ValueError("Malformed key structure")
    payload_b64, sig_b64 = parts
    payload_bytes = base64.urlsafe_b64decode(payload_b64 + "==")
    sig_bytes = base64.urlsafe_b64decode(sig_b64 + "==")

    pub_key = _get_public_key()
    pub_key.verify(sig_bytes, payload_bytes)  # raises InvalidSignature on failure

    payload = json.loads(payload_bytes)
    return payload


async def verify_and_save_license(raw_key: str, db: AsyncSession) -> LicenseState:
    from cryptography.exceptions import InvalidSignature

    result = await db.execute(select(LicenseState).where(LicenseState.id == 1))
    state = result.scalar_one_or_none()
    if not state:
        state = LicenseState(id=1)
        db.add(state)

    state.license_key = raw_key
    try:
        payload = _decode_license_key(raw_key)
        exp_ts = payload.get("exp")
        expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc) if exp_ts else None

        state.is_valid = expires_at is None or expires_at > datetime.now(timezone.utc)
        state.licensed_to = payload.get("to")
        state.expires_at = expires_at
        state.is_trial = False
    except Exception:
        state.is_valid = False
        state.licensed_to = None
        state.expires_at = None

    await db.commit()
    await db.refresh(state)
    return state


async def is_license_active(db: AsyncSession) -> bool:
    """Return True if a valid license or an unexpired 30-day trial is active."""
    now = datetime.now(timezone.utc)
    result = await db.execute(select(LicenseState).where(LicenseState.id == 1))
    state = result.scalar_one_or_none()
    if not state:
        state = LicenseState(
            id=1,
            is_valid=False,
            is_trial=True,
            trial_expires_at=now + timedelta(days=TRIAL_DAYS),
        )
        db.add(state)
        await db.commit()
        return True

    if state.is_valid:
        return state.expires_at is None or state.expires_at > now

    if state.is_trial and state.trial_expires_at is not None:
        return state.trial_expires_at > now

    return False

#!/usr/bin/env python3
import secrets
for name in ("JWT_HS256_SECRET", "PHONE_HMAC_SECRET", "LAPTOP_SYNC_TOKEN"):
    print(f"{name}={secrets.token_urlsafe(48)}")

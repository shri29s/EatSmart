"""Firebase verification is mandatory; there is no development token bypass."""
import os
import json
import firebase_admin
from firebase_admin import auth, credentials
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

bearer = HTTPBearer(auto_error=False)

def firebase_app():
    try:
        return firebase_admin.get_app()
    except ValueError:
        raw = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
        credential = credentials.Certificate(json.loads(raw)) if raw else None
        return firebase_admin.initialize_app(credential, options={"projectId": os.getenv("FIREBASE_PROJECT_ID")})

def current_user(token: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    if not token:
        raise HTTPException(401, "Sign in to continue", headers={"WWW-Authenticate": "Bearer"})
    try:
        return auth.verify_id_token(token.credentials, app=firebase_app(), check_revoked=True)["uid"]
    except (auth.InvalidIdTokenError, auth.ExpiredIdTokenError, auth.RevokedIdTokenError, auth.UserDisabledError, ValueError):
        raise HTTPException(401, "Your session has expired", headers={"WWW-Authenticate": "Bearer"})
    except Exception:
        raise HTTPException(503, "Authentication service is unavailable")

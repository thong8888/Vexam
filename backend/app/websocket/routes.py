from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.core.security import decode_access_token
from app.websocket.manager import manager

router = APIRouter()


def _verify_ws_token(websocket: WebSocket, expected_type: str, expected_sub: str | None = None) -> bool:
    token = websocket.query_params.get("token")
    if not token:
        return False
    payload = decode_access_token(token)
    if not payload or payload.get("type") != expected_type:
        return False
    if expected_sub is not None and payload.get("sub") != expected_sub:
        return False
    return True


@router.websocket("/ws/admin")
async def ws_admin(websocket: WebSocket):
    if not _verify_ws_token(websocket, "admin"):
        await websocket.close(code=4401)
        return
    await manager.connect_admin(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep alive
    except WebSocketDisconnect:
        manager.disconnect_admin(websocket)


@router.websocket("/ws/exam/{session_id}")
async def ws_exam(session_id: str, websocket: WebSocket):
    if not _verify_ws_token(websocket, "candidate", expected_sub=session_id):
        await websocket.close(code=4401)
        return
    await manager.connect_exam(session_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_exam(session_id, websocket)

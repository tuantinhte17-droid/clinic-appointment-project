"""
Socket.IO (Giai đoạn 5).

- Test handler `connect` trực tiếp (không cần mạng).
- Test đầu-cuối: chạy uvicorn thật trên 1 cổng trống, client nói giao thức
  Engine.IO v4 / Socket.IO v5 qua websocket (giống socket.io-client của frontend).
"""
import asyncio
import json
import socket
import threading
import time

import httpx2 as httpx
import pytest
import socketio
import uvicorn
import websockets

from app.core.security import generate_token
from app.services.sockets import create_socket_server

ORIGIN = 'http://localhost:5173'


# ---------------------------------------------------------------------------
# Handler connect
# ---------------------------------------------------------------------------
@pytest.fixture
def sio_server(monkeypatch):
    server = create_socket_server([ORIGIN])
    joined, sessions = [], {}

    async def fake_enter_room(sid, room, namespace=None):
        joined.append((sid, room))

    async def fake_save_session(sid, session, namespace=None):
        sessions[sid] = session

    monkeypatch.setattr(server, 'enter_room', fake_enter_room)
    monkeypatch.setattr(server, 'save_session', fake_save_session)
    return server, joined, sessions


def call_connect(server, auth):
    handler = server.handlers['/']['connect']
    return asyncio.run(handler('sid-1', {}, auth))


def test_valid_token_joins_own_room(sio_server):
    server, joined, sessions = sio_server
    call_connect(server, {'token': generate_token(8, 'PATIENT')})
    assert joined == [('sid-1', 'user:8')]
    assert sessions == {'sid-1': {'user_id': 8, 'role': 'PATIENT'}}


@pytest.mark.parametrize('auth', [
    None,
    {},
    {'token': ''},
    {'token': 123},
    'not-a-dict',
    {'token': 'abc.def.ghi'},
    {'token': generate_token(8, 'PATIENT', hours=-1)},   # hết hạn
])
def test_bad_auth_is_refused(sio_server, auth):
    server, joined, _ = sio_server
    with pytest.raises(socketio.exceptions.ConnectionRefusedError):
        call_connect(server, auth)
    assert joined == []


# ---------------------------------------------------------------------------
# Đầu-cuối qua uvicorn thật
# ---------------------------------------------------------------------------
def _free_port() -> int:
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


@pytest.fixture
def live_server(db):
    from app.services import realtime
    from app.main import create_asgi_app

    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(create_asgi_app(manage_pool=False), host='127.0.0.1',
                                           port=port, log_level='warning', lifespan='on'))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.time() + 10
    while not server.started:
        assert time.time() < deadline, 'uvicorn không khởi động được'
        time.sleep(0.05)
    yield f'127.0.0.1:{port}'
    server.should_exit = True
    thread.join(timeout=10)
    realtime.set_server(None)


async def _connect(host, token=None, origin=ORIGIN):
    """Mở websocket + gửi gói CONNECT kèm auth. Trả (ws, gói trả lời đầu tiên của namespace)."""
    ws = await websockets.connect(f'ws://{host}/socket.io/?EIO=4&transport=websocket',
                                  additional_headers={'Origin': origin})
    opened = await ws.recv()
    assert opened.startswith('0')                      # Engine.IO OPEN
    await ws.send('40' + json.dumps({'token': token} if token else {}))
    return ws, await ws.recv()


async def _next_event(ws, timeout=3.0):
    while True:
        msg = await asyncio.wait_for(ws.recv(), timeout)
        if msg == '2':                                  # ping -> pong
            await ws.send('3')
            continue
        if msg.startswith('42'):
            event, data = json.loads(msg[2:])
            return event, data


def _login(host, email, password):
    res = httpx.post(f'http://{host}/api/login', json={'email': email, 'password': password})
    assert res.status_code == 200, res.text
    return res.json()['token']


def test_live_connect_without_token_is_refused(live_server):
    async def scenario():
        ws, reply = await _connect(live_server)
        await ws.close()
        return reply

    reply = asyncio.run(scenario())
    assert reply.startswith('44')                       # CONNECT_ERROR
    assert json.loads(reply[2:])['message'] == 'unauthorized'


def test_live_connect_with_token_is_accepted(live_server):
    token = _login(live_server, 'patient.hung@gmail.com', 'Patient@123')

    async def scenario():
        ws, reply = await _connect(live_server, token)
        await ws.close()
        return reply

    reply = asyncio.run(scenario())
    assert reply.startswith('40') and 'sid' in json.loads(reply[2:])


def test_live_unknown_origin_is_rejected(live_server):
    async def scenario():
        await websockets.connect(f'ws://{live_server}/socket.io/?EIO=4&transport=websocket',
                                 additional_headers={'Origin': 'http://evil.example'})

    with pytest.raises(websockets.exceptions.InvalidStatus):
        asyncio.run(scenario())


def test_live_booking_reaches_only_the_booked_doctor(live_server):
    patient = _login(live_server, 'patient.hung@gmail.com', 'Patient@123')
    doctor_an = _login(live_server, 'doctor.an@clinic.com', 'Doctor@123')     # doctor 1
    doctor_mai = _login(live_server, 'doctor.mai@clinic.com', 'Doctor@123')   # doctor 2

    async def scenario():
        ws_an, r1 = await _connect(live_server, doctor_an)
        ws_mai, r2 = await _connect(live_server, doctor_mai)
        assert r1.startswith('40') and r2.startswith('40')

        async with httpx.AsyncClient() as http:
            res = await http.post(f'http://{live_server}/api/appointments',
                                  json={'doctor_id': 1, 'date': '2031-07-07', 'time': '09:30'},
                                  headers={'Authorization': f'Bearer {patient}'})
        assert res.status_code == 201, res.text

        event, data = await _next_event(ws_an)
        with pytest.raises(asyncio.TimeoutError):
            await _next_event(ws_mai, timeout=0.7)
        await ws_an.close()
        await ws_mai.close()
        return event, data, res.json()['appointment']

    event, data, appt = asyncio.run(scenario())
    assert event == 'new_appt_created'
    assert data == {'appointment': appt, 'doctor_id': 1}


def test_live_status_update_reaches_patient(live_server):
    patient = _login(live_server, 'patient.hung@gmail.com', 'Patient@123')
    doctor_an = _login(live_server, 'doctor.an@clinic.com', 'Doctor@123')

    async def scenario():
        ws_patient, reply = await _connect(live_server, patient)
        assert reply.startswith('40')
        async with httpx.AsyncClient() as http:
            booked = await http.post(f'http://{live_server}/api/appointments',
                                     json={'doctor_id': 1, 'date': '2031-08-08', 'time': '15:00'},
                                     headers={'Authorization': f'Bearer {patient}'})
            appt_id = booked.json()['appointment']['id']
            res = await http.put(f'http://{live_server}/api/doctor/appointments/{appt_id}',
                                 json={'status': 'CONFIRMED'},
                                 headers={'Authorization': f'Bearer {doctor_an}'})
            assert res.status_code == 200, res.text
        event = await _next_event(ws_patient)
        await ws_patient.close()
        return event, appt_id

    (event, data), appt_id = asyncio.run(scenario())
    assert event == 'appointment_updated'
    assert data['appointment_id'] == appt_id and data['status'] == 'CONFIRMED'


def test_live_rest_api_still_served(live_server):
    assert httpx.get(f'http://{live_server}/api/health').json()['status'] == 'ok'
    assert httpx.get(f'http://{live_server}/docs').status_code == 200

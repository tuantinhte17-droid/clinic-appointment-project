"""Hành vi riêng của bản FastAPI (Giai đoạn 4): path int, CORS, /docs, event realtime."""
import pytest

from app.services import realtime


class FakeSocketServer:
    def __init__(self):
        self.events = []

    async def emit(self, event, data, to=None):
        self.events.append((event, data, to))


@pytest.fixture
def sio():
    server = FakeSocketServer()
    realtime.set_server(server)
    yield server
    realtime.set_server(None)


def auth(token):
    return {'Authorization': f'Bearer {token}'}


def book(client, token, doctor_id=3, date='2031-03-03', time='09:00'):
    res = client.post('/api/appointments', json={'doctor_id': doctor_id, 'date': date, 'time': time},
                      headers=auth(token))
    assert res.status_code == 201, res.json()
    return res.json()['appointment']


# --- Đường dẫn và format chung -------------------------------------------------
def test_health(client):
    res = client.get('/api/health')
    assert res.status_code == 200
    assert res.json() == {'status': 'ok', 'service': 'Clinic Appointment System'}


@pytest.mark.parametrize('path', ['/api/doctors/abc', '/api/doctors/-1', '/api/khong-ton-tai'])
def test_non_int_id_and_unknown_path_are_404(client, path):
    res = client.get(path)
    assert res.status_code == 404
    assert res.json()['error']['code'] == 'not_found'


def test_wrong_method_is_405(client):
    res = client.put('/api/doctors')
    assert res.status_code == 405
    assert res.json()['error']['code'] == 'method_not_allowed'


@pytest.mark.parametrize('headers', [{'Content-Type': 'text/plain'}, {}])
def test_non_json_body_is_400(client, headers):
    res = client.post('/api/login', content='{"email": "a@b.vn", "password": "x"}', headers=headers)
    assert res.status_code == 400
    assert res.json()['error']['code'] == 'bad_request'


def test_json_but_not_object_is_422(client):
    res = client.post('/api/login', content='"chuoi"', headers={'Content-Type': 'application/json'})
    assert res.status_code == 422
    assert res.json()['error']['details'] == {'body': 'Request body must be a JSON object'}


def test_cors_preflight_allows_frontend(client):
    res = client.options('/api/appointments', headers={
        'Origin': 'http://localhost:5173',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
    })
    assert res.status_code == 200
    assert res.headers['access-control-allow-origin'] == 'http://localhost:5173'


def test_cors_rejects_unknown_origin(client):
    res = client.get('/api/health', headers={'Origin': 'http://evil.example'})
    assert 'access-control-allow-origin' not in res.headers


def test_openapi_lists_all_routes(client):
    paths = client.get('/openapi.json').json()['paths']
    for path in ['/api/register', '/api/login', '/api/doctors', '/api/doctors/{doctor_id}',
                 '/api/appointments', '/api/appointments/{appointment_id}', '/api/my-appointments',
                 '/api/doctor/appointments', '/api/doctor/appointments/{appointment_id}',
                 '/api/admin/doctors', '/api/admin/doctors/{doctor_id}', '/api/admin/patients',
                 '/api/admin/appointments', '/api/specialties', '/api/health']:
        assert path in paths, path
    assert client.get('/docs').status_code == 200


def test_delete_returns_empty_204(client, patient_token):
    appt = book(client, patient_token)
    res = client.delete(f"/api/appointments/{appt['id']}", headers=auth(patient_token))
    assert res.status_code == 204
    assert res.content == b''


# --- Event realtime (gửi sau response, đúng người nhận) --------------------------
def test_booking_notifies_only_booked_doctor(client, sio, patient_token):
    appt = book(client, patient_token, doctor_id=3)
    # doctor 3 trong seed có user_id 4
    assert sio.events == [('new_appt_created', {'appointment': appt, 'doctor_id': 3}, 'user:4')]


def test_cancel_notifies_doctor(client, sio, patient_token):
    appt = book(client, patient_token, doctor_id=3)
    sio.events.clear()
    client.delete(f"/api/appointments/{appt['id']}", headers=auth(patient_token))
    assert sio.events == [('appointment_changed',
                           {'appointment_id': appt['id'], 'action': 'cancelled', 'status': 'CANCELLED'},
                           'user:4')]


def test_reassign_notifies_new_and_old_doctor(client, sio, patient_token):
    appt = book(client, patient_token, doctor_id=3)
    sio.events.clear()
    res = client.patch(f"/api/appointments/{appt['id']}", json={'doctor_id': 4}, headers=auth(patient_token))
    assert res.status_code == 200, res.json()
    rooms = [(event, data['action'], to) for event, data, to in sio.events]
    assert rooms == [('appointment_changed', 'updated', 'user:5'),
                     ('appointment_changed', 'reassigned', 'user:4')]


def test_status_update_notifies_only_patient(client, sio, patient_token, doctor_token):
    appt = book(client, patient_token, doctor_id=1)
    sio.events.clear()
    res = client.put(f"/api/doctor/appointments/{appt['id']}",
                     json={'status': 'confirmed', 'diagnosis': None}, headers=auth(doctor_token))
    assert res.status_code == 200, res.json()
    assert sio.events == [('appointment_updated', {
        'appointment_id': appt['id'], 'status': 'CONFIRMED', 'diagnosis': None,
        'prescription': None, 'patient_id': appt['patient_id'],
    }, f"user:{appt['patient_id']}")]


def test_failed_request_sends_no_event(client, sio, patient_token, patient2_token):
    appt = book(client, patient_token, doctor_id=3)
    sio.events.clear()
    res = client.delete(f"/api/appointments/{appt['id']}", headers=auth(patient2_token))
    assert res.status_code == 403
    assert sio.events == []


def test_socket_error_does_not_break_request(client, patient_token):
    class BrokenServer:
        async def emit(self, *args, **kwargs):
            raise RuntimeError('socket down')

    realtime.set_server(BrokenServer())
    try:
        res = client.post('/api/appointments', json={'doctor_id': 3, 'date': '2031-04-04', 'time': '08:00'},
                          headers=auth(patient_token))
    finally:
        realtime.set_server(None)
    assert res.status_code == 201


# --- Redis lỗi -> vẫn đặt được, DB chặn trùng -----------------------------------
def test_booking_works_when_redis_is_down(client, monkeypatch, patient_token, patient2_token):
    from app.services import lock

    class DownRedis:
        def set(self, *a, **k):
            raise ConnectionError('redis down')

    monkeypatch.setattr(lock, 'get_redis', lambda: DownRedis())
    book(client, patient_token, doctor_id=2, date='2031-05-05', time='10:00')
    res = client.post('/api/appointments', json={'doctor_id': 2, 'date': '2031-05-05', 'time': '10:00'},
                      headers=auth(patient2_token))
    assert res.status_code == 409
    assert res.json()['error']['code'] == 'appointment_conflict'


def test_slot_locked_returns_409(client, monkeypatch, patient_token):
    from app.services import lock

    class BusyRedis:
        def set(self, *a, **k):
            return None   # key đã tồn tại -> người khác đang giữ lock

    monkeypatch.setattr(lock, 'get_redis', lambda: BusyRedis())
    res = client.post('/api/appointments', json={'doctor_id': 2, 'date': '2031-06-06', 'time': '10:00'},
                      headers=auth(patient_token))
    assert res.status_code == 409
    assert res.json()['error']['code'] == 'slot_blocked'

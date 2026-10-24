import json
import queue
import threading
import time
import uuid

import cv2
import requests

from datetime import datetime, timezone
from mfrc522 import MFRC522
import RPi.GPIO as GPIO


# =========================================================
# CONFIGURATION
# =========================================================

# Alamat backend (tanpa path). Ganti dengan IP komputer backend.
BACKEND_BASE_URL = "http://10.144.27.217:3000"

# Samakan dengan DEVICE_API_KEY di backend. Kosongkan bila backend tidak memakainya.
DEVICE_API_KEY = ""

RFID_EVENTS_URL = f"{BACKEND_BASE_URL}/rfid/events"
EVENT_STREAM_URL = f"{BACKEND_BASE_URL}/rfid/events/stream"

READERS = {
    "R1": {
        "name": "RFID-1",
        "bus": 0,
        "device": 0,
        "rst": 22,
    },
    "R2": {
        "name": "RFID-2",
        "bus": 0,
        "device": 1,
        "rst": 18,
    },
}

# Waktu tag tidak terbaca sebelum dianggap diangkat.
REMOVED_TIMEOUT = 0.35

# Jumlah pembacaan konsisten untuk mengonfirmasi tag baru.
STABLE_READS = 2

# Jeda antar putaran pembacaan kedua reader.
POLL_INTERVAL = 0.005

HTTP_TIMEOUT = 2.0

# --- Webcam ---
WEBCAM_INDEX = 0
WEBCAM_WIDTH = 1280
WEBCAM_HEIGHT = 720

# Frame awal dibuang agar auto-exposure webcam sempat menyesuaikan.
WEBCAM_WARMUP_FRAMES = 8
JPEG_QUALITY = 85

# Backend mengirim keepalive tiap 20 detik; tanpa data sebesar ini koneksi dianggap mati.
STREAM_READ_TIMEOUT = 60.0
STREAM_RETRY_DELAY = 2.0


# =========================================================
# HTTP HELPERS
# =========================================================

def auth_headers():
    return {"x-device-key": DEVICE_API_KEY} if DEVICE_API_KEY else {}


# =========================================================
# EVENT QUEUE
# =========================================================

event_queue = queue.Queue()


def timestamp():
    return datetime.now(timezone.utc).isoformat()


def publish_event(event_type, reader_name, uid):
    event = {
        "eventId": str(uuid.uuid4()),
        "readerId": reader_name,
        "uid": uid,
        "eventType": event_type,
        "timestamp": timestamp(),
    }

    print(
        f"[EVENT] {event_type} | "
        f"{reader_name} | UID={uid}",
        flush=True,
    )

    event_queue.put(event)


def http_worker():
    """Pengiriman HTTP berjalan terpisah dari polling RFID."""

    session = requests.Session()
    session.headers.update(auth_headers())

    while True:
        event = event_queue.get()

        try:
            while True:
                try:
                    response = session.post(
                        RFID_EVENTS_URL,
                        json=event,
                        timeout=HTTP_TIMEOUT,
                    )

                    # Error 4xx berarti event ditolak (payload/kunci salah).
                    # Mengulang tidak akan membantu dan akan menyumbat antrean.
                    if 400 <= response.status_code < 500:
                        print(
                            f"[HTTP] Event ditolak "
                            f"({response.status_code}): "
                            f"{response.text[:200]}",
                            flush=True,
                        )
                        break

                    response.raise_for_status()

                    print(
                        f"[HTTP] Event terkirim: "
                        f"{event['eventId']}",
                        flush=True,
                    )
                    break

                except requests.RequestException as exc:
                    print(
                        f"[HTTP] Gagal: {exc}. "
                        "Mencoba kembali dalam 1 detik.",
                        flush=True,
                    )
                    time.sleep(1)

        finally:
            event_queue.task_done()


# =========================================================
# WEBCAM CAPTURE
# =========================================================

def capture_jpeg():
    """Memotret satu frame dari webcam dan mengembalikannya sebagai bytes JPEG."""

    camera = cv2.VideoCapture(WEBCAM_INDEX)

    if not camera.isOpened():
        raise RuntimeError(f"Webcam index {WEBCAM_INDEX} tidak bisa dibuka")

    try:
        camera.set(cv2.CAP_PROP_FRAME_WIDTH, WEBCAM_WIDTH)
        camera.set(cv2.CAP_PROP_FRAME_HEIGHT, WEBCAM_HEIGHT)

        frame = None

        for _ in range(WEBCAM_WARMUP_FRAMES):
            ok, current = camera.read()

            if ok:
                frame = current

        if frame is None:
            raise RuntimeError("Webcam tidak menghasilkan gambar")

        ok, encoded = cv2.imencode(
            ".jpg",
            frame,
            [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY],
        )

        if not ok:
            raise RuntimeError("Gagal meng-encode gambar ke JPEG")

        return encoded.tobytes()

    finally:
        camera.release()


def handle_capture_request(session, capture_id):
    """Memotret lalu mengunggah hasilnya untuk permintaan `capture_id`."""

    print(f"[CAPTURE] Diminta: {capture_id}", flush=True)

    try:
        jpeg = capture_jpeg()

        response = session.post(
            f"{BACKEND_BASE_URL}/captures/{capture_id}/photo",
            data=jpeg,
            headers={"Content-Type": "image/jpeg"},
            timeout=HTTP_TIMEOUT * 5,
        )

        print(
            f"[CAPTURE] Upload {response.status_code}: "
            f"{response.text[:200]}",
            flush=True,
        )

    except Exception as exc:
        # Aplikasi akan menerima timeout dari backend dan bisa mengulang.
        print(f"[CAPTURE] Gagal: {exc}", flush=True)


def iter_sse_events(response):
    """Menghasilkan (nama_event, data) dari stream Server-Sent Events."""

    response.encoding = "utf-8"
    event_name = None
    data_lines = []

    for line in response.iter_lines(decode_unicode=True):
        if line is None:
            continue

        if line == "":
            if event_name and data_lines:
                yield event_name, "\n".join(data_lines)

            event_name = None
            data_lines = []

        elif line.startswith(":"):
            continue  # komentar / keepalive

        elif line.startswith("event:"):
            event_name = line[len("event:"):].strip()

        elif line.startswith("data:"):
            data_lines.append(line[len("data:"):].lstrip())


def capture_worker():
    """Mendengarkan backend; memotret setiap kali ada `capture_requested`."""

    session = requests.Session()
    session.headers.update(auth_headers())

    while True:
        try:
            with session.get(
                EVENT_STREAM_URL,
                stream=True,
                timeout=(HTTP_TIMEOUT, STREAM_READ_TIMEOUT),
            ) as response:
                response.raise_for_status()
                print("[CAPTURE] Terhubung ke backend", flush=True)

                for name, data in iter_sse_events(response):
                    if name != "capture_requested":
                        continue

                    try:
                        capture_id = json.loads(data)["captureId"]
                    except (ValueError, KeyError):
                        print(f"[CAPTURE] Data tidak valid: {data}", flush=True)
                        continue

                    handle_capture_request(session, capture_id)

        except requests.RequestException as exc:
            print(
                f"[CAPTURE] Koneksi terputus: {exc}. "
                f"Mencoba kembali dalam {STREAM_RETRY_DELAY:.0f} detik.",
                flush=True,
            )

        time.sleep(STREAM_RETRY_DELAY)


# =========================================================
# RFID
# =========================================================

def read_uid(reader):
    """Mencoba membaca satu UID dari reader."""

    status, _ = reader.MFRC522_Request(
        reader.PICC_REQIDL
    )

    if status != reader.MI_OK:
        return None

    status, uid = reader.MFRC522_Anticoll()

    if status != reader.MI_OK or not uid:
        return None

    # Mengikuti format UID dari kode awal.
    return "".join(f"{byte:02X}" for byte in uid[:4])


def create_reader_state(config):
    return {
        "reader": MFRC522(
            bus=config["bus"],
            device=config["device"],
            pin_rst=config["rst"],
        ),
        "name": config["name"],
        "active_uid": None,
        "last_seen": 0.0,
        "candidate_uid": None,
        "candidate_count": 0,
    }


def process_reading(state, uid, now):
    active_uid = state["active_uid"]

    if uid is None:
        if (
            active_uid is not None
            and now - state["last_seen"] >= REMOVED_TIMEOUT
        ):
            publish_event(
                "TAG_REMOVED",
                state["name"],
                active_uid,
            )

            state["active_uid"] = None
            state["candidate_uid"] = None
            state["candidate_count"] = 0

        return

    if uid == active_uid:
        state["last_seen"] = now
        state["candidate_uid"] = None
        state["candidate_count"] = 0
        return

    if uid == state["candidate_uid"]:
        state["candidate_count"] += 1
    else:
        state["candidate_uid"] = uid
        state["candidate_count"] = 1

    if state["candidate_count"] < STABLE_READS:
        return

    # Tag baru dikonfirmasi.
    if active_uid is not None:
        publish_event(
            "TAG_REMOVED",
            state["name"],
            active_uid,
        )

    state["active_uid"] = uid
    state["last_seen"] = now
    state["candidate_uid"] = None
    state["candidate_count"] = 0

    publish_event(
        "TAG_DETECTED",
        state["name"],
        uid,
    )


# =========================================================
# MAIN
# =========================================================

def main():
    GPIO.setwarnings(False)
    GPIO.cleanup()
    GPIO.setmode(GPIO.BOARD)

    states = {}

    try:
        for key, config in READERS.items():
            states[key] = create_reader_state(config)
            print(f"[INIT] {config['name']} siap")

        threading.Thread(
            target=http_worker,
            daemon=True,
        ).start()

        threading.Thread(
            target=capture_worker,
            daemon=True,
        ).start()

        print("[SYSTEM] RFID gateway berjalan", flush=True)

        while True:
            for state in states.values():
                now = time.monotonic()

                try:
                    uid = read_uid(state["reader"])
                    process_reading(state, uid, now)

                except Exception as exc:
                    print(
                        f"[ERROR] {state['name']}: {exc}",
                        flush=True,
                    )

            time.sleep(POLL_INTERVAL)

    except KeyboardInterrupt:
        print("\n[SYSTEM] Dihentikan")

    finally:
        GPIO.cleanup()


if __name__ == "__main__":
    main()

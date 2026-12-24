"""Always-on openWakeWord microphone listener + command capture sidecar for Zyper."""

from __future__ import annotations

import argparse
import json
import os
import queue
import signal
import sys
import tempfile
import threading
import time
import wave
from pathlib import Path

import numpy as np
import openwakeword
import openwakeword.utils
import sounddevice as sd
from openwakeword.model import Model

SAMPLE_RATE = 16000
CHUNK_SAMPLES = 1280  # 80 ms at 16 kHz (openWakeWord native frame size)
CHUNK_SECONDS = CHUNK_SAMPLES / SAMPLE_RATE
COOLDOWN_SECONDS = 1.6
TELEMETRY_INTERVAL_SECONDS = 0.45

# Command capture tuning
CAPTURE_INITIAL_WAIT_SECONDS = 5.5
CAPTURE_SILENCE_STOP_SECONDS = 1.15
CAPTURE_MAX_SECONDS = 12.0
CAPTURE_MIN_SPEECH_SECONDS = 0.32
CAPTURE_PRE_ROLL_CHUNKS = 3  # ~240 ms pre-roll once speech starts
CAPTURE_VAD_THRESHOLD = 0.32


def emit(event_type: str, **payload: object) -> None:
    message = {"type": event_type, **payload}
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def list_input_devices() -> list[dict[str, object]]:
    all_devices = sd.query_devices()
    default_hostapi = sd.default.hostapi
    preferred: list[dict[str, object]] = []
    fallback: list[dict[str, object]] = []

    for idx, dev in enumerate(all_devices):
        if int(dev.get("max_input_channels", 0)) <= 0:
            continue
        item = {"index": idx, "name": str(dev["name"])}
        fallback.append(item)
        if dev.get("hostapi") == default_hostapi:
            preferred.append(item)

    return preferred if preferred else fallback


def resolve_device_name(device_index: int, devices: list[dict[str, object]]) -> str:
    if device_index >= 0:
        for dev in devices:
            if dev["index"] == device_index:
                return str(dev["name"])
        try:
            return str(sd.query_devices(device_index)["name"])
        except Exception:
            pass
    try:
        default_in = sd.default.device[0]
        if default_in is not None and int(default_in) >= 0:
            return str(sd.query_devices(int(default_in))["name"])
    except Exception:
        pass
    return "System Default Microphone"


def format_keyword_label(model_arg: str, is_custom: bool) -> str:
    if is_custom:
        stem = Path(model_arg).stem
        clean = stem.replace("_v0.1", "").replace("-", " ").replace("_", " ").strip()
        return clean.title() if clean else "Hey Zyper"
    return model_arg.replace("_", " ").strip().title()


def ensure_onnx_model(model_arg: str) -> tuple[str, bool]:
    candidate = Path(model_arg)
    if candidate.exists() and candidate.is_file():
        return str(candidate.resolve()), True

    pretrained_paths = openwakeword.get_pretrained_model_paths("onnx")
    needle = model_arg.strip().lower().replace(" ", "_")
    matched = [p for p in pretrained_paths if needle in Path(p).name.lower()]
    if not matched:
        raise ValueError(
            f"Unknown wake-word model '{model_arg}'. Provide a .onnx file or one of: {', '.join(openwakeword.MODELS.keys())}."
        )

    onnx_path = matched[0]
    if not os.path.exists(onnx_path):
        emit("status", status="starting", message=f"Downloading model '{model_arg}'...")
        openwakeword.utils.download_models([Path(onnx_path).stem])

    return onnx_path, False


def watch_parent_stdin(
    stop_event: threading.Event,
    command_queue: queue.Queue[str],
) -> None:
    try:
        for line in sys.stdin:
            cmd = line.strip().lower()
            if cmd in {"stop", "quit", "exit"}:
                stop_event.set()
                return
            if cmd in {"capture", "capture_immediate", "cancel"}:
                command_queue.put(cmd)
    except Exception:
        pass
    stop_event.set()


def compute_rms(samples: np.ndarray) -> float:
    if len(samples) == 0:
        return 0.0
    float_samples = samples.astype(np.float32)
    return float(np.sqrt(np.mean(float_samples * float_samples)))


def write_wav_temp(frames: list[np.ndarray]) -> tuple[str, int]:
    pcm = np.concatenate(frames).astype(np.int16)
    fd, wav_path = tempfile.mkstemp(prefix="zyper_cmd_", suffix=".wav")
    os.close(fd)
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())
    duration_ms = int((len(pcm) / SAMPLE_RATE) * 1000)
    return wav_path, duration_ms


def drain_queue(q: queue.Queue[np.ndarray]) -> None:
    while True:
        try:
            q.get_nowait()
        except queue.Empty:
            return


def capture_spoken_command(
    audio_queue: queue.Queue[np.ndarray],
    command_queue: queue.Queue[str],
    stop_event: threading.Event,
    vad: openwakeword.VAD,
    noise_rms: float,
    skip_delay_seconds: float,
) -> None:
    """Record a single spoken command until trailing silence or timeout."""
    if skip_delay_seconds > 0:
        time.sleep(skip_delay_seconds)
    drain_queue(audio_queue)
    vad.reset_states()

    emit("capturing")

    pre_roll: list[np.ndarray] = []
    recorded: list[np.ndarray] = []
    speech_started = False
    speech_seconds = 0.0
    silence_seconds = 0.0
    elapsed_seconds = 0.0
    rms_speech_threshold = max(320.0, noise_rms * 2.4)

    while not stop_event.is_set():
        try:
            pending_cmd = command_queue.get_nowait()
            if pending_cmd == "cancel":
                emit("command_timeout", reason="cancelled")
                return
        except queue.Empty:
            pass

        try:
            chunk = audio_queue.get(timeout=0.2)
        except queue.Empty:
            elapsed_seconds += 0.2
            if not speech_started and elapsed_seconds >= CAPTURE_INITIAL_WAIT_SECONDS:
                emit("command_timeout", reason="no_speech")
                return
            continue

        elapsed_seconds += CHUNK_SECONDS
        rms = compute_rms(chunk)
        vad_score = float(vad.predict(chunk))
        is_speech = vad_score >= CAPTURE_VAD_THRESHOLD or rms >= rms_speech_threshold

        if not speech_started:
            pre_roll.append(chunk)
            if len(pre_roll) > CAPTURE_PRE_ROLL_CHUNKS:
                pre_roll.pop(0)

            if is_speech:
                speech_started = True
                recorded.extend(pre_roll)
                speech_seconds = len(pre_roll) * CHUNK_SECONDS
                silence_seconds = 0.0
            elif elapsed_seconds >= CAPTURE_INITIAL_WAIT_SECONDS:
                emit("command_timeout", reason="no_speech")
                return
        else:
            recorded.append(chunk)
            if is_speech:
                speech_seconds += CHUNK_SECONDS
                silence_seconds = 0.0
            else:
                silence_seconds += CHUNK_SECONDS

            if silence_seconds >= CAPTURE_SILENCE_STOP_SECONDS:
                break
            if elapsed_seconds >= CAPTURE_MAX_SECONDS:
                break

    if not speech_started or speech_seconds < CAPTURE_MIN_SPEECH_SECONDS or not recorded:
        emit("command_timeout", reason="too_short")
        return

    wav_path, duration_ms = write_wav_temp(recorded)
    emit("command_audio", wavPath=wav_path, durationMs=duration_ms)


def main() -> int:
    parser = argparse.ArgumentParser(description="openWakeWord sidecar for Zyper")
    parser.add_argument("--model", default="none", help="Path to .onnx, pretrained name, or 'none' for capture-only")
    parser.add_argument("--threshold", type=float, default=0.25, help="Detection threshold (0.05-0.95)")
    parser.add_argument("--vad-threshold", type=float, default=0.0, help="Silero VAD filter threshold")
    parser.add_argument("--device-index", type=int, default=-1, help="sounddevice input index (-1 = default)")
    parser.add_argument("--list-devices", action="store_true", help="Print input devices as JSON and exit")
    args = parser.parse_args()

    devices = list_input_devices()
    if args.list_devices:
        emit("devices", devices=devices)
        return 0

    stop_event = threading.Event()
    command_queue: queue.Queue[str] = queue.Queue()
    signal.signal(signal.SIGINT, lambda *_: stop_event.set())
    signal.signal(signal.SIGTERM, lambda *_: stop_event.set())

    stdin_thread = threading.Thread(
        target=watch_parent_stdin,
        args=(stop_event, command_queue),
        daemon=True,
    )
    stdin_thread.start()

    try:
        use_oww = args.model.strip().lower() not in {"", "none", "off", "sapi"}
        oww = None
        model_key = None
        is_custom = False
        if use_oww:
            model_path, is_custom = ensure_onnx_model(args.model)
            keyword_label = format_keyword_label(args.model, is_custom)
            oww = Model(
                wakeword_models=[model_path],
                vad_threshold=max(0.0, min(1.0, args.vad_threshold)),
                inference_framework="onnx",
            )
            model_key = next(iter(oww.models.keys()))
        else:
            keyword_label = "Hyy Zypee"
        vad = openwakeword.VAD()
    except Exception as exc:
        emit("error", message=str(exc))
        return 1

    audio_queue: queue.Queue[np.ndarray] = queue.Queue(maxsize=48)

    def audio_callback(indata: np.ndarray, _frames: int, _time_info: object, _status: sd.CallbackFlags) -> None:
        if indata is None or len(indata) == 0:
            return
        mono = indata[:, 0].copy()
        try:
            audio_queue.put_nowait(mono)
        except queue.Full:
            try:
                audio_queue.get_nowait()
                audio_queue.put_nowait(mono)
            except queue.Empty:
                pass

    device_arg = None if args.device_index < 0 else args.device_index
    device_name = resolve_device_name(args.device_index, devices)
    threshold = max(0.05, min(0.95, float(args.threshold)))
    last_detected_at = 0.0
    last_telemetry_at = 0.0
    peak_score_window = 0.0
    noise_rms = 140.0

    try:
        with sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=1,
            dtype="int16",
            blocksize=CHUNK_SAMPLES,
            device=device_arg,
            callback=audio_callback,
        ):
            emit(
                "ready",
                keyword=keyword_label,
                keywordSource="custom-onnx" if is_custom else "builtin",
                deviceIndex=args.device_index,
                deviceName=device_name,
                devices=devices,
            )

            while not stop_event.is_set():
                try:
                    pending_cmd = command_queue.get_nowait()
                    if pending_cmd in {"capture", "capture_immediate"}:
                        delay = 0.35 if pending_cmd == "capture" else 0.05
                        capture_spoken_command(
                            audio_queue=audio_queue,
                            command_queue=command_queue,
                            stop_event=stop_event,
                            vad=vad,
                            noise_rms=noise_rms,
                            skip_delay_seconds=delay,
                        )
                        if oww is not None:
                            oww.reset()
                        drain_queue(audio_queue)
                        last_detected_at = time.monotonic()
                        continue
                except queue.Empty:
                    pass

                try:
                    chunk = audio_queue.get(timeout=0.2)
                except queue.Empty:
                    continue

                rms = compute_rms(chunk)
                if rms < 350.0:
                    noise_rms = noise_rms * 0.92 + rms * 0.08

                score = 0.0
                if oww is not None and model_key is not None:
                    prediction = oww.predict(chunk)
                    score = float(prediction.get(model_key, 0.0))
                    if score > peak_score_window:
                        peak_score_window = score

                now = time.monotonic()
                if (now - last_telemetry_at) >= TELEMETRY_INTERVAL_SECONDS:
                    last_telemetry_at = now
                    emit(
                        "telemetry",
                        rms=round(rms, 1),
                        peakScore=round(peak_score_window, 3),
                    )
                    peak_score_window = 0.0

                if oww is not None and score >= threshold and (now - last_detected_at) >= COOLDOWN_SECONDS:
                    last_detected_at = now
                    oww.reset()
                    emit(
                        "detected",
                        keyword=keyword_label,
                        score=round(score, 3),
                        timestamp=int(time.time() * 1000),
                    )
                    capture_spoken_command(
                        audio_queue=audio_queue,
                        command_queue=command_queue,
                        stop_event=stop_event,
                        vad=vad,
                        noise_rms=noise_rms,
                        skip_delay_seconds=0.35,
                    )
                    oww.reset()
                    drain_queue(audio_queue)
                    last_detected_at = time.monotonic()
    except Exception as exc:
        emit("error", message=str(exc))
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

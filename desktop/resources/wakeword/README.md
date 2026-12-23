# Custom "Hey Zyper" Wake-Word Model (openWakeWord ONNX)

Drop your custom `.onnx` wake-word model trained for **"Hey Zyper"** into this folder (`desktop/resources/wakeword/`).

Zyper automatically detects the first `*.onnx` file in this directory on startup and runs it locally via the Python `openWakeWord` sidecar — **no API key or account required**.

## Built-in fallback
Until you add a custom `hey_zyper.onnx` file here, Zyper uses the pre-trained `hey_jarvis` model (`hey_jarvis_v0.1.onnx`) so you can test wake-word detection immediately.

## How to train a custom `hey_zyper.onnx` model (100% free)
1. Open the official **openWakeWord automated training Colab notebook** (`automatic_model_training.ipynb` from `github.com/dscripka/openWakeWord`).
2. Set `target_phrase = ["hey zyper"]`.
3. Export the `.onnx` file and drop it into this folder (`desktop/resources/wakeword/hey_zyper.onnx`).
4. Restart Zyper (or click **Apply** in Wake Word Settings).

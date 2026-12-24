# Custom "Hyy Zypee" Wake-Word Model (openWakeWord ONNX)

Drop your custom `.onnx` wake-word model trained for **"Hyy Zypee"** into this folder (`desktop/resources/wakeword/`).

Zyper automatically detects the first `*.onnx` file in this directory on startup and runs it locally via the Python `openWakeWord` sidecar — **no API key or account required**.

## Built-in Windows fallback
Until you add a custom `hyy_zypee.onnx` file here, Zyper uses local Windows `System.Speech` to listen for **"Hyy Zypee"** (`"Hey Zypee"` / `"Hi Zypee"` / `"Zypee"`) and uses `listener.py` for Silero VAD command capture.

## How to train a custom `hyy_zypee.onnx` model (100% free)
1. Open the official **openWakeWord automated training Colab notebook** (`automatic_model_training.ipynb` from `github.com/dscripka/openWakeWord`).
2. Set `target_phrase = ["hey zypee"]`.
3. Export the `.onnx` file and drop it into this folder (`desktop/resources/wakeword/hyy_zypee.onnx`).
4. Restart Zyper (or click **Apply** in Wake Word Settings).

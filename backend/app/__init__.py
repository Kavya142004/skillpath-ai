import os

# ONNX Runtime sends usage data to Microsoft by default. This must be set before it is imported.
os.environ.setdefault("ORT_DISABLE_TELEMETRY", "1")

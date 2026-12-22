# Interactive architecture simulator

**[Launch Interactive Simulator ↗](https://naingaunglwinn11-max.github.io/aws-ecommerce-cloud-infrastructure/)** — runs in your browser; no installation or AWS account required.

Offline synthetic reference only. No AWS calls or production evidence.

From this directory: `python3 -m http.server 8766 --bind 127.0.0.1` (only if port 8766 is free). Open http://127.0.0.1:8766/.

Choose a scenario and variant. Play, pause, seek, step, inspect, or select a guided tour. The full recording tour covers 34 variants. The public simulator uses original neutral symbols. See [asset attribution](ASSET-ATTRIBUTION.md).

Run Node test modules in `tests/` for deterministic local regression checks. Browser harnesses are additional checks, not proof of live AWS behavior.

On smaller screens, use **Follow path** or the zoom controls for diagram detail. The fullscreen button uses native browser fullscreen when available and an expanded presentation view otherwise. Use Escape or the fullscreen button to exit. The GitHub link returns to the project repository.

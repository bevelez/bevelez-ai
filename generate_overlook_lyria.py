#!/usr/bin/env python3
"""
generate_overlook_lyria.py -- Moonlit Valley orchestral bed for bevelez.ai

Feeds the Moonlit Overlook cover art (./assets/og-cover.jpg) together with a
carefully written prompt to Google's Lyria 3.5 model through the Gemini
Interactions API (multimodal image-to-music) and saves the result to
./assets/overlook-lyria-orchestral.mp3.

After a successful render it flips `LYRIA_OVERLOOK_READY` to `true` in
./radio.js, so the site's 'Moonlit Valley' soundscape crossfades from its
procedural orchestra to the Lyria recording automatically (looped with an
equal-power crossfade, through the master warmth filter, under the rain bed).

Pure standard-library Python: nothing to pip install.

Usage (from the repo root):
  GEMINI_API_KEY="AIza..." python3 generate_overlook_lyria.py
  python3 generate_overlook_lyria.py --dry-run          # show request, no network
  python3 generate_overlook_lyria.py --prompt "..."     # custom prompt
  python3 generate_overlook_lyria.py --no-image         # text-only prompt
  python3 generate_overlook_lyria.py --no-enable        # keep radio.js untouched
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
API_REVISION = "2026-05-20"
MODEL = "lyria-3.5"

ROOT = os.path.dirname(os.path.abspath(__file__))
IMAGE_PATH = os.path.join(ROOT, "assets", "og-cover.jpg")
OUT_PATH = os.path.join(ROOT, "assets", "overlook-lyria-orchestral.mp3")
RADIO_JS = os.path.join(ROOT, "radio.js")

# Written for an intimate, atmospheric orchestral style (think hushed fantasy-game
# arrangements): quiet, low, cinematic, and above all never overbearing. It is a
# background bed that sits beneath a soft rain layer on a website.
PROMPT = """\
Instrumental only, no vocals, no lyrics, no percussion, no drums.

Look at this image: a moonlit overlook above a sleeping valley at night, soft rain,
quiet stone, distant warm lights. Compose a hushed, atmospheric orchestral
background score for it, in the intimate style of fan-made fantasy game orchestral
arrangements: tender, nostalgic, reverent and quietly epic.

Key: D minor. Tempo: about 54 BPM, rubato, breathing slowly.
Harmony: Dm(add9) - Bbmaj7 - Gm9 - A7sus4 - Dm7 - F/C - Bbmaj7 - A, gently repeating.

Orchestration, from the ground up:
- A warm, low bowed contrabass pedal on D, felt more than heard.
- Divisi low strings (violas and cellos) holding soft sustained chords, con sordino.
- A solo cello singing a slow, legato, melancholic melody with gentle vibrato.
- Distant French horns swelling in soft open fifths, far away across the valley,
  fading in and out like breath, never loud, never brassy.
- Sparse, delicate harp arpeggios and an occasional felt-piano note floating above.

Mix: quiet and low, a dark warm tone with the treble rolled off, wide and deep in
a large stone cathedral reverb. Dynamics stay between pianissimo and mezzo-piano;
the biggest swells should feel epic through depth and width, not volume.
No sudden hits, no booming climaxes, no bright synths, no electronic sounds.
It must work as an unobtrusive ambient loop under the sound of rain: smooth,
seamless, calm, and beautiful, with a soft beginning and a soft ending so it
loops cleanly.
"""


def load_image_b64(path: str) -> str:
    with open(path, "rb") as f:
        return base64.b64encode(f.read()).decode("ascii")


def image_mime(path: str) -> str:
    ext = os.path.splitext(path)[1].lower()
    return {".png": "image/png", ".webp": "image/webp"}.get(ext, "image/jpeg")


def build_payloads(prompt: str, image_b64: str | None, mime: str) -> list[tuple[str, dict]]:
    """Return candidate request bodies, most canonical first.

    The Interactions API takes a list of typed content blocks as `input`. A
    couple of equivalent image encodings are kept as fallbacks so the script
    keeps working if the API revision prefers a different block shape.
    """
    if image_b64 is None:
        return [("text", {"model": MODEL, "input": prompt})]

    text_block = {"type": "text", "text": prompt}
    return [
        ("typed-blocks", {
            "model": MODEL,
            "input": [text_block, {"type": "image", "data": image_b64, "mime_type": mime}],
        }),
        ("typed-blocks/source", {
            "model": MODEL,
            "input": [text_block, {"type": "image", "source": {"bytes": image_b64, "mime_type": mime}}],
        }),
        ("user-turn/inline_data", {
            "model": MODEL,
            "input": [{"role": "user", "parts": [
                {"text": prompt},
                {"inline_data": {"mime_type": mime, "data": image_b64}},
            ]}],
        }),
    ]


def post(api_key: str, body: dict, timeout: int) -> dict:
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
            "Api-Revision": API_REVISION,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def find_audio_b64(node) -> tuple[str | None, str | None]:
    """Walk any response shape and return (base64 data, mime type) of the first audio block."""
    if isinstance(node, dict):
        mime = node.get("mime_type") or node.get("mimeType") or ""
        data = node.get("data")
        if isinstance(data, str) and len(data) > 1000 and (node.get("type") == "audio" or mime.startswith("audio/")):
            return data, (mime or "audio/mpeg")
        # Prefer the documented locations first, then everything else.
        for key in ("output_audio", "outputs", "steps", "content", "parts", "inline_data", "inlineData"):
            if key in node:
                found = find_audio_b64(node[key])
                if found[0]:
                    return found
        for key, value in node.items():
            if key not in ("output_audio", "outputs", "steps", "content", "parts", "inline_data", "inlineData"):
                found = find_audio_b64(value)
                if found[0]:
                    return found
    elif isinstance(node, list):
        for item in node:
            found = find_audio_b64(item)
            if found[0]:
                return found
    return None, None


def summarize(body: dict) -> str:
    """Request body with base64 blobs elided, for logs and --dry-run."""
    def scrub(x):
        if isinstance(x, dict):
            return {k: (f"<{len(v)} base64 chars>" if k in ("data", "bytes") and isinstance(v, str) else scrub(v))
                    for k, v in x.items()}
        if isinstance(x, list):
            return [scrub(i) for i in x]
        if isinstance(x, str) and len(x) > 160:
            return x[:157] + "..."
        return x
    return json.dumps(scrub(body), indent=2)


def enable_in_radio_js(path: str) -> bool:
    try:
        with open(path, "r", encoding="utf-8") as f:
            src = f.read()
    except OSError:
        return False
    new, n = re.subn(r"export const LYRIA_OVERLOOK_READY = false;",
                     "export const LYRIA_OVERLOOK_READY = true;", src, count=1)
    if n:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)
    return bool(n) or "LYRIA_OVERLOOK_READY = true" in src


def main() -> int:
    ap = argparse.ArgumentParser(description="Render the Moonlit Valley orchestral bed with Lyria 3.5.")
    ap.add_argument("--prompt", default=PROMPT, help="override the music prompt")
    ap.add_argument("--image", default=IMAGE_PATH, help="reference image (default: assets/og-cover.jpg)")
    ap.add_argument("--no-image", action="store_true", help="send the text prompt only")
    ap.add_argument("--out", default=OUT_PATH, help="output MP3 path")
    ap.add_argument("--timeout", type=int, default=300, help="HTTP timeout in seconds")
    ap.add_argument("--no-enable", action="store_true", help="do not flip LYRIA_OVERLOOK_READY in radio.js")
    ap.add_argument("--dry-run", action="store_true", help="print the request and exit without calling the API")
    args = ap.parse_args()

    image_b64 = None
    mime = image_mime(args.image)
    if not args.no_image:
        if not os.path.isfile(args.image):
            print(f"Reference image not found: {args.image} (use --no-image to skip)", file=sys.stderr)
            return 1
        image_b64 = load_image_b64(args.image)

    payloads = build_payloads(args.prompt, image_b64, mime)

    if args.dry_run:
        print(f"POST {API_URL}\nApi-Revision: {API_REVISION}\n")
        print(summarize(payloads[0][1]))
        print(f"\nFallback image encodings: {', '.join(name for name, _ in payloads[1:]) or 'none'}")
        print(f"Output: {args.out}")
        return 0

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("Set GEMINI_API_KEY first, e.g.:", file=sys.stderr)
        print('  GEMINI_API_KEY="AIza..." python3 generate_overlook_lyria.py', file=sys.stderr)
        return 1

    data = None
    last_error = ""
    for name, body in payloads:
        print(f"[Lyria 3.5] Composing Moonlit Valley ({name}{', with og-cover.jpg' if image_b64 else ''})...")
        started = time.time()
        try:
            data = post(api_key, body, args.timeout)
            print(f"[Lyria 3.5] Response in {time.time() - started:.1f}s")
            break
        except urllib.error.HTTPError as e:
            last_error = f"HTTP {e.code}: {e.read().decode('utf-8', errors='replace')[:1200]}"
            if e.code == 400 and name != payloads[-1][0]:
                print(f"  request shape '{name}' rejected (400), trying the next encoding...")
                continue
            break
        except (urllib.error.URLError, TimeoutError) as e:
            last_error = f"Network error: {e}"
            break

    if data is None:
        print(f"Lyria request failed. {last_error}", file=sys.stderr)
        return 1

    audio_b64, audio_mime = find_audio_b64(data)
    if not audio_b64:
        keys = list(data.keys()) if isinstance(data, dict) else type(data).__name__
        print(f"No audio found in the response (top-level keys: {keys}).", file=sys.stderr)
        return 1
    if audio_mime and "mpeg" not in audio_mime and "mp3" not in audio_mime:
        print(f"Note: Lyria returned {audio_mime}; saving the bytes as-is.")

    audio = base64.b64decode(audio_b64)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    tmp = args.out + ".part"
    with open(tmp, "wb") as f:
        f.write(audio)
    os.replace(tmp, args.out)
    print(f"Saved {len(audio) / 1024:.0f} KB -> {os.path.relpath(args.out, ROOT)}")

    if args.no_enable or os.path.abspath(args.out) != os.path.abspath(OUT_PATH):
        print("radio.js left unchanged. Set LYRIA_OVERLOOK_READY = true there to use the track.")
    elif enable_in_radio_js(RADIO_JS):
        print("Enabled in radio.js: 'Moonlit Valley' now crossfades into the Lyria recording.")
    else:
        print("Could not update radio.js; set LYRIA_OVERLOOK_READY = true by hand.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())

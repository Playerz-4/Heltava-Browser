#!/usr/bin/env python3
"""Generate the MSIX logo assets (pure stdlib: PNG via zlib).

Draws the Heltava "H" (5x7 block letter, accent blue) centred on the dark
brand background. Run:  python3 make_assets.py   (writes ./Assets/*.png)
"""
import struct
import zlib
from pathlib import Path

BG = (11, 18, 32)        # Heltava dark surface #0B1220
FG = (88, 166, 255)      # Heltava accent blue #58A6FF
H_GLYPH = (
    "10001",
    "10001",
    "10001",
    "11111",
    "10001",
    "10001",
    "10001",
)


def png_bytes(w: int, h: int, pixels: bytes) -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    raw = b"".join(b"\x00" + pixels[y * w * 3:(y + 1) * w * 3] for y in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def draw(w: int, h: int) -> bytes:
    px = bytearray(bytes(BG) * (w * h))
    scale = max(1, int(min(w, h) * 0.62) // 7)
    gw, gh = 5 * scale, 7 * scale
    x0, y0 = (w - gw) // 2, (h - gh) // 2
    for gy, row in enumerate(H_GLYPH):
        for gx, bit in enumerate(row):
            if bit != "1":
                continue
            for dy in range(scale):
                for dx in range(scale):
                    x, y = x0 + gx * scale + dx, y0 + gy * scale + dy
                    i = (y * w + x) * 3
                    px[i:i + 3] = bytes(FG)
    return bytes(px)


ASSETS = {
    "StoreLogo.png": (50, 50),
    "Square44x44Logo.png": (44, 44),
    "Square71x71Logo.png": (71, 71),
    "Square150x150Logo.png": (150, 150),
    "Square310x310Logo.png": (310, 310),
    "Wide310x150Logo.png": (310, 150),
    "SplashScreen.png": (620, 300),
}

if __name__ == "__main__":
    out = Path(__file__).parent / "Assets"
    out.mkdir(exist_ok=True)
    for name, (w, h) in ASSETS.items():
        (out / name).write_bytes(png_bytes(w, h, draw(w, h)))
        print(f"wrote {name} ({w}x{h})")

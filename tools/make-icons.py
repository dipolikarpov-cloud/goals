#!/usr/bin/env python3
"""Генерирует иконки PWA: акцентный фон #2F6FEB и белая галочка, без текста.

Только стандартная библиотека (zlib, struct). Запуск из корня репозитория:
    python3 tools/make-icons.py
Пишет icons/icon-180.png, icons/icon-192.png, icons/icon-512.png.
"""
import math
import os
import struct
import zlib

BG = (0x2F, 0x6F, 0xEB)
FG = (0xFF, 0xFF, 0xFF)
# Галочка в координатах 0..1 (ломаная из двух отрезков) и её толщина.
CHECK = [(0.27, 0.52), (0.44, 0.69), (0.74, 0.36)]
THICKNESS = 0.095


def dist_to_segment(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    t = max(0.0, min(1.0, (wx * vx + wy * vy) / (vx * vx + vy * vy)))
    dx, dy = px - (ax + t * vx), py - (ay + t * vy)
    return math.hypot(dx, dy)


def coverage(d, half):
    """Сглаживание края: 1 внутри, 0 снаружи, плавный переход шириной ~1 пиксель."""
    return max(0.0, min(1.0, half - d + 0.5))


def render(size):
    half = THICKNESS * size / 2
    segs = [(a[0] * size, a[1] * size, b[0] * size, b[1] * size)
            for a, b in zip(CHECK, CHECK[1:])]
    rows = []
    for y in range(size):
        row = bytearray([0])  # байт фильтра PNG: без фильтра
        py = y + 0.5
        for x in range(size):
            px = x + 0.5
            d = min(dist_to_segment(px, py, *s) for s in segs)
            a = coverage(d, half)
            row.extend(
                round(FG[i] * a + BG[i] * (1 - a)) for i in range(3)
            )
        rows.append(bytes(row))
    return b"".join(rows)


def png_chunk(tag, data):
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def write_png(path, size, raw):
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8 бит, RGB
    data = zlib.compress(raw, 9)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(png_chunk(b"IHDR", header))
        f.write(png_chunk(b"IDAT", data))
        f.write(png_chunk(b"IEND", b""))


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_dir = os.path.join(root, "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in (180, 192, 512):
        path = os.path.join(out_dir, f"icon-{size}.png")
        write_png(path, size, render(size))
        print("written", path)


if __name__ == "__main__":
    main()

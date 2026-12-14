#!/usr/bin/env python3
"""B9 Live-Sketch Whiteboard Stickman Engine v3 (Custom Scene Composer + 2,500+ Lucide SVG Icons).
- Uses official b9_sketch_kit.py (#FEFEFC pure-white canvas, #161616 ink, #B82924 red accent)
- Converts any Lucide SVG icon into live stroke-by-stroke whiteboard polylines
- Supports custom per-scene `elements` composition (stickman poses, icons, arrows, boxes, charts)
- Guarantees all strokes finish within 65% of each scene duration (never cuts off mid-draw)
"""
import argparse
import json
import math
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw

sys.path.insert(0, "/root/stickman-video-director/skills/directing-stickman-videos/scripts")
import b9_sketch_kit as b9

LUCIDE_DIR = "/root/marketing-mij/node_modules/lucide-static/icons"


def add_poly_group(pen, gid, polys, dur, color=b9.INK, width=3.4, lift_after=0.03, wobble=0.55):
    valid = [p for p in polys if len(p) >= 2]
    if not valid:
        return
    lens = [
        max(2.0, sum(math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) for i in range(len(p) - 1)))
        for p in valid
    ]
    tot = sum(lens)
    ml = 0.015
    avail = max(0.06, dur - ml * max(0, len(valid) - 1))
    for i, (poly, ln) in enumerate(zip(valid, lens)):
        sdur = max(0.015, avail * (ln / tot))
        pen.add_path(
            gid, poly, sdur,
            lift=(lift_after if i == len(valid) - 1 else ml),
            color=color, width=width, wobble=wobble,
        )


def _cubic_bezier(p0, p1, p2, p3, steps=8):
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def _quad_bezier(p0, p1, p2, steps=6):
    pts = []
    for i in range(1, steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt**2 * p0[0] + 2 * mt * t * p1[0] + t**2 * p2[0]
        y = mt**2 * p0[1] + 2 * mt * t * p1[1] + t**2 * p2[1]
        pts.append((x, y))
    return pts


def _svg_arc_to_pts(p0, rx, ry, x_rot, large_arc, sweep, p1, steps=10):
    # Approximate elliptical arc cleanly with midpoint interpolation if degenerate
    if rx <= 1e-5 or ry <= 1e-5 or p0 == p1:
        return [p1]
    dx2 = (p0[0] - p1[0]) / 2.0
    dy2 = (p0[1] - p1[1]) / 2.0
    phi = math.radians(x_rot)
    x1p = math.cos(phi) * dx2 + math.sin(phi) * dy2
    y1p = -math.sin(phi) * dx2 + math.cos(phi) * dy2
    lam = (x1p / rx) ** 2 + (y1p / ry) ** 2
    if lam > 1.0:
        s = math.sqrt(lam)
        rx *= s
        ry *= s
    num = max(0.0, (rx * ry) ** 2 - (rx * y1p) ** 2 - (ry * x1p) ** 2)
    den = (rx * y1p) ** 2 + (ry * x1p) ** 2
    if den < 1e-9:
        return [p1]
    coef = math.sqrt(num / den) * (-1.0 if large_arc == sweep else 1.0)
    cxp = coef * (rx * y1p / ry)
    cyp = coef * (-ry * x1p / rx)
    cx = math.cos(phi) * cxp - math.sin(phi) * cyp + (p0[0] + p1[0]) / 2.0
    cy = math.sin(phi) * cxp + math.cos(phi) * cyp + (p0[1] + p1[1]) / 2.0

    def _vec_ang(ux, uy, vx, vy):
        dot = ux * vx + uy * vy
        mag = math.hypot(ux, uy) * math.hypot(vx, vy)
        ang = math.acos(max(-1.0, min(1.0, dot / max(1e-9, mag))))
        return -ang if (ux * vy - uy * vx) < 0 else ang

    t1 = _vec_ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = _vec_ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if sweep == 0 and dt > 0:
        dt -= 2 * math.pi
    elif sweep == 1 and dt < 0:
        dt += 2 * math.pi

    pts = []
    for i in range(1, steps + 1):
        ang = t1 + dt * (i / steps)
        px = math.cos(phi) * rx * math.cos(ang) - math.sin(phi) * ry * math.sin(ang) + cx
        py = math.sin(phi) * rx * math.cos(ang) + math.cos(phi) * ry * math.sin(ang) + cy
        pts.append((px, py))
    return pts


def _parse_svg_path_d(d_str):
    tokens = re.findall(r"[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?", d_str or "")
    polys = []
    cur = (0.0, 0.0)
    start = (0.0, 0.0)
    last_ctrl = None
    cur_poly = []
    cmd = None
    i = 0

    def next_f():
        nonlocal i
        v = float(tokens[i])
        i += 1
        return v

    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd in ("Z", "z"):
                if cur_poly:
                    cur_poly.append(start)
                    polys.append(cur_poly)
                    cur_poly = []
                cur = start
                last_ctrl = None
                continue
        if cmd is None:
            break
        rel = cmd.islower()
        uc = cmd.upper()

        if uc == "M":
            x, y = next_f(), next_f()
            if rel:
                x, y = cur[0] + x, cur[1] + y
            if len(cur_poly) >= 2:
                polys.append(cur_poly)
            cur = (x, y)
            start = cur
            cur_poly = [cur]
            cmd = "l" if rel else "L"
            last_ctrl = None
        elif uc == "L":
            x, y = next_f(), next_f()
            if rel:
                x, y = cur[0] + x, cur[1] + y
            cur = (x, y)
            cur_poly.append(cur)
            last_ctrl = None
        elif uc == "H":
            x = next_f()
            if rel:
                x += cur[0]
            cur = (x, cur[1])
            cur_poly.append(cur)
            last_ctrl = None
        elif uc == "V":
            y = next_f()
            if rel:
                y += cur[1]
            cur = (cur[0], y)
            cur_poly.append(cur)
            last_ctrl = None
        elif uc == "C":
            x1, y1, x2, y2, x, y = next_f(), next_f(), next_f(), next_f(), next_f(), next_f()
            if rel:
                x1, y1 = cur[0] + x1, cur[1] + y1
                x2, y2 = cur[0] + x2, cur[1] + y2
                x, y = cur[0] + x, cur[1] + y
            cur_poly.extend(_cubic_bezier(cur, (x1, y1), (x2, y2), (x, y)))
            last_ctrl = (x2, y2)
            cur = (x, y)
        elif uc == "S":
            x2, y2, x, y = next_f(), next_f(), next_f(), next_f()
            if rel:
                x2, y2 = cur[0] + x2, cur[1] + y2
                x, y = cur[0] + x, cur[1] + y
            x1, y1 = (2 * cur[0] - last_ctrl[0], 2 * cur[1] - last_ctrl[1]) if last_ctrl else cur
            cur_poly.extend(_cubic_bezier(cur, (x1, y1), (x2, y2), (x, y)))
            last_ctrl = (x2, y2)
            cur = (x, y)
        elif uc == "Q":
            x1, y1, x, y = next_f(), next_f(), next_f(), next_f()
            if rel:
                x1, y1 = cur[0] + x1, cur[1] + y1
                x, y = cur[0] + x, cur[1] + y
            cur_poly.extend(_quad_bezier(cur, (x1, y1), (x, y)))
            last_ctrl = (x1, y1)
            cur = (x, y)
        elif uc == "A":
            rx, ry, rot, la, sw, x, y = next_f(), next_f(), next_f(), int(next_f()), int(next_f()), next_f(), next_f()
            if rel:
                x, y = cur[0] + x, cur[1] + y
            cur_poly.extend(_svg_arc_to_pts(cur, rx, ry, rot, la, sw, (x, y)))
            cur = (x, y)
            last_ctrl = None
        else:
            break

    if len(cur_poly) >= 2:
        polys.append(cur_poly)
    return polys


def load_lucide_icon(name, cx, cy, scale=5.0):
    """Load a Lucide SVG icon and convert it to whiteboard polylines centered at (cx, cy)."""
    clean = re.sub(r"[^a-z0-9-]", "", str(name or "").lower())
    svg_path = os.path.join(LUCIDE_DIR, f"{clean}.svg")
    if not os.path.exists(svg_path):
        svg_path = os.path.join(LUCIDE_DIR, "sparkles.svg")
    if not os.path.exists(svg_path):
        return [box_rect(cx, cy, 24 * scale * 0.7, 24 * scale * 0.7)]

    tree = ET.parse(svg_path)
    root = tree.getroot()
    raw_polys = []

    for el in root.iter():
        tag = el.tag.split("}")[-1]
        if tag == "path":
            raw_polys.extend(_parse_svg_path_d(el.attrib.get("d", "")))
        elif tag == "circle":
            ccx = float(el.attrib.get("cx", 12))
            ccy = float(el.attrib.get("cy", 12))
            r = float(el.attrib.get("r", 4))
            raw_polys.append(b9.make_circle(ccx, ccy, r, r, steps=20, seed=1))
        elif tag == "rect":
            x = float(el.attrib.get("x", 0))
            y = float(el.attrib.get("y", 0))
            w = float(el.attrib.get("width", 10))
            h = float(el.attrib.get("height", 10))
            raw_polys.append([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)])
        elif tag == "line":
            x1 = float(el.attrib.get("x1", 0))
            y1 = float(el.attrib.get("y1", 0))
            x2 = float(el.attrib.get("x2", 10))
            y2 = float(el.attrib.get("y2", 10))
            raw_polys.append([(x1, y1), (x2, y2)])
        elif tag in ("polyline", "polygon"):
            nums = [float(v) for v in re.findall(r"[-+]?(?:\d*\.\d+|\d+)", el.attrib.get("points", ""))]
            pts = [(nums[j], nums[j + 1]) for j in range(0, len(nums) - 1, 2)]
            if tag == "polygon" and len(pts) >= 2:
                pts.append(pts[0])
            if len(pts) >= 2:
                raw_polys.append(pts)

    # Transform from 24x24 viewBox centered at (12, 12) to (cx, cy) with scale
    out = []
    for poly in raw_polys:
        out.append([((x - 12.0) * scale + cx, (y - 12.0) * scale + cy) for x, y in poly])
    return out


def box_rect(cx, cy, w, h):
    return [
        (cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2),
        (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2),
        (cx - w / 2, cy - h / 2),
    ]


def arrow(x0, y0, x1, y1, head=16):
    ang = math.atan2(y1 - y0, x1 - x0)
    a1 = ang + math.radians(150)
    a2 = ang - math.radians(150)
    line = [(x0, y0), (x1, y1)]
    hd = [
        (x1 + math.cos(a1) * head, y1 + math.sin(a1) * head),
        (x1, y1),
        (x1 + math.cos(a2) * head, y1 + math.sin(a2) * head),
    ]
    return [line, hd]


def stickman(cx, cy, s=1.0, mood="neutral"):
    head = b9.make_circle(cx, cy - 105 * s, 34 * s, 36 * s, steps=30, seed=int(cx) + 1)
    eye_l = b9.make_circle(cx - 11 * s, cy - 112 * s, 3 * s, 4 * s, steps=10, seed=2)
    eye_r = b9.make_circle(cx + 11 * s, cy - 112 * s, 3 * s, 4 * s, steps=10, seed=3)

    if mood == "stressed":
        mouth = b9.arc_pts(cx, cy - 88 * s, 12 * s, 9 * s, 200, 340, 10)
        arm_l = [(cx, cy - 55 * s), (cx - 42 * s, cy - 90 * s), (cx - 58 * s, cy - 130 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 42 * s, cy - 90 * s), (cx + 60 * s, cy - 128 * s)]
    elif mood == "scratch":
        mouth = [(cx - 10 * s, cy - 94 * s), (cx + 12 * s, cy - 90 * s)]
        arm_l = [(cx, cy - 55 * s), (cx - 40 * s, cy - 22 * s), (cx - 26 * s, cy + 5 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 44 * s, cy - 88 * s), (cx + 22 * s, cy - 135 * s)]
    elif mood in ("happy", "point_right"):
        mouth = b9.arc_pts(cx, cy - 98 * s, 14 * s, 10 * s, 20, 160, 10)
        arm_l = [(cx, cy - 55 * s), (cx - 46 * s, cy - 25 * s), (cx - 60 * s, cy - 8 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 44 * s, cy - 75 * s), (cx + 84 * s, cy - 95 * s)]
    elif mood in ("cheer", "wave"):
        mouth = b9.arc_pts(cx, cy - 98 * s, 15 * s, 11 * s, 20, 160, 10)
        arm_l = [(cx, cy - 55 * s), (cx - 48 * s, cy - 88 * s), (cx - 62 * s, cy - 125 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 48 * s, cy - 88 * s), (cx + 62 * s, cy - 125 * s)]
    elif mood == "think":
        mouth = [(cx - 8 * s, cy - 94 * s), (cx + 8 * s, cy - 94 * s)]
        arm_l = [(cx, cy - 55 * s), (cx - 38 * s, cy - 20 * s), (cx - 22 * s, cy + 8 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 38 * s, cy - 78 * s), (cx + 12 * s, cy - 90 * s)]
    elif mood == "walk_away":
        mouth = [(cx - 8 * s, cy - 94 * s), (cx + 8 * s, cy - 94 * s)]
        arm_l = [(cx, cy - 55 * s), (cx - 35 * s, cy - 18 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 35 * s, cy - 15 * s)]
    else:
        mouth = [(cx - 10 * s, cy - 94 * s), (cx + 10 * s, cy - 94 * s)]
        arm_l = [(cx, cy - 55 * s), (cx - 42 * s, cy - 20 * s)]
        arm_r = [(cx, cy - 55 * s), (cx + 42 * s, cy - 20 * s)]

    body = [(cx, cy - 68 * s), (cx - 2 * s, cy + 22 * s)]
    leg_l = [(cx - 2 * s, cy + 22 * s), (cx - 30 * s, cy + 102 * s)]
    leg_r = [(cx - 2 * s, cy + 22 * s), (cx + 32 * s, cy + 102 * s)]
    return [head, eye_l, eye_r, mouth, body, arm_l, arm_r, leg_l, leg_r]


def laptop_chart(cx, cy, s=1.0):
    scr = box_rect(cx, cy - 12 * s, 210 * s, 125 * s)
    base = [
        (cx - 125 * s, cy + 50 * s), (cx + 125 * s, cy + 50 * s),
        (cx + 140 * s, cy + 72 * s), (cx - 140 * s, cy + 72 * s),
        (cx - 125 * s, cy + 50 * s),
    ]
    b1 = [(cx - 60 * s, cy + 35 * s), (cx - 60 * s, cy + 5 * s), (cx - 32 * s, cy + 5 * s), (cx - 32 * s, cy + 35 * s)]
    b2 = [(cx - 14 * s, cy + 35 * s), (cx - 14 * s, cy - 18 * s), (cx + 14 * s, cy - 18 * s), (cx + 14 * s, cy + 35 * s)]
    b3 = [(cx + 32 * s, cy + 35 * s), (cx + 32 * s, cy - 45 * s), (cx + 60 * s, cy - 45 * s), (cx + 60 * s, cy + 35 * s)]
    up = arrow(cx - 75 * s, cy - 95 * s, cx + 85 * s, cy - 160 * s, head=20 * s)
    return [scr, base, b1, b2, b3] + up


def diagram_network_web(cx, cy, s=1.0):
    """Spider-web / radial reach network diagram (for jangkauan, reach, distribusi)."""
    polys = [b9.make_circle(cx, cy, 24 * s, 24 * s, steps=20, seed=11)]
    outer_pts = []
    for k in range(6):
        ang = math.radians(k * 60 - 30)
        ox = cx + math.cos(ang) * 115 * s
        oy = cy + math.sin(ang) * 105 * s
        outer_pts.append((ox, oy))
        polys.append([(cx + math.cos(ang) * 26 * s, cy + math.sin(ang) * 26 * s), (ox, oy)])
        polys.append(b9.make_circle(ox, oy, 16 * s, 16 * s, steps=16, seed=20 + k))
    # Connect outer ring like a web
    ring = outer_pts + [outer_pts[0]]
    polys.append(ring)
    return polys


def diagram_funnel_flow(cx, cy, s=1.0):
    """Conversion funnel with incoming dots and bottom output coin."""
    top = [
        (cx - 120 * s, cy - 85 * s), (cx + 120 * s, cy - 85 * s),
        (cx + 34 * s, cy + 15 * s), (cx + 34 * s, cy + 80 * s),
        (cx - 34 * s, cy + 80 * s), (cx - 34 * s, cy + 15 * s),
        (cx - 120 * s, cy - 85 * s),
    ]
    d1 = b9.make_circle(cx - 50 * s, cy - 115 * s, 10 * s, 10 * s, steps=12, seed=31)
    d2 = b9.make_circle(cx, cy - 125 * s, 10 * s, 10 * s, steps=12, seed=32)
    d3 = b9.make_circle(cx + 50 * s, cy - 115 * s, 10 * s, 10 * s, steps=12, seed=33)
    out = b9.make_circle(cx, cy + 115 * s, 18 * s, 18 * s, steps=16, seed=34)
    return [top, d1, d2, d3, out]


def diagram_leak_hole(cx, cy, s=1.0):
    """Leaking money/bucket into a hole."""
    bag = [
        (cx - 22 * s, cy - 95 * s), (cx + 22 * s, cy - 95 * s), (cx + 14 * s, cy - 70 * s),
        (cx + 52 * s, cy - 30 * s), (cx + 42 * s, cy + 15 * s), (cx - 42 * s, cy + 15 * s),
        (cx - 52 * s, cy - 30 * s), (cx - 14 * s, cy - 70 * s), (cx - 22 * s, cy - 95 * s),
    ]
    c1 = b9.make_circle(cx - 12 * s, cy + 48 * s, 11 * s, 11 * s, steps=14, seed=41)
    c2 = b9.make_circle(cx + 14 * s, cy + 78 * s, 11 * s, 11 * s, steps=14, seed=42)
    hole = b9.make_circle(cx, cy + 112 * s, 55 * s, 13 * s, steps=22, seed=43)
    return [bag, c1, c2, hole]


def diagram_compare_bars(cx, cy, s=1.0):
    """Before vs After comparison bars with upward growth arrow."""
    base = [(cx - 115 * s, cy + 75 * s), (cx + 115 * s, cy + 75 * s)]
    b1 = [(cx - 80 * s, cy + 75 * s), (cx - 80 * s, cy + 25 * s), (cx - 25 * s, cy + 25 * s), (cx - 25 * s, cy + 75 * s)]
    b2 = [(cx + 20 * s, cy + 75 * s), (cx + 20 * s, cy - 75 * s), (cx + 75 * s, cy - 75 * s), (cx + 75 * s, cy + 75 * s)]
    up = arrow(cx - 55 * s, cy - 10 * s, cx + 48 * s, cy - 105 * s, head=18 * s)
    return [base, b1, b2] + up


def diagram_timeline_steps(cx, cy, s=1.0):
    """3 connected step nodes with arrows (for 3 pillars / audit / roadmap)."""
    n1 = box_rect(cx - 110 * s, cy, 64 * s, 64 * s)
    n2 = box_rect(cx, cy, 64 * s, 64 * s)
    n3 = box_rect(cx + 110 * s, cy, 64 * s, 64 * s)
    a1 = arrow(cx - 72 * s, cy, cx - 38 * s, cy, head=12 * s)
    a2 = arrow(cx + 38 * s, cy, cx + 72 * s, cy, head=12 * s)
    ck = [(cx + 96 * s, cy), (cx + 107 * s, cy + 12 * s), (cx + 126 * s, cy - 14 * s)]
    return [n1, n2, n3, ck] + a1 + a2


def element_speech(cx, cy, text="?", s=1.0):
    w = max(95 * s, (len(text) * 16 + 34) * s)
    h = 54 * s
    box = [
        (cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2),
        (cx + w / 2, cy + h / 2), (cx - w / 2 + 24 * s, cy + h / 2),
        (cx - w / 2 + 8 * s, cy + h / 2 + 18 * s), (cx - w / 2 + 12 * s, cy + h / 2),
        (cx - w / 2, cy + h / 2), (cx - w / 2, cy - h / 2),
    ]
    return box


def element_checklist(cx, cy, items, s=1.0):
    polys = []
    n = min(3, max(1, len(items)))
    start_y = cy - (n - 1) * 34 * s
    for idx in range(n):
        yy = start_y + idx * 62 * s
        polys.append(box_rect(cx - 85 * s, yy, 28 * s, 28 * s))
        polys.append([(cx - 94 * s, yy), (cx - 85 * s, yy + 9 * s), (cx - 72 * s, yy - 10 * s)])
    return polys


def element_person_group(cx, cy, count=3, s=1.0):
    polys = []
    offsets = [-75 * s, 0, 75 * s] if count >= 3 else [-40 * s, 40 * s]
    for idx, dx in enumerate(offsets):
        mood = "happy" if idx % 2 == 0 else "neutral"
        polys.extend(stickman(cx + dx, cy, s=s * 0.78, mood=mood))
    return polys


def element_desk_scene(cx, cy, s=1.0):
    top = [(cx - 125 * s, cy), (cx + 125 * s, cy)]
    l1 = [(cx - 105 * s, cy), (cx - 105 * s, cy + 85 * s)]
    l2 = [(cx + 105 * s, cy), (cx + 105 * s, cy + 85 * s)]
    mon = box_rect(cx + 35 * s, cy - 42 * s, 85 * s, 58 * s)
    stand = [(cx + 35 * s, cy - 13 * s), (cx + 35 * s, cy)]
    return [top, l1, l2, mon, stand]


def populate_custom_scene(pen, elements, keyword, W, H, dur):
    """Render any AI-composed scene from custom `elements` + 2-word keyword."""
    kw = (keyword or "Custom System").strip()[:24]
    is_vert = H > W
    cx, cy = W / 2.0, H / 2.0
    has_red = any(el.get("color") == "red" for el in elements)
    kw_color = b9.RED if has_red else b9.INK

    kw_w_est = len(kw) * 21.5
    kw_x = max(50, cx - kw_w_est / 2.0)
    kw_y = 135 if is_vert else 68
    pen.add_label("kw", kw, kw_x, kw_y, cap_h=40, dur=0.55, color=kw_color, width=3.8)

    for idx, el in enumerate(elements):
        etype = el.get("type", "icon")
        col = b9.RED if el.get("color") == "red" else (b9.CAP_GRAY if el.get("color") == "gray" else b9.INK)
        ex = float(el.get("x", 0.5)) * W
        ey = float(el.get("y", 0.55)) * H
        sc = float(el.get("scale", 1.0))

        if etype == "stickman":
            mood = el.get("mood", "neutral")
            add_poly_group(pen, f"man_{idx}", stickman(ex, ey, s=sc, mood=mood), dur=0.80, color=col, width=3.8)
        elif etype in ("icon", "lucide"):
            icon_sc = sc if sc >= 2.0 else (4.5 if is_vert else 5.2) * sc
            polys = load_lucide_icon(el.get("name", "sparkles"), ex, ey, scale=icon_sc)
            add_poly_group(pen, f"icon_{idx}", polys, dur=0.65, color=col, width=3.4, wobble=0.35)
        elif etype == "arrow":
            p_from = el.get("from", [0.35, 0.55])
            p_to = el.get("to", [0.65, 0.55])
            add_poly_group(
                pen, f"arr_{idx}",
                arrow(float(p_from[0]) * W, float(p_from[1]) * H, float(p_to[0]) * W, float(p_to[1]) * H, head=18),
                dur=0.28, color=col, width=3.4,
            )
        elif etype == "box":
            bw = float(el.get("w", 0.24)) * W
            bh = float(el.get("h", 0.14)) * H
            add_poly_group(pen, f"box_{idx}", [box_rect(ex, ey, bw, bh)], dur=0.40, color=col, width=3.5)
            lbl = str(el.get("label", "")).strip()[:16]
            if lbl:
                lw = len(lbl) * 14
                pen.add_label(f"lbl_{idx}", lbl, ex - lw / 2.0, ey - 12, cap_h=24, dur=0.35, color=col, width=2.8)
        elif etype == "chart_up":
            add_poly_group(pen, f"lap_{idx}", laptop_chart(ex, ey, s=sc), dur=0.90, color=col, width=3.5)
        elif etype == "diagram":
            dname = el.get("name", "network_web")
            dsc = sc if sc <= 2.0 else sc / 4.0
            if dname == "network_web":
                polys = diagram_network_web(ex, ey, s=dsc)
            elif dname == "funnel_flow":
                polys = diagram_funnel_flow(ex, ey, s=dsc)
            elif dname == "leak_hole":
                polys = diagram_leak_hole(ex, ey, s=dsc)
            elif dname == "compare_bars":
                polys = diagram_compare_bars(ex, ey, s=dsc)
            elif dname == "timeline_steps":
                polys = diagram_timeline_steps(ex, ey, s=dsc)
            else:
                polys = diagram_network_web(ex, ey, s=dsc)
            add_poly_group(pen, f"diag_{idx}", polys, dur=0.95, color=col, width=3.5, wobble=0.45)
        elif etype == "speech":
            txt = str(el.get("text", "!")).strip()[:14]
            add_poly_group(pen, f"sp_{idx}", [element_speech(ex, ey, txt, s=sc)], dur=0.40, color=col, width=3.2)
            if txt:
                pen.add_label(f"spt_{idx}", txt, ex - len(txt) * 11, ey - 11, cap_h=22, dur=0.30, color=col, width=2.6)
        elif etype == "badge":
            txt = str(el.get("text", "4x")).strip()[:8]
            add_poly_group(pen, f"bdg_{idx}", [b9.make_circle(ex, ey, 44 * sc, 44 * sc, steps=24, seed=idx + 5)], dur=0.35, color=col, width=3.8)
            pen.add_label(f"bdgt_{idx}", txt, ex - len(txt) * 14, ey - 14, cap_h=28, dur=0.25, color=col, width=3.2)
        elif etype == "checklist":
            items = el.get("items") or ["Step 1", "Step 2", "Step 3"]
            add_poly_group(pen, f"chk_{idx}", element_checklist(ex, ey, items, s=sc), dur=0.55, color=b9.RED, width=3.2)
            n = min(3, len(items))
            start_y = ey - (n - 1) * 34 * sc
            for j, it in enumerate(items[:3]):
                lbl = str(it).strip()[:14]
                pen.add_label(f"chkl_{idx}_{j}", lbl, ex - 52 * sc, start_y + j * 62 * sc - 12, cap_h=24, dur=0.30, color=b9.INK, width=2.8)
        elif etype == "person_group":
            cnt = int(el.get("count", 3))
            add_poly_group(pen, f"grp_{idx}", element_person_group(ex, ey, count=cnt, s=sc), dur=0.95, color=col, width=3.2)
        elif etype == "desk_scene":
            add_poly_group(pen, f"dsk_{idx}", element_desk_scene(ex, ey, s=sc), dur=0.60, color=col, width=3.4)


def template_to_elements(template):
    """Map legacy template names to rich Lucide-powered element compositions."""
    mapping = {
        "hook_manual": [
            {"type": "stickman", "mood": "stressed", "x": 0.30, "y": 0.60, "scale": 1.25},
            {"type": "icon", "name": "message-circle-warning", "x": 0.56, "y": 0.45, "scale": 4.8, "color": "red"},
            {"type": "icon", "name": "smartphone", "x": 0.74, "y": 0.58, "scale": 4.5, "color": "ink"},
        ],
        "leak_money": [
            {"type": "icon", "name": "clock-alert", "x": 0.24, "y": 0.50, "scale": 4.8, "color": "ink"},
            {"type": "stickman", "mood": "scratch", "x": 0.50, "y": 0.62, "scale": 1.25},
            {"type": "icon", "name": "trending-down", "x": 0.78, "y": 0.50, "scale": 5.2, "color": "red"},
        ],
        "tangled_data": [
            {"type": "icon", "name": "file-spreadsheet", "x": 0.24, "y": 0.46, "scale": 4.5, "color": "ink"},
            {"type": "arrow", "from": [0.34, 0.48], "to": [0.46, 0.58], "color": "red"},
            {"type": "stickman", "mood": "think", "x": 0.54, "y": 0.62, "scale": 1.2},
            {"type": "icon", "name": "folder-x", "x": 0.80, "y": 0.48, "scale": 4.8, "color": "red"},
        ],
        "marketing_funnel": [
            {"type": "stickman", "mood": "point_right", "x": 0.24, "y": 0.60, "scale": 1.25},
            {"type": "icon", "name": "megaphone", "x": 0.48, "y": 0.48, "scale": 4.5, "color": "ink"},
            {"type": "arrow", "from": [0.57, 0.50], "to": [0.68, 0.50], "color": "red"},
            {"type": "icon", "name": "filter", "x": 0.78, "y": 0.52, "scale": 5.0, "color": "red"},
        ],
        "three_pillars": [
            {"type": "box", "x": 0.50, "y": 0.34, "w": 0.22, "h": 0.12, "label": "System", "color": "red"},
            {"type": "icon", "name": "calendar-check", "x": 0.25, "y": 0.64, "scale": 4.6, "color": "ink"},
            {"type": "icon", "name": "workflow", "x": 0.50, "y": 0.64, "scale": 4.6, "color": "red"},
            {"type": "icon", "name": "layout-dashboard", "x": 0.75, "y": 0.64, "scale": 4.6, "color": "ink"},
        ],
        "growth_chart": [
            {"type": "stickman", "mood": "cheer", "x": 0.26, "y": 0.62, "scale": 1.25},
            {"type": "chart_up", "x": 0.58, "y": 0.60, "scale": 1.0, "color": "red"},
            {"type": "icon", "name": "shield-check", "x": 0.84, "y": 0.54, "scale": 4.5, "color": "ink"},
        ],
        "cta_brand": [
            {"type": "stickman", "mood": "wave", "x": 0.30, "y": 0.60, "scale": 1.3},
            {"type": "icon", "name": "rocket", "x": 0.56, "y": 0.44, "scale": 4.8, "color": "red"},
            {"type": "box", "x": 0.64, "y": 0.66, "w": 0.32, "h": 0.14, "label": "mijdigital.my", "color": "ink"},
        ],
    }
    return mapping.get(template, mapping["growth_chart"])


def draw_stroke_progress(d, stroke, t, ss=2, offset_y=0.0):
    st, en = stroke["start"], stroke["end"]
    if t < st:
        return None
    pts = stroke["pts"]
    if len(pts) < 2:
        return None
    if t >= en:
        scaled = [(x * ss, (y + offset_y) * ss) for x, y in pts]
        d.line(scaled, fill=stroke["color"], width=max(2, int(round(stroke["width"] * ss))), joint="curve")
        return None

    u = b9.ease_pen((t - st) / max(1e-6, en - st))
    n_seg = len(pts) - 1
    exact = u * n_seg
    idx = min(n_seg - 1, int(exact))
    frac = exact - idx
    partial = list(pts[: idx + 1])
    x0, y0 = pts[idx]
    x1, y1 = pts[idx + 1]
    tip = (b9.lerp(x0, x1, frac), b9.lerp(y0, y1, frac))
    partial.append(tip)

    scaled = [(x * ss, (y + offset_y) * ss) for x, y in partial]
    d.line(scaled, fill=stroke["color"], width=max(2, int(round(stroke["width"] * ss))), joint="curve")
    return (tip[0], tip[1] + offset_y)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plan", required=True, help="JSON file with scenes")
    ap.add_argument("--audio", required=True, help="Input audio file (.mp3 or .wav)")
    ap.add_argument("--out", required=True, help="Output .mp4 path")
    ap.add_argument("--aspect", default="9:16", choices=["9:16", "16:9"])
    ap.add_argument("--fps", type=int, default=30)
    args = ap.parse_args()

    with open(args.plan, "r", encoding="utf-8") as f:
        plan = json.load(f)

    W, H = (720, 1280) if args.aspect == "9:16" else (1280, 720)
    SS = 2
    FPS = args.fps

    dur_out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", args.audio],
        text=True,
    ).strip()
    total_dur = max(4.0, float(dur_out))

    raw_scenes = plan.get("scenes") or [
        {"template": "hook_manual", "keyword": "Manual?", "weight": 1},
        {"template": "growth_chart", "keyword": "Otomatis", "weight": 1},
    ]

    total_w = sum(max(1.0, float(s.get("durationSec") or s.get("weight") or 1.0)) for s in raw_scenes)
    scenes = []
    cur_t = 0.0
    for idx, sc in enumerate(raw_scenes):
        w_val = max(1.0, float(sc.get("durationSec") or sc.get("weight") or 1.0))
        sdur = total_dur * (w_val / total_w)
        s_list = []
        t_start = cur_t + 0.06
        pen = b9.SerialPen(s_list, scene=idx + 1, t0=t_start)
        elements = sc.get("elements")
        if not isinstance(elements, list) or len(elements) == 0:
            elements = template_to_elements(sc.get("template", "growth_chart"))
        populate_custom_scene(pen, elements, sc.get("keyword", "Custom System"), W, H, sdur)

        # Guarantee all strokes finish within 65% of scene duration so nothing cuts off mid-draw
        if s_list:
            raw_end = max(st["end"] for st in s_list)
            raw_span = max(0.1, raw_end - t_start)
            max_span = max(0.4, sdur * 0.65)
            if raw_span > max_span:
                scale = max_span / raw_span
                for st in s_list:
                    st["start"] = t_start + (st["start"] - t_start) * scale
                    st["end"] = t_start + (st["end"] - t_start) * scale
        scenes.append((cur_t, cur_t + sdur, s_list))
        cur_t += sdur

    total_frames = int(math.ceil(total_dur * FPS))

    ff_cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-i", args.audio,
        "-c:v", "libx264", "-preset", "fast", "-crf", "22",
        "-maxrate", "1600k", "-bufsize", "3200k",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k",
        "-movflags", "+faststart",
        args.out,
    ]
    proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE)

    for fidx in range(total_frames):
        t = fidx / FPS
        img = Image.new("RGB", (W * SS, H * SS), b9.CANVAS_BG)
        d = ImageDraw.Draw(img)

        tip = None
        for s_start, s_end, strokes in scenes:
            if s_start <= t < s_end:
                for st in strokes:
                    off_y = 0.0
                    if t >= st["end"]:
                        if st["gid"].startswith("man"):
                            off_y = 4.0 * math.sin((t - st["end"]) * 4.5)
                        elif st["gid"].startswith(("icon_", "lap_", "box_", "diag_", "sp_", "bdg_", "dsk_", "grp_")):
                            off_y = 2.5 * math.sin((t - st["end"]) * 3.0)
                    res = draw_stroke_progress(d, st, t, ss=SS, offset_y=off_y)
                    if res is not None:
                        tip = res
                break

        if tip is not None:
            tx, ty = tip[0] * SS, tip[1] * SS
            r = 4.5 * SS
            d.ellipse([tx - r, ty - r, tx + r, ty + r], fill=b9.RED)

        out_img = img.resize((W, H), Image.Resampling.BILINEAR)
        try:
            proc.stdin.write(out_img.tobytes())
        except BrokenPipeError:
            break

    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"FFmpeg exited with code {ret}")
    print(json.dumps({"ok": True, "out": args.out, "durationSec": round(total_dur, 2), "aspect": args.aspect}))


if __name__ == "__main__":
    main()

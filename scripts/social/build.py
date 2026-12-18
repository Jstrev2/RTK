"""
Build the social queue in content/social/ from content/social/queue.json.

    python scripts/social/build.py            render every video and image, write the .md files
    python scripts/social/build.py tt03 x02   render only these posts (the .md files are always rewritten)
    python scripts/social/build.py --text     write the .md files only, no rendering

Renders:
  content/social/tiktok/<id>-<slug>.mp4   1080x1920 H.264, 30 fps, photo/text slideshow, silent
                                          AAC track (add a sound in TikTok's editor)
  content/social/x/<id>-<slug>.jpg        1600x900 image for X posts that have one
Writes:
  content/social/x/<id>-<slug>.md, content/social/tiktok/<id>-<slug>.md,
  content/social/schedule.md, content/social/credits.md

Needs Pillow, fontTools + brotli (to read the site's woff2 fonts) and an ffmpeg binary:
ffmpeg on PATH, or `pip install imageio-ffmpeg`. Photos come from public/photos with
their licenses in lib/photo-credits.json. Then run `node scripts/social/check-social.mjs`.
"""

import json
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SOCIAL = ROOT / "content" / "social"
QUEUE = json.loads((SOCIAL / "queue.json").read_text(encoding="utf-8"))
PHOTOS = ROOT / "public" / "photos"
CREDITS = {
    c["file"].split("/")[-1].removesuffix(".webp"): c
    for c in json.loads((ROOT / "lib" / "photo-credits.json").read_text(encoding="utf-8"))
}
CREDIT_NAMES = QUEUE.get("credit_names", {})

# Race Day tokens (DESIGN.md)
ASPHALT = (18, 18, 18)
ASPHALT_2 = (30, 30, 30)
CHALK = (247, 245, 240)
VOLT = (212, 255, 42)
FLARE = (255, 77, 26)
WHITE = (255, 255, 255)
MUTED = (150, 150, 150)

W, H, FPS = 1080, 1920, 30
XFADE = 0.4  # seconds two slides overlap
# TikTok draws its buttons down the right edge and the caption over the bottom
# ~470px, so text stays left of x=890 and above y=1380.
SAFE_L, SAFE_R, TEXT_BOTTOM, CREDIT_Y = 84, 890, 1330, 1392

# ---------- fonts ----------

FONT_CACHE = Path(tempfile.gettempdir()) / "rtk-social-fonts"


def ttf(name):
    """The site ships woff2; Pillow wants TTF, so convert once into a temp cache."""
    FONT_CACHE.mkdir(exist_ok=True)
    out = FONT_CACHE / f"{name}.ttf"
    if not out.exists():
        from fontTools.ttLib import TTFont

        font = TTFont(ROOT / "app" / "fonts" / f"{name}.woff2")
        font.flavor = None
        font.save(out)
    return str(out)


FONT_FILES = {"display": ttf("archivo-latin-wdth-normal"), "mono": ttf("jetbrains-mono-latin-wght-normal")}
_fonts = {}


def font(kind, size, weight, width=100):
    key = (kind, size, weight, width)
    if key not in _fonts:
        f = ImageFont.truetype(FONT_FILES[kind], size)
        f.set_variation_by_axes([weight, width] if kind == "display" else [weight])
        _fonts[key] = f
    return _fonts[key]


# ---------- text ----------


def tokens(text):
    """'Which shoe would you *buy again*?' -> [(word, highlighted)]"""
    out, hi = [], False
    for part in re.split(r"(\*)", text):
        if part == "*":
            hi = not hi
            continue
        out += [(w, hi) for w in part.split()]
    return out


def plain(text):
    return text.replace("*", "")


def wrap(toks, f, max_w):
    space = f.getlength(" ")
    lines, width = [[]], 0
    for word, hi in toks:
        wl = f.getlength(word)
        if wl > max_w:
            return None
        nxt = wl if not lines[-1] else width + space + wl
        if nxt > max_w and lines[-1]:
            lines.append([(word, hi, wl)])
            width = wl
        else:
            lines[-1].append((word, hi, wl))
            width = nxt
    return lines


def fit(text, max_w, sizes, max_lines, weight=850, width=118, kind="display"):
    """Largest size that fits, then the narrowest measure with the same line count (even rag)."""
    toks = tokens(text)
    for size in sizes:
        f = font(kind, size, weight, width)
        lines = wrap(toks, f, max_w)
        if lines and len(lines) <= max_lines:
            lo, hi = max_w * 0.55, max_w
            for _ in range(14):
                mid = (lo + hi) / 2
                trial = wrap(toks, f, mid)
                if trial and len(trial) == len(lines):
                    hi = mid
                else:
                    lo = mid
            return f, size, wrap(toks, f, hi)
    raise SystemExit(f'"{plain(text)}" does not fit in {max_lines} lines at {sizes[-1]}px')


def draw_lines(draw, f, size, lines, x, y, color, hi_color, leading=1.04, align_w=None):
    """Draw from the top-left; returns the block height."""
    space = f.getlength(" ")
    lh = round(size * leading)
    for i, line in enumerate(lines):
        lw = sum(w for _, _, w in line) + space * (len(line) - 1)
        cx = x if align_w is None else x + (align_w - lw) / 2
        for word, hi, wl in line:
            draw.text((cx, y + i * lh), word, font=f, fill=hi_color if hi else color, anchor="la")
            cx += wl + space
    return lh * len(lines)


def tracked(draw, xy, text, f, fill, tracking=0.0, anchor="la"):
    """Mono labels with letter spacing; returns the drawn width."""
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill, anchor=anchor)
        x += f.getlength(ch) + tracking
    return x - xy[0] - tracking


def label_width(text, f, tracking):
    return sum(f.getlength(ch) for ch in text) + tracking * (len(text) - 1)


def chip(draw, x, y, text, size=34, bg=VOLT, fg=ASPHALT):
    """Volt label chip, like the site's badges. Returns its height."""
    f = font("mono", size, 700)
    text = text.upper()
    tw = label_width(text, f, 3)
    pad_x, pad_y = 20, 12
    asc, desc = f.getmetrics()
    h = asc + desc + pad_y * 2 - 8
    draw.rounded_rectangle([x, y, x + tw + pad_x * 2, y + h], radius=10, fill=bg)
    tracked(draw, (x + pad_x, y + h / 2), text, f, fg, 3, anchor="lm")
    return h


def with_shadow(layer, radius=16, strength=0.7):
    """A soft dark halo under text so it reads on busy photos."""
    a = layer.getchannel("A").filter(ImageFilter.GaussianBlur(radius)).point(lambda v: min(255, round(v * 2 * strength)))
    out = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    out.putalpha(a)
    out.alpha_composite(layer)
    return out


def credit_lines(draw, text, x, y, max_w, size):
    """Photo credit in small mono; breaks at ' / ' when it would run past max_w."""
    f = font("mono", size, 500)
    parts, lines = text.split(" / "), []
    for part in parts:
        if lines and f.getlength(lines[-1] + " / " + part) <= max_w:
            lines[-1] += " / " + part
        else:
            lines.append(part)
    for i, line in enumerate(lines):
        draw.text((x + 1, y + i * round(size * 1.35) + 1), line, font=f, fill=(0, 0, 0, 160), anchor="la")
        draw.text((x, y + i * round(size * 1.35)), line, font=f, fill=(255, 255, 255, 215), anchor="la")


# ---------- photos ----------


def photo_credit(key):
    c = CREDITS[key]
    name = CREDIT_NAMES.get(key, c["author"])
    lic = c["license"]
    if lic.lower() in ("public domain", "cc0"):
        return f"Photo: {name} / {lic.lower() if lic != 'CC0' else 'CC0'}"
    return f"Photo: {name} / {lic} / cropped, text added"


def cover(img, w, h, fx=0.5, fy=0.5):
    """Crop img to w:h around the focus point (fractions of width and height)."""
    sw, sh = img.size
    if sw / sh > w / h:
        cw, ch = round(sh * w / h), sh
    else:
        cw, ch = sw, round(sw * h / w)
    x0 = min(max(round(fx * sw - cw / 2), 0), sw - cw)
    y0 = min(max(round(fy * sh - ch / 2), 0), sh - ch)
    return img.crop((x0, y0, x0 + cw, y0 + ch))


def vgradient(w, h, stops):
    """stops: [(y_fraction, alpha 0-255)] for an asphalt overlay, linear between stops."""
    col = Image.new("L", (1, h))
    px = col.load()
    for y in range(h):
        t = y / (h - 1)
        for (t0, a0), (t1, a1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                px[0, y] = round(a0 + (a1 - a0) * ((t - t0) / (t1 - t0) if t1 > t0 else 0))
                break
    layer = Image.new("RGBA", (w, h), ASPHALT + (0,))
    layer.putalpha(col.resize((w, h)))
    return layer


# ---------- slides ----------
# Each slide is (background(t) -> RGB image, overlay RGBA, moves). Text sits on the overlay so it
# can fade in over a moving photo.

ZOOM = 0.07  # Ken Burns push-in over a slide


class PhotoSlide:
    def __init__(self, s):
        key = s["photo"]
        src = Image.open(PHOTOS / f"{key}.webp").convert("RGB")
        crop = cover(src, W, H, s.get("fx", 0.5), s.get("fy", 0.5))
        self.base = crop.resize((round(W * (1 + ZOOM)), round(H * (1 + ZOOM))), Image.LANCZOS)
        self.shade = vgradient(W, H, [(0, 120), (0.14, 30), (0.34, 30), (0.5, 150), (0.68, 215), (1, 235)])
        self.overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(self.overlay)
        f, size, lines = fit(s["text"], SAFE_R - SAFE_L, list(range(112, 63, -4)), 5)
        block = round(size * 1.04) * len(lines)
        top = TEXT_BOTTOM - block
        if s.get("kicker"):
            kf = font("mono", 34, 700)
            kh = kf.getmetrics()[0] + kf.getmetrics()[1] + 16
            chip(d, SAFE_L, top - kh - 30, s["kicker"])
        draw_lines(d, f, size, lines, SAFE_L, top, WHITE, VOLT)
        self.overlay = with_shadow(self.overlay)
        credit_lines(ImageDraw.Draw(self.overlay), photo_credit(key), SAFE_L, CREDIT_Y, SAFE_R - SAFE_L, 24)
        self.credit = photo_credit(key)

    def background(self, p):
        s = 1 + ZOOM * p
        bw, bh = self.base.width / s, self.base.height / s
        cx, cy = self.base.width / 2, self.base.height / 2
        frame = self.base.resize((W, H), Image.BILINEAR, box=(cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2))
        frame = frame.convert("RGBA")
        frame.alpha_composite(self.shade)
        return frame


class NumberSlide:
    """Asphalt card with a giant volt numeral, like a race clock."""

    def __init__(self, s):
        self.bg = Image.new("RGBA", (W, H), ASPHALT + (255,))
        lanes = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(lanes)
        for x in range(-600, W + 200, 270):
            d.line([(x, H), (x + 620, 0)], fill=(255, 255, 255, 255), width=4)
        lanes.putalpha(lanes.getchannel("A").point(lambda v: v * 9 // 255))
        self.bg.alpha_composite(lanes)
        self.overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        o = ImageDraw.Draw(self.overlay)
        nf = font("display", 560, 900, 125)
        while nf.getlength(s["num"]) > SAFE_R - SAFE_L and nf.size > 200:
            nf = font("display", nf.size - 20, 900, 125)
        bbox = o.textbbox((0, 0), s["num"], font=nf, anchor="la")
        f, size, lines = fit(s["text"], SAFE_R - SAFE_L, list(range(100, 59, -4)), 4, weight=800, width=112)
        block = round(size * 1.04) * len(lines)
        kick = 80 if s.get("kicker") else 0
        total = kick + (bbox[3] - bbox[1]) + 70 + 10 + 60 + block
        y = max(300, round(300 + (TEXT_BOTTOM + 40 - 300 - total) / 2))
        if s.get("kicker"):
            tracked(o, (SAFE_L + 8, y), s["kicker"].upper(), font("mono", 38, 700), MUTED, 6)
            y += kick
        o.text((SAFE_L - bbox[0], y - bbox[1]), s["num"], font=nf, fill=VOLT, anchor="la")
        y += bbox[3] - bbox[1] + 70
        o.rectangle([SAFE_L + 6, y, SAFE_L + 126, y + 10], fill=FLARE)
        y += 70
        if y + block > TEXT_BOTTOM + 40:
            raise SystemExit(f'number slide text too tall: "{s["text"]}"')
        draw_lines(o, f, size, lines, SAFE_L, y, WHITE, VOLT)
        self.credit = None

    def background(self, p):
        return self.bg.copy()


class BibSlide:
    """A white race bib on flare: pin holes, a big line, a dashed tear strip."""

    def __init__(self, s):
        self.bg = Image.new("RGBA", (W, H), FLARE + (255,))
        self.overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        o = ImageDraw.Draw(self.overlay)
        x0, x1 = 90, 990
        pad = 84
        inner = x1 - x0 - pad * 2
        f, size, lines = fit(s["text"], inner, list(range(108, 59, -4)), 5, weight=900, width=112)
        kf = font("mono", 34, 700)
        tf = font("mono", 32, 600)
        kick_h = 60
        head_h = round(size * 1.04) * len(lines)
        tear_h = 150
        card_h = 110 + kick_h + 30 + head_h + 70 + tear_h
        y0 = round(850 - card_h / 2)
        y1 = y0 + card_h
        # card + shadow
        o.rounded_rectangle([x0 + 10, y0 + 16, x1 + 10, y1 + 16], radius=36, fill=(120, 30, 0, 90))
        o.rounded_rectangle([x0, y0, x1, y1], radius=36, fill=WHITE + (255,))
        for px, py in [(x0 + 54, y0 + 54), (x1 - 54, y0 + 54), (x0 + 54, y1 - 54), (x1 - 54, y1 - 54)]:
            o.ellipse([px - 17, py - 17, px + 17, py + 17], fill=(225, 225, 225, 255))
            o.ellipse([px - 11, py - 11, px + 11, py + 11], fill=FLARE + (255,))
        y = y0 + 110
        tracked(o, (x0 + pad, y), s["kicker"].upper(), kf, FLARE, 4)
        y += kick_h + 30
        draw_lines(o, f, size, lines, x0 + pad, y, ASPHALT, FLARE, leading=1.04)
        # tear strip: dashes with notches at both edges
        ty = y1 - tear_h
        for dx in range(x0 + 40, x1 - 40, 30):
            o.rectangle([dx, ty - 2, dx + 16, ty + 2], fill=(190, 190, 190, 255))
        for nx in (x0, x1):
            o.ellipse([nx - 22, ty - 22, nx + 22, ty + 22], fill=FLARE + (255,))
        tear = s["tear"] if s["tear"].islower() and "." in s["tear"] else s["tear"].upper()
        tw = label_width(tear, tf, 3)
        tracked(o, ((x0 + x1) / 2 - tw / 2, ty + tear_h / 2), tear, tf, ASPHALT, 3, anchor="lm")
        self.credit = None

    def background(self, p):
        return self.bg.copy()


SLIDES = {"photo": PhotoSlide, "number": NumberSlide, "bib": BibSlide}


def seconds_for(s, last):
    words = len(plain(s["text"]).split())
    d = min(max(1.5 + 0.3 * words, 2.6), 4.6)
    return round(d + (0.9 if last else 0) + XFADE, 2)


def ease(t):
    return 1 - (1 - t) ** 3


def frame_at(slide, t, dur, first):
    """One frame of a slide, t seconds into it."""
    bg = slide.background(min(t / dur, 1))
    if first:
        a, dy = 1.0, 0
    else:
        k = min(max((t - 0.12) / 0.45, 0), 1)
        a, dy = ease(k), round(26 * (1 - ease(k)))
    if a <= 0:
        return bg.convert("RGB")
    over = slide.overlay
    if a < 1:
        over = over.copy()
        over.putalpha(over.getchannel("A").point(lambda v: round(v * a)))
    bg.alpha_composite(over, dest=(0, dy))
    return bg.convert("RGB")


def ffmpeg_exe():
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        raise SystemExit("No ffmpeg: put it on PATH or `pip install imageio-ffmpeg`.")


def render_video(post, out):
    slides = [SLIDES[s["type"]](s) for s in post["slides"]]
    durs = [seconds_for(s, i == len(slides) - 1) for i, s in enumerate(post["slides"])]
    starts, t = [], 0.0
    for d in durs:
        starts.append(t)
        t += d - XFADE
    total = t + XFADE
    if total >= 30:
        raise SystemExit(f"{post['id']} runs {total:.1f}s; TikTok cut is under 30s")
    cmd = [
        ffmpeg_exe(), "-y", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-shortest", "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-pix_fmt", "yuv420p",
        "-profile:v", "high", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(out),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    n = round(total * FPS)
    for i in range(n):
        t = i / FPS
        # the latest slide that has started; blend with the one before during the crossfade
        k = max(j for j, s in enumerate(starts) if s <= t + 1e-9)
        img = frame_at(slides[k], t - starts[k], durs[k], k == 0)
        if k > 0 and t - starts[k] < XFADE:
            prev = frame_at(slides[k - 1], t - starts[k - 1], durs[k - 1], k - 1 == 0)
            img = Image.blend(prev, img, ease((t - starts[k]) / XFADE))
        proc.stdin.write(img.tobytes())
        if i == 0:
            img.save(out.with_suffix(".cover.jpg"), quality=88)
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit(f"ffmpeg failed on {out.name}")
    return total, durs, [sl.credit for sl in slides]


def render_x_image(post, out):
    img = post["image"]
    w, h = 1600, 900
    src = Image.open(PHOTOS / f"{img['photo']}.webp").convert("RGB")
    frame = cover(src, w, h, img.get("fx", 0.5), img.get("fy", 0.5)).resize((w, h), Image.LANCZOS).convert("RGBA")
    # left-to-right shade for the headline
    col = Image.new("L", (w, 1))
    for x in range(w):
        t = x / (w - 1)
        col.putpixel((x, 0), round(60 + 180 * max(0, 1 - t / 0.72) ** 0.85))
    shade = Image.new("RGBA", (w, h), ASPHALT + (0,))
    shade.putalpha(col.resize((w, h)))
    frame.alpha_composite(shade)
    frame.alpha_composite(vgradient(w, h, [(0, 0), (0.7, 0), (1, 150)]))
    f, size, lines = fit(img["headline"], 760, list(range(104, 59, -4)), 3, weight=900, width=118)
    block = round(size * 1.04) * len(lines)
    top = 720 - block
    text = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(text)
    chip(d, 80, top - 92, img["kicker"], size=30)
    draw_lines(d, f, size, lines, 80, top, WHITE, VOLT)
    frame.alpha_composite(with_shadow(text))
    credit_lines(ImageDraw.Draw(frame), photo_credit(img["photo"]), 80, 820, 1400, 22)
    frame.convert("RGB").save(out, quality=90)


# ---------- markdown ----------

WEEKDAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def when(post, short=False):
    d = date.fromisoformat(post["date"])
    hh, mm = map(int, post["time"].split(":"))
    clock = f"{(hh - 1) % 12 + 1}:{mm:02d} {'AM' if hh < 12 else 'PM'}"
    if short:
        return f"{WEEKDAY[d.weekday()][:3]} {MONTH[d.month - 1][:3]} {d.day}", f"{clock} CT"
    return f"{WEEKDAY[d.weekday()]}, {MONTH[d.month - 1]} {d.day}, {d.year}, {clock} CT"


def tiktok_caption(post):
    return post["caption"] + "\n\n" + " ".join(f"#{t}" for t in post["hashtags"])


def credit_block(key):
    c = CREDITS[key]
    lic = c["license"]
    lic_txt = f"[{lic}]({c['licenseUrl']})" if c.get("licenseUrl") else lic
    changes = "cropped, text added (no attribution required; credited anyway)" if lic.lower() in ("public domain", "cc0") else "cropped, text added"
    return (
        f"- `public/photos/{key}.webp`: \"{c['title']}\" by {c['author']}, {lic_txt}. "
        f"Source: {c['source']}. Changes: {changes}. On-image credit: \"{photo_credit(key)}\""
    )


def mentions(post):
    return "yes" if post.get("mentions_site") else "no"


def write_x_md(post, base):
    lines = [
        f"# {post['id'].upper()}: {post['title']}",
        "",
        f"- **Post on:** {when(post)}",
        f"- **Type:** {'poll, ' + post['poll']['length'] if post.get('poll') else ('text + image' if post.get('image') else 'text')}",
        f"- **Topic:** {post['topic']}",
        f"- **Mentions Runner Toolkit:** {mentions(post)}",
        "",
        "## Post text",
        "",
        "```text",
        post["text"],
        "```",
        "",
    ]
    if post.get("poll"):
        lines += ["## Poll options", ""] + [f"{i + 1}. {o}" for i, o in enumerate(post["poll"]["options"])]
        lines += ["", f"Poll length: {post['poll']['length']}. X polls can't carry an image.", ""]
    if post.get("image"):
        c = CREDITS[post["image"]["photo"]]
        lines += [
            "## Image",
            "",
            f"![{c['alt']}]({base}.jpg)",
            "",
            f"- File: `{base}.jpg` (1600x900)",
            f"- Alt text for X: {c['alt']}",
            "",
            "## Credit",
            "",
            credit_block(post["image"]["photo"]),
            "",
        ]
    if post.get("sources"):
        lines += ["## Where the facts come from", "", post["sources"], ""]
    (SOCIAL / "x" / f"{base}.md").write_text("\n".join(lines), encoding="utf-8", newline="\n")


def write_tiktok_md(post, base, info):
    total, durs, _ = info
    lines = [
        f"# {post['id'].upper()}: {post['title']}",
        "",
        f"- **Post on:** {when(post)}",
        f"- **Video:** `{base}.mp4`, 1080x1920 (9:16), {total:.1f} seconds, {len(post['slides'])} slides",
        f"- **Cover:** the first frame (`{base}.cover.jpg`)",
        f"- **Topic:** {post['topic']}",
        f"- **Mentions Runner Toolkit:** {mentions(post)}",
        "- **Sound:** the file is silent. Add a sound in TikTok's editor before posting.",
        "",
    ]
    if post.get("poll_sticker"):
        ps = post["poll_sticker"]
        lines += [
            f"- **Optional poll sticker** (add in TikTok's editor): \"{ps['question']}\" " + " / ".join(ps["options"]),
            "",
        ]
    lines += ["## Caption", "", "```text", tiktok_caption(post), "```", "", "## Slides", ""]
    lines += ["| # | Seconds | On screen | Image |", "|---|---|---|---|"]
    for i, (s, d) in enumerate(zip(post["slides"], durs)):
        shown = " ".join(x for x in [s.get("kicker", "").upper(), s.get("num", ""), plain(s["text"])] if x)
        if s["type"] == "bib":
            shown += f" ({s['tear']})"
        img = f"`{s['photo']}`" if s["type"] == "photo" else f"{s['type']} card (made for this video)"
        lines.append(f"| {i + 1} | {d - (XFADE if i < len(durs) - 1 else 0):.1f} | {shown} | {img} |")
    keys = [s["photo"] for s in post["slides"] if s["type"] == "photo"]
    lines += ["", "## Credits", "", "Each photo slide carries its credit line on screen. Text cards use no outside images.", ""]
    lines += [credit_block(k) for k in dict.fromkeys(keys)]
    if post.get("sources"):
        lines += ["", "## Where the facts come from", "", post["sources"]]
    lines.append("")
    (SOCIAL / "tiktok" / f"{base}.md").write_text("\n".join(lines), encoding="utf-8", newline="\n")


def write_schedule(durations):
    items = [("X", p) for p in QUEUE["x"]] + [("TikTok", p) for p in QUEUE["tiktok"]]
    items.sort(key=lambda it: (it[1]["date"], it[1]["time"], it[0]))
    win = QUEUE["window"]
    n_mention = sum(1 for _, p in items if p.get("mentions_site"))
    polls = sum(1 for p in QUEUE["x"] if p.get("poll"))
    out = [
        "# Social queue: December 21, 2026 to January 3, 2027",
        "",
        f"{len(QUEUE['x'])} X posts and {len(QUEUE['tiktok'])} TikTok videos over two weeks, "
        f"times in {win['timezone']}. {polls} of the X posts are polls. "
        f"{n_mention} of {len(items)} posts mention Runner Toolkit (the limit is 1 in 4).",
        "",
        "**Nothing here is posted or scheduled.** Approve the batch first; then schedule the X posts in X's "
        "composer and the videos in TikTok Studio. Edit copy in `queue.json` and rebuild, so these files stay in step.",
        "",
        "| Date | Time | Platform | Post | Kind | Mentions site |",
        "|---|---|---|---|---|---|",
    ]
    for plat, p in items:
        day, clock = when(p, short=True)
        folder = "x" if plat == "X" else "tiktok"
        base = f"{p['id']}-{p['slug']}"
        if plat == "X":
            kind = "poll" if p.get("poll") else ("text + image" if p.get("image") else "text")
        else:
            kind = f"video, {durations.get(p['id'], 0):.0f}s" if p["id"] in durations else "video"
        out.append(f"| {day} | {clock} | {plat} | [{p['id']}: {p['title']}]({folder}/{base}.md) | {kind} | {mentions(p)} |")
    out += ["", "## Captions, in posting order", ""]
    for plat, p in items:
        day, clock = when(p, short=True)
        out += [f"### {day}, {clock}: {plat} {p['id']}, {p['title']}", ""]
        if plat == "X":
            out += ["```text", p["text"], "```", ""]
            if p.get("poll"):
                out += ["Poll (" + p["poll"]["length"] + "): " + " / ".join(p["poll"]["options"]), ""]
            if p.get("image"):
                out += [f"Image: `x/{p['id']}-{p['slug']}.jpg`", ""]
        else:
            out += ["```text", tiktok_caption(p), "```", "", f"Video: `tiktok/{p['id']}-{p['slug']}.mp4`", ""]
    (SOCIAL / "schedule.md").write_text("\n".join(out), encoding="utf-8", newline="\n")


def write_credits():
    uses = {}
    for p in QUEUE["x"]:
        if p.get("image"):
            uses.setdefault(p["image"]["photo"], []).append(p["id"])
    for p in QUEUE["tiktok"]:
        for s in p["slides"]:
            if s["type"] == "photo":
                uses.setdefault(s["photo"], []).append(p["id"])
    out = [
        "# Image credits",
        "",
        "Every photo is from Wikimedia Commons under a license that allows commercial use, from the site's "
        "own photo set (`public/photos`, licenses in `lib/photo-credits.json`). The batch uses only public "
        "domain, CC0 and CC BY photos, so no share-alike terms carry over to the videos. Each photo slide and "
        "X image shows its credit line on screen. Number cards and bib cards are made for Runner Toolkit "
        "and use no outside images. Fonts: Archivo and JetBrains Mono (SIL Open Font License), from `app/fonts`.",
        "",
    ]
    for key, ids in sorted(uses.items()):
        out.append(credit_block(key) + f" Used in: {', '.join(dict.fromkeys(ids))}.")
    out.append("")
    (SOCIAL / "credits.md").write_text("\n".join(out), encoding="utf-8", newline="\n")


def probe_duration(path):
    err = subprocess.run([ffmpeg_exe(), "-i", str(path)], capture_output=True, text=True).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else 0.0


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    text_only = "--text" in sys.argv
    (SOCIAL / "x").mkdir(parents=True, exist_ok=True)
    (SOCIAL / "tiktok").mkdir(parents=True, exist_ok=True)
    durations = {}
    for post in QUEUE["tiktok"]:
        base = f"{post['id']}-{post['slug']}"
        out = SOCIAL / "tiktok" / f"{base}.mp4"
        if not text_only and (not args or post["id"] in args):
            print(f"rendering {out.name} ...", flush=True)
            info = render_video(post, out)
        else:
            durs = [seconds_for(s, i == len(post["slides"]) - 1) for i, s in enumerate(post["slides"])]
            info = (probe_duration(out) if out.exists() else sum(durs) - XFADE * (len(durs) - 1), durs, None)
        durations[post["id"]] = info[0]
        write_tiktok_md(post, base, info)
    for post in QUEUE["x"]:
        base = f"{post['id']}-{post['slug']}"
        if post.get("image") and not text_only and (not args or post["id"] in args):
            print(f"rendering {base}.jpg ...", flush=True)
            render_x_image(post, SOCIAL / "x" / f"{base}.jpg")
        write_x_md(post, base)
    write_schedule(durations)
    write_credits()
    print("done: content/social/")


if __name__ == "__main__":
    main()

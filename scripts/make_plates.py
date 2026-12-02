"""Analyze Spotify Wrapped 2026 cards, extract exact metrics/colours/cover, and build clean background plates."""
import json
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "source"
ASSETS = ROOT / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)


def sample_text_and_bg_colors(img_rgb: np.ndarray, y_start: int, y_end: int):
    """Find exact salmon text colour and dark background colour in the text region."""
    region = img_rgb[y_start:y_end, :, :]
    # Dark background pixels: low luminance
    lum = 0.299 * region[:, :, 0] + 0.587 * region[:, :, 1] + 0.114 * region[:, :, 2]
    bg_mask = lum < 45
    bg_median = np.median(region[bg_mask], axis=0)
    bg_std = np.std(region[bg_mask], axis=0)

    # Bright text core pixels: high red channel and high luminance
    text_mask = (region[:, :, 0] > 200) & (lum > 140)
    text_pixels = region[text_mask]
    # Use 85th percentile to avoid anti-aliased edge darkening
    text_color = np.percentile(text_pixels, 85, axis=0)

    return {
        "text_rgb": [int(round(c)) for c in text_color],
        "text_hex": "#{:02X}{:02X}{:02X}".format(*(int(round(c)) for c in text_color)),
        "bg_rgb": [int(round(c)) for c in bg_median],
        "bg_hex": "#{:02X}{:02X}{:02X}".format(*(int(round(c)) for c in bg_median)),
        "bg_noise_std": [round(float(s), 2) for s in bg_std],
    }


def detect_cover_box(img_rgb: np.ndarray, is_square: bool):
    """Detect the exact bounding box of the square cover art photo."""
    h, w, _ = img_rgb.shape
    gray = cv2.cvtColor(img_rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)

    # Find sharp horizontal & vertical edges in the upper portion
    if not is_square:
        # Story: expected roughly x in [120..960], y in [80..920]
        x_search = (int(w * 0.10), int(w * 0.90))
        y_search = (int(h * 0.03), int(h * 0.52))
    else:
        x_search = (int(w * 0.20), int(w * 0.80))
        y_search = (int(h * 0.02), int(h * 0.58))

    # Vertical gradient along middle band to find left/right edges
    gy = np.abs(np.diff(gray, axis=0))
    gx = np.abs(np.diff(gray, axis=1))

    mid_y0, mid_y1 = int((y_search[0] + y_search[1]) * 0.35), int((y_search[0] + y_search[1]) * 0.65)
    col_profile = gx[mid_y0:mid_y1, :].mean(axis=0)
    left_x = x_search[0] + int(np.argmax(col_profile[x_search[0]:w // 2])) + 1
    right_x = w // 2 + int(np.argmax(col_profile[w // 2:x_search[1]])) + 1

    mid_x0, mid_x1 = left_x + 40, right_x - 40
    row_profile = gy[:, mid_x0:mid_x1].mean(axis=1)
    top_y = y_search[0] + int(np.argmax(row_profile[y_search[0]:(y_search[0] + y_search[1]) // 2])) + 1
    bot_y = (y_search[0] + y_search[1]) // 2 + int(np.argmax(row_profile[(y_search[0] + y_search[1]) // 2:y_search[1]])) + 1

    return {"x": left_x, "y": top_y, "w": right_x - left_x, "h": bot_y - top_y}


def detect_text_lines(img_rgb: np.ndarray, y_start: int, y_end: int, x_start: int, x_end: int):
    """Detect horizontal text line bounding boxes inside a column."""
    sub = img_rgb[y_start:y_end, x_start:x_end, :]
    lum = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]
    mask = (lum > 75).astype(np.uint8)
    row_counts = mask.sum(axis=1)
    lines = []
    in_line = False
    r0 = 0
    for r, c in enumerate(row_counts):
        if c >= 4 and not in_line:
            in_line = True
            r0 = r
        elif c < 4 and in_line:
            in_line = False
            if r - r0 >= 10:
                cols = np.where(mask[r0:r, :].sum(axis=0) > 0)[0]
                lines.append({
                    "x": int(x_start + cols[0]),
                    "y": int(y_start + r0),
                    "w": int(cols[-1] - cols[0] + 1),
                    "h": int(r - r0),
                })
    if in_line and (len(row_counts) - r0) >= 10:
        cols = np.where(mask[r0:, :].sum(axis=0) > 0)[0]
        lines.append({
            "x": int(x_start + cols[0]),
            "y": int(y_start + r0),
            "w": int(cols[-1] - cols[0] + 1),
            "h": int(len(row_counts) - r0),
        })
    return lines


def clean_plate(img_rgb: np.ndarray, y_text_start: int, text_boxes=None, extra_masks=None, seed: int = 42):
    """Erase all foreground cleanly: uniform dark fill + natural grain for text blocks, Telea inpaint for swirl logo."""
    h, w, _ = img_rgb.shape
    out = img_rgb.copy().astype(np.float32)

    lum = 0.299 * img_rgb[:, :, 0] + 0.587 * img_rgb[:, :, 1] + 0.114 * img_rgb[:, :, 2]
    mask = np.zeros((h, w), dtype=np.uint8)
    for (x0, y0, x1, y1) in (text_boxes or []):
        mask[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = 255

    # Measure clean dark background colour and natural film grain from untouched dark pixels
    clean_dark = (mask == 0) & (np.arange(h)[:, None] >= y_text_start) & (lum < 45)
    bg_color = np.median(img_rgb[clean_dark], axis=0).astype(np.float32)
    blur = cv2.GaussianBlur(img_rgb.astype(np.float32), (9, 9), 0)
    hf = img_rgb.astype(np.float32) - blur
    noise_std = np.std(hf[clean_dark], axis=0)

    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, noise_std, size=(h, w, 3))

    # Fill text boxes smoothly with exact dark background + matched grain
    feather = cv2.GaussianBlur(mask.astype(np.float32) / 255.0, (21, 21), 0)[:, :, None]
    fill = np.broadcast_to(bg_color, (h, w, 3)) + grain
    out = out * (1.0 - feather) + fill * feather
    res = np.clip(out, 0, 255).astype(np.uint8)

    # For extra_masks (e.g. square top-right logo sitting on the swirl), use Telea inpaint
    if extra_masks:
        emask = np.zeros((h, w), dtype=np.uint8)
        for (x0, y0, x1, y1) in extra_masks:
            emask[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = 255
        bgr = cv2.cvtColor(res, cv2.COLOR_RGB2BGR)
        inp = cv2.cvtColor(cv2.inpaint(bgr, emask, inpaintRadius=9, flags=cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB)
        ef = cv2.GaussianBlur(emask.astype(np.float32) / 255.0, (9, 9), 0)[:, :, None]
        res = np.clip(res.astype(np.float32) * (1.0 - ef) + (inp.astype(np.float32) + grain) * ef, 0, 255).astype(np.uint8)
        mask = np.maximum(mask, emask)

    return res, mask


def verify_plate(plate_rgb: np.ndarray, mask: np.ndarray, name: str):
    """Check that cleaned regions have no leftover high-contrast glyph edges."""
    gray = cv2.cvtColor(plate_rgb, cv2.COLOR_RGB2GRAY)
    edges = cv2.Canny(gray, 50, 120)
    masked_edges = edges[mask > 0]
    edge_ratio = float((masked_edges > 0).sum()) / max(1, int((mask > 0).sum()))
    print(f"[CHECK] {name}: leftover edge ratio in masked region = {edge_ratio:.6f}")
    assert edge_ratio < 0.01, f"Too many leftover edges in {name}: {edge_ratio}"


def main():
    check_only = "--check" in sys.argv
    story = np.array(Image.open(SRC / "card_story.jpg").convert("RGB"))
    square = np.array(Image.open(SRC / "card_square.jpg").convert("RGB"))

    sh, sw, _ = story.shape
    qh, qw, _ = square.shape
    print(f"Story size:  {sw}x{sh}")
    print(f"Square size: {qw}x{qh}")

    story_colors = sample_text_and_bg_colors(story, int(sh * 0.55), int(sh * 0.90))
    square_colors = sample_text_and_bg_colors(square, int(qh * 0.56), int(qh * 0.96))

    story_cover = detect_cover_box(story, is_square=False)
    square_cover = detect_cover_box(square, is_square=True)

    # Detect text lines in Story (left col, right col, footer)
    story_left = detect_text_lines(story, int(sh * 0.54), int(sh * 0.90), 0, sw // 2)
    story_right = detect_text_lines(story, int(sh * 0.54), int(sh * 0.90), sw // 2, sw)
    story_footer = detect_text_lines(story, int(sh * 0.90), sh, 0, sw)

    # Detect text lines in Square (left col, right col, top-right logo)
    square_left = detect_text_lines(square, int(qh * 0.55), qh, 0, qw // 2)
    square_right = detect_text_lines(square, int(qh * 0.55), qh, qw // 2, qw)

    metrics = {
        "story": {
            "width": sw,
            "height": sh,
            "colors": story_colors,
            "cover": story_cover,
            "left_lines": story_left,
            "right_lines": story_right,
            "footer_lines": story_footer,
        },
        "square": {
            "width": qw,
            "height": qh,
            "colors": square_colors,
            "cover": square_cover,
            "left_lines": square_left,
            "right_lines": square_right,
        },
    }

    (ROOT / "source" / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))

    # Extract default cover image from story card (higher-res crop)
    c = story_cover
    cover_crop = story[c["y"]:c["y"] + c["h"], c["x"]:c["x"] + c["w"]]
    if not check_only:
        Image.fromarray(cover_crop).save(ASSETS / "default_cover.jpg", quality=95)

    # Build clean background plates using solid rectangular block masks (zero letter ghosting)
    story_plate, story_mask = clean_plate(
        story,
        y_text_start=int(sh * 0.54),
        text_boxes=[
            (55, 1065, 1025, 1665),   # Both columns + Minutes + Genre
            (45, 1760, 1040, 1905),   # Footer logo + SPOTIFY.COM/WRAPPED
        ],
    )
    square_plate, square_mask = clean_plate(
        square,
        y_text_start=int(qh * 0.56),
        text_boxes=[
            (85, 610, 995, 1040),     # Top Artists & Top Songs
        ],
        extra_masks=[(985, 18, 1065, 96)],  # Top-right Spotify icon
    )

    verify_plate(story_plate, story_mask, "plate_story")
    verify_plate(square_plate, square_mask, "plate_square")

    if not check_only:
        Image.fromarray(story_plate).save(ASSETS / "plate_story.png", optimize=True)
        Image.fromarray(square_plate).save(ASSETS / "plate_square.png", optimize=True)
        print("Saved plates and default_cover.jpg to assets/")


if __name__ == "__main__":
    main()

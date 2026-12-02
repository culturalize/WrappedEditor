"""Convert official Spotify 2026 Wrapped Media Kit swirl visuals into clean Story & Square plates."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIAKIT = Path(r"C:\Users\ang12\.gemini\antigravity\brain\c80b16b1-6fa4-46d4-8f6b-968ea20ad84b\scratch\mediakit")
OUT = ROOT / "assets" / "backgrounds"
OUT.mkdir(parents=True, exist_ok=True)

SOURCES = {
    "reverb": MEDIAKIT / "1.Reverb-G.jpg",
    "beat": MEDIAKIT / "2.Beat-G.jpg",
    "bass": MEDIAKIT / "3.Bass-P.jpg",
    "echo": MEDIAKIT / "4.Echo-R.jpg",
}


def extract_clean_swirl(img_rgb: np.ndarray) -> np.ndarray:
    """Extract a 100% logo-free swirl by taking the untouched top (0..34%) and bottom (64..100%) bands
    and smoothly cross-blending them into a seamless high-res holographic canvas with zero text artifacts."""
    h, w, _ = img_rgb.shape
    top = img_rgb[:int(h * 0.34), :, :].astype(np.float32)       # ~367px tall, 100% clean
    bot = img_rgb[int(h * 0.65):, :, :].astype(np.float32)       # ~378px tall, 100% clean

    # Cross-fade overlap of 140px between top and bottom clean bands
    ov = 140
    out_h = top.shape[0] + bot.shape[0] - ov
    merged = np.zeros((out_h, w, 3), dtype=np.float32)
    merged[:top.shape[0] - ov] = top[:-ov]
    ramp = np.linspace(0.0, 1.0, ov, dtype=np.float32)[:, None, None]
    ramp = ramp * ramp * (3.0 - 2.0 * ramp)
    merged[top.shape[0] - ov:top.shape[0]] = top[-ov:] * (1.0 - ramp) + bot[:ov] * ramp
    merged[top.shape[0]:] = bot[ov:]
    return np.clip(merged, 0, 255).astype(np.uint8)


def compose_plate(swirl_rgb: np.ndarray, out_w: int, out_h: int, swirl_end_y: int, fade_h: int, seed: int) -> np.ndarray:
    """Compose a 1080x1920 or 1080x1080 plate: official swirl top fading smoothly into #1F1F1F + film grain."""
    sh, sw, _ = swirl_rgb.shape
    # Resize swirl to cover width=out_w and height=swirl_end_y + fade_h
    target_h = swirl_end_y + fade_h
    scale = max(out_w / sw, target_h / sh)
    nw, nh = int(round(sw * scale)), int(round(sh * scale))
    resized = cv2.resize(swirl_rgb, (nw, nh), interpolation=cv2.INTER_AREA)
    cx = (nw - out_w) // 2
    cy = (nh - target_h) // 2
    top_crop = resized[cy:cy + target_h, cx:cx + out_w].astype(np.float32)

    # Dark charcoal base matching Spotify Wrapped (#1F1F1F)
    bg_color = np.array([31.0, 31.0, 31.0], dtype=np.float32)
    canvas = np.broadcast_to(bg_color, (out_h, out_w, 3)).copy()

    # Smooth vertical fade mask from swirl into charcoal
    alpha = np.ones((target_h, 1, 1), dtype=np.float32)
    ramp = np.linspace(1.0, 0.0, fade_h, dtype=np.float32)
    # Smoothstep curve for organic falloff
    ramp = ramp * ramp * (3.0 - 2.0 * ramp)
    alpha[swirl_end_y:, 0, 0] = ramp

    canvas[:target_h] = top_crop * alpha + bg_color * (1.0 - alpha)

    # Subtle authentic film grain across the lower charcoal & transition
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, [4.2, 2.8, 3.4], size=(out_h, out_w, 3)).astype(np.float32)
    grain_mask = np.ones((out_h, 1, 1), dtype=np.float32)
    grain_mask[:swirl_end_y] = 0.25
    canvas = np.clip(canvas + grain * grain_mask, 0, 255).astype(np.uint8)
    return canvas


def main():
    for idx, (name, path) in enumerate(SOURCES.items(), start=1):
        img = np.array(Image.open(path).convert("RGB"))
        clean = extract_clean_swirl(img)

        story = compose_plate(clean, 1080, 1920, swirl_end_y=760, fade_h=280, seed=100 + idx)
        square = compose_plate(clean, 1080, 1080, swirl_end_y=450, fade_h=170, seed=200 + idx)

        Image.fromarray(story).save(OUT / f"{name}_story.jpg", quality=92, optimize=True)
        Image.fromarray(square).save(OUT / f"{name}_square.jpg", quality=92, optimize=True)

        # Also save a tiny 160x160 thumbnail for the sidebar background picker
        thumb = cv2.resize(story[:1080, :1080], (160, 160), interpolation=cv2.INTER_AREA)
        Image.fromarray(thumb).save(OUT / f"{name}_thumb.jpg", quality=85, optimize=True)
        print(f"Built {name} story, square & thumb")

    # Build classic thumb too
    classic = np.array(Image.open(ROOT / "assets" / "plate_story.png").convert("RGB"))
    cthumb = cv2.resize(classic[:1080, :1080], (160, 160), interpolation=cv2.INTER_AREA)
    Image.fromarray(cthumb).save(OUT / "classic_thumb.jpg", quality=85, optimize=True)
    print("Built classic_thumb.jpg")


if __name__ == "__main__":
    main()

from pathlib import Path
from collections import deque
from PIL import Image
from playwright.sync_api import sync_playwright

BASE = Path(r"a:\Cour\fl\editor\xhs_assets")

def make_transparent_sprite(src: Path, dst: Path, threshold: int = 242):
    """Flood-fill remove exterior pure-white background while keeping pale skin inside black outlines."""
    img = Image.open(src).convert("RGBA")
    w, h = img.size
    px = img.load()
    visited = [[False] * w for _ in range(h)]
    q = deque()

    def is_bg(r, g, b):
        return r >= threshold and g >= threshold and b >= threshold

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, a = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Soften 1px white halo adjacent to transparent pixels
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r > 220 and g > 220 and b > 220:
                if any(px[nx, ny][3] == 0 for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1))):
                    px[x, y] = (r, g, b, 0)

    img.save(dst, "PNG")
    print("Saved transparent sprite:", dst)

def render_cards():
    html_url = (BASE / "chenyu_detail_cards.html").as_uri()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1400, "height": 1800}, device_scale_factor=1)
        page.goto(html_url, wait_until="networkidle")
        page.wait_for_timeout(500)
        outputs = [
            ("#card-1", BASE / "xhs_p1_detail_breakdown.png"),
            ("#card-2", BASE / "xhs_p2_outfit_contrast.png"),
            ("#card-3", BASE / "xhs_p3_expression_update.png"),
        ]
        for selector, out_path in outputs:
            el = page.locator(selector)
            el.screenshot(path=str(out_path))
            print("Rendered:", out_path)
        browser.close()

if __name__ == "__main__":
    make_transparent_sprite(
        BASE / "chenyu_earphone_glance.png",
        BASE / "chenyu_earphone_glance_transparent.png",
    )
    render_cards()

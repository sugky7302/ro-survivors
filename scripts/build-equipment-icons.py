"""從正式裝備目錄重建圖示。使用 Python 3.11 以上與具備 WebP 支援的 Pillow。"""

import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
NG = ROOT / "ro-survivors-ng"
ASSETS = ROOT / "ro-survivors-frontend-2026-12-02/assets"
OUTPUT = NG / "public/hd/items/v2"
INDEX = NG / "src/web/adapters/assets/hd-equipment.generated.ts"
SIZE = 192

# 這批裝備只保存交付用的 WebP，沒有可重建的原作插畫。
REDRAWN = {
    1118, 1152, 1158, 1166, 1209, 1213, 1218, 1221, 1277, 1309,
    1352, 1355, 1405, 1407, 1409, 1416, 1452, 1460, 1461, 1479,
    1506, 1508, 1518, 1612, 1663, 1707, 1708, 1710, 1724, 1734,
    1801, 1812, 1901, 1913, 1954, 1958, 1964, 2104, 2108, 2227,
    2244, 2245, 2253, 2263, 2265, 2275, 2276, 2291, 2322, 2323,
    2328, 2359, 2399, 2402, 2403, 2502, 2506, 2526, 2527, 2553,
    2604, 2609, 2623, 2625, 2626, 2666, 2700, 2708, 2715, 2986,
    5010, 5087, 5088, 5089, 5090, 5113, 5167, 13006, 13030, 13152,
    13420, 13435, 18677, 18713, 18725, 18753, 18893, 20813, 22847, 28560,
}

# 插畫與裝備外形不符，或縮到背包尺寸後會遺失主要特徵。
FALLBACK = {
    1801: "爪尖與投影重疊，縮小後出現多餘尖刺",
    1901: "琴身與弓下的投影重疊，縮小後輪廓混在一起",
    1913: "琴身與投影相連，縮小後輪廓混在一起",
    1708: "弓弦與投影相交，縮小後出現第二道弓臂",
    1734: "投影蓋住弓身，縮小後弓臂不完整",
    1812: "四爪與投影重疊，縮小後難辨爪尖",
    2291: "插畫只畫出單側，缺少蝴蝶假面的雙眼輪廓",
    2609: "插畫的寶石環缺少小圖的骷髏造型",
    22847: "插畫是徽章，與目錄的卷軸名稱不符",
    1954: "鞭身縮小後斷裂",
    1958: "鞭尾縮小後難辨",
    1964: "細鏈縮小後斷裂",
}

# 使用原插畫座標，沿本體與相連投影的分界線移除下方區域。
BASELINES = {
    1557: [(0, 69), (25, 98), (72, 67), (75, 53)],
    1413: [(0, 70), (60, 91), (75, 99)],
    1909: [(0, 69), (29, 79), (39, 73), (75, 70)],
    2333: [(0, 81), (32, 77), (38, 92), (49, 79), (75, 84)],
    2103: [(0, 82), (75, 78)],
    2257: [(0, 56), (75, 56)], 2619: [(0, 67), (30, 60), (48, 51), (75, 48)],
    5019: [(0, 38), (20, 56), (54, 64), (75, 59)],
    1809: [(0, 98), (29, 86), (39, 57), (75, 40)],
    1107: [(10, 99), (33, 71), (39, 65), (74, 5)],
    1110: [(18, 93), (35, 91), (32, 72), (75, 13)],
    1124: [(0, 79), (53, 64), (75, 68)],
    1131: [(0, 84), (21, 82), (75, 65)],
    1133: [(0, 98), (9, 94), (32, 60), (75, 6)],
    1135: [(0, 15), (48, 78), (54, 94), (69, 100)],
    1138: [(0, 5), (22, 44), (32, 54), (25, 54), (32, 62),
           (21, 74), (27, 78), (36, 72), (48, 83), (44, 70), (67, 93)],
    1189: [(0, 98), (18, 79), (75, 54)],
    1201: [(0, 90), (21, 85), (45, 58), (48, 76), (62, 89), (75, 85)],
    1207: [(0, 21), (28, 61), (24, 71), (35, 68), (63, 99)],
    1216: [(0, 0), (21, 49), (21, 72), (34, 67), (54, 99)],
    1219: [(0, 24), (32, 56), (30, 69), (41, 65), (75, 86)],
    1222: [(0, 99), (29, 60), (52, 65), (48, 55), (75, 17)],
    1228: [(0, 70), (35, 63), (75, 43)],
    1234: [(0, 99), (32, 70), (37, 53), (75, 4)],
    1250: [(0, 88), (38, 68), (46, 79), (75, 28)],
    1252: [(0, 29), (28, 51), (35, 58), (31, 67), (42, 99), (47, 96),
           (39, 70), (49, 64), (72, 92)],
    1254: [(0, 26), (28, 59), (55, 100)],
    1262: [(0, 99), (15, 81), (31, 79), (18, 98), (32, 92), (63, 33)],
    1265: [(0, 99), (16, 96), (48, 61), (75, 15)],
    1301: [(0, 100), (16, 99), (43, 51), (75, 57)],
    1304: [(0, 57), (29, 56), (43, 43), (70, 98)],
    1377: [(0, 98), (16, 97), (22, 81), (75, 76)],
    1402: [(0, 65), (43, 75), (72, 95)],
    1408: [(0, 70), (64, 91), (75, 99)],
    1477: [(0, 98), (13, 89), (75, 23)],
    1501: [(0, 80), (47, 61), (75, 36)],
    1504: [(0, 99), (34, 88), (75, 24)],
    1517: [(0, 99), (14, 89), (75, 45)],
    1524: [(0, 0), (21, 16), (28, 39), (57, 100)],
    1525: [(0, 15), (25, 38), (67, 100)],
    1528: [(0, 56), (19, 60), (33, 49), (64, 95)],
    1601: [(0, 25), (17, 41), (32, 47), (75, 99)],
    1604: [(0, 99), (20, 88), (75, 30)],
    1610: [(0, 76), (63, 94), (75, 100)],
    1648: [(0, 48), (59, 92), (75, 99)],
    1722: [(0, 66), (23, 50), (46, 60), (65, 91), (75, 93)],
    1803: [(0, 51), (38, 69), (56, 31), (75, 32)],
    1805: [(0, 41), (23, 39), (12, 52), (33, 53), (20, 65), (44, 61),
           (34, 80), (56, 73), (75, 77)],
    1813: [(0, 49), (20, 50), (9, 67), (32, 53), (40, 78), (50, 62), (75, 60)],
    1905: [(0, 12), (25, 55), (42, 80), (75, 85)],

    2101: [(0, 70), (17, 71), (46, 85), (65, 76), (75, 53)],
    2107: [(0, 94), (25, 91), (75, 62)],
    2110: [(0, 93), (36, 88), (75, 58)],
    2124: [(0, 95), (39, 91), (75, 75)],
    2201: [(0, 68), (30, 62), (75, 79)],
    2205: [(0, 95), (26, 79), (55, 94), (62, 40), (75, 40)],
    2207: [(0, 76), (24, 81), (21, 90), (37, 86), (75, 79)],
    2209: [(0, 56), (32, 73), (51, 83), (48, 68), (69, 85)],
    2211: [(0, 71), (39, 79), (63, 69), (64, 52), (75, 52)],
    2214: [(0, 82), (22, 80), (48, 75), (54, 88), (75, 84)],
    2246: [(0, 48), (18, 62), (40, 66), (54, 62), (75, 42)],
    2247: [(0, 51), (24, 62), (45, 67), (75, 60)],
    2248: [(0, 53), (26, 62), (48, 64), (75, 53)],
    2251: [(0, 41), (26, 51), (43, 54), (64, 51), (75, 43)],
    2252: [(0, 58), (29, 68), (51, 68), (75, 58)],
    2256: [(0, 54), (29, 46), (55, 65), (75, 59)],
    2264: [(0, 60), (35, 72), (56, 85), (75, 70)],
    2268: [(0, 23), (48, 85), (75, 89)],
    2274: [(0, 55), (75, 59)],
    2277: [(0, 58), (29, 72), (46, 73), (75, 61)],
    2282: [(0, 52), (75, 52)],
    2285: [(0, 64), (39, 70), (50, 73), (51, 68), (75, 85)],
    2286: [(0, 58), (31, 62), (75, 62)],
    2287: [(0, 66), (33, 70), (75, 52)],
    2289: [(0, 56), (32, 68), (47, 66), (54, 52), (53, 33), (75, 35)],
    2292: [(0, 51), (30, 64), (42, 64), (75, 32)],
    2296: [(0, 49), (20, 60), (31, 59), (47, 68), (50, 64), (51, 50), (75, 50)],
    2298: [(0, 58), (41, 52), (49, 64), (75, 65)],
    2299: [(0, 52), (20, 70), (35, 75), (56, 69), (75, 49)],
    2303: [(0, 88), (75, 93)],
    2307: [(0, 83), (21, 90), (31, 72), (37, 77), (36, 94), (75, 62)],
    2314: [(0, 86), (75, 86)], 2316: [(0, 78), (35, 83), (75, 78)],
    2320: [(0, 73), (31, 88), (46, 87), (75, 77)],
    2329: [(0, 93), (21, 92), (24, 62), (47, 64), (51, 94), (75, 90)],
    2337: [(0, 81), (32, 93), (75, 87)],
    2357: [(0, 92), (75, 92)], 2367: [(0, 87), (75, 87)],
    2405: [(0, 94), (21, 90), (75, 70)],
    2411: [(0, 87), (18, 83), (24, 97), (42, 95), (59, 79), (59, 46), (75, 46)],
    2418: [(0, 84), (45, 83), (75, 81)],
    2419: [(0, 91), (27, 92), (58, 69), (60, 49), (75, 49)],
    2424: [(0, 96), (35, 93), (43, 65), (75, 43)],
    2503: [(0, 77), (22, 77), (22, 71), (48, 71), (50, 76), (75, 68)],
    2505: [(0, 59), (31, 96), (31, 70), (41, 69), (43, 96), (75, 54)],
    2509: [(0, 57), (30, 95), (30, 67), (45, 68), (45, 95), (75, 56)],
    2511: [(0, 65), (35, 72), (42, 58), (62, 72), (58, 52), (75, 49)],
    2515: [(0, 84), (75, 85)],
    2603: [(0, 99), (38, 99), (30, 68), (75, 22)],
    2608: [(0, 99), (57, 91), (63, 70), (49, 51), (75, 23)],
    2620: [(0, 76), (35, 76), (59, 61), (69, 42), (75, 28)],
    2627: [(0, 59), (33, 62), (75, 59)],
    2678: [(0, 70), (75, 70)], 2679: [(0, 63), (75, 63)],
    5008: [(0, 47), (30, 54), (50, 53), (75, 46)],
    5012: [(0, 51), (34, 64), (41, 61), (42, 77), (59, 78), (75, 58)],
    13046: [(0, 55), (62, 86), (75, 97)],
    13160: [(0, 82), (34, 82), (30, 55), (50, 69), (75, 20)],
    13301: [(0, 73), (31, 79), (40, 66), (52, 76), (75, 53)],
}
for original, variant in ((1107, 1108), (1201, 1202), (1207, 1208), (1216, 1217),
                          (1219, 1220), (1252, 1253), (1301, 1302), (1501, 1502),
                          (1504, 1505), (1601, 1602), (1610, 1613), (1805, 1806),
                          (2101, 2102), (2303, 2304), (2307, 2308), (2405, 2406),
                          (2503, 2504)):
    BASELINES[variant] = BASELINES[original]


def equipment():
    """依正式目錄取出裝備，保留原始識別碼與部位。"""
    source = NG / "src/game/equipment/data/equipment.data.json"
    return json.loads(source.read_text("utf-8"))["catalog"]["EQUIPMENT_CATALOG"]


def source_for(item_id, item):
    """只接受同編號且兩軸均達小圖兩倍的插畫。"""
    art = ASSETS / f"items/{item_id}_art.png"
    if item_id not in FALLBACK and art.is_file():
        with Image.open(art) as image:
            if min(image.size) >= 48:
                return art
    return ASSETS / item["icon"]


def components(mask):
    """分離八向相連區塊，依面積排序，供篩除孤立投影使用。"""
    pending = set(i for i, value in enumerate(mask.tobytes()) if value)
    width = mask.width
    groups = []
    while pending:
        group = [pending.pop()]
        for pos in group:
            for delta in (-width, 0, width):
                for dx in (-1, 0, 1):
                    neighbor = pos + delta + dx
                    if neighbor in pending and abs(pos % width - neighbor % width) <= 1:
                        pending.remove(neighbor)
                        group.append(neighbor)
        groups.append(group)
    return sorted(groups, key=len, reverse=True)


def cutout(image, item_id):
    """移除連到外圍的白底，保留淺色本體、封閉高光與指定特效。"""
    rgb = image.convert("RGB")
    r, g, b = rgb.split()
    minimum = ImageChops.darker(r, ImageChops.darker(g, b))
    threshold = 213 if item_id in (1648, 2420, 2629, 2630, 2679) else 239
    if item_id in (2103, 2620):
        threshold = 251
    mask = minimum.point(lambda v: 255 if v < threshold else 0)
    if item_id in BASELINES:
        points = BASELINES[item_id]
        ImageDraw.Draw(mask).polygon([(0, points[0][1]), *points, (75, points[-1][1]),
                                      (75, 100), (0, 100)], fill=0)
    # 這些倒影跨過本體的上緣，無法用下緣折線分開。
    erase = {
        1201: [(51, 59), (75, 36), (75, 70), (54, 70)],
        1202: [(51, 59), (75, 36), (75, 70), (54, 70)],
        1138: [(0, 32), (28, 60), (19, 61), (38, 65), (18, 78), (0, 80)],
        2205: [(56, 62), (75, 45), (75, 100), (60, 100), (59, 78), (47, 75)],
        1701: [(0, 0), (48, 0), (15, 36), (5, 73), (0, 73)],
        1702: [(0, 0), (48, 0), (15, 36), (5, 73), (0, 73)],
        1557: [(54, 40), (63, 39), (65, 49)],
        2296: [(9, 55), (15, 55), (23, 62), (9, 62)],
        2316: [(14, 77), (28, 77), (33, 83), (39, 77), (72, 77), (72, 96), (14, 96)],
        2418: [(0, 73), (10, 71), (10, 90), (0, 90)],
        2505: [(74, 49), (41, 97), (75, 97)],
    }
    if item_id == 2299:
        ImageDraw.Draw(mask).polygon([(46, 24), (56, 34), (61, 40), (60, 48), (55, 53)], fill=255)
    if item_id == 2620:
        # 指環下半部的白金反光與白底同色。沿兩條戒圍之間補回本體。
        ImageDraw.Draw(mask).polygon([(21, 71), (37, 67), (51, 57), (59, 44),
                                     (61, 33), (59, 51), (52, 61), (39, 70), (26, 74)], fill=255)
        mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    if item_id == 2617:
        # 紫色投影穿過指縫，用色差分開投影與棕色手套。
        mask = ImageChops.multiply(mask, ImageChops.subtract(b, r).point(lambda v: 0 if v > 5 else 255))
    if item_id in erase:
        ImageDraw.Draw(mask).polygon(erase[item_id], fill=0)
    if item_id in (1101, 1104, 1105, 1124, 1189, 1222, 1262, 2274, 2297, 2314, 2316):
        mask = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    groups = components(mask)
    keep = 2 if item_id in (2286, 5013, 2298) else 1
    coverage = bytearray(len(mask.tobytes()))
    for group in groups[:keep]:
        for pos in group:
            coverage[pos] = 255
    # 小面積白斑多為筆觸高光。大面積開孔則保留戒指、弓弦等負空間。
    for group in components(ImageOps.invert(Image.frombytes("L", mask.size, bytes(coverage)))):
        if len(group) < 55 or item_id in (1101, 1104, 1105, 1124, 1189, 1222, 1262, 2314, 2316, 2274, 2107, 2297, 2288, 2116, 2257):
            if not any(p % mask.width in (0, mask.width - 1) or
                       p // mask.width in (0, mask.height - 1) for p in group):
                for pos in group:
                    coverage[pos] = 255
    rgba = ImageEnhance.Contrast(rgb).enhance(1.09).convert("RGBA")
    if item_id == 1138:
        rgba = ImageEnhance.Brightness(rgba).enhance(1.26)
    rgba.putalpha(Image.frombytes("L", mask.size, bytes(coverage)))
    return rgba


def scale2x(image):
    """沿相鄰同色像素修整斜邊，保留原始色盤和透明內部。"""
    width, height = image.size
    pixels = image.load()
    result = Image.new("RGBA", (width * 2, height * 2))
    dest = result.load()
    for y in range(height):
        for x in range(width):
            center = pixels[x, y]
            up = pixels[x, max(0, y - 1)]
            down = pixels[x, min(height - 1, y + 1)]
            left = pixels[max(0, x - 1), y]
            right = pixels[min(width - 1, x + 1), y]
            if up == down or left == right:
                up = down = left = right = center
            dest[2*x, 2*y] = left if left == up else center
            dest[2*x+1, 2*y] = right if up == right else center
            dest[2*x, 2*y+1] = left if left == down else center
            dest[2*x+1, 2*y+1] = right if down == right else center
    return result


def smooth_colors(image, radius):
    """以預乘透明度混色，避免透明區的底色滲入材質。"""
    return image.convert("RGBa").filter(ImageFilter.GaussianBlur(radius)).convert("RGBA")


def restore_palette(image):
    """用鄰近材質色補回小圖的黑線，避免原有黑框與新輪廓疊加。"""
    rgb = image.convert("RGB")
    darkest = ImageChops.lighter(ImageChops.lighter(rgb.getchannel("R"), rgb.getchannel("G")),
                                rgb.getchannel("B"))
    ink = darkest.point(lambda v: 255 if v <= 26 else 0)
    colors = image.copy()
    colors.putalpha(ImageChops.subtract(image.getchannel("A"), ink))
    fill = smooth_colors(colors, 1.1)
    # 細長武器的末端可能只有墨線，沒有可延伸的材質色。
    neutral = Image.new("RGB", image.size, OUTLINE)
    fill = Image.composite(fill.convert("RGB"), neutral,
                           fill.getchannel("A").point(lambda a: min(255, a * 8)))
    result = Image.composite(fill, rgb, ink)
    result.putalpha(image.getchannel("A"))
    return result


OUTLINE = (46, 42, 62)
SCALE = 4


def soft_mask(mask, radius, level):
    """在四倍畫布上平滑遮罩等高線，保留次像素透明度。"""
    return mask.filter(ImageFilter.GaussianBlur(radius)).point(
        lambda a: max(0, min(255, 128 + (a - level) * 9))
    )


def smooth_tones(image, radius):
    """分別平滑各亮度分界，避免整張模糊後失去小面積五官和金屬亮點。"""
    channels = []
    for channel in image.convert("RGB").split():
        result = Image.new("L", image.size)
        for level in range(8, 256, 16):
            region = channel.point(lambda value: 255 if value >= level else 0)
            blurred = region.filter(ImageFilter.GaussianBlur(radius))
            band = blurred.point(lambda a: max(0, min(16, round((a - 87) / 5))))
            result = ImageChops.add(result, band)
        channels.append(result)
    return Image.merge("RGBA", (*channels, image.getchannel("A")))


def render(path, item_id):
    """在四倍畫布重建單一外框，再以 Lanczos 縮回正式大小。"""
    with Image.open(path) as source:
        art = path.stem.endswith("_art")
        body = cutout(source, item_id) if art else restore_palette(source.convert("RGBA"))
    bounds = body.getbbox()
    if bounds is None:
        raise ValueError(f"裝備 {item_id} 去背後沒有可見像素。")
    body = body.crop(bounds)
    span = max(body.size)
    # 細弦的遮罩會向外擴張，預留兩像素讓描邊仍在格內。
    limit = (162 if item_id in (1734, 1954, 1958, 1964, 28560) else 164) * SCALE
    size = (SIZE * SCALE,) * 2
    expanded = ImageOps.contain(body, (limit, limit), Image.Resampling.BICUBIC)
    if not art:
        clean = body.copy()
        clean.paste((0, 0, 0, 0), mask=clean.getchannel("A").point(lambda a: 255 if not a else 0))
        for _ in range(3):
            clean = scale2x(clean)
        refined = clean.resize(expanded.size, Image.Resampling.BICUBIC)
        tones = smooth_tones(refined, limit / span * 0.32)
        # 用雙三次取樣補足色階之間的漸層，避免直接混合透明像素的背景色。
        expanded = Image.blend(tones.convert("RGBa"), expanded.convert("RGBa"), 0.3).convert("RGBA")
    layer = Image.new("RGBA", size)
    layer.paste(expanded, ((size[0] - expanded.width) // 2, (size[1] - expanded.height) // 2))
    step = limit / span
    thin = item_id in (1701, 1702, 1704, 1711, 1734, 1954, 1958, 1964, 2603, 28560)
    radius = step * (0.48 if art else 0.32)
    mask = soft_mask(layer.getchannel("A"), radius * 0.7 if thin else radius, 96 if thin else 125)
    outer = soft_mask(mask, 2.7 * SCALE, 55)
    if art:
        # 以輪廓內部的顏色取代白底混色，避免平滑後內緣殘留亮線。
        interior = soft_mask(mask, step * 0.85, 190)
        sample = layer.copy()
        sample.putalpha(ImageChops.multiply(interior, layer.getchannel("A")))
        nearby = smooth_colors(sample, step * 0.92)
        rim = ImageChops.subtract(mask, interior)
        weight = ImageChops.multiply(rim, nearby.getchannel("A").point(lambda a: min(225, a * 5)))
        layer = Image.composite(nearby.convert("RGB"), layer.convert("RGB"), weight)
    # 高光留在本體內側，外沿的半透明白色由同一條深灰紫輪廓取代。
    core = soft_mask(mask, 1.4 * SCALE, 159)
    paint = Image.composite(layer.convert("RGB"), Image.new("RGB", size, OUTLINE), core)
    paint.putalpha(outer)
    icon = paint.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    # 平滑會縮短尖端，用最後的可見輪廓修正超過一個半像素的偏移。
    visible = icon.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
    if not visible:
        raise ValueError(f"裝備 {item_id} 平滑後沒有可見像素。")
    left, top, right, bottom = visible
    dx, dy = SIZE - left - right, SIZE - top - bottom
    if max(abs(dx), abs(dy)) > 3:
        centered = Image.new("RGBA", icon.size)
        centered.paste(icon, (round(dx / 2), round(dy / 2)))
        return centered
    return icon


def main():
    """保留手繪檔案，重建裝備插畫與同版查找清單，不改寫物品資料。"""
    catalog = equipment()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for key, item in catalog.items():
        path = source_for(int(key), item)
        # 舊版的修邊小圖已由手繪圖替代。重建時不可覆蓋或悄悄回退到舊版。
        if int(key) in REDRAWN:
            if not (OUTPUT / f"{key}.webp").is_file():
                raise FileNotFoundError(f"缺少手繪裝備圖示 {key}")
            continue
        render(path, int(key)).save(OUTPUT / f"{key}.webp", quality=95, method=4)
    ids = list(catalog)
    lines = ["  " + ", ".join(ids[i:i+12]) + "," for i in range(0, len(ids), 12)]
    INDEX.write_text(
        "// 由 scripts/build-equipment-icons.py 產生。請勿手動修改。\n"
        "export const HD_EQUIPMENT_IDS: ReadonlySet<number> = new Set([\n"
        + "\n".join(lines) + "\n]);\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()

"""用 python tests/equipment_icons_test.py 檢查正式圖示及人工檢閱過的輪廓。"""

import re
import runpy
import unittest
from pathlib import Path

from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parents[1]
BUILD = runpy.run_path(str(ROOT / "scripts/build-equipment-icons.py"))
REFERENCE = ROOT / "tests/fixtures/equipment-alpha.png"


class EquipmentIconTest(unittest.TestCase):
    """核對裝備目錄、查找清單及實際解碼結果，允許弓弦與戒指的原有開孔。"""

    def test_catalog(self):
        """每個正式編號都必須有一個檔案，且查找清單不可遺漏或重複。"""
        ids = set(BUILD["equipment"]())
        index = BUILD["INDEX"].read_text("utf-8").split("new Set([")[1]
        self.assertCountEqual(re.findall(r"\d+", index), ids)
        self.assertEqual({p.stem for p in BUILD["OUTPUT"].glob("*.webp")}, ids)

    def test_silhouettes(self):
        """比對 28 像素透明度基準，偵測本體挖空、殘留投影、裁切與錯置。"""
        with Image.open(REFERENCE) as reference:
            for i, key in enumerate(sorted(BUILD["equipment"](), key=int)):
                with self.subTest(item=key), Image.open(BUILD["OUTPUT"] / f"{key}.webp") as image:
                    self.assertEqual(image.format, "WEBP")
                    self.assertEqual(image.size, (192, 192))
                    alpha = image.getchannel("A")
                    # 硬遮罩也能通過縮圖比對，另檢查原尺寸的半透明邊緣。
                    self.assertGreater(sum(alpha.histogram()[16:240]), 100)
                    bounds = alpha.point(lambda value: 255 if value >= 128 else 0).getbbox()
                    self.assertIsNotNone(bounds)
                    left, top, right, bottom = bounds
                    self.assertIn(max(right - left, bottom - top), range(153, 170))
                    self.assertLessEqual(abs(left + right - 192), 3)
                    self.assertLessEqual(abs(top + bottom - 192), 3)
                    x, y = i % 18 * 28, i // 18 * 28
                    expected = reference.crop((x, y, x + 28, y + 28))
                    actual = alpha.resize((28, 28), Image.Resampling.LANCZOS)
                    self.assertLessEqual(ImageChops.difference(expected, actual).getextrema()[1], 3)


if __name__ == "__main__":
    unittest.main()

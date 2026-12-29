"""以實際遊戲目錄驗證技能、天賦及共用檔案。執行 python tests/skill_icons_test.py。"""

import json
import re
import unittest
from pathlib import Path

from PIL import Image

NG = Path(__file__).resolve().parents[1] / "ro-survivors-ng"
ASSETS = NG / "src/web/adapters/assets"
HD = NG / "public/hd"


def data(name):
    """依遊戲的唯一目錄名稱讀取資料，避免另行維護測試用 ID。"""
    source, = (NG / "src/game").rglob(name + ".data.json")
    return json.loads(source.read_text(encoding="utf-8"))


class SkillIconsTest(unittest.TestCase):
    """所有節點都要連到可解碼的交付圖，同一職業不得共用完全相同的天賦圖。"""

    def assert_files(self, folder, names):
        """比對目錄全集與圖片規格，避免缺圖或提交未使用的產物。"""
        files = list((HD / folder / "v1").glob("*.webp"))
        self.assertEqual({f.stem for f in files}, names)
        for f in files:
            with self.subTest(icon=f.name), Image.open(f) as im:
                self.assertEqual(im.format, "WEBP")
                self.assertEqual(im.size, (192, 192))
                self.assertEqual(im.mode, "RGBA")
                alpha = im.getchannel("A")
                self.assertIsNotNone(alpha.getbbox())
                left, top, right, bottom = alpha.getbbox()
                self.assertGreaterEqual(min(left, top, 192 - right, 192 - bottom), 2)
                self.assertGreaterEqual(max(right - left, bottom - top), 130)

    def test_run_items(self):
        """局內物品依 ID 各自提供透明插畫，涵蓋舊局及擴充道具。"""
        items = data("chest-items")["items"] + data("expanded-run-items")["catalog"]["EXPANDED_RUN_ITEM_LIST"]
        names = {item["id"] for item in items}
        names.update("elixir_" + key for key in ("luck", "greed", "exalted", "exploration"))
        self.assertEqual(len(names), 47)
        self.assert_files("runitems", names)
        files = (HD / "runitems/v1").glob("*.webp")
        self.assertEqual(len({path.read_bytes() for path in files}), len(names))

    def test_skills(self):
        """每個技能的原始圖示都能命中共用高清查找清單。"""
        records = data("skills")["skills"] + data("advanced-skills")["skills"]
        records.extend(v["skill"] for k, v in data("second-job-skills").items() if not k.startswith("$"))
        fist = data("skill-specs")["active"]["atk_fist"]["icon"]
        icons = {r["icon"] for r in records} | {fist, "meat"}
        lookup = (ASSETS / "hd-skills.generated.ts").read_text(encoding="utf-8")
        self.assertCountEqual(re.findall(r"'([a-zA-Z0-9_-]+)'", lookup), icons)
        self.assert_files("skills", icons)

    def test_weapon_attacks(self):
        """核對所有裝備武器的普攻路徑，避免技能列顯示未被替換的舊圖。"""
        catalog = data("equipment")["catalog"]["EQUIPMENT_CATALOG"]
        legacy = NG.parent / "ro-survivors-frontend-2026-12-02/assets"
        manifest = json.loads((legacy / "manifest.json").read_text(encoding="utf-8"))
        for key, item in catalog.items():
            if item["slot"] != "weapon":
                continue
            with self.subTest(weapon=key):
                self.assertEqual(manifest["items"][key]["icon"], f"items/{key}.png")
                self.assertTrue((HD / "items/v2" / f"{key}.webp").is_file())

    def test_talents(self):
        """檢查節點、進階專精、正式天賦、別名及對應的透明圖檔。"""
        nodes = data("talents")["nodes"] | data("second-job-talents")["nodes"]
        nodes.update({r["id"] + ".mastery": r for r in data("advanced-skills")["skills"]})
        nodes.update({"mage.2.echo": {"job": "mage"}, "mage.2.resonance": {"job": "mage"}})
        lookup = (ASSETS / "hd-talent-aliases.generated.ts").read_text(encoding="utf-8")
        aliases = dict(re.findall(r"\['([^']+)', '([^']+)'\]", lookup))
        self.assertTrue(aliases.keys() <= nodes.keys())
        for node_id in nodes:
            self.assertRegex(node_id, r"^(?:[a-z_]+\.\d+\.\w+|advanced_\w+\.mastery)$")
        targets = set(nodes) - aliases.keys()
        self.assertTrue(set(aliases.values()) <= targets)
        self.assertEqual(len({(v["job"], aliases.get(k, k)) for k, v in nodes.items()}), len(nodes))
        official = (ASSETS / "hd-item-icon.ts").read_text(encoding="utf-8")
        files = re.findall(r"\['[^']+', '([^']+\.(?:png|svg))'\]", official)
        extra = {Path(file).stem.replace("-", "_") for file in files}
        self.assertEqual(len(extra), 9)
        self.assert_files("talents", targets | extra)


if __name__ == "__main__":
    unittest.main()

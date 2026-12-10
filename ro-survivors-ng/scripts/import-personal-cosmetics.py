"""將兩包已授權的本機造型整理到 QA 伺服器可掛載的目錄。"""

import argparse
from collections import Counter
import json
from pathlib import Path, PurePosixPath
import re
import struct
import tempfile
from zipfile import ZipFile


DIRECTORIES = {
    "服裝": "outfit",
    "髮型與頭部": "hair",
    "頭飾": "headwear",
    "背飾與披肩": "robe",
}
HAIR_NAME = re.compile(r"head_(doram_)?([mf])(?:_(\d+))?")
SPRITE_NAME = re.compile(r"(?:outfit|head|hat|robe)_[a-z0-9_]+")
PNG_MARKER = b"\x89PNG\r\n\x1a\n"
# 披肩圖層的尾碼是職業和體型。長尾碼先比對，避免混淆騎乘及高階職業。
ROBE_JOBS = sorted("""
    acolyte alchemist archer assassin assassin_cross bard blacksmith champion clown creator
    crusader crusader_peco gunslinger high_priest high_wizard hunter hyper_novice kagerou knight
    knight_peco lord_knight lord_knight_peco mage merchant monk ninja paladin paladin_peco priest
    professor rebellion rogue sage sniper soul_linker spirit_handler stalker star_gladiator
    star_gladiator_union summoner super_novice swordsman taekwon thief whitesmith wizard
""".split(), key=len, reverse=True)


def display_name(key):
    """保留素材包的命名，以可閱讀的空白呈現。"""
    return key.removeprefix("c_").replace("_", " ").title()


def identify(kind, stem):
    """取得造型系列與可套用的體型。背飾也需要對應職業。"""
    if kind == "hair":
        match = HAIR_NAME.fullmatch(stem)
        if match is None:
            raise ValueError(f"無法辨識髮型：{stem}")
        doram, gender, number = match.groups()
        key = f"{'doram' if doram else 'style'}_{number or '0'}"
        return key, gender, None

    gender = "f" if stem.endswith("_f") else "m"
    key = stem.removesuffix("_f").split("_", 1)[1]
    if kind != "robe":
        return key, gender, None

    for job in ROBE_JOBS:
        suffix = f"_{job}"
        if key.endswith(suffix):
            return key.removesuffix(suffix), gender, job
    raise ValueError(f"無法辨識背飾的職業：{stem}")


def read_png(archive, name, width, height):
    """依動畫描述驗證 PNG 的尺寸，再原樣保存圖集。"""
    data = archive.read(name)
    if len(data) < 33 or data[:8] != PNG_MARKER or data[12:16] != b"IHDR":
        raise ValueError(f"無效的 PNG：{name}")
    if struct.unpack(">II", data[16:24]) != (width, height):
        raise ValueError(f"PNG 尺寸與動畫不符：{name}")
    return data


def write_sprite(archive, root, part, kind, stage, palettes):
    """儲存可直接讀取的圖集，並為組合目錄建立相對路徑。"""
    stem = part.stem
    if not SPRITE_NAME.fullmatch(stem):
        raise ValueError(f"不支援的造型檔案名稱：{part}")
    key, gender, job = identify(kind, stem)
    sprite = json.loads(archive.read(str(part)))
    if sprite["sheet"] != f"{stem}.png" or not 1 <= sprite["w"] * sprite["h"] <= 16_777_216:
        raise ValueError(f"不支援的圖集尺寸或名稱：{part}")
    if len(sprite["actions"]) not in (104, 105):
        raise ValueError(f"不支援的動作編號：{part}")

    folder = stage / kind
    folder.mkdir(exist_ok=True)
    if (folder / f"{stem}.json").exists():
        raise ValueError(f"重複的圖集：{part}")
    sheet = f"{root}/{stem}.png"
    (folder / f"{stem}.png").write_bytes(read_png(archive, sheet, sprite["w"], sprite["h"]))

    if kind == "hair":
        prefix = f"hair_{gender}_{key.split('_')[-1]}_"
        rows = [
            palettes[f"{prefix}{index}"] for index in range(1, 9)
            if f"{prefix}{index}" in palettes and not key.startswith("doram_")
        ]
        if rows and all(re.fullmatch(r"[a-fA-F0-9]{1536}", row) for row in rows):
            indexed = f"{stem}.idx.png"
            (folder / indexed).write_bytes(read_png(archive, f"{root}/{indexed}", sprite["w"], sprite["h"]))
            sprite["indexedSheet"] = indexed
            sprite["paletteRows"] = rows

    (folder / f"{stem}.json").write_text(json.dumps(sprite, separators=(",", ":")), encoding="utf-8")
    return key, gender, job, {
        "json": f"personal-cosmetics/{kind}/{stem}.json",
        "palettes": 1 + len(sprite.get("paletteRows", [])),
    }


def import_library(archives, output):
    """驗證全部檔案後一次建立目錄。保留既有匯入結果供使用者回復。"""
    if output.exists():
        raise FileExistsError(f"輸出目錄已存在：{output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    categories = {kind: {} for kind in DIRECTORIES.values()}
    counts = Counter()
    with tempfile.TemporaryDirectory(prefix="personal-cosmetics-", dir=output.parent) as temp:
        stage = Path(temp) / "library"
        stage.mkdir()
        for archive_path in archives:
            with ZipFile(archive_path) as archive:
                palettes = json.loads(archive.read("圖集與動畫/palettes.json"))
                for member in sorted(archive.namelist()):
                    part = PurePosixPath(member)
                    if (len(part.parts) != 3 or part.parts[0] != "圖集與動畫"
                            or part.parts[1] not in DIRECTORIES or part.suffix != ".json"):
                        continue
                    kind = DIRECTORIES[part.parts[1]]
                    key, gender, job, ref = write_sprite(archive, str(part.parent), part, kind, stage, palettes)
                    choice = categories[kind].setdefault(key, {
                        "id": key, "name": display_name(key), "parts": {},
                    })
                    parts = choice["parts"] if job is None else choice["parts"].setdefault(job, {})
                    if gender in parts:
                        raise ValueError(f"重複的造型體型：{part}")
                    parts[gender] = ref
                    counts[kind] += 1

        if any(counts[kind] == 0 for kind in categories):
            raise ValueError("匯入內容須包含服裝、髮型、頭飾和背飾。")
        catalog = {kind: list(choices.values()) for kind, choices in categories.items()}
        (stage / "catalog.json").write_text(json.dumps(catalog, separators=(",", ":")), encoding="utf-8")
        stage.rename(output)
    return counts, {kind: len(choices) for kind, choices in categories.items()}


def main():
    """從命令列讀取兩包已授權來源與本機輸出目錄。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("outfits", type=Path)
    parser.add_argument("hair_and_accessories", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        variants, choices = import_library((args.outfits, args.hair_and_accessories), args.output)
    except (OSError, KeyError, ValueError) as error:
        parser.exit(1, f"匯入失敗：{error}\n")
    for kind in DIRECTORIES.values():
        print(f"{kind}：{choices[kind]} 個選項，{variants[kind]} 份圖集")
    print(args.output.resolve())


if __name__ == "__main__":
    main()

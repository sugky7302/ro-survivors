"""Import the first underground laboratory, its inhabitants and the director."""
import json

import numpy as np
from PIL import Image

from build_native_stage import import_native_stage
from build_pyramid_assets import ASSETS, dump, source_metadata
from ro_asset_packing import pack_sprite_atlas, save_png


# Use the same normal second-job parts and equipment as the character screen.
# The three corresponding lhz_dun03 monsters wear advanced-job outfits.
BOSSES = (
    ("blacksmith", "m", 6, 3, 1377, "armaia"),
    ("assassin", "m", 9, 7, 1254, "whikebain"),
    ("hunter", "f", 7, 2, 1718, "kavac"),
)
ACTIONS = {"idle": "ready", "walk": "walk", "attack": "attack3", "hurt": "hurt", "die": "dead"}


def load_part(path, row):
    path = ASSETS / path
    sheet = json.loads(path.read_text())
    indices = np.asarray(Image.open(path.parent / sheet["image"]).convert("RGBA"))
    palette = np.asarray(Image.open(path.parent / sheet["palette"]).convert("RGBA"))[row]
    pixels = palette[indices[:, :, 0]]
    pixels[:, :, 3] = indices[:, :, 3]
    atlas = Image.fromarray(pixels)
    frames = []
    for x, y, width, height, ox, oy, *flags in sheet["frames"]:
        image = atlas.crop((x, y, x + width, y + height))
        if len(flags) > 1 and flags[1]:
            image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        frames.append((image, ox, oy))
    return sheet["actions"], frames


def pose(parts, action, direction, step):
    # Hair follows the neck anchor. The weapon and body share the foot origin.
    layers = []
    for role, (actions, frames) in parts.items():
        sequence = actions[action]["dirs"][direction]
        index, ax, ay = sequence[step % len(sequence)]
        if index < 0:
            continue
        image, ox, oy = frames[index]
        if role == "body":
            neck_x, neck_y = ax, ay
        if role == "head":
            ox += ax - neck_x
            oy += ay - neck_y
        layers.append((image, -ox, -oy))
    left = min(x for _, x, _ in layers)
    top = min(y for _, _, y in layers)
    width = max(x + image.width for image, x, _ in layers) - left
    height = max(y + image.height for image, _, y in layers) - top
    frame = Image.new("RGBA", (width, height))
    for image, x, y in layers:
        frame.alpha_composite(image, (x - left, y - top))
    return frame, (-left, -top)


def build_job_sprites(folder, manifest):
    characters = manifest["characters"]
    shadow = next(dye["row"] for dye in characters["dyes"] if dye["name"] == "Shadow")
    for job, gender, hair, color, weapon, sound_source in BOSSES:
        name = "lab_" + job
        sources = {
            "body": (characters["bodies"][job][gender]["json"], shadow),
            "head": (characters["heads"][gender][str(hair)]["json"], color),
            "weapon": (manifest["equipment"]["weapons"][job][gender][str(weapon)], 0),
        }
        parts = {role: load_part(*source) for role, source in sources.items()}
        sounds = json.loads((folder / (sound_source + ".json")).read_text())["actions"]
        rendered, actions = [], {}
        for state, action in ACTIONS.items():
            animation = parts["body"][0][action]
            directions = []
            for direction, steps in enumerate(animation["dirs"]):
                directions.append(list(range(len(rendered), len(rendered) + len(steps))))
                rendered.extend(pose(parts, action, direction, i) for i in range(len(steps)))
            actions[state] = {"delay": animation["delay"], "dirs": directions, "sounds": sounds[state]["sounds"]}
        sheet, frames, packed = pack_sprite_atlas(rendered)
        save_png(sheet, folder / (name + ".png"), source_metadata(str(sources)))
        dump(folder / (name + ".json"), {"image": name + ".png", "frames": frames, "actions": actions})
        manifest["sprites"][name] = f"sprites/{folder.name}/{name}.json"
        yield {"id": name, "job": job, "gender": gender, "weapon": weapon, "parts": sources,
               "directions": 8, "compositedFrames": len(frames), "packedFrames": packed,
               "mirroredFrames": sum(len(frame) > 7 for frame in frames), "atlasSize": list(sheet.size)}


if __name__ == "__main__":
    sprites = ("whikebain", "kavac", "armaia", "erend", "rawrel", "ygnizem")
    import_native_stage("lhz_dun01", "biolab_b1", [(name, name) for name in sprites], __doc__,
                        npcs=(("npc_lab_director", "4_m_doctor"),), job_sprites=build_job_sprites)

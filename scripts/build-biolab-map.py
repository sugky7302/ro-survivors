"""Import the first underground laboratory, its inhabitants and the director."""
from build_native_stage import import_native_stage


if __name__ == "__main__":
    monsters = ("whikebain", "kavac", "armaia", "erend", "rawrel", "ygnizem")
    # Keep the encounter IDs used by saved runs, skills and class-specific drops.
    bosses = (("lab_blacksmith", "harword"), ("lab_assassin", "eremes"), ("lab_hunter", "shecil"))
    import_native_stage("lhz_dun01", "biolab_b1", [(name, name) for name in monsters] + list(bosses),
                        __doc__, npcs=(("npc_lab_director", "4_m_doctor"),))

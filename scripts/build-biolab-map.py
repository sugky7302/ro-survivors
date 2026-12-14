"""Import the first underground laboratory, its inhabitants and the director."""
from build_native_stage import import_native_stage


if __name__ == "__main__":
    sprites = ("metaling", "removal", "gemini", "whikebain", "kavac", "armaia", "erend", "rawrel", "ygnizem")
    import_native_stage("lhz_dun01", "biolab_b1", [(name, name) for name in sprites], __doc__,
                        npcs=(("npc_lab_director", "4_m_doctor"),))

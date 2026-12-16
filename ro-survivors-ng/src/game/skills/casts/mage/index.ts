import { scaledSkillArea } from '../shared/area';
import { type CastHandler, standardCast } from '../shared/handler';
import { castAbracadabra, castDeluge, castHindsight, castVolcano } from './sage';
import { castPsiMantle } from './psi-mantle';
import { castEndowQuake, castSightrasher } from './second-job';

export { castPsiMantle, psiMantleShield, PSI_MANTLE_SHIELD } from './psi-mantle';
export { castEndowQuake, castSightrasher } from './second-job';

/** 登記魔法師及兩條轉職系譜。共用原型保留既有選敵與原子版本回退。 */
export const mageCastHandlers: Readonly<Record<string, CastHandler>> = {
  firebolt: { cast: standardCast },
  coldbolt: { cast: standardCast },
  lightning: { cast: standardCast },
  soul_strike: { cast: standardCast },
  napalm: { cast: standardCast },
  fire_wall: { cast: standardCast },
  frost_diver: { cast: standardCast },
  sight: { cast: standardCast },
  thunderstorm: { cast: standardCast },
  meteor_storm: { cast: standardCast },
  fire_pillar: { cast: standardCast },
  frost_nova: { cast: standardCast },
  storm_gust: { cast: standardCast },
  jupitel_thunder: { cast: standardCast },
  lord_of_vermilion: { cast: standardCast },
  sightrasher: {
    cast: ({ spec, host, rawDamage, hitFlags, eff, groundCast }) => castSightrasher(
      spec, host, spec.id, rawDamage, hitFlags, scaledSkillArea(spec.radius ?? 0, host, eff.areaFactor), groundCast,
    ),
  },
  volcano: { cast: castVolcano },
  deluge: { cast: castDeluge },
  earth_spike: { cast: standardCast },
  heavens_drive: { cast: standardCast },
  hindsight: { cast: castHindsight },
  abracadabra: { cast: castAbracadabra },
  psi_mantle: {
    cast: ({ spec, host, eff }) => castPsiMantle(spec, host, spec.id, eff.durationFactor),
  },
  endow_quake: {
    cast: ({ spec, host, eff }) => castEndowQuake(spec, host, spec.id, eff.durationFactor),
  },
};

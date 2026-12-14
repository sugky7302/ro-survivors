import { z } from 'zod';
import { expeditionId, expeditionSelection } from '../equipment/loadouts/expedition';
import { EquipmentSlotId } from '../items/item-identifiers';
import { JobId } from '../jobs/job.constants';
import { PrimaryStat } from './character.types';

export const expeditionProfile = z.strictObject({
  id: expeditionId,
  job: z.enum(JobId),
  level: z.int().positive(),
  jobLevel: z.int().positive(),
  stats: z.record(z.enum(PrimaryStat), z.int().nonnegative()),
  talents: z.partialRecord(z.enum(JobId), z.record(expeditionId, z.int().positive())),
  equipped: z.partialRecord(z.enum(EquipmentSlotId), expeditionId),
  selection: expeditionSelection,
});

/** 大廳與入場共用的角色配置。各職業的配點只屬於此角色。 */
export type ExpeditionProfile = z.infer<typeof expeditionProfile>;

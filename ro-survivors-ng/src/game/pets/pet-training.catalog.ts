import settingsData from './data/pet-training-settings.data.json';
import type { PetTrainingSettings } from './pet-training-settings.schema';
import data from './data/pet-training.data.json';
import type { z } from 'zod';
import type schema from './pet-training.schema';

/** 建置時驗證的靜態資料型別。 */
type Catalog = z.infer<typeof schema>['catalog'];

const catalog = data.catalog as unknown as Catalog;

export const PET_SIGNATURES = catalog.PET_SIGNATURES;

export const PET_TRAINING_SETTINGS = settingsData.settings as unknown as PetTrainingSettings;

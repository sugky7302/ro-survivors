import source from './data/run-item-specs.data.json';
import type { RunItemSpec } from './run-item-specs.schema';

/** 依局內道具識別碼查找數值及標籤 key。 */
export const RUN_ITEM_SPECS = source.runItems as unknown as Readonly<Record<string, RunItemSpec>>;

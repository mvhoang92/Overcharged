import type { LevelDef } from '../core/types';
export { MAP1_STAR_THRESHOLDS } from '../map1/starRating';

export const LEVEL_1: LevelDef = {
  id: 'quan-1',
  label: 'Trạm Quận 1',
  durationSec: 120,
  stations: [
    { type: 'intake', x: -9, z: -4.5 },
    { type: 'wash', x: -9, z: 4.5 },
    { type: 'charger', x: 0, z: -4.8 },
    { type: 'conveyor', x: 0, z: 4.5 },
    { type: 'export', x: 9, z: -4.5 },
  ],
};

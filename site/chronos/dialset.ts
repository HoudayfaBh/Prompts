import { dial as d } from './watch';
export { SUB, TEMPER, temper, temperName, type Model } from './dial';
/** The dial that is on show. */
export const dial = (): typeof d | undefined => d;

import { prefecturesOf, regionOf } from '../domain/area';
import type { Prefecture, Region } from '../domain/types';
import { useSettings } from './SettingsProvider';

export interface RegionInfo {
  region: Region;
  prefectures: Prefecture[];
  /** ホームの題字の「東海版」 */
  editionLabel: string;
  /** 名鑑の「東海すべて」 */
  allLabel: string;
}

/** いま見ている地方（設定の regionId）。画面に「東海」と直接書かず、ここから引く */
export function useRegion(): RegionInfo {
  const { settings } = useSettings();
  const region = regionOf(settings.regionId);
  return {
    region,
    prefectures: prefecturesOf(region.id),
    editionLabel: `${region.name}版`,
    allLabel: `${region.name}すべて`,
  };
}

import { isTransitModeValue, MODE_ORDER } from '@transit/shared';
import type { TransitMode } from '@transit/shared';
import type { Stop } from '../types/transit';

export type StopCounts = Record<TransitMode, number> & {
  reported: number;
  tj: number;
  total: number;
};

export function countStopsByMode(stops: readonly Stop[]): StopCounts {
  const counts: Record<TransitMode, number> = {
    krl: 0,
    transjakarta: 0,
    mrt: 0,
    lrt: 0,
    bus_bodetabek: 0,
    ka_lokal: 0,
    ka_bandara: 0,
    mjt: 0,
    tmb: 0,
    whoosh: 0,
    trans_cirebon: 0,
    damri: 0,
    krl_diy: 0,
    ka_yia: 0,
    trans_jogja: 0,
    trans_semarang: 0,
    trans_jateng: 0,
    batik_solo_trans: 0,
    trans_banyumas: 0,
    suroboyo_bus: 0,
    trans_jatim: 0,
    trans_metro_dewata: 0,
    trans_sarbagita: 0,
    kapal_feri: 0,
    bus_antarkota: 0,
    trans_metro_pekanbaru: 0,
    bacitra: 0,
    trans_banjarbakula: 0,
    trans_sulsel: 0,
    trans_manado: 0,
    trans_palu: 0,
  };

  let reported = 0;
  for (const stop of stops) {
    if (stop.live_status) reported++;
    if (isTransitModeValue(stop.mode)) {
      counts[stop.mode] += 1;
    }
  }

  return {
    ...counts,
    reported,
    tj: counts.transjakarta,
    total: stops.length,
  };
}

export { MODE_ORDER };

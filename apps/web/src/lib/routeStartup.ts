import type { ParsedRouteUrlParams, SingleStopUrlParams } from './routePlanHelpers';

export interface RouteStartupCoordinator {
  markUserInteraction(): void;
  tryClaimDeepLink(urlParams: ParsedRouteUrlParams | null): ParsedRouteUrlParams | null;
  tryClaimDefaults(
    srcId: string,
    dstId: string,
    singleStops: SingleStopUrlParams
  ): { from: string; to: string } | null;
  hasClaimedDeepLink(): boolean;
  hasClaimedDefaults(): boolean;
  hasUserInteracted(): boolean;
}

export function createRouteStartupCoordinator(): RouteStartupCoordinator {
  let deepLinkClaimed = false;
  let defaultsClaimed = false;
  let userInteracted = false;

  return {
    markUserInteraction: () => {
      userInteracted = true;
    },
    tryClaimDeepLink: (urlParams) => {
      if (!urlParams || deepLinkClaimed || userInteracted) {
        return null;
      }
      deepLinkClaimed = true;
      return urlParams;
    },
    tryClaimDefaults: (srcId, dstId, singleStops) => {
      if (deepLinkClaimed || defaultsClaimed || userInteracted) {
        return null;
      }
      defaultsClaimed = true;
      return {
        from: singleStops.from || srcId,
        to: singleStops.to || dstId,
      };
    },
    hasClaimedDeepLink: () => deepLinkClaimed,
    hasClaimedDefaults: () => defaultsClaimed,
    hasUserInteracted: () => userInteracted,
  };
}

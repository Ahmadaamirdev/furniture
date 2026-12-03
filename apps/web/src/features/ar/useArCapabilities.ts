import { useMemo } from 'react';
import type { ViewerCapabilities } from '@furniture/types';

export function useArCapabilities(): ViewerCapabilities {
  return useMemo(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return {
        supportsWebGL: false,
        supportsArQuickLook: false,
        supportsSceneViewer: false,
        supportsWebXR: false,
      };
    }

    const ua = navigator.userAgent;
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);

    const anchor = document.createElement('a');
    const supportsQuickLook = isIos && anchor.relList.supports('ar');

    let supportsWebGL = false;
    try {
      const canvas = document.createElement('canvas');
      supportsWebGL = Boolean(
        canvas.getContext('webgl2') || canvas.getContext('webgl'),
      );
    } catch {
      supportsWebGL = false;
    }

    return {
      supportsWebGL,
      supportsArQuickLook: supportsQuickLook,
      supportsSceneViewer: isAndroid,
      supportsWebXR: 'xr' in navigator,
    };
  }, []);
}

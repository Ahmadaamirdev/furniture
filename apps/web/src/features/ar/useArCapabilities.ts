import { useSyncExternalStore } from 'react';
import type { ViewerCapabilities } from '@furniture/types';

type NativeCapabilities = Pick<ViewerCapabilities, 'supportsArQuickLook' | 'supportsSceneViewer'>;

const unsupported: NativeCapabilities = { supportsArQuickLook: false, supportsSceneViewer: false };
let capabilities: NativeCapabilities | undefined;

const subscribe = () => () => undefined;
const serverSnapshot = () => unsupported;

function browserSnapshot(): NativeCapabilities {
  if (!capabilities) {
    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    capabilities = {
      supportsArQuickLook: isIos && (/(?:CriOS|FxiOS|EdgiOS)\//.test(ua) || Boolean(document.createElement('a').relList?.supports?.('ar'))),
      supportsSceneViewer: /Android/i.test(ua) && /Chrome\//i.test(ua),
    };
  }

  return capabilities;
}

export function useArCapabilities(): NativeCapabilities {
  return useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
}

import type { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface ModelViewerElement extends HTMLElement {
  src?: string;
  'ios-src'?: string;
  alt?: string;
  poster?: string;
  ar?: boolean;
  'ar-modes'?: string;
  'ar-scale'?: 'auto' | 'fixed';
  'camera-controls'?: boolean;
  'camera-orbit'?: string;
  'auto-rotate'?: boolean;
  'shadow-intensity'?: string;
  'environment-image'?: string;
  exposure?: string;
  activateAR?: () => Promise<void>;
  resetTurntableRotation?: () => void;
  jumpCameraToGoal?: () => void;
}

type ModelViewerHTMLProps = DetailedHTMLProps<
  HTMLAttributes<ModelViewerElement>,
  ModelViewerElement
> & {
  src?: string;
  'ios-src'?: string;
  alt?: string;
  poster?: string;
  ar?: boolean;
  'ar-modes'?: string;
  'ar-scale'?: 'auto' | 'fixed';
  'camera-controls'?: boolean;
  'auto-rotate'?: boolean;
  'shadow-intensity'?: string;
  exposure?: string;
  'touch-action'?: string;
  loading?: 'auto' | 'lazy' | 'eager';
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': ModelViewerHTMLProps;
    }
  }
}

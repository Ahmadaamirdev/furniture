export type ViewerLoadState = 'idle' | 'loading' | 'ready' | 'error';

export type ArLaunchMode = 'webxr' | 'scene-viewer' | 'quick-look' | 'none';

/**
 * Technology-agnostic inputs for the product 3D/AR viewer abstraction.
 * Isolates Google Model Viewer (or any future WebGL/WebXR engine) from domain models.
 */
export interface ProductViewerSources {
  /** GLB asset URL for Web 3D rendering and Android Scene Viewer / WebXR. */
  readonly glbUrl?: string;
  readonly androidArEligible?: boolean;
  /** USDZ asset URL for iOS AR Quick Look. */
  readonly usdzUrl?: string;
  /** Poster image shown before the 3D scene finishes loading. */
  readonly posterUrl?: string;
  readonly alt: string;
  readonly arScale?: 'auto' | 'fixed';
}

export interface ViewerCapabilities {
  readonly supportsWebGL: boolean;
  readonly supportsArQuickLook: boolean;
  readonly supportsSceneViewer: boolean;
  readonly supportsWebXR: boolean;
}

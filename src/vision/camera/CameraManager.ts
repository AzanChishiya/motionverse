export type CameraErrorCode = 'denied' | 'not-found' | 'busy' | 'unsupported' | 'insecure' | 'unknown';

export class CameraAccessError extends Error {
  code: CameraErrorCode;
  constructor(code: CameraErrorCode, message: string) {
    super(message);
    this.name = 'CameraAccessError';
    this.code = code;
  }
}

export interface CameraStartOptions {
  width?: number;
  height?: number;
}

export interface CameraSession {
  stream: MediaStream;
  video: HTMLVideoElement;
  width: number;
  height: number;
  stop(): void;
}

export function mapCameraError(err: unknown): CameraAccessError {
  if (err instanceof CameraAccessError) return err;
  const name = (err as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return new CameraAccessError('denied', 'Camera permission was denied.');
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return new CameraAccessError('not-found', 'No usable front-facing camera was found.');
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return new CameraAccessError('busy', 'The camera is in use by another application.');
  }
  return new CameraAccessError('unknown', err instanceof Error ? err.message : 'Camera access failed.');
}

/**
 * Requests the front-facing camera only when called (after explicit user action),
 * and always provides a stop() that ends every media track.
 */
export async function startCamera(video: HTMLVideoElement, opts: CameraStartOptions = {}): Promise<CameraSession> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    const insecure = typeof window !== 'undefined' && window.isSecureContext === false;
    throw new CameraAccessError(
      insecure ? 'insecure' : 'unsupported',
      insecure ? 'Camera APIs need HTTPS.' : 'This browser does not support camera capture.',
    );
  }
  const width = opts.width ?? 640;
  const height = opts.height ?? 480;
  const preferred: MediaStreamConstraints = {
    audio: false,
    video: {
      facingMode: { ideal: 'user' },
      width: { ideal: width },
      height: { ideal: height },
    },
  };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(preferred);
  } catch (err) {
    const mapped = mapCameraError(err);
    if (mapped.code !== 'not-found' && mapped.code !== 'unknown') throw mapped;
    // Fallback: let the browser pick any camera with its default constraints.
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    } catch (err2) {
      throw mapCameraError(err2);
    }
  }

  try {
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    await waitForMetadata(video);
    try {
      await video.play();
    } catch {
      // Autoplay can reject on some browsers even though metadata is ready; frames may still arrive.
    }
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    throw mapCameraError(err);
  }

  return {
    stream,
    video,
    width: video.videoWidth || width,
    height: video.videoHeight || height,
    stop() {
      stream.getTracks().forEach((t) => {
        try { t.stop(); } catch { /* already stopped */ }
      });
      try { video.pause(); } catch { /* ignore */ }
      video.srcObject = null;
    },
  };
}

function waitForMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= 1 && video.videoWidth > 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 3000);
    const onLoaded = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new CameraAccessError('unknown', 'The camera video failed to load.')); };
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
  });
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Loader2,
  RefreshCw,
  SwitchCamera,
  X,
} from 'lucide-react';
import {
  captureVideoFrameToJpegBlob,
  cn,
  resizeImageToJpegBlob,
  type EncodedPhotoBlob,
} from '../lib/utils';

type CameraFacing = 'environment' | 'user';
type CameraState = 'idle' | 'starting' | 'active' | 'error';

interface CameraCaptureProps {
  accent: 'lost' | 'found';
  disabled?: boolean;
  autoStart?: boolean;
  onCapture: (photo: EncodedPhotoBlob) => void;
  onError?: (message: string) => void;
  onCancel?: () => void;
}

export function CameraCapture({
  accent,
  disabled = false,
  autoStart = false,
  onCapture,
  onError,
  onCancel,
}: CameraCaptureProps) {
  const [state, setState] = useState<CameraState>(autoStart ? 'starting' : 'idle');
  const [facingMode, setFacingMode] = useState<CameraFacing>('environment');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [flash, setFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCaptureRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: CameraFacing) => {
      const seq = ++requestSeqRef.current;
      stopStream();
      setCameraError('');
      setState('starting');

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setState('error');
        setCameraError(
          'Live camera preview is not supported in this browser. Tap below to open your device camera directly.'
        );
        return;
      }

      const constraintsList: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let stream: MediaStream | null = null;
      let lastErr: unknown = null;

      for (const constraints of constraintsList) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastErr = err;
          if (
            err instanceof DOMException &&
            (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ) {
            break;
          }
        }
      }

      // Discard late-resolving stream if component unmounted or another request superseded it
      if (!mountedRef.current || seq !== requestSeqRef.current) {
        stream?.getTracks().forEach((track) => track.stop());
        return;
      }

      if (!stream) {
        setState('error');
        if (lastErr instanceof DOMException) {
          if (lastErr.name === 'NotAllowedError' || lastErr.name === 'PermissionDeniedError') {
            setCameraError(
              'Camera access was blocked. Allow camera permission in your browser settings and retry, or use your device camera app.'
            );
          } else if (lastErr.name === 'NotFoundError' || lastErr.name === 'DevicesNotFoundError') {
            setCameraError(
              'No camera was detected on this device. Tap below to try your device camera app.'
            );
          } else if (lastErr.name === 'NotReadableError' || lastErr.name === 'TrackStartError') {
            setCameraError(
              'Your camera is currently busy in another app. Close it and tap Retry camera.'
            );
          } else {
            setCameraError('Could not start the camera. Tap Retry or use your device camera app.');
          }
        } else {
          setCameraError('Could not start the camera. Tap Retry or use your device camera app.');
        }
        return;
      }

      streamRef.current = stream;

      const activeTrack = stream.getVideoTracks()[0];
      const settings = activeTrack?.getSettings?.();
      if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
        setFacingMode(settings.facingMode);
      } else {
        setFacingMode(targetFacing);
      }

      setState('active');

      // Check whether multiple cameras exist to show the Flip Camera button
      if (navigator.mediaDevices.enumerateDevices) {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            if (!mountedRef.current) return;
            const videoInputs = devices.filter((d) => d.kind === 'videoinput');
            setCanSwitchCamera(videoInputs.length > 1);
          })
          .catch(() => {
            // ignore enumerate errors
          });
      }
    },
    [stopStream]
  );

  // Attach stream whenever video element mounts while active
  useEffect(() => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (state === 'active' && video && stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      video.play().catch(() => {
        // autoplay may need a tap on rare browsers
      });
    }
  }, [state]);

  useEffect(() => {
    mountedRef.current = true;
    if (autoStart) {
      startCamera('environment');
    }
    return () => {
      mountedRef.current = false;
      requestSeqRef.current++;
      stopStream();
    };
  }, [autoStart, startCamera, stopStream]);

  const handleFlipCamera = () => {
    if (disabled || processing) return;
    const nextFacing: CameraFacing = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(nextFacing);
  };

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || disabled || processing || state !== 'active') return;
    setProcessing(true);
    setFlash(true);

    window.setTimeout(() => {
      if (mountedRef.current) setFlash(false);
    }, 140);

    try {
      const mirror = facingMode === 'user';
      const result = await captureVideoFrameToJpegBlob(video, mirror);
      stopStream();
      setState('idle');
      onCapture(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not capture photo. Please try again.';
      setCameraError(msg);
      onError?.(msg);
    } finally {
      if (mountedRef.current) setProcessing(false);
    }
  };

  const handleCancel = () => {
    requestSeqRef.current++;
    stopStream();
    setCameraError('');
    setState('idle');
    onCancel?.();
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setCameraError('');
    try {
      const result = await resizeImageToJpegBlob(file);
      stopStream();
      setState('idle');
      onCapture(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process captured photo.';
      setCameraError(msg);
      onError?.(msg);
    } finally {
      if (nativeCaptureRef.current) nativeCaptureRef.current.value = '';
      if (mountedRef.current) setProcessing(false);
    }
  };

  const isFound = accent === 'found';

  return (
    <div className="space-y-2.5">
      {/* Hidden native camera capture fallback (direct rear camera, no gallery prompt) */}
      <input
        ref={nativeCaptureRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleNativeCameraFile}
        disabled={disabled || processing}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      {state === 'idle' && (
        <button
          type="button"
          onClick={() => startCamera(facingMode)}
          disabled={disabled || processing}
          className={cn(
            'clay-soft flex min-h-[132px] w-full flex-col items-center justify-center gap-2 border-2 border-dashed p-5 text-center transition-all active:scale-[0.99] disabled:opacity-60',
            isFound
              ? 'border-[#f5a07a] hover:border-[#e06a3b]'
              : 'border-[#9ab7d4] hover:border-[#5a87b4]'
          )}
        >
          {processing ? (
            <>
              <Loader2 className="h-7 w-7 animate-spin text-[#5a87b4]" aria-hidden="true" />
              <span className="text-sm font-semibold text-slate-800">Saving photo…</span>
            </>
          ) : (
            <>
              <div
                className={cn(
                  'flex h-12 w-12 items-center justify-center rounded-2xl shadow-sm',
                  isFound
                    ? 'bg-[#ffe6db] text-[#cf5e2e]'
                    : 'bg-[#e3edf7] text-[#48719c]'
                )}
              >
                <Camera className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="text-sm font-semibold text-slate-900">
                Open Camera & Take Photo
              </span>
              <span className="text-xs text-slate-500">
                Snap directly from this section — auto-resized to 800px JPEG
              </span>
            </>
          )}
        </button>
      )}

      {state === 'starting' && (
        <div className="relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-[22px] bg-slate-900 text-white shadow-inner sm:aspect-[16/10]">
          <Loader2 className="h-7 w-7 animate-spin text-white/90" aria-hidden="true" />
          <p className="text-sm font-medium text-white/90">Opening camera…</p>
          <p className="px-6 text-center text-xs text-white/60">
            Allow camera access if your browser asks.
          </p>
          <button
            type="button"
            onClick={handleCancel}
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition-colors hover:bg-white/25"
            aria-label="Cancel camera"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {state === 'active' && (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[22px] bg-slate-950 shadow-lg ring-1 ring-slate-900/10 sm:aspect-[16/10]">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={cn(
              'h-full w-full object-cover',
              facingMode === 'user' && '-scale-x-100'
            )}
          />

          {/* Shutter flash feedback */}
          {flash && (
            <div
              className="pointer-events-none absolute inset-0 bg-white/80 transition-opacity"
              aria-hidden="true"
            />
          )}

          {/* Live corner frame guide */}
          <div
            className="pointer-events-none absolute inset-5 rounded-2xl border border-white/30"
            aria-hidden="true"
          />

          {/* Top controls: label + close */}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-slate-950/60 to-transparent p-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/45 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              Live Camera
            </span>

            <button
              type="button"
              onClick={handleCancel}
              aria-label="Close camera"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/50 text-white backdrop-blur-md transition-colors hover:bg-slate-950/75"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Bottom controls: Flip camera + Shutter button */}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent px-5 pb-4 pt-8">
            <div className="w-12">
              {canSwitchCamera && (
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  disabled={disabled || processing}
                  aria-label="Switch front or rear camera"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-transform hover:bg-white/30 active:scale-95"
                >
                  <SwitchCamera className="h-5 w-5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleSnap}
              disabled={disabled || processing}
              aria-label="Capture photo"
              className={cn(
                'flex h-16 w-16 items-center justify-center rounded-full border-4 border-white p-1 shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform active:scale-90 disabled:opacity-60',
                isFound ? 'bg-[#f58152]' : 'bg-[#5a87b4]'
              )}
            >
              {processing ? (
                <Loader2 className="h-6 w-6 animate-spin text-white" aria-hidden="true" />
              ) : (
                <span className="h-full w-full rounded-full bg-white" aria-hidden="true" />
              )}
            </button>

            <div className="w-12" />
          </div>
        </div>
      )}

      {state === 'error' && (
        <div className="clay-soft space-y-3 border border-amber-200 bg-amber-50/70 p-4 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="text-xs leading-relaxed text-slate-700">{cameraError}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              disabled={disabled || processing}
              className={cn(
                'flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-white transition-transform active:scale-95',
                isFound ? 'bg-[#e06a3b] hover:bg-[#cf5e2e]' : 'bg-[#5a87b4] hover:bg-[#48719c]'
              )}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry live camera</span>
            </button>
            <button
              type="button"
              onClick={() => nativeCaptureRef.current?.click()}
              disabled={disabled || processing}
              className="clay-btn flex min-h-[44px] items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold text-slate-800"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Use device camera app</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

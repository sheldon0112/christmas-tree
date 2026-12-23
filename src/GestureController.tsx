import { useEffect, useRef } from 'react';
import { GestureRecognizer, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { isHeart, type SceneState } from './gestures';

type GestureProps = {
  onGesture: (state: SceneState) => void;
  onMove: (speed: number) => void;
  debugMode: boolean;
};

export const GestureController = ({ onGesture, onMove, debugMode }: GestureProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let gestureRecognizer: GestureRecognizer;
    let requestRef: number;
    let active = true;
    let stream: MediaStream | undefined;
    let heartFrames = 0;
    let lastFrame = -1;

    const setup = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm',
        );
        if (!active) return;
        gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
        });
        if (!active) {
          gestureRecognizer.close();
          return;
        }
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
          if (!active) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play();
            predictWebcam();
          }
        }
      } catch (err) {
        console.warn('Gesture control unavailable', err);
      }
    };

    const predictWebcam = () => {
      if (gestureRecognizer && videoRef.current && canvasRef.current) {
        if (videoRef.current.videoWidth > 0 && videoRef.current.currentTime !== lastFrame) {
          lastFrame = videoRef.current.currentTime;
          const results = gestureRecognizer.recognizeForVideo(videoRef.current, Date.now());
          const ctx = canvasRef.current.getContext('2d');
          if (ctx && debugMode) {
            ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            canvasRef.current.width = videoRef.current.videoWidth;
            canvasRef.current.height = videoRef.current.videoHeight;
            if (results.landmarks)
              for (const landmarks of results.landmarks) {
                const drawingUtils = new DrawingUtils(ctx);
                drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
                  color: '#FFD700',
                  lineWidth: 2,
                });
                drawingUtils.drawLandmarks(landmarks, { color: '#FF0000', lineWidth: 1 });
              }
          } else if (ctx && !debugMode)
            ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

          if (isHeart(results.landmarks)) {
            onMove(0);
            if (++heartFrames === 4) onGesture('HEART');
          } else {
            heartFrames = 0;
            if (results.gestures.length === 1) {
              const { categoryName, score } = results.gestures[0][0];
              if (score > 0.4) {
                if (categoryName === 'Open_Palm') onGesture('CHAOS');
                if (categoryName === 'Closed_Fist') onGesture('FORMED');
              }
              const speed = (0.5 - results.landmarks[0][0].x) * 0.15;
              onMove(Math.abs(speed) > 0.01 ? speed : 0);
            } else {
              onMove(0);
            }
          }
        }
        requestRef = requestAnimationFrame(predictWebcam);
      }
    };
    setup();
    return () => {
      active = false;
      cancelAnimationFrame(requestRef);
      stream?.getTracks().forEach((track) => track.stop());
      gestureRecognizer?.close();
    };
  }, [onGesture, onMove, debugMode]);

  return (
    <>
      <video
        ref={videoRef}
        style={{
          opacity: debugMode ? 0.6 : 0,
          position: 'fixed',
          top: 0,
          right: 0,
          width: debugMode ? '320px' : '1px',
          zIndex: debugMode ? 100 : -1,
          pointerEvents: 'none',
          transform: 'scaleX(-1)',
        }}
        playsInline
        muted
        autoPlay
      />
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: debugMode ? '320px' : '1px',
          height: debugMode ? 'auto' : '1px',
          zIndex: debugMode ? 101 : -1,
          pointerEvents: 'none',
          transform: 'scaleX(-1)',
        }}
      />
    </>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  renderSceneToCanvas,
  renderTitleCardToCanvas,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from '../engine/ditherRenderer';
import { SceneContent, StoryProject, TitleCardData } from '../types/story';

interface StageCanvasProps {
  mode: 'scene' | 'title';
  sceneData?: SceneContent;
  titleData?: TitleCardData;
  project?: Pick<StoryProject, 'localAssets'>;
  revealedChars?: number;
  resolvedText?: string;
  transparentTitle?: boolean;
  className?: string;
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  mode,
  sceneData,
  titleData,
  project,
  revealedChars,
  resolvedText,
  transparentTitle = false,
  className = '',
  canvasRef: externalRef,
}) => {
  const internalRef = useRef<HTMLCanvasElement | null>(null);
  const ref = externalRef ?? internalRef;
  const [assetVersion, setAssetVersion] = useState(0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    if (mode === 'title' && titleData) {
      renderTitleCardToCanvas(canvas, titleData, transparentTitle);
      return;
    }

    if (mode === 'scene' && sceneData) {
      renderSceneToCanvas(canvas, sceneData, {
        project,
        revealedChars,
        resolvedText,
        onAssetLoad: () => setAssetVersion((v) => v + 1),
      });
    }
  }, [
    mode,
    sceneData,
    titleData,
    project,
    revealedChars,
    resolvedText,
    transparentTitle,
    assetVersion,
    ref,
  ]);

  return (
    <canvas
      ref={ref}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      className={className}
      style={{
        width: '100%',
        height: 'auto',
        aspectRatio: '16 / 9',
        display: 'block',
        background: transparentTitle ? 'transparent' : '#000000',
      }}
    />
  );
};

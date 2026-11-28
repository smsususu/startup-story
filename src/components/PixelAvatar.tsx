import { useEffect, useRef } from 'react';
import { getCharacterSprite } from '../game/pixelArt';
import { PixelAppearance } from '../game/types';

interface PixelAvatarProps {
  appearance: PixelAppearance;
  isFounder?: boolean;
  tired?: boolean;
  size?: number;
  className?: string;
}

export function PixelAvatar({
  appearance,
  isFounder = false,
  tired = false,
  size = 44,
  className = '',
}: PixelAvatarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 32, 32);
    const sprite = getCharacterSprite(appearance, 'idle', 0, isFounder, false, tired);
    ctx.drawImage(sprite, 0, 0);
  }, [appearance, isFounder, tired]);

  return (
    <canvas
      ref={canvasRef}
      width={32}
      height={32}
      style={{ width: size, height: size }}
      className={`pixelated shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

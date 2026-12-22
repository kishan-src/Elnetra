interface SpriteCropProps {
  href: string;
  x0: number;
  y0: number;
  w: number;
  h: number;
  sheetW: number;
  sheetH: number;
  className?: string;
}

/**
 * Nested inline SVG cropper ensuring nothing outside the sprite box can ever render.
 */
export function SpriteCrop({
  href,
  x0,
  y0,
  w,
  h,
  sheetW,
  sheetH,
  className,
}: SpriteCropProps) {
  const vb = `${x0} ${y0} ${w} ${h}`;
  return (
    <svg viewBox={vb} aria-hidden="true" className={className}>
      <svg x={x0} y={y0} width={w} height={h} viewBox={vb}>
        <image href={href} width={sheetW} height={sheetH} />
      </svg>
    </svg>
  );
}

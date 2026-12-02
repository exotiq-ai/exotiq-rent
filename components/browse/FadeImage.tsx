'use client';

import Image, { type ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { demoPhotoBlur } from './demoPhotoBlur';

/**
 * Demo 2026-12-02 (owner: "best in class animations"): a photo that settles in once it has
 * loaded, a fade with a slight zoom-out, instead of popping in line by line.
 *
 * Never hidden by default: the server renders it visible, and only an image that is still
 * loading when the page hydrates is held back and faded in on its load event. A photo that
 * arrived first (cached, or before the script ran) just shows. Without JavaScript nothing is
 * hidden. The wrapper fills its positioned parent, so `fill` images keep their own classes
 * (hover zoom included). Reduced motion: app/globals.css collapses the transition to instant.
 */
export function FadeImage({ wrapperClassName = '', onLoad, ...props }: ImageProps & { wrapperClassName?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'loaded'>('idle');
  useEffect(() => {
    const image = ref.current;
    if (image && !(image.complete && image.naturalWidth > 0)) setState((current) => (current === 'loaded' ? current : 'loading'));
  }, []);
  // Demo photos have a colour preview: it paints with the page, so the card is never an empty box.
  const preview = typeof props.src === 'string' ? demoPhotoBlur[props.src] : undefined;
  return (
    <>
      {preview && <span aria-hidden className="absolute inset-0 block bg-cover bg-center" style={{ backgroundImage: `url("${preview}")` }} />}
    <span className={`photo-settle absolute inset-0 block ${wrapperClassName}`} data-state={state}>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt arrives in props and next/image requires it */}
      <Image
        ref={ref}
        {...props}
        onLoad={(event) => {
          setState('loaded');
          onLoad?.(event);
        }}
      />
    </span>
    </>
  );
}

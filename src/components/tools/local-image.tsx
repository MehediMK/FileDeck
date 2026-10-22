'use client';

import { useEffect, useRef, type CSSProperties } from 'react';

type LocalImageProps = {
  file: File;
  alt: string;
  className?: string;
  style?: CSSProperties;
};

/** Shows a local image without uploading it or leaking an object URL. */
export function LocalImage({ file, alt, className, style }: LocalImageProps) {
  const imageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = imageRef.current;
    if (image) image.src = url;
    return () => {
      if (image) image.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={imageRef} alt={alt} className={className} style={style} draggable={false} />
  );
}

"use client";

import { useState } from "react";
import Image from "next/image";

interface ResponsiveImageProps {
  src: string;
  alt: string;
}

export default function ResponsiveImage({ src, alt }: ResponsiveImageProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  return (
    <div className={"flex justify-center"}>
      <Image
        src={src}
        alt={alt}
        width={size.width || 1600}
        height={size.height || 900}
        className="h-auto max-w-full"
        onLoad={(event) => {
          const img = event.currentTarget;
          setSize({
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        }}
        unoptimized={true}
      />
    </div>
  );
}

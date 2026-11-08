"use client";
import Image from "next/image";
import { useState } from "react";
export default function BookCover({
  src,
  title,
  fallback,
}: {
  src: string;
  title: string;
  fallback: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative h-60 w-40 shrink-0 bg-muted rounded flex items-center justify-center text-muted-foreground text-sm">
      {src && !failed ? (
        <Image
          src={src}
          alt={title}
          fill
          sizes="160px"
          className="object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{fallback}</span>
      )}
    </div>
  );
}

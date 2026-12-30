import type { ReactNode } from "react";
import { useResolvedImageUrl } from "@/hooks/useResolvedImageUrl";

type AuthenticatedImageProps = {
  src: string;
  alt: string;
  className?: string;
  loading?: "eager" | "lazy";
  decoding?: "sync" | "async" | "auto";
  fallback?: ReactNode;
};

export function AuthenticatedImage({ src, alt, className, loading, decoding, fallback = null }: AuthenticatedImageProps) {
  const resolvedSrc = useResolvedImageUrl(src);

  if (!resolvedSrc) return <>{fallback}</>;
  return <img src={resolvedSrc} alt={alt} className={className} loading={loading} decoding={decoding} />;
}

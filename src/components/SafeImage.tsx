import { useEffect, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  compact?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-48 object-cover',
  fallbackLabel = 'ไม่สามารถโหลดรูปภาพได้',
  compact = false,
}: SafeImageProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(
    src ? 'loading' : 'error'
  );

  useEffect(() => {
    if (!src) {
      setStatus('error');
    } else {
      setStatus('loading');
    }
  }, [src]);

  if (!src || status === 'error') {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-slate-100 border border-slate-200 text-slate-500 rounded-lg text-center px-3 ${
          compact ? 'py-2' : 'py-6 min-h-[120px]'
        } ${className}`}
        role="img"
        aria-label={fallbackLabel}
      >
        <ImageOff className={compact ? 'w-4 h-4 mb-1 text-slate-400' : 'w-6 h-6 mb-1.5 text-slate-400'} />
        <span className={compact ? 'text-[11px] font-medium' : 'text-xs font-medium'}>
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg bg-slate-100">
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100 text-slate-400">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      )}
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={`${className} transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

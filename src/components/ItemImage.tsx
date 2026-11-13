import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  CreditCard,
  BookOpen,
  KeyRound,
  Briefcase,
  Watch,
  Shirt,
  Droplets,
  Glasses,
  Package,
} from 'lucide-react';

interface ItemImageProps {
  src?: string | null;
  alt: string;
  categoryName?: string;
  className?: string;
}

function getCategoryIcon(categoryName?: string) {
  const name = (categoryName || '').toLowerCase();
  if (name.includes('electronic')) return Smartphone;
  if (name.includes('document') || name.includes('id')) return CreditCard;
  if (name.includes('book') || name.includes('stationery')) return BookOpen;
  if (name.includes('key') || name.includes('access')) return KeyRound;
  if (name.includes('bag') || name.includes('backpack')) return Briefcase;
  if (name.includes('watch') || name.includes('jewel')) return Watch;
  if (name.includes('cloth') || name.includes('apparel')) return Shirt;
  if (name.includes('bottle') || name.includes('lunch')) return Droplets;
  if (name.includes('eyewear') || name.includes('glass')) return Glasses;
  return Package;
}

export const ItemImage: React.FC<ItemImageProps> = ({
  src,
  alt,
  categoryName,
  className = 'w-full h-full object-cover',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const Icon = getCategoryIcon(categoryName);

  if (!src || hasError) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50/70 flex flex-col items-center justify-center p-4 text-center select-none">
        <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-indigo-600 mb-2">
          <Icon className="w-5 h-5" />
        </div>
        <span className="text-[11px] font-medium text-slate-600 line-clamp-1 max-w-[180px]">
          {categoryName || 'Campus Property'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setHasError(true)}
    />
  );
};

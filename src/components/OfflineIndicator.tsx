import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../utils/i18n';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { isEn, tr } = useI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print fixed bottom-4 ${isEn ? 'right-4' : 'left-4'} z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg`}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>
        {tr(
          'حالت آفلاین — تمام محاسبات و داده‌های ذخیره شده در دسترس است',
          'Offline Mode — All local calculations and saved project data remain active'
        )}
      </span>
    </div>
  );
};

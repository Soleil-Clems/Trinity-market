import { useState } from 'react';
import { useHorloge } from '@/shared/useHorloge';

export function useAttente() {
  const [jusqua, setJusqua] = useState(0);
  const maintenant = useHorloge(1000);
  const restant = maintenant && jusqua ? Math.max(0, Math.ceil((jusqua - maintenant.getTime()) / 1000)) : 0;
  return {
    restant,
    bloque: restant > 0,
    bloquer: (secondes) => setJusqua(Date.now() + (secondes || 60) * 1000),
  };
}

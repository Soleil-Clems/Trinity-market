import { useEffect } from 'react';
import { useRouter } from 'next/router';

export default function RetourConnexion() {
  const router = useRouter();

  useEffect(() => {
    if (router.isReady) router.replace({ pathname: '/', query: router.query });
  }, [router]);

  return null;
}

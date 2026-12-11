import { authFetch } from './firebase';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function subscribeToWebPush(): Promise<{ ok: boolean; reason?: string }> {
  if (!isPushSupported()) {
    return {
      ok: false,
      reason: 'Este navegador no soporta notificaciones push en segundo plano. Instala la app en tu pantalla de inicio.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      reason: 'No se concedió el permiso de notificaciones en el navegador.',
    };
  }

  const reg = await navigator.serviceWorker.ready;
  const keyRes = await authFetch('/api/push/vapid-public-key');
  if (!keyRes.ok) {
    return { ok: false, reason: 'No se pudo obtener la llave de notificaciones del servidor.' };
  }
  const { publicKey } = (await keyRes.json()) as { publicKey: string };

  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });
  }

  const saveRes = await authFetch('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  });

  if (!saveRes.ok) {
    return { ok: false, reason: 'No se pudo guardar la suscripción en el servidor.' };
  }

  return { ok: true };
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  const endpoint = sub?.endpoint;
  if (sub) {
    await sub.unsubscribe();
  }
  await authFetch('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}

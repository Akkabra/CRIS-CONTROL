import { authFetch, isEmbeddedIframe } from './firebase';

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

export function getBrowserPushPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

async function getServiceWorkerReadyWithTimeout(
  timeoutMs = 6000,
): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;

  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;

  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    }),
  ]);
}

export async function subscribeToWebPush(): Promise<{
  ok: boolean;
  reason?: string;
  needsDirectTab?: boolean;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      reason:
        'Este navegador no soporta notificaciones push en segundo plano. Instala la app o ábrela en Chrome, Edge o Safari (en iPhone desde pantalla de inicio).',
    };
  }

  if (Notification.permission === 'denied') {
    return {
      ok: false,
      reason:
        'Las notificaciones están bloqueadas en este navegador. Toca el icono junto a la dirección web y permite las notificaciones para Cris Control.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission !== 'granted') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted') {
    const inIframe = isEmbeddedIframe();
    return {
      ok: false,
      needsDirectTab: inIframe,
      reason: inIframe
        ? 'La vista previa bloquea el permiso de notificaciones. Abre la app en una pestaña directa del navegador para activarlas.'
        : permission === 'denied'
          ? 'Permiso denegado en el navegador. Activa las notificaciones desde el candado de la barra de direcciones.'
          : 'No se concedió el permiso de notificaciones en el navegador.',
    };
  }

  const reg = await getServiceWorkerReadyWithTimeout();
  if (!reg) {
    const inIframe = isEmbeddedIframe();
    return {
      ok: false,
      needsDirectTab: inIframe,
      reason: inIframe
        ? 'El servicio en segundo plano requiere abrir la app en una pestaña directa del navegador.'
        : 'El servicio de notificaciones aún está cargando. Recarga la página e intenta de nuevo.',
    };
  }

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
  } else {
    // Re-subscribe cleanly if VAPID key changed
    try {
      const saveRes = await authFetch('/api/push/subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      if (saveRes.ok) {
        return { ok: true };
      }
    } catch {
      // Fallback to fresh subscribe below
    }
    await subscription.unsubscribe().catch(() => undefined);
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
  const reg = await getServiceWorkerReadyWithTimeout(3000);
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  const endpoint = sub?.endpoint;
  if (sub) {
    await sub.unsubscribe();
  }
  await authFetch('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
}

export async function triggerPushTest(childName: string): Promise<{
  ok: boolean;
  mode: 'webpush' | 'local' | 'error';
  message: string;
  needsRefresh?: boolean;
  needsDirectTab?: boolean;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      mode: 'error',
      message:
        'Este navegador no admite notificaciones push. En iPhone guarda primero la app en tu pantalla de inicio.',
    };
  }

  if (Notification.permission === 'denied') {
    return {
      ok: false,
      mode: 'error',
      message:
        'Las notificaciones están bloqueadas en este navegador. Habilítalas desde los permisos del sitio en la barra de direcciones.',
    };
  }

  let subscribedNow = false;
  if (Notification.permission === 'default') {
    const subResult = await subscribeToWebPush();
    if (!subResult.ok) {
      return {
        ok: false,
        mode: 'error',
        message: subResult.reason || 'Primero activa el permiso de notificaciones.',
        needsDirectTab: subResult.needsDirectTab,
      };
    }
    subscribedNow = true;
  }

  const res = await authFetch('/api/push/test', {
    method: 'POST',
    body: JSON.stringify({ childName }),
  });
  const data = (await res.json().catch(() => ({}))) as { pushed?: boolean; error?: string };
  if (!res.ok) {
    return {
      ok: false,
      mode: 'error',
      message: data.error || 'No se pudo enviar la notificación de prueba.',
      needsRefresh: subscribedNow,
    };
  }

  if (data.pushed) {
    return {
      ok: true,
      mode: 'webpush',
      message:
        '¡Alerta push enviada! Revisa la notificación instantánea que acaba de llegar a tu navegador.',
      needsRefresh: subscribedNow,
    };
  }

  // Permission is granted, try syncing subscription and retrying once
  if (Notification.permission === 'granted') {
    const syncRes = await subscribeToWebPush();
    if (syncRes.ok) {
      subscribedNow = true;
      const retryRes = await authFetch('/api/push/test', {
        method: 'POST',
        body: JSON.stringify({ childName }),
      });
      const retryData = (await retryRes.json().catch(() => ({}))) as { pushed?: boolean };
      if (retryRes.ok && retryData.pushed) {
        return {
          ok: true,
          mode: 'webpush',
          message:
            '¡Listo! Activamos tu navegador y enviamos la alerta push de prueba.',
          needsRefresh: true,
        };
      }
    }

    try {
      new Notification(`💊 Alerta instantánea · ${childName}`, {
        body: `Así recibirán papá y mamá las alertas de medicamentos de ${childName}.`,
        icon: '/pwa-192x192.png',
      });
      return {
        ok: true,
        mode: 'local',
        message:
          'Mostramos una alerta local en este navegador. Para recibirlas en segundo plano, ábrela en una pestaña directa.',
        needsRefresh: subscribedNow,
        needsDirectTab: isEmbeddedIframe(),
      };
    } catch {
      // Ignore Notification constructor error in restricted context
    }
  }

  return {
    ok: false,
    mode: 'error',
    message: 'Primero toca "Activar notificaciones push" para registrar este navegador.',
    needsDirectTab: isEmbeddedIframe(),
  };
}

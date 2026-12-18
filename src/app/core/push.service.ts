import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';

/** Set by scripts/apk.sh when android/app/google-services.json is there. Without it registering crashes the app. */
declare const PUSH_ENABLED: boolean | undefined;

/** The server names it in every notification. */
const CHANNEL = { id: 'messages', name: 'Messages', importance: 4 } as const;

/** Lets the server notify this phone while the app is closed (ADR 0002). */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly api = inject(ApiService);
  private listening = false;

  /** This build can receive notifications. */
  public readonly available = Capacitor.isNativePlatform() && typeof PUSH_ENABLED !== 'undefined' && PUSH_ENABLED;

  /** After signing in: asks for the permission once and tells the server how to reach this phone. */
  public async start(): Promise<void> {
    if (!this.available) return;
    try {
      const { receive } = await PushNotifications.requestPermissions();
      if (receive !== 'granted') return;
      if (Capacitor.getPlatform() === 'android') await PushNotifications.createChannel(CHANNEL);
      if (!this.listening) {
        this.listening = true;
        // Also called later, when Firebase replaces the token.
        await PushNotifications.addListener('registration', ({ value }) => void this.tellServer(value));
        await PushNotifications.addListener('registrationError', ({ error }) => {
          console.error('push registration failed:', error);
        });
      }
      await PushNotifications.register();
    } catch (error) {
      console.error('push is not available:', error); // the chat works without it
    }
  }

  /** What was notified about is on the screen now. */
  public async clear(): Promise<void> {
    if (this.available) await PushNotifications.removeAllDeliveredNotifications();
  }

  private async tellServer(token: string): Promise<void> {
    await this.api.post('/api/push-token', { token }).catch((error: unknown) => {
      console.error('the server did not take the push token:', error);
    });
  }
}

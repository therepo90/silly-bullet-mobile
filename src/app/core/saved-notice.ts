import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { OriginalStore, type SavedFile } from './original-store';

const CHANNEL = { id: 'saved', name: 'Saved files', importance: 3 } as const;
const MAX_ID = 2 ** 31 - 1; // Android keeps ids in an int

/** Android's notification about a saved file; a tap opens the file, also when the app was closed in the meantime. */
@Injectable({ providedIn: 'root' })
export class SavedNotice {
  private readonly store = inject(OriginalStore);

  /** Once, when the app starts: the tap may be what started it. */
  public async listen(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
      const { saved } = (notification.extra ?? {}) as { saved?: SavedFile };
      if (saved === undefined) return;
      this.store.openSaved(saved).catch((error: unknown) => {
        console.error('cannot open the saved file:', error);
      });
    });
  }

  public async show(name: string, saved: SavedFile): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    // Refused: the message inside the app has to do.
    if ((await LocalNotifications.requestPermissions()).display !== 'granted') return;
    if (Capacitor.getPlatform() === 'android') await LocalNotifications.createChannel(CHANNEL);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Math.random() * MAX_ID),
          title: name,
          body: `Saved in ${saved.place}. Tap to open.`,
          channelId: CHANNEL.id,
          isExactNotification: false, // exact is the default and opens Android's "Alarms & reminders" settings
          extra: { saved },
        },
      ],
    });
  }
}

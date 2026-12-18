import { Component, effect, inject, untracked } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { IonApp, IonRouterOutlet, NavController, Platform } from '@ionic/angular/standalone';
import { PATH } from './app.routes';
import { ChatService } from './core/chat.service';
import { PushService } from './core/push.service';
import { SavedNotice } from './core/saved-notice';
import { SessionService } from './core/session.service';

/** Below Ionic's own handlers, which close dialogs (100) and go a page back (0). */
const LEAVE_APP_PRIORITY = -1;

@Component({
  selector: 'app-root',
  template: '<ion-app><ion-router-outlet /></ion-app>',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly session = inject(SessionService);
  private readonly chat = inject(ChatService);
  private readonly push = inject(PushService);
  private readonly navigation = inject(NavController);

  public constructor() {
    // The conversation lives as long as the session, whatever page is shown.
    effect(() => {
      const signedIn = this.session.signedIn();
      untracked(() => {
        if (signedIn) {
          this.chat.start();
          void this.push.start();
        } else {
          this.chat.stop();
        }
        void this.navigation.navigateRoot(`/${signedIn ? PATH.Chat : PATH.Login}`);
      });
    });
    if (!Capacitor.isNativePlatform()) return;
    void inject(SavedNotice).listen();
    void this.push.clear();
    void App.addListener('resume', () => {
      this.chat.resume();
      void this.push.clear();
    });
    inject(Platform).backButton.subscribeWithPriority(LEAVE_APP_PRIORITY, () => void App.minimizeApp());
    void SplashScreen.hide();
  }
}

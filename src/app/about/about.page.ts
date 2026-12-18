import { Component, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
} from '@ionic/angular/standalone';
import { environment } from '../../environments/environment';
import { SAVED_PLACE } from '../core/original-store';
import { PushService } from '../core/push.service';
import { SessionService } from '../core/session.service';

/** Who made the app, and where everything sent through it is kept. */
@Component({
  selector: 'app-about',
  templateUrl: 'about.page.html',
  styleUrl: 'about.page.scss',
  imports: [IonBackButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar],
})
export class AboutPage {
  protected readonly email = inject(SessionService).email;
  protected readonly notifications = inject(PushService).available;
  protected readonly environment = environment;
  protected readonly savedPlace = SAVED_PLACE;
  protected readonly version = signal('in the browser');

  public constructor() {
    if (Capacitor.isNativePlatform()) void App.getInfo().then(({ version }) => this.version.set(version));
  }
}

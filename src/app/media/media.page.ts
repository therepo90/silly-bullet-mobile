import { Component, inject } from '@angular/core';
import {
  type InfiniteScrollCustomEvent,
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonTitle,
  IonToolbar,
  ModalController,
  type ViewWillEnter,
} from '@ionic/angular/standalone';
import { AttachmentComponent } from '../chat/attachment.component';
import type { Message } from '../core/chat.models';
import { FileKinds } from '../core/file-kind';
import { MessageFinder } from '../core/message-finder';
import { PhotoViewerComponent } from './photo-viewer.component';

/** All photos and films ever sent, newest first. The WebView fetches only those on the screen. */
@Component({
  selector: 'app-media',
  templateUrl: 'media.page.html',
  styleUrl: 'media.page.scss',
  imports: [
    AttachmentComponent,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonTitle,
    IonToolbar,
  ],
})
export class MediaPage implements ViewWillEnter {
  private readonly modals = inject(ModalController);
  protected readonly finder = new MessageFinder();

  public ionViewWillEnter(): void {
    void this.finder.start({ kind: 'media' });
  }

  /** The address of a photo that can be a tile; films and other formats show their name. */
  protected photoOf({ attachment }: Message): string | undefined {
    return attachment?.parts.length === 1 && FileKinds.isDrawable(attachment.name) ? attachment.parts[0]?.url : undefined;
  }

  protected async loadOlder(event: InfiniteScrollCustomEvent): Promise<void> {
    await this.finder.loadOlder();
    await event.target.complete();
  }

  protected async open(message: Message): Promise<void> {
    const modal = await this.modals.create({
      component: PhotoViewerComponent,
      componentProps: { photos: PhotoViewerComponent.photosOf(this.finder.matches()), startId: message.id },
    });
    await modal.present();
  }
}

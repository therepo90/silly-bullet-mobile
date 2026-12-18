import { type AfterViewInit, Component, ElementRef, Input, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { AttachmentComponent } from '../chat/attachment.component';
import type { Attachment, Message } from '../core/chat.models';
import { FileKinds } from '../core/file-kind';

interface Photo {
  readonly id: number;
  readonly url: string;
  readonly attachment: Attachment;
}

/** Photos one at a time, as big as the screen; swipe for the next one. Zooming is left to the phone's gallery. */
@Component({
  selector: 'app-photo-viewer',
  templateUrl: 'photo-viewer.component.html',
  styleUrl: 'photo-viewer.component.scss',
  imports: [AttachmentComponent, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar],
})
export class PhotoViewerComponent implements AfterViewInit {
  private readonly modals = inject(ModalController);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  // Set by ModalController before the first render, which signal inputs do not support.
  @Input({ required: true }) public photos: readonly Photo[] = [];
  @Input({ required: true }) public startId = 0;

  protected readonly current = signal<Photo | undefined>(undefined);

  public constructor() {
    addIcons({ close });
  }

  /** The photos among the messages that the WebView can show. */
  public static photosOf(messages: readonly Message[]): Photo[] {
    return messages.flatMap(({ id, attachment }) => {
      const part = attachment?.parts.length === 1 ? attachment.parts[0] : undefined;
      if (attachment === null || part === undefined || !FileKinds.isDrawable(attachment.name)) return [];
      return [{ id, url: part.url, attachment }];
    });
  }

  public ngAfterViewInit(): void {
    const index = Math.max(0, this.photos.findIndex(({ id }) => id === this.startId));
    const strip = this.host.nativeElement.querySelector<HTMLElement>('.strip');
    if (strip === null) return;
    // The strip gets its width only once the dialog is laid out.
    const observer = new ResizeObserver(() => {
      if (strip.clientWidth === 0) return;
      observer.disconnect();
      strip.scrollLeft = index * strip.clientWidth;
      this.current.set(this.photos[index]);
    });
    observer.observe(strip);
  }

  protected onScroll(event: Event): void {
    const strip = event.target as HTMLElement;
    if (this.current() !== undefined) this.current.set(this.photos[Math.round(strip.scrollLeft / strip.clientWidth)]);
  }

  protected close(): void {
    void this.modals.dismiss();
  }
}

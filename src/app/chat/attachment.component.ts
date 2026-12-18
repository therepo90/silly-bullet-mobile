import { Component, computed, inject, input, output, signal } from '@angular/core';
import { IonProgressBar, ToastController } from '@ionic/angular/standalone';
import { Capacitor } from '@capacitor/core';
import { ApiError } from '../core/api.service';
import type { Attachment } from '../core/chat.models';
import { DownloadService } from '../core/download.service';
import { FILE_KIND, FileKinds } from '../core/file-kind';
import { SavedNotice } from '../core/saved-notice';
import { FileSizePipe } from './file-size.pipe';

const TOAST_MS = 4000;

/** What of an attachment is shown: the viewer has the photo itself, the gallery no room for buttons. */
export type AttachmentParts = 'all' | 'actions' | 'file';

/**
 * A file in a message. Photos show themselves; the WebView fetches them only when they come into view. A tap opens films
 * and documents in the phone's program for them; unknown kinds can be saved or shared, never started.
 */
@Component({
  selector: 'app-attachment',
  templateUrl: 'attachment.component.html',
  styleUrl: 'attachment.component.scss',
  imports: [FileSizePipe, IonProgressBar],
})
export class AttachmentComponent {
  private readonly downloads = inject(DownloadService);
  private readonly toasts = inject(ToastController);
  private readonly notice = inject(SavedNotice);

  public readonly attachment = input.required<Attachment>();
  public readonly show = input<AttachmentParts>('all');
  /** The photo was tapped. */
  public readonly photoOpened = output();

  protected readonly broken = signal(false);
  protected readonly received = signal<number | undefined>(undefined);
  /** The address of a photo the WebView can show by itself: stored in one piece, in a format it knows. */
  protected readonly photo = computed(() => {
    const { name, parts } = this.attachment();
    return !this.broken() && parts.length === 1 && FileKinds.isDrawable(name) ? parts[0]?.url : undefined;
  });
  protected readonly film = computed(() => FileKinds.of(this.attachment().name) === FILE_KIND.Video);
  protected readonly progress = computed(() => (this.received() ?? 0) / Math.max(this.attachment().size, 1));

  protected open(): void {
    if (!FileKinds.isSafeToOpen(this.attachment().name)) return this.share();
    void this.run((progress) => this.downloads.open(this.attachment(), progress));
  }

  protected share(): void {
    void this.run((progress) => this.downloads.share(this.attachment(), progress));
  }

  protected save(): void {
    void this.run(async (progress) => {
      const file = await this.downloads.save(this.attachment(), progress);
      const { name } = this.attachment();
      const canOpen = FileKinds.isSafeToOpen(name) && Capacitor.isNativePlatform();
      await this.tell(`Saved in ${file.place}`, canOpen ? () => void this.downloads.openSaved(file) : undefined);
      await this.notice.show(name, file);
    });
  }

  private async run(action: (progress: (bytes: number) => void) => Promise<void>): Promise<void> {
    if (this.received() !== undefined) return;
    this.received.set(0);
    try {
      await action((bytes) => this.received.set(bytes));
    } catch (error) {
      console.error(error);
      await this.tell(error instanceof ApiError ? error.message : 'No program on this phone can do that with this file');
    } finally {
      this.received.set(undefined);
    }
  }

  private async tell(message: string, open?: () => void): Promise<void> {
    const buttons = open === undefined ? [] : [{ text: 'Open', handler: open }];
    const toast = await this.toasts.create({ message, buttons, duration: TOAST_MS, position: 'top' });
    await toast.present();
  }
}

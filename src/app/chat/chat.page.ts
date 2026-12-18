import { Component, type ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ActionSheetController,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonRouterLink,
  IonSearchbar,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ModalController,
  NavController,
  ToastController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { add, checkmark, ellipsisVertical, images, search, send } from 'ionicons/icons';
import { PATH } from '../app.routes';
import { ApiError } from '../core/api.service';
import type { Message } from '../core/chat.models';
import { ChatService } from '../core/chat.service';
import { MessageFinder } from '../core/message-finder';
import { SessionService } from '../core/session.service';
import { PhotoViewerComponent } from '../media/photo-viewer.component';
import { LongPressDirective } from './long-press.directive';
import { MessageComponent } from './message.component';
import { OutgoingComponent } from './outgoing.component';

const SEARCH_DELAY_MS = 300;
const TOAST_MS = 3000;
/** Older messages are asked for before the end is reached. */
const LOAD_OLDER_WITHIN_PX = 1200;

@Component({
  selector: 'app-chat',
  templateUrl: 'chat.page.html',
  styleUrl: 'chat.page.scss',
  imports: [
    FormsModule,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonRouterLink,
    IonSearchbar,
    IonTextarea,
    IonTitle,
    IonToolbar,
    LongPressDirective,
    MessageComponent,
    OutgoingComponent,
    RouterLink,
  ],
})
export class ChatPage {
  private readonly session = inject(SessionService);
  private readonly sheets = inject(ActionSheetController);
  private readonly modals = inject(ModalController);
  private readonly toasts = inject(ToastController);
  private readonly navigation = inject(NavController);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly mediaInput = viewChild.required<ElementRef<HTMLInputElement>>('mediaInput');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly chat = inject(ChatService);
  protected readonly finder = new MessageFinder();
  protected readonly text = signal('');
  /** The message whose text is in the composer, which then saves instead of sending. */
  protected readonly editing = signal<Message | undefined>(undefined);
  /** What was being written before the edit. */
  private draft = '';
  protected readonly searchOpen = signal(false);
  protected readonly searchText = signal('');
  protected readonly searching = computed(() => this.searchOpen() && this.searchText().trim() !== '');
  /** Newest first: the list grows upwards from the bottom. */
  protected readonly shown = computed(() => (this.searching() ? this.finder.matches() : this.chat.messages()));

  public constructor() {
    addIcons({ add, checkmark, ellipsisVertical, images, search, send });
  }

  protected send(): void {
    const edited = this.editing();
    if (edited !== undefined) {
      void this.saveEdit(edited, this.text().trim());
      return;
    }
    this.chat.sendText(this.text());
    this.text.set('');
    this.closeSearch(); // so that the sent message is seen
    this.scrollToNewest();
  }

  /** The menu of a message held with a finger. */
  protected async openMenu(message: Message): Promise<void> {
    const sheet = await this.sheets.create({
      buttons: [
        { text: 'Edit', handler: () => this.beginEdit(message) },
        ...(message.text === '' ? [] : [{ text: 'Copy text', handler: () => void this.copy(message.text) }]),
        { text: 'Delete', role: 'destructive', handler: () => void this.askToDelete(message) },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  protected endEdit(): void {
    this.editing.set(undefined);
    this.text.set(this.draft);
    this.draft = '';
  }

  private beginEdit(message: Message): void {
    if (this.editing() === undefined) this.draft = this.text();
    this.editing.set(message);
    this.text.set(message.text);
  }

  private async saveEdit(message: Message, text: string): Promise<void> {
    this.endEdit();
    try {
      await this.chat.edit(message.id, text);
    } catch (error) {
      // The text comes back, unless something else is being edited by now.
      if (this.editing() === undefined) this.beginEdit({ ...message, text });
      await this.tell(ApiError.textOf(error));
    }
  }

  private async askToDelete(message: Message): Promise<void> {
    const sheet = await this.sheets.create({
      header: 'Delete this message on all your devices?',
      buttons: [
        { text: 'Delete', role: 'destructive', handler: () => void this.erase(message) },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async erase(message: Message): Promise<void> {
    if (this.editing()?.id === message.id) this.endEdit();
    try {
      await this.chat.erase(message.id);
    } catch (error) {
      await this.tell(ApiError.textOf(error));
    }
  }

  private async copy(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    await this.tell('Copied');
  }

  private async tell(message: string): Promise<void> {
    const toast = await this.toasts.create({ message, duration: TOAST_MS, position: 'top' });
    await toast.present();
  }

  protected async attach(): Promise<void> {
    const sheet = await this.sheets.create({
      buttons: [
        // Two ways in, because Android's photo picker shows nothing but photos and films.
        { text: 'Photos and films', handler: () => this.mediaInput().nativeElement.click() },
        { text: 'Files', handler: () => this.fileInput().nativeElement.click() },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  protected sendFiles(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.chat.sendFiles([...(input.files ?? [])]);
    input.value = ''; // choosing the same file again must count as a change
    this.closeSearch();
    this.scrollToNewest();
  }

  protected onScroll(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.list().nativeElement;
    // In a reversed column the newest end is 0 and older messages are at negative positions.
    if (scrollHeight - clientHeight + scrollTop > LOAD_OLDER_WITHIN_PX) return;
    void (this.searching() ? this.finder.loadOlder() : this.chat.loadOlder());
  }

  protected toggleSearch(): void {
    if (this.searchOpen()) this.closeSearch();
    else this.searchOpen.set(true);
  }

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  protected search(text: string): void {
    this.searchText.set(text);
    clearTimeout(this.searchTimer);
    this.finder.stop();
    if (text.trim() === '') return;
    this.searchTimer = setTimeout(() => void this.finder.start({ search: text.trim() }), SEARCH_DELAY_MS);
  }

  protected async openPhoto(message: Message): Promise<void> {
    const modal = await this.modals.create({
      component: PhotoViewerComponent,
      componentProps: { photos: PhotoViewerComponent.photosOf(this.shown()), startId: message.id },
    });
    await modal.present();
  }

  protected async openAppMenu(): Promise<void> {
    const sheet = await this.sheets.create({
      header: this.session.email(),
      buttons: [
        { text: 'About', handler: () => void this.navigation.navigateForward(`/${PATH.About}`) },
        { text: 'Sign out', role: 'destructive', handler: () => void this.session.signOut() },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private closeSearch(): void {
    this.searchOpen.set(false);
    this.search('');
  }

  private scrollToNewest(): void {
    this.list().nativeElement.scrollTop = 0;
  }
}

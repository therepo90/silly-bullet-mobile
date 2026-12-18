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
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { add, images, logOutOutline, search, send } from 'ionicons/icons';
import type { Message } from '../core/chat.models';
import { ChatService } from '../core/chat.service';
import { MessageFinder } from '../core/message-finder';
import { SessionService } from '../core/session.service';
import { PhotoViewerComponent } from '../media/photo-viewer.component';
import { MessageComponent } from './message.component';
import { OutgoingComponent } from './outgoing.component';

const SEARCH_DELAY_MS = 300;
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
    MessageComponent,
    OutgoingComponent,
    RouterLink,
  ],
})
export class ChatPage {
  private readonly session = inject(SessionService);
  private readonly sheets = inject(ActionSheetController);
  private readonly modals = inject(ModalController);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly mediaInput = viewChild.required<ElementRef<HTMLInputElement>>('mediaInput');
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  protected readonly chat = inject(ChatService);
  protected readonly finder = new MessageFinder();
  protected readonly text = signal('');
  protected readonly searchOpen = signal(false);
  protected readonly searchText = signal('');
  protected readonly searching = computed(() => this.searchOpen() && this.searchText().trim() !== '');
  /** Newest first: the list grows upwards from the bottom. */
  protected readonly shown = computed(() => (this.searching() ? this.finder.matches() : this.chat.messages()));

  public constructor() {
    addIcons({ add, images, logOutOutline, search, send });
  }

  protected send(): void {
    this.chat.sendText(this.text());
    this.text.set('');
    this.closeSearch(); // so that the sent message is seen
    this.scrollToNewest();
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

  protected async signOut(): Promise<void> {
    const sheet = await this.sheets.create({
      header: this.session.email(),
      buttons: [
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

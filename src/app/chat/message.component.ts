import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import type { Message } from '../core/chat.models';
import { LinkText } from '../core/link-text';
import { SessionService } from '../core/session.service';
import { AttachmentComponent } from './attachment.component';

/** A bubble: at the right edge for this phone, at the left one for the other devices. */
@Component({
  selector: 'app-message',
  template: `
    @if (message().attachment; as attachment) {
      <app-attachment [attachment]="attachment" (photoOpened)="photoOpened.emit()" />
    }
    @if (message().text) {
      <!-- On one line: the white space of the message is shown as it is. -->
      <!-- prettier-ignore -->
      <p>@for (piece of pieces(); track $index) {@if (piece.link) {<a [href]="piece.link" target="_blank" rel="noopener">{{ piece.text }}</a>} @else {{{ piece.text }}}}</p>
    }
    <footer class="muted">{{ own() ? '' : message().deviceName + ', ' }}{{ message().createdAt | date: format()
      }}{{ message().editedAt ? ', edited' : '' }}</footer>
  `,
  styleUrl: 'bubble.scss',
  imports: [AttachmentComponent, DatePipe],
  host: { '[class.own]': 'own()' },
})
export class MessageComponent {
  private readonly session = inject(SessionService);

  public readonly message = input.required<Message>();
  public readonly photoOpened = output();

  protected readonly own = computed(() => this.message().deviceId === this.session.deviceId);
  protected readonly pieces = computed(() => LinkText.split(this.message().text));
  protected readonly format = computed(() => {
    const today = new Date(this.message().createdAt).toDateString() === new Date().toDateString();
    return today ? 'HH:mm' : 'yyyy-MM-dd HH:mm';
  });
}

import { Component, computed, inject, input } from '@angular/core';
import { IonProgressBar } from '@ionic/angular/standalone';
import type { Outgoing } from '../core/chat.models';
import { ChatService } from '../core/chat.service';
import { FileSizePipe } from './file-size.pipe';

/** A message that is being sent, or that could not be. */
@Component({
  selector: 'app-outgoing',
  template: `
    <p>{{ item().file?.name ?? item().text }}</p>
    @if (item().error; as error) {
      <footer class="error">{{ error }}</footer>
    } @else {
      @if (item().file) {
        <ion-progress-bar [value]="progress()" />
      }
      <footer class="muted">Sending… {{ item().file ? (item().file!.size | fileSize) : '' }}</footer>
    }
    <div class="actions">
      @if (item().error) {
        <button type="button" class="link" (click)="chat.retry(item().clientId)">Try again</button>
      }
      @if (item().error || item().file) {
        <button type="button" class="link" (click)="chat.discard(item().clientId)">Cancel</button>
      }
    </div>
  `,
  styleUrl: 'bubble.scss',
  imports: [FileSizePipe, IonProgressBar],
  host: { class: 'own' },
})
export class OutgoingComponent {
  protected readonly chat = inject(ChatService);

  public readonly item = input.required<Outgoing>();

  protected readonly progress = computed(() => this.item().sentBytes / Math.max(this.item().file?.size ?? 1, 1));
}

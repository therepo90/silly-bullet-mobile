import { Directive, output } from '@angular/core';

const HOLD_MS = 450;
/** A finger is never quite still; more than this is scrolling. */
const MOVE_TOLERANCE_PX = 10;

/** Reports a finger held still on the element. iOS has no `contextmenu` event for that, so it is timed here. */
@Directive({
  selector: '[appLongPress]',
  host: {
    '(pointerdown)': 'press($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'release()',
    '(contextmenu)': 'openedByMouse($event)',
    // Capturing, to come before links and buttons inside.
    '(click.capture)': 'click($event)',
  },
})
export class LongPressDirective {
  public readonly appLongPress = output();

  private timer: ReturnType<typeof setTimeout> | undefined;
  private start = { x: 0, y: 0 };
  /** Lifting the finger afterwards must not also open the photo or link under it. */
  private swallowClick = false;

  protected press({ clientX, clientY, button }: PointerEvent): void {
    this.swallowClick = false;
    if (button !== 0) return;
    this.start = { x: clientX, y: clientY };
    this.timer = setTimeout(() => {
      this.swallowClick = true;
      this.appLongPress.emit();
    }, HOLD_MS);
  }

  protected move({ clientX, clientY }: PointerEvent): void {
    if (Math.hypot(clientX - this.start.x, clientY - this.start.y) > MOVE_TOLERANCE_PX) this.release();
  }

  protected release(): void {
    clearTimeout(this.timer);
  }

  /** Android's own menu for links and photos would cover ours; a mouse opens ours with the right button. */
  protected openedByMouse(event: Event): void {
    event.preventDefault();
    if (event instanceof PointerEvent && event.pointerType === 'mouse') this.appLongPress.emit();
  }

  protected click(event: Event): void {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  }
}

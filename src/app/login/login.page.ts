import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonInput, IonSpinner } from '@ionic/angular/standalone';
import { ApiError } from '../core/api.service';
import { SIGN_IN_RESULT, SessionService } from '../core/session.service';

const STEP = {
  SignIn: 'sign_in',
  SignUp: 'sign_up',
  VerifyEmail: 'verify_email',
  RequestReset: 'request_reset',
  ResetPassword: 'reset_password',
} as const;
type Step = (typeof STEP)[keyof typeof STEP];

const SUBMIT_TEXT: Readonly<Record<Step, string>> = {
  [STEP.SignIn]: 'Sign in',
  [STEP.SignUp]: 'Create account',
  [STEP.VerifyEmail]: 'Confirm',
  [STEP.RequestReset]: 'Send the code',
  [STEP.ResetPassword]: 'Set password and sign in',
};

/** One small form that changes with the step: sign in, create an account, type the mailed code, reset a password. */
@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrl: 'login.page.scss',
  imports: [FormsModule, IonButton, IonContent, IonInput, IonSpinner],
})
export class LoginPage {
  private readonly session = inject(SessionService);

  protected readonly STEP = STEP;
  protected readonly step = signal<Step>(STEP.SignIn);
  protected readonly email = signal(this.session.email());
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly error = signal(this.session.notice());
  protected readonly busy = signal(false);

  protected readonly hasCode = computed(() => this.step() === STEP.VerifyEmail || this.step() === STEP.ResetPassword);
  protected readonly hasPassword = computed(() => this.step() !== STEP.VerifyEmail && this.step() !== STEP.RequestReset);
  protected readonly submitText = computed(() => SUBMIT_TEXT[this.step()]);
  protected readonly hint = computed(() => {
    switch (this.step()) {
      case STEP.SignIn:
        return '';
      case STEP.SignUp:
        return 'Create an account. We will send you a code to confirm your e-mail.';
      case STEP.RequestReset:
        return 'We will send you a code to set a new password.';
      case STEP.VerifyEmail:
      case STEP.ResetPassword:
        return `We have sent a code to ${this.email().trim()}. Look in spam too.`;
    }
  });

  protected show(step: Step): void {
    this.step.set(step);
    this.code.set('');
    this.error.set('');
    // The confirmation needs the password typed when registering; a reset asks for a new one.
    if (step === STEP.ResetPassword) this.password.set('');
  }

  protected async submit(): Promise<void> {
    const email = this.email().trim();
    const password = this.password();
    const code = this.code().trim();
    const missing =
      (!this.hasCode() && email === '') || (this.hasPassword() && password === '') || (this.hasCode() && code === '');
    if (missing) {
      this.error.set('Fill in every field');
      return;
    }
    await this.run(async () => {
      switch (this.step()) {
        case STEP.SignIn:
          if ((await this.session.signIn(email, password)) === SIGN_IN_RESULT.CodeNeeded) this.show(STEP.VerifyEmail);
          break;
        case STEP.SignUp:
          await this.session.signUp(email, password);
          this.show(STEP.VerifyEmail);
          break;
        case STEP.VerifyEmail:
          await this.session.verifyEmail(email, password, code);
          break;
        case STEP.RequestReset:
          await this.session.requestPasswordReset(email);
          this.show(STEP.ResetPassword);
          break;
        case STEP.ResetPassword:
          await this.session.resetPassword(email, code, password);
          break;
      }
    });
  }

  protected async sendNewCode(): Promise<void> {
    const email = this.email().trim();
    await this.run(() =>
      this.step() === STEP.VerifyEmail
        ? this.session.signUp(email, this.password())
        : this.session.requestPasswordReset(email),
    );
  }

  /** Keeps the form from being sent twice, and shows what went wrong. */
  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(ApiError.textOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}

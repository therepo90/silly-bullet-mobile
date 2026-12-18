import { Injectable, computed, inject, signal } from '@angular/core';
import { Device } from '@capacitor/device';
import { Preferences } from '@capacitor/preferences';
import { ApiError, ApiService } from './api.service';
import type { SessionAnswer } from './chat.models';

const KEY = { Token: 'token', Email: 'email', DeviceId: 'deviceId' } as const;
const EMAIL_NOT_VERIFIED = 'email_not_verified';

export const SIGN_IN_RESULT = { SignedIn: 'signed_in', CodeNeeded: 'code_needed' } as const;
export type SignInResult = (typeof SIGN_IN_RESULT)[keyof typeof SIGN_IN_RESULT];

/** Who is signed in on this phone, and the ways to change that. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly api = inject(ApiService);
  private readonly token = signal('');
  private device = { deviceId: '', deviceName: 'Phone' };

  /** Also remembered after signing out, to fill the form in. */
  public readonly email = signal('');
  public readonly signedIn = computed(() => this.token() !== '');
  /** Why the last session ended, when it was not the user's wish. */
  public readonly notice = signal('');

  public get deviceId(): string {
    return this.device.deviceId;
  }

  public constructor() {
    this.api.unauthorized.subscribe(() => {
      this.notice.set('Please sign in again.');
      void this.forget();
    });
  }

  /** Reads what was saved; runs once, before the first page. */
  public async load(): Promise<void> {
    const [token, email, savedId, info] = await Promise.all([
      Preferences.get({ key: KEY.Token }),
      Preferences.get({ key: KEY.Email }),
      Preferences.get({ key: KEY.DeviceId }),
      Device.getInfo(),
    ]);
    const deviceId = savedId.value ?? crypto.randomUUID();
    if (savedId.value === null) await Preferences.set({ key: KEY.DeviceId, value: deviceId });
    this.device = { deviceId, deviceName: info.name ?? info.model };
    this.email.set(email.value ?? '');
    this.api.setToken(token.value ?? '');
    this.token.set(token.value ?? '');
  }

  public async signIn(email: string, password: string): Promise<SignInResult> {
    try {
      await this.open('/auth/login', { email, password });
      return SIGN_IN_RESULT.SignedIn;
    } catch (error) {
      if (error instanceof ApiError && error.code === EMAIL_NOT_VERIFIED) return SIGN_IN_RESULT.CodeNeeded;
      throw error;
    }
  }

  /** Also sends a new code to an address that is registered but not confirmed yet. */
  public async signUp(email: string, password: string): Promise<void> {
    await this.api.post('/auth/register', { email, password });
  }

  public async verifyEmail(email: string, password: string, code: string): Promise<void> {
    await this.open('/auth/verify', { email, password, code });
  }

  public async requestPasswordReset(email: string): Promise<void> {
    await this.api.post('/auth/password-reset/request', { email });
  }

  public async resetPassword(email: string, code: string, password: string): Promise<void> {
    await this.open('/auth/password-reset', { email, code, password });
  }

  public async signOut(): Promise<void> {
    // Without a connection the phone still forgets the session.
    await this.api.post('/auth/logout', {}).catch(() => undefined);
    this.notice.set('');
    await this.forget();
  }

  private async open(path: string, credentials: Record<string, string>): Promise<void> {
    const { token, user } = await this.api.post<SessionAnswer>(path, { ...credentials, ...this.device });
    await Preferences.set({ key: KEY.Token, value: token });
    await Preferences.set({ key: KEY.Email, value: user.email });
    this.notice.set('');
    this.email.set(user.email);
    this.api.setToken(token);
    this.token.set(token);
  }

  private async forget(): Promise<void> {
    this.api.setToken('');
    this.token.set('');
    await Preferences.remove({ key: KEY.Token });
  }
}

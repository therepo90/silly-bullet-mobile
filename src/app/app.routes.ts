import { inject } from '@angular/core';
import { Router, type CanActivateFn, type Routes } from '@angular/router';
import { SessionService } from './core/session.service';

export const PATH = { Login: 'login', Chat: 'chat', Media: 'media', About: 'about' } as const;

const signedIn: CanActivateFn = () => inject(SessionService).signedIn() || inject(Router).parseUrl(`/${PATH.Login}`);
const signedOut: CanActivateFn = () => !inject(SessionService).signedIn() || inject(Router).parseUrl(`/${PATH.Chat}`);

export const routes: Routes = [
  {
    path: PATH.Login,
    canActivate: [signedOut],
    loadComponent: () => import('./login/login.page').then((module) => module.LoginPage),
  },
  {
    path: PATH.Chat,
    canActivate: [signedIn],
    loadComponent: () => import('./chat/chat.page').then((module) => module.ChatPage),
  },
  {
    path: PATH.Media,
    canActivate: [signedIn],
    loadComponent: () => import('./media/media.page').then((module) => module.MediaPage),
  },
  {
    path: PATH.About,
    canActivate: [signedIn],
    loadComponent: () => import('./about/about.page').then((module) => module.AboutPage),
  },
  { path: '**', redirectTo: PATH.Chat },
];

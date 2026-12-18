// Keeps Zone.js out of the callbacks of Ionic's web components.
(window as unknown as Record<string, unknown>)['__Zone_disable_customElements'] = true;

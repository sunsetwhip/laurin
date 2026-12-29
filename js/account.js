// Sign in with Google, for the version on a website of one's own. It gives the player a name and nothing else; nothing is sent anywhere by the game.
// It needs a client id: console.cloud.google.com → APIs & Services → Credentials → OAuth client ID → Web application, with the address of the
// website under "Authorized JavaScript origins". Put the id between the quotes. As long as it is empty, the button does not appear.
import { inClaude } from './net.js';
export const GOOGLE_CLIENT = '';

export function googleButton(el, named) {
  if (!GOOGLE_CLIENT || inClaude()) return; const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = () => { const id = globalThis.google?.accounts?.id; if (!id) return; id.initialize({ client_id: GOOGLE_CLIENT, callback: (r) => { try { const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))); if (p.given_name || p.name) named(p.given_name || p.name); } catch (e) { console.warn(e); } } }); id.renderButton(el, { theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', locale: 'de' }); };
  document.head.appendChild(s);
}

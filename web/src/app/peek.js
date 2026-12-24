// The iPhone app says when a picture is taken of the screen, and when it begins or ends to be filmed (ios/App/WebViewController.swift). Whatever is on top then
// tells the server, and whoever it belongs to sees it: under a snap, in the chat, in the list of who watched. A browser is told nothing about it.
import { useEffect, useRef } from 'react';
import { bus } from './state.js';

let filming = 0; const told = new Set(); // filming: which recording this is, 0 while there is none; what was told about during it is not told again
window.blinkShot = (film) => { if (film === undefined) { bus.emit('peek', false); return; } told.clear(); filming = film ? Date.now() : 0; if (film) bus.emit('peek', true); };
/** on: this is what can be seen now. what: a name for it. */
export function usePeek(on, what, tell) {
  const f = useRef(tell); f.current = tell;
  useEffect(() => { if (!on) return undefined; const say = (film) => { if (film) { if (told.has(what)) return; told.add(what); } f.current(film)?.catch?.(() => {}); }; if (filming) say(true); return bus.on('peek', say); }, [on, what]);
}

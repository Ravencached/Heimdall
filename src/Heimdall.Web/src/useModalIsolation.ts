import { useLayoutEffect, useRef } from 'preact/hooks';

// aria-hidden also covers legacy WebViews that do not implement inert.
export function useModalIsolation(ref: { current: HTMLElement | null }) {
  const opener = useRef(document.activeElement);
  useLayoutEffect(() => {
    const overlay = ref.current;
    if (!overlay?.parentElement) return;
    overlay.focus({ preventScroll: true });
    const siblings = Array.from(overlay.parentElement.children).filter((node): node is HTMLElement => node instanceof HTMLElement && node !== overlay);
    const previous = siblings.map(node => ({ node, hidden: node.getAttribute('aria-hidden'), inert: node.hasAttribute('inert') }));
    siblings.forEach(node => { node.setAttribute('aria-hidden', 'true'); node.setAttribute('inert', ''); });
    return () => { previous.forEach(({ node, hidden, inert }) => {
      if (hidden === null) node.removeAttribute('aria-hidden'); else node.setAttribute('aria-hidden', hidden);
      if (!inert) node.removeAttribute('inert');
    });
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
    };
  }, []);
}

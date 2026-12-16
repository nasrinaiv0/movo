import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const FOLLOW_DISTANCE = 80;

function scrollPane(log) {
  return /auto|scroll/.test(getComputedStyle(log).overflowY) && log.clientHeight > 0;
}

// Split views scroll the conversation independently. Phones scroll the page
// behind the composer, whose height changes as the person types.
export default function useChatReading(end, composer, message, busy, owner) {
  const following = useRef(true);
  const [away, setAway] = useState(false);
  const follow = useCallback(() => {
    following.current = true;
    setAway(false);
  }, []);
  const jump = useCallback(() => {
    const log = end.current?.parentElement;
    if (!log) return;
    follow();
    if (scrollPane(log)) log.scrollTop = log.scrollHeight - log.clientHeight;
    else if (typeof end.current.scrollIntoView === 'function') {
      end.current.scrollIntoView({ block: 'end', behavior: 'instant' });
      const cover = end.current.getBoundingClientRect().bottom - composer.current.getBoundingClientRect().top;
      if (cover > 0) window.scrollBy({ top: cover + 8, behavior: 'instant' });
    }
  }, [end, composer, follow]);

  useLayoutEffect(() => {
    follow();
    const log = end.current?.parentElement;
    if (!log) return undefined;
    const measure = () => {
      const remaining = scrollPane(log)
        ? log.scrollHeight - log.clientHeight - log.scrollTop
        : end.current.getBoundingClientRect().bottom - composer.current.getBoundingClientRect().top;
      following.current = remaining <= FOLLOW_DISTANCE;
      setAway(!following.current);
    };
    log.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      log.removeEventListener('scroll', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [end, composer, follow, owner]);

  useLayoutEffect(() => {
    if (following.current && (message || busy)) jump();
  }, [message, busy, jump]);

  return { away: away && Boolean(message), follow, jump };
}

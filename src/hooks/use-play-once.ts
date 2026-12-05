import { useEffect, useRef, useState } from "react";

// For one-shot entrance animations: `active` stays true until the page is first hidden (Next keeps it with Activity)
// or unmounted, so a revisit of a kept page shows the final state, while a freshly created page animates in full.
// Not tied to "animation ended" callbacks: recharts also fires those when a running animation is interrupted.
// The check waits a tick because React's dev double effects run a cleanup and a new setup right after each other.
export default function usePlayOnce() {
  const [played, setPlayed] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      setTimeout(() => {
        if (!mounted.current) setPlayed(true);
      });
    };
  }, []);

  return !played;
}

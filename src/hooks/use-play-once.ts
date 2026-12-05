import { useState } from "react";

// For one-shot entrance animations: `active` stays true until `markPlayed` runs (call it when the animation ends),
// so a revisit of a kept page shows the final state, while a freshly created page animates again.
export default function usePlayOnce() {
  const [played, setPlayed] = useState(false);
  return { active: !played, markPlayed: () => setPlayed(true) };
}

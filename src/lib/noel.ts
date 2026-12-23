"use client";

import { useEffect, useState } from "react";

/** null until the page is alive in the browser, then whether the Christmas look is on. */
export function useNoel(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => setOn(document.documentElement.hasAttribute("data-noel")), []);
  return on;
}

// Korta meddelanden till spelaren ("Kräver feodaltiden", "Du har avancerat till feodaltiden!").
// Controller och simuleringens händelser lägger till, Banner visar.

export interface Notice {
  text: string;
  /** Stor banderoll mitt på skärmen (epok) i stället för en liten rad. */
  big: boolean;
  at: number;
}

export const notices: Notice[] = [];

export function notify(text: string, big = false): void {
  // Samma text två gånger direkt efter varandra (dubbeltryck på en låst knapp) visas en gång.
  const last = notices[notices.length - 1];
  const now = performance.now();
  if (last && last.text === text && now - last.at < 600) return;
  notices.push({ text, big, at: now });
}

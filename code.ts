// Code de connexion des joueurs : exactement 6 chiffres (clavier numérique sur téléphone).
// Phase 1 : stocké en clair dans la maquette. Phase 2 : c'est le mot de passe Supabase (jamais stocké en clair).

export const CODE_LENGTH = 6;

/** 6 chiffres au hasard, en évitant les codes trop faciles (000000, 123456…). */
export function newCode(): string {
  for (;;) {
    const c = Array.from({ length: CODE_LENGTH }, () => Math.floor(Math.random() * 10)).join('');
    if (!isTooEasy(c)) return c;
  }
}

/** Codes refusés : tous les chiffres identiques ou suite croissante / décroissante. */
export function isTooEasy(code: string): boolean {
  if (/^(\d)\1+$/.test(code)) return true;
  const d = code.split('').map(Number);
  const up = d.every((x, i) => i === 0 || x === (d[i - 1] + 1) % 10);
  const down = d.every((x, i) => i === 0 || x === (d[i - 1] + 9) % 10);
  return up || down;
}

export function codeError(code: string): string | null {
  if (!/^\d*$/.test(code)) return 'Le code ne contient que des chiffres';
  if (code.length !== CODE_LENGTH) return `Le code fait ${CODE_LENGTH} chiffres`;
  if (isTooEasy(code)) return 'Code trop facile à deviner (ex. 111111 ou 123456)';
  return null;
}

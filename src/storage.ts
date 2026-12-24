import { LEVELS } from './core/levels';

const KEY = 'doom-runner';

export interface Save {
  /** Quantas fases estão liberadas. */
  unlocked: number;
  best: number[];
  muted: boolean;
}

const fresh = (): Save => ({ unlocked: 1, best: LEVELS.map(() => 0), muted: false });

function load(): Save {
  const save = fresh();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Save>;
    if (Number.isInteger(raw.unlocked)) save.unlocked = Math.max(1, Math.min(LEVELS.length, raw.unlocked!));
    if (Array.isArray(raw.best)) save.best = save.best.map((_, i) => Number(raw.best![i]) || 0);
    save.muted = raw.muted === true;
  } catch {
    // Sem armazenamento (navegação privada) o jogo segue sem lembrar o progresso.
  }
  return save;
}

export const save: Save = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Mesmo caso acima.
  }
}

/** Atalho para testar: abrir a página com ?fases=todas libera as dez, sem gravar. */
const unlockAll = new URLSearchParams(location.search).get('fases') === 'todas';

export const isUnlocked = (index: number): boolean => unlockAll || index < save.unlocked;

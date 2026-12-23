// Keep the original namespace so existing saved preferences survive the YVA Tools rebrand.
const keys = { favorites: 'nexus:favorites', history: 'nexus:history', theme: 'nexus:theme', largeText: 'nexus:largeText' } as const;
type Theme = 'dark' | 'light';
type Task = { id: number; text: string; done: boolean };
type StudyCard = { id: number; front: string; back: string };
type BenchRecord = { id: string; createdAt: string; equipment: string; board: string; symptom: string; readings: string; findings: string };
type FullBackup = { version: 2; favorites: string[]; history: string[]; theme: Theme; largeText: boolean; tasks: Task[]; studyCards: StudyCard[]; benchRecords: BenchRecord[] };
const dataKeys = { tasks: 'yva-productivity-tasks-v1', studyCards: 'yva-study-cards-v1', benchRecords: 'yva-tools:bench-records' } as const;

function read<T>(key: string, fallback: T): T {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; }
  catch { return fallback; }
}
function readStringList(key: string) {
  const value: unknown = read(key, []);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
function readArray<T>(key: string, isItem: (item: unknown) => item is T): T[] {
  const value: unknown = read(key, []);
  return Array.isArray(value) ? value.filter(isItem) : [];
}
const isTask = (item: unknown): item is Task => Boolean(item && typeof item === 'object' && typeof (item as Task).id === 'number' && typeof (item as Task).text === 'string' && typeof (item as Task).done === 'boolean');
const isStudyCard = (item: unknown): item is StudyCard => Boolean(item && typeof item === 'object' && typeof (item as StudyCard).id === 'number' && typeof (item as StudyCard).front === 'string' && typeof (item as StudyCard).back === 'string');
const isBenchRecord = (item: unknown): item is BenchRecord => Boolean(item && typeof item === 'object' && typeof (item as BenchRecord).id === 'string' && typeof (item as BenchRecord).createdAt === 'string' && typeof (item as BenchRecord).equipment === 'string' && typeof (item as BenchRecord).board === 'string' && typeof (item as BenchRecord).symptom === 'string' && typeof (item as BenchRecord).readings === 'string' && typeof (item as BenchRecord).findings === 'string');
function write(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
export const storage = {
  getFavorites: () => readStringList(keys.favorites),
  setFavorites: (value: string[]) => write(keys.favorites, value),
  getHistory: () => readStringList(keys.history),
  setHistory: (value: string[]) => write(keys.history, value),
  getTheme: (): Theme => { const value: unknown = read(keys.theme, 'dark'); return value === 'light' ? 'light' : 'dark'; },
  setTheme: (value: Theme) => write(keys.theme, value),
  getLargeText: () => read<boolean>(keys.largeText, false) === true,
  setLargeText: (value: boolean) => write(keys.largeText, value),
  exportData: (): FullBackup => ({ version: 2, favorites: readStringList(keys.favorites), history: readStringList(keys.history), theme: storage.getTheme(), largeText: storage.getLargeText(), tasks: readArray(dataKeys.tasks, isTask), studyCards: readArray(dataKeys.studyCards, isStudyCard), benchRecords: readArray(dataKeys.benchRecords, isBenchRecord).slice(0, 200) }),
  importData: (value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('Arquivo de preferências inválido.');
    const data = value as Record<string, unknown>;
    if ((data.version !== 1 && data.version !== 2) || !Array.isArray(data.favorites) || !Array.isArray(data.history) || (data.theme !== 'dark' && data.theme !== 'light') || typeof data.largeText !== 'boolean') throw new Error('O arquivo não contém preferências YVA Tools válidas.');
    if (data.version === 2 && (!Array.isArray(data.tasks) || !data.tasks.every(isTask) || !Array.isArray(data.studyCards) || !data.studyCards.every(isStudyCard) || !Array.isArray(data.benchRecords) || data.benchRecords.length > 200 || !data.benchRecords.every(isBenchRecord))) throw new Error('O backup contém dados de ferramentas inválidos.');
    const next = new Map<string, string>([
      [keys.favorites, JSON.stringify(data.favorites.filter((id): id is string => typeof id === 'string'))],
      [keys.history, JSON.stringify(data.history.filter((id): id is string => typeof id === 'string'))],
      [keys.theme, JSON.stringify(data.theme)],
      [keys.largeText, JSON.stringify(data.largeText)],
    ]);
    if (data.version === 2) {
      next.set(dataKeys.tasks, JSON.stringify(data.tasks));
      next.set(dataKeys.studyCards, JSON.stringify(data.studyCards));
      next.set(dataKeys.benchRecords, JSON.stringify(data.benchRecords));
    }
    const previous = new Map<string, string | null>();
    try {
      for (const key of next.keys()) previous.set(key, localStorage.getItem(key));
      for (const [key, serialized] of next) localStorage.setItem(key, serialized);
    } catch {
      for (const [key, oldValue] of previous) { try { if (oldValue === null) localStorage.removeItem(key); else localStorage.setItem(key, oldValue); } catch { /* Best effort rollback when storage is unavailable. */ } }
      throw new Error('Não foi possível salvar as preferências. O armazenamento do navegador pode estar indisponível.');
    }
  },
  clearData: () => {
    try { [...Object.values(keys), ...Object.values(dataKeys)].forEach((key) => localStorage.removeItem(key)); return true; }
    catch { return false; }
  },
};

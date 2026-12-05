import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { loadFromStorage, saveToStorage } from '@/services/appStorage';

export function usePersistentState<T>(key: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => loadFromStorage(key, fallback));

  useEffect(() => {
    saveToStorage(key, value);
  }, [key, value]);

  return [value, setValue];
}

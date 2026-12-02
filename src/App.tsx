import React, { useEffect, useState } from 'react';
import type { IslandStateSnapshot } from '../shared/types';
import { DynamicIsland } from './components/DynamicIsland';

export const App: React.FC = () => {
  const [state, setState] = useState<IslandStateSnapshot | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    if (window.islandAPI) {
      window.islandAPI.getState().then(setState);
      unsub = window.islandAPI.onStateChange(setState);
    }
    return () => {
      unsub?.();
    };
  }, []);

  if (!state) return null;

  return <DynamicIsland state={state} />;
};

export default App;

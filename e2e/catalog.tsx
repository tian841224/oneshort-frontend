import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { catalogName, useJobClasses, useMaps, useRaidTargets } from '../src/features/catalog';
import { createQueryClient } from '../src/shared/api';

function CatalogProbe() {
  const jobs = useJobClasses();
  const maps = useMaps();
  const raids = useRaidTargets();

  return (
    <>
      <h1>遊戲主檔測試</h1>
      <p>
        職業：<output aria-label="職業">{catalogName(jobs.data, 0)}</output>
      </p>
      <p>
        地圖：<output aria-label="地圖">{catalogName(maps.data, 1001)}</output>
      </p>
      <p>
        BOSS：
        <output aria-label="BOSS">
          {catalogName(raids.data, '01a23ecd-c633-7065-999b-7083917dde3e')}
        </output>
      </p>
      <p>
        組隊任務：
        <output aria-label="組隊任務">
          {catalogName(raids.data, '01a23ecd-c647-7234-ba54-08e800177607')}
        </output>
      </p>
    </>
  );
}

const app = document.getElementById('app');
if (app) {
  createRoot(app).render(
    <QueryClientProvider client={createQueryClient()}>
      <CatalogProbe />
    </QueryClientProvider>,
  );
}

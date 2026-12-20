import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../src/shared/ui/global.css';
import { Button } from '../src/shared/ui/button';
import { ResponsiveDialog } from '../src/shared/ui/dialog';

function DialogExample() {
  const [mode, setMode] = useState<'drawer' | 'sheet' | null>(null);
  return (
    <>
      {(['drawer', 'sheet'] as const).map((kind) => (
        <Button
          key={kind}
          onClick={(event) => {
            event.currentTarget.focus();
            setMode(kind);
          }}
        >
          {kind === 'drawer' ? '單層操作' : '多步驟操作'}
        </Button>
      ))}
      <ResponsiveDialog
        title="選擇職業"
        open={mode !== null}
        mode={mode ?? 'drawer'}
        onClose={() => {
          setMode(null);
        }}
        footer={<Button>套用</Button>}
      >
        {Array.from({ length: 80 }, (_, i) => (
          <p key={i}>選項 {i + 1}</p>
        ))}
      </ResponsiveDialog>
    </>
  );
}
const app = document.getElementById('app');
if (app) createRoot(app).render(<DialogExample />);

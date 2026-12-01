import { useApp } from '@/hooks/useApp';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Download, Upload, Trash2, FileJson, AlertTriangle } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { downloadJson } from '@/services/inventory';

export function InventoryImportControl() {
  const { inventory, importInventory, clearInventory } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const result = importInventory(text);
      if (result.success) {
        toast.success('Inventory imported successfully');
        setError(null);
      } else {
        setError(result.error || 'Unknown error');
        toast.error(result.error || 'Import failed');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteImport = () => {
    const result = importInventory(pasteText);
    if (result.success) {
      toast.success('Inventory imported successfully');
      setShowPaste(false);
      setPasteText('');
      setError(null);
    } else {
      setError(result.error || 'Unknown error');
      toast.error(result.error || 'Import failed');
    }
  };

  const handleExport = () => {
    if (inventory) {
      downloadJson(inventory, 'inventory.json');
      toast.success('Exported inventory.json');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleFile} className="hidden" aria-label="Import inventory JSON file" />
        <Button variant="primary" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" /> Import inventory.json
        </Button>
        <Button variant="outline" size="sm" onClick={() => setShowPaste(!showPaste)}>
          <FileJson className="h-4 w-4" /> Paste JSON
        </Button>
        {inventory && (
          <>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-4 w-4" /> Export
            </Button>
            <Button variant="danger" size="sm" onClick={() => { clearInventory(); toast.success('Imported data cleared'); }}>
              <Trash2 className="h-4 w-4" /> Clear imported data
            </Button>
          </>
        )}
      </div>

      {showPaste && (
        <div className="space-y-2">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder='Paste inventory JSON here...'
            className="w-full min-h-[120px] rounded-md border border-slate-300 p-3 text-sm font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
            aria-label="Paste inventory JSON"
          />
          <Button variant="primary" size="sm" onClick={handlePasteImport} disabled={!pasteText.trim()}>
            Import pasted JSON
          </Button>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {inventory && (
        <div className="space-y-2">
          {inventory.sample && (
            <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-semibold">SAMPLE DATA — NOT REAL AWS DATA. Replace with inventory from collect-inventory.sh before submitting.</span>
            </div>
          )}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Badge variant={inventory.sample ? 'warning' : 'success'}>
              {inventory.sample ? 'Sample data' : 'Retrieved from AWS'}
            </Badge>
            <span>Generated at: {new Date(inventory.generatedAt).toLocaleString()}</span>
            <span>· Phase: {inventory.phase}</span>
            <span>· Region: {inventory.region}</span>
          </div>
        </div>
      )}
      {!inventory && (
        <p className="text-xs text-slate-400">No inventory imported. All live statuses are UNKNOWN. Import an inventory.json after deployment to see retrieved data.</p>
      )}
    </div>
  );
}

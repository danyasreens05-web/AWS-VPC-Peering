import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-xl py-12">
      <Card>
        <CardContent className="space-y-4 p-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-slate-600">Page not found</p>
          <h1 className="text-3xl font-bold text-slate-900">404</h1>
          <p className="text-sm text-slate-700">This dashboard route does not exist. Use the navigation to return to a supported view.</p>
          <Button variant="primary" onClick={() => navigate('/')}>Go to Overview</Button>
        </CardContent>
      </Card>
    </div>
  );
}

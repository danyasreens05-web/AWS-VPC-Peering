import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from '@/hooks/useApp';
import { AppLayout } from '@/layouts/AppLayout';
import { OverviewPage } from '@/pages/OverviewPage';
import { ArchitecturePage } from '@/pages/ArchitecturePage';
import { InventoryPage } from '@/pages/InventoryPage';
import { RouteTablePage } from '@/pages/RouteTablePage';
import { SecurityGroupsPage } from '@/pages/SecurityGroupsPage';
import { DeploymentPage } from '@/pages/DeploymentPage';
import { TestingPage } from '@/pages/TestingPage';
import { TroubleshootingPage } from '@/pages/TroubleshootingPage';
import { DocumentationPage } from '@/pages/DocumentationPage';
import { CleanupPage } from '@/pages/CleanupPage';
import { SettingsPage } from '@/pages/SettingsPage';

function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/architecture" element={<ArchitecturePage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/route-tables" element={<RouteTablePage />} />
            <Route path="/security-groups" element={<SecurityGroupsPage />} />
            <Route path="/deployment" element={<DeploymentPage />} />
            <Route path="/testing" element={<TestingPage />} />
            <Route path="/troubleshooting" element={<TroubleshootingPage />} />
            <Route path="/documentation" element={<DocumentationPage />} />
            <Route path="/cleanup" element={<CleanupPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;

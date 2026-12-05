import { lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppProvider } from '@/hooks/useApp';
import { AppLayout } from '@/layouts/AppLayout';

const OverviewPage = lazy(() => import('@/pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const ArchitecturePage = lazy(() => import('@/pages/ArchitecturePage').then((module) => ({ default: module.ArchitecturePage })));
const InventoryPage = lazy(() => import('@/pages/InventoryPage').then((module) => ({ default: module.InventoryPage })));
const RouteTablePage = lazy(() => import('@/pages/RouteTablePage').then((module) => ({ default: module.RouteTablePage })));
const SecurityGroupsPage = lazy(() => import('@/pages/SecurityGroupsPage').then((module) => ({ default: module.SecurityGroupsPage })));
const DeploymentPage = lazy(() => import('@/pages/DeploymentPage').then((module) => ({ default: module.DeploymentPage })));
const TestingPage = lazy(() => import('@/pages/TestingPage').then((module) => ({ default: module.TestingPage })));
const TroubleshootingPage = lazy(() => import('@/pages/TroubleshootingPage').then((module) => ({ default: module.TroubleshootingPage })));
const DocumentationPage = lazy(() => import('@/pages/DocumentationPage').then((module) => ({ default: module.DocumentationPage })));
const CleanupPage = lazy(() => import('@/pages/CleanupPage').then((module) => ({ default: module.CleanupPage })));
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })));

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
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;

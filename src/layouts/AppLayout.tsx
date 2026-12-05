import { Suspense, useState } from 'react';
import { NavLink, useLocation, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Network, Database, Route, Shield, Rocket,
  FlaskConical, Wrench, FileText, Trash2, Settings, Menu,
  Cloud, ChevronRight
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { PLAN } from '@/config/plan';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/Dialog';
import { PageLoadingFallback } from '@/components/PageLoadingFallback';

const navGroups = [
  {
    label: 'Dashboard',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/architecture', label: 'Network Architecture', icon: Network },
      { to: '/inventory', label: 'Inventory', icon: Database },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { to: '/route-tables', label: 'Route Table Manager', icon: Route },
      { to: '/security-groups', label: 'Security Groups', icon: Shield },
    ],
  },
  {
    label: 'Deployment',
    items: [
      { to: '/deployment', label: 'Deployment Center', icon: Rocket },
      { to: '/testing', label: 'Network Testing Lab', icon: FlaskConical },
      { to: '/troubleshooting', label: 'Troubleshooting', icon: Wrench },
    ],
  },
  {
    label: 'Output',
    items: [
      { to: '/documentation', label: 'Documentation & Submission', icon: FileText },
      { to: '/cleanup', label: 'Cleanup Center', icon: Trash2 },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();

  return (
    <nav className="flex h-full flex-col bg-[#0B1220]" aria-label="Main navigation">
      <div className="flex items-center gap-3 border-b border-slate-700/50 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#FF9900]">
          <Cloud className="h-5 w-5 text-[#0B1220]" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">VPC Peering</p>
          <p className="text-xs text-slate-400 truncate">DevOps Project Dashboard</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(item.to));
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onNavigate}
                      className={cn(
                        'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                        active
                          ? 'bg-[#FF9900]/15 text-[#FF9900] font-medium'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {active && <ChevronRight className="h-3.5 w-3.5 ml-auto shrink-0" />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-700/50 px-5 py-3">
        <p className="text-[11px] text-slate-500">{PLAN.region} ({PLAN.regionName})</p>
        <p className="text-[11px] text-slate-600">Project: {PLAN.project.tagValue}</p>
      </div>
    </nav>
  );
}

export function AppLayout({ children }: { children?: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
    <div className="min-h-screen bg-[#F5F7FB]">
      <div className="flex h-screen">
        {/* Desktop sidebar */}
        <aside className="hidden md:block w-64 shrink-0 border-r border-slate-200">
          <Sidebar />
        </aside>

        {/* Main content */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Mobile top bar */}
          <header className="md:hidden flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
            <DialogTrigger asChild>
              <button className="rounded-md p-1.5 text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]" aria-label="Open navigation">
                <Menu className="h-5 w-5" />
              </button>
            </DialogTrigger>
            <span className="text-sm font-semibold text-slate-800">VPC Peering Dashboard</span>
          </header>

          <main className="flex-1 overflow-y-auto">
            <div className="dashboard-content max-w-7xl mx-auto px-4 sm:px-6 py-6">
              <Suspense fallback={<PageLoadingFallback />}>
                {children ?? <Outlet />}
              </Suspense>
            </div>
          </main>
        </div>
      </div>
      <DialogContent
        style={{ left: 0, top: 0, width: 'min(18rem, 85vw)', height: '100dvh', maxWidth: 'none', maxHeight: 'none', transform: 'none', borderRadius: 0, padding: 0 }}
        className="overflow-y-auto"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Main navigation</DialogTitle>
          <DialogDescription>Choose a dashboard page. Press Escape to close this menu.</DialogDescription>
        </DialogHeader>
        <Sidebar onNavigate={() => setDrawerOpen(false)} />
      </DialogContent>
    </div>
    </Dialog>
  );
}

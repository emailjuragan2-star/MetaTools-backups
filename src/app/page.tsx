'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/header';
import { DashboardView } from '@/components/views/dashboard-view';
import { AutomationView } from '@/components/views/automation-view';
import { SchedulerView } from '@/components/views/scheduler-view';
import { SettingsView } from '@/components/views/settings-view';
import { AdminView } from '@/components/views/admin-view';
import { LoginView } from '@/components/views/login-view';
import { useAuthStore, useUIStore, useSyncJobsStore } from '@/lib/store';
import { cn } from '@/lib/utils';

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setUser } = useAuthStore();
  const { sidebarCollapsed } = useUIStore();
  const { setSyncing, setLastSyncTime, setSyncProgress } = useSyncJobsStore();
  
  const [isSyncing, setIsSyncing] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Get current view from URL
  const currentView = searchParams.get('view') || 'dashboard';

  // Mount effect
  useEffect(() => {
    setMounted(true);
  }, []);

  // Check for saved user on mount
  useEffect(() => {
    if (!mounted) return;
    
    const savedUser = localStorage.getItem('auth-storage');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed.state?.user) {
          setUser(parsed.state.user);
        }
      } catch (e) {
        console.error('Failed to parse saved user:', e);
      }
    }
  }, [mounted, setUser]);

  // Handle refresh
  const handleRefresh = useCallback(async () => {
    if (!user || isSyncing) return;
    
    setIsSyncing(true);
    setSyncing(true);
    
    try {
      const response = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          jobType: 'campaigns',
          batchSize: 10,
        }),
      });
      
      const data = await response.json();
      
      if (data.jobId) {
        let completed = false;
        while (!completed) {
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          const statusResponse = await fetch(`/api/sync?jobId=${data.jobId}`);
          const statusData = await statusResponse.json();
          
          if (statusData.job) {
            setSyncProgress(statusData.job.processed_items, statusData.job.total_items);
            
            if (statusData.job.status === 'completed' || statusData.job.status === 'failed') {
              completed = true;
            }
          }
        }
      }
      
      setLastSyncTime(new Date());
    } catch (error) {
      console.error('Refresh error:', error);
    } finally {
      setIsSyncing(false);
      setSyncing(false);
    }
  }, [user, isSyncing, setSyncing, setLastSyncTime, setSyncProgress]);

  // Show loading during mount
  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    );
  }

  // Show login if no user
  if (!user) {
    return (
      <div className="min-h-screen bg-background">
        <LoginView onLogin={setUser} />
      </div>
    );
  }

  const renderView = () => {
    switch (currentView) {
      case 'automation':
        return <AutomationView />;
      case 'scheduler':
        return <SchedulerView />;
      case 'settings':
        return <SettingsView />;
      case 'admin':
        return <AdminView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <Sidebar />
      
      {/* Main Content */}
      <div className={cn(
        'flex-1 flex flex-col transition-all duration-300',
        sidebarCollapsed ? 'ml-[72px]' : 'ml-56'
      )}>
        {/* Header */}
        <Header onRefresh={handleRefresh} isSyncing={isSyncing} />
        
        {/* Main View */}
        <main className="flex-1 overflow-auto p-4 lg:p-5">
          {renderView()}
        </main>
        
        {/* Footer */}
        <footer className="border-t border-border py-3 px-5 bg-card/50">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>© 2026 KTools</span>
            <div className="flex items-center gap-4">
              <span>Made with ❤️ by <a href="https://t.me/albasnew" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Albas</a></span>
              <span className="text-green-500">● All systems operational</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    }>
      <HomeContent />
    </Suspense>
  );
}

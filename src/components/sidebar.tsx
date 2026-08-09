'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Settings,
  Shield,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  LogOut,
  Zap,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUIStore, useAuthStore } from '@/lib/store';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useCallback, useState } from 'react';

const navigation = [
  {
    name: 'Dashboard',
    view: 'dashboard',
    icon: LayoutDashboard,
    description: 'Overview & all features',
  },
  {
    name: 'Automation',
    view: 'automation',
    icon: Zap,
    description: 'Budget automation & scaling',
  },
  {
    name: 'Scheduler',
    view: 'scheduler',
    icon: Clock,
    description: 'Campaign ON/OFF schedule',
  },
  {
    name: 'Settings',
    view: 'settings',
    icon: Settings,
    description: 'Account & API settings',
  },
];

const adminNavigation = [
  {
    name: 'Admin',
    view: 'admin',
    icon: Shield,
    description: 'System configuration',
  },
];

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const { user, setUser } = useAuthStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentView = searchParams.get('view') || 'dashboard';
  // Check if impersonating - use lazy initial state to avoid setState in effect
  const [isImpersonating, setIsImpersonating] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('isImpersonating') === 'true';
  });
  const [originalAdminId, setOriginalAdminId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('originalAdminId');
  });

  const navigateTo = useCallback((view: string) => {
    router.push(`/?view=${view}`);
  }, [router]);

  // Switch back to admin account
  const switchBackToAdmin = async () => {
    if (!originalAdminId) return;
    
    try {
      const response = await fetch(`/api/auth?userId=${originalAdminId}`);
      const data = await response.json();
      
      if (response.ok && data.user) {
        // Clear impersonation state
        localStorage.removeItem('isImpersonating');
        localStorage.removeItem('originalAdminId');
        
        // Update user state
        setUser(data.user);
        setIsImpersonating(false);
        setOriginalAdminId(null);
        
        // Navigate to admin panel
        router.push('/?view=admin');
      }
    } catch (error) {
      console.error('Error switching back to admin:', error);
    }
  };

  const NavItem = ({ item, collapsed }: { item: typeof navigation[0]; collapsed: boolean }) => {
    const isActive = currentView === item.view;
    
    if (collapsed) {
      return (
        <TooltipProvider delayDuration={0}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => navigateTo(item.view)}
                className={cn(
                  'flex items-center justify-center p-3 rounded-lg transition-all duration-200 w-full',
                  'hover:bg-white/5',
                  isActive ? 'bg-primary/10 text-primary border border-primary/20' : 'text-muted-foreground'
                )}
              >
                <item.icon className="h-5 w-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" className="bg-card border-border">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.description}</p>
              </div>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    }

    return (
      <button
        onClick={() => navigateTo(item.view)}
        className={cn(
          'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 w-full text-left',
          'hover:bg-white/5',
          isActive ? 'bg-primary/10 text-primary border border-primary/20' : 'text-muted-foreground'
        )}
      >
        <item.icon className="h-5 w-5 flex-shrink-0" />
        <span className="font-medium">{item.name}</span>
      </button>
    );
  };

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-40 h-screen bg-sidebar border-r border-sidebar-border transition-all duration-300 flex flex-col',
        sidebarCollapsed ? 'w-[72px]' : 'w-56'
      )}
    >
      {/* Logo */}
      <div className="flex items-center justify-between h-14 px-4 border-b border-border">
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <LayoutDashboard className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-bold text-sm">FB Ads</span>
          </div>
        )}
        {sidebarCollapsed && (
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center mx-auto">
            <LayoutDashboard className="h-4 w-4 text-primary-foreground" />
          </div>
        )}
      </div>

      {/* Impersonation Banner */}
      {isImpersonating && (
        <div className={cn(
          "bg-primary/10 border-b border-primary/20 py-2",
          sidebarCollapsed ? "px-2" : "px-3"
        )}>
          {sidebarCollapsed ? (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={switchBackToAdmin}
                    className="flex items-center justify-center w-full p-2 rounded-lg hover:bg-primary/20 transition-colors"
                  >
                    <ArrowLeftRight className="h-4 w-4 text-primary" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="bg-card border-border">
                  <p className="text-sm font-medium">Back to Admin</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-primary">
                <ArrowLeftRight className="h-3.5 w-3.5" />
                <span className="font-medium">Viewing as: {user?.name || user?.email}</span>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="w-full h-7 text-xs border-primary/30 hover:bg-primary/20"
                onClick={switchBackToAdmin}
              >
                <LogOut className="h-3 w-3 mr-1" />
                Back to Admin
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto py-4 px-3">
        <nav className="space-y-1">
          {navigation.map((item) => (
            <NavItem key={item.name} item={item} collapsed={sidebarCollapsed} />
          ))}
        </nav>

        {/* Admin Section - Show if user is admin AND not impersonating */}
        {user?.role === 'admin' && !isImpersonating && (
          <div className="mt-6 pt-6 border-t border-border">
            {!sidebarCollapsed && (
              <h3 className="px-3 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Admin
              </h3>
            )}
            <nav className="space-y-1">
              {adminNavigation.map((item) => (
                <NavItem key={item.name} item={item} collapsed={sidebarCollapsed} />
              ))}
            </nav>
          </div>
        )}
      </div>

      {/* Collapse Toggle */}
      <div className="border-t border-border p-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          className="w-full justify-center text-muted-foreground hover:text-foreground hover:bg-white/5"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </Button>
      </div>
    </aside>
  );
}

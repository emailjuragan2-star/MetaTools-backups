'use client';

import { useState, useEffect, useCallback } from 'react';
import { Bell, RefreshCw, User, Settings, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuthStore, useSyncJobsStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';

interface Notification {
  id: string;
  type: 'warning' | 'success' | 'error' | 'info';
  title: string;
  message: string;
  account_name?: string;
  created_at: string;
}

interface HeaderProps {
  onRefresh?: () => void;
  isSyncing?: boolean;
}

export function Header({ onRefresh, isSyncing = false }: HeaderProps) {
  const { user, logout } = useAuthStore();
  const { lastSyncTime, syncProgress } = useSyncJobsStore();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);

  const formatLastSync = (date: Date | null) => {
    if (!date) return 'Never';
    const now = new Date();
    const diff = Math.floor((now.getTime() - new Date(date).getTime()) / 1000);
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(date).toLocaleDateString('id-ID');
  };

  const formatTimeAgo = (dateStr: string) => {
    const now = new Date();
    const date = new Date(dateStr);
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  // Fetch real notifications from API
  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;
    
    setLoadingNotifications(true);
    try {
      const response = await fetch(`/api/notifications?userId=${user.id}`);
      const data = await response.json();
      
      if (response.ok) {
        setNotifications(data.notifications || []);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setLoadingNotifications(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleLogout = () => {
    logout();
    localStorage.removeItem('auth-storage');
    window.location.href = '/';
  };

  const handleNavigate = (view: string) => {
    router.push(`/?view=${view}`);
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'warning': return '⚠️';
      case 'success': return '✅';
      case 'error': return '❌';
      default: return 'ℹ️';
    }
  };

  return (
    <header className="sticky top-0 z-30 h-12 bg-card/80 backdrop-blur-md border-b border-border">
      <div className="flex items-center justify-between h-full px-4">
        {/* Left */}
        <div className="flex items-center gap-3">
          {/* Sync Status */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
            <span>Last sync:</span>
            <span className="font-medium text-foreground">{formatLastSync(lastSyncTime)}</span>
          </div>

          {/* Sync Progress */}
          {isSyncing && syncProgress.total > 0 && (
            <div className="hidden sm:flex items-center gap-2 px-2 py-1 rounded bg-primary/10 border border-primary/20 text-xs">
              <RefreshCw className="h-3 w-3 animate-spin text-primary" />
              <span className="text-primary font-medium">
                {syncProgress.current}/{syncProgress.total}
              </span>
            </div>
          )}
        </div>

        {/* Right */}
        <div className="flex items-center gap-2">
          {/* Refresh Button */}
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            disabled={isSyncing}
            className="h-8 w-8"
          >
            <RefreshCw className={cn('h-4 w-4', isSyncing && 'animate-spin')} />
          </Button>

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 relative">
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <Badge className="absolute -top-0.5 -right-0.5 h-4 w-4 p-0 flex items-center justify-center text-[10px] bg-destructive border-0">
                    {notifications.length > 9 ? '9+' : notifications.length}
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 bg-card border-border">
              <DropdownMenuLabel className="text-xs">Notifikasi</DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-border" />
              {loadingNotifications ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  Loading...
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  Tidak ada notifikasi
                </div>
              ) : (
                notifications.slice(0, 5).map((notif) => (
                  <DropdownMenuItem key={notif.id} className="flex flex-col items-start gap-0.5 py-2 cursor-pointer">
                    <div className="flex items-center gap-2">
                      <span>{getNotificationIcon(notif.type)}</span>
                      <p className="text-xs font-medium">{notif.title}</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground ml-5">
                      {notif.account_name && `${notif.account_name} • `}{formatTimeAgo(notif.created_at)}
                    </p>
                  </DropdownMenuItem>
                ))
              )}
              {notifications.length > 0 && (
                <>
                  <DropdownMenuSeparator className="bg-border" />
                  <DropdownMenuItem 
                    className="text-center text-primary cursor-pointer text-xs"
                    onClick={() => handleNavigate('settings')}
                  >
                    Lihat semua
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 rounded-full p-0">
                <Avatar className="h-7 w-7">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-medium">
                    {user?.name?.charAt(0) || 'U'}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 bg-card border-border">
              <DropdownMenuLabel className="text-xs">
                <p className="font-medium">{user?.name || 'User'}</p>
                <p className="text-[10px] text-muted-foreground">{user?.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem 
                className="text-xs cursor-pointer"
                onClick={() => handleNavigate('dashboard')}
              >
                <User className="mr-2 h-3 w-3" />
                Dashboard
              </DropdownMenuItem>
              <DropdownMenuItem 
                className="text-xs cursor-pointer"
                onClick={() => handleNavigate('settings')}
              >
                <Settings className="mr-2 h-3 w-3" />
                Settings
              </DropdownMenuItem>
              {user?.role === 'admin' && (
                <DropdownMenuItem 
                  className="text-xs cursor-pointer"
                  onClick={() => handleNavigate('admin')}
                >
                  Dashboard Admin
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem className="text-xs text-destructive cursor-pointer" onClick={handleLogout}>
                <LogOut className="mr-2 h-3 w-3" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

'use client';

import { useState, useEffect, useCallback, memo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Switch } from '@/components/ui/switch';
import {
  TrendingUp,
  DollarSign,
  Target,
  ShoppingCart,
  RefreshCw,
  Search,
  Loader2,
  Settings,
  Database,
  Link2,
  ChevronDown,
  ChevronRight,
  CalendarIcon,
  Zap,
  Pencil,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  Play,
  Pause,
} from 'lucide-react';
import { useAuthStore, useSyncJobsStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';

// Format helpers
const formatCurrency = (value: number) => 
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);

const formatNumber = (value: number) => {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return value.toString();
};

// Stat Card Component
const StatCard = memo(function StatCard({ title, value, icon: Icon, loading }: {
  title: string;
  value: string;
  icon: React.ElementType;
  loading?: boolean;
}) {
  return (
    <Card className="border-border bg-card">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">{title}</p>
            {loading ? (
              <div className="h-6 w-20 bg-secondary/50 rounded animate-pulse mt-1" />
            ) : (
              <p className="text-xl font-bold">{value}</p>
            )}
          </div>
          <div className="p-2 rounded-lg bg-primary/10">
            <Icon className="h-4 w-4 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
});

// Sort icon component
const SortIcon = memo(function SortIcon({ column, sortBy, sortOrder }: { 
  column: string; 
  sortBy: string; 
  sortOrder: 'asc' | 'desc' | null;
}) {
  if (sortBy !== column) {
    return <ArrowUpDown className="h-3 w-3 ml-1 opacity-50" />;
  }
  return sortOrder === 'asc' 
    ? <ArrowUp className="h-3 w-3 ml-1 text-primary" />
    : <ArrowDown className="h-3 w-3 ml-1 text-primary" />;
});

export function DashboardView() {
  const { user } = useAuthStore();
  const { isSyncing, setSyncing, setLastSyncTime } = useSyncJobsStore();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [syncing, setLocalSyncing] = useState(false);
  const [editingBudget, setEditingBudget] = useState<{ type: 'campaign' | 'adset'; item: any } | null>(null);
  const [expandedAccounts, setExpandedAccounts] = useState<Set<string>>(new Set());
  
  // Sorting state
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  
  // Date filter state - default to today
  const [tempDateRange, setTempDateRange] = useState<{
    from: Date;
    to: Date;
  }>({
    from: new Date(),
    to: new Date(),
  });
  const [appliedDateRange, setAppliedDateRange] = useState<{
    from: Date;
    to: Date;
  }>({
    from: new Date(),
    to: new Date(),
  });
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  
  // Real data state
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalSpent: 0,
    totalPurchases: 0,
    avgCPR: 0,
    avgROAS: 0,
    totalPurchaseValue: 0,
    totalBalance: 0,
  });
  const [accounts, setAccounts] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [adsets, setAdsets] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [hasData, setHasData] = useState(false);
  const [hasFbCredentials, setHasFbCredentials] = useState(false);
  
  // Bulk selection state
  const [selectedCampaigns, setSelectedCampaigns] = useState<Set<string>>(new Set());
  const [bulkBudgetDialog, setBulkBudgetDialog] = useState(false);
  const [bulkBudgetValue, setBulkBudgetValue] = useState('');
  const [bulkActionLoading, setBulkActionLoading] = useState(false);

  // Fetch data from API
  const fetchData = useCallback(async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      const fromDate = format(appliedDateRange.from, 'yyyy-MM-dd');
      const toDate = format(appliedDateRange.to, 'yyyy-MM-dd');
      
      // Fetch stats with date range
      const statsRes = await fetch(`/api/stats?userId=${user.id}&from=${fromDate}&to=${toDate}`);
      const statsData = await statsRes.json();
      
      if (statsRes.ok) {
        setStats(statsData.stats || {});
        setAccounts(statsData.accounts || []);
        setCampaigns(statsData.campaigns || []);
        setAdsets(statsData.adsets || []);
        setAlerts(statsData.alerts || []);
        setHasData(statsData.hasData || false);
        
        // Debug logging
        console.log(`[Dashboard] Loaded ${statsData.accounts?.length || 0} accounts, ${statsData.campaigns?.length || 0} campaigns`);
        if (statsData.accounts?.length > 0) {
          console.log(`[Dashboard] Account IDs:`, statsData.accounts.map((a: any) => a.id));
        }
        if (statsData.campaigns?.length > 0) {
          console.log(`[Dashboard] Campaign ad_account_ids:`, [...new Set(statsData.campaigns.map((c: any) => c.ad_account_id))]);
        }
      }
      
      // Check FB credentials
      const fbRes = await fetch(`/api/fb-credentials?userId=${user.id}`);
      const fbData = await fbRes.json();
      setHasFbCredentials(fbData.hasCredentials || false);
      
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id, appliedDateRange]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handlers
  const handleSync = useCallback(async () => {
    if (!user?.id || syncing) return;
    
    setLocalSyncing(true);
    setSyncing(true);
    
    try {
      // Sync only selected accounts
      const syncRes = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          jobType: 'full_sync',
          batchSize: 10,
          syncSelectedOnly: true, // Only sync selected accounts
        }),
      });
      
      if (syncRes.ok) {
        // Refresh data
        await fetchData();
        setLastSyncTime(new Date());
      }
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      setLocalSyncing(false);
      setSyncing(false);
    }
  }, [user?.id, syncing, setSyncing, setLastSyncTime, fetchData]);

  const toggleCampaignStatus = useCallback(async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    
    // Optimistic update
    setCampaigns(prev => prev.map(c => 
      c.id === id ? { ...c, status: newStatus } : c
    ));
    
    // Call API to update - id is actually the Facebook campaign ID
    try {
      const response = await fetch('/api/campaigns', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fbCampaignId: id, status: newStatus, userId: user?.id }),
      });
      
      const result = await response.json();
      if (!response.ok) {
        console.error('Error from API:', result.error);
        // Revert on error
        setCampaigns(prev => prev.map(c => 
          c.id === id ? { ...c, status: currentStatus } : c
        ));
      }
    } catch (error) {
      console.error('Error toggling campaign:', error);
      // Revert on error
      setCampaigns(prev => prev.map(c => 
        c.id === id ? { ...c, status: currentStatus } : c
      ));
    }
  }, [user?.id]);

  const toggleAdsetStatus = useCallback(async (id: string, currentStatus: string) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    
    // Optimistic update
    setAdsets(prev => prev.map(a => 
      a.id === id ? { ...a, status: newStatus } : a
    ));
    
    // Call API to update
    try {
      await fetch('/api/adsets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adsetId: id, status: newStatus, userId: user?.id }),
      });
    } catch (error) {
      console.error('Error toggling adset:', error);
    }
  }, [user?.id]);

  const toggleAccountExpand = useCallback((accountId: string) => {
    setExpandedAccounts(prev => {
      const next = new Set(prev);
      if (next.has(accountId)) {
        next.delete(accountId);
      } else {
        next.add(accountId);
      }
      return next;
    });
  }, []);

  // Get campaigns for specific account
  const getCampaignsForAccount = useCallback((accountId: string) => {
    const result = campaigns.filter(c => c.ad_account_id === accountId);
    console.log(`[Dashboard] getCampaignsForAccount: accountId=${accountId}, found=${result.length} campaigns`);
    if (result.length > 0) {
      console.log(`[Dashboard] First campaign ad_account_id: ${result[0].ad_account_id}`);
    }
    return result;
  }, [campaigns]);

  // Get adsets for specific campaign
  const getAdsetsForCampaign = useCallback((campaignId: string) => {
    return adsets.filter(a => a.campaign_id === campaignId);
  }, [adsets]);

  // Calculate Sisa Saldo = spend_cap - amount_spent (or balance if no spend_cap)
  const calculateRemainingBalance = useCallback((acc: any) => {
    if (acc.spend_cap && acc.spend_cap > 0) {
      return acc.spend_cap - (acc.amount_spent || 0);
    }
    return acc.balance || 0;
  }, []);

  // Filter data
  const filteredAccounts = accounts.filter(a => 
    searchQuery ? a.name.toLowerCase().includes(searchQuery.toLowerCase()) : true
  );

  // Sort accounts - untuk tabel utama
  const sortAccounts = useCallback((accList: any[]) => {
    return [...accList].sort((a, b) => {
      let aVal: any, bVal: any;
      
      // Calculate totals for each account
      const aCampaigns = campaigns.filter(c => c.ad_account_id === a.id);
      const bCampaigns = campaigns.filter(c => c.ad_account_id === b.id);
      
      const aTotalSpent = aCampaigns.reduce((sum, c) => sum + (c.spent || 0), 0);
      const bTotalSpent = bCampaigns.reduce((sum, c) => sum + (c.spent || 0), 0);
      
      const aTotalPurchases = aCampaigns.reduce((sum, c) => sum + (c.purchase_count || 0), 0);
      const bTotalPurchases = bCampaigns.reduce((sum, c) => sum + (c.purchase_count || 0), 0);
      
      const aTotalPurchaseValue = aCampaigns.reduce((sum, c) => sum + (c.purchase_value || 0), 0);
      const bTotalPurchaseValue = bCampaigns.reduce((sum, c) => sum + (c.purchase_value || 0), 0);
      
      const aCPR = aTotalPurchases > 0 ? aTotalSpent / aTotalPurchases : Infinity;
      const bCPR = bTotalPurchases > 0 ? bTotalSpent / bTotalPurchases : Infinity;
      
      const aROAS = aTotalSpent > 0 ? aTotalPurchaseValue / aTotalSpent : 0;
      const bROAS = bTotalSpent > 0 ? bTotalPurchaseValue / bTotalSpent : 0;
      
      const aBalance = calculateRemainingBalance(a);
      const bBalance = calculateRemainingBalance(b);
      
      switch (sortBy) {
        case 'name':
          aVal = a.name?.toLowerCase() || '';
          bVal = b.name?.toLowerCase() || '';
          break;
        case 'status':
          aVal = a.account_status || 0;
          bVal = b.account_status || 0;
          break;
        case 'spent':
          aVal = aTotalSpent;
          bVal = bTotalSpent;
          break;
        case 'balance':
          aVal = aBalance;
          bVal = bBalance;
          break;
        case 'results':
          aVal = aTotalPurchases;
          bVal = bTotalPurchases;
          break;
        case 'cpr':
          aVal = aCPR;
          bVal = bCPR;
          break;
        case 'roas':
          aVal = aROAS;
          bVal = bROAS;
          break;
        case 'conversion':
          aVal = aTotalPurchaseValue;
          bVal = bTotalPurchaseValue;
          break;
        default:
          return 0;
      }
      
      if (typeof aVal === 'string') {
        return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
    });
  }, [sortBy, sortOrder, campaigns, calculateRemainingBalance]);

  // Sort campaigns - untuk tabel di dalam expand
  const sortCampaigns = useCallback((campList: any[]) => {
    return [...campList].sort((a, b) => {
      let aVal: any, bVal: any;
      
      switch (sortBy) {
        case 'name':
          aVal = a.name?.toLowerCase() || '';
          bVal = b.name?.toLowerCase() || '';
          break;
        case 'status':
          aVal = a.status || '';
          bVal = b.status || '';
          break;
        case 'budget':
          aVal = a.daily_budget || 0;
          bVal = b.daily_budget || 0;
          break;
        case 'spent':
          aVal = a.spent || 0;
          bVal = b.spent || 0;
          break;
        case 'results':
          aVal = a.purchase_count || 0;
          bVal = b.purchase_count || 0;
          break;
        case 'cpr':
          aVal = a.purchase_count > 0 ? (a.spent || 0) / a.purchase_count : Infinity;
          bVal = b.purchase_count > 0 ? (b.spent || 0) / b.purchase_count : Infinity;
          break;
        case 'roas':
          aVal = a.spent > 0 ? (a.purchase_value || 0) / a.spent : 0;
          bVal = b.spent > 0 ? (b.purchase_value || 0) / b.spent : 0;
          break;
        default:
          return 0;
      }
      
      if (typeof aVal === 'string') {
        return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
    });
  }, [sortBy, sortOrder]);

  // Handle sort click
  const handleSort = useCallback((column: string) => {
    if (sortBy === column) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
  }, [sortBy]);

  // Calculate totals for all filtered accounts
  const calculateTotals = useCallback(() => {
    let totalSpent = 0;
    let totalBalance = 0;
    let totalPurchases = 0;
    let totalPurchaseValue = 0;
    
    filteredAccounts.forEach(acc => {
      totalBalance += calculateRemainingBalance(acc);
      const accCampaigns = getCampaignsForAccount(acc.id);
      totalSpent += accCampaigns.reduce((sum, c) => sum + (c.spent || 0), 0);
      totalPurchases += accCampaigns.reduce((sum, c) => sum + (c.purchase_count || 0), 0);
      totalPurchaseValue += accCampaigns.reduce((sum, c) => sum + (c.purchase_value || 0), 0);
    });
    
    const avgCPR = totalPurchases > 0 ? Math.round(totalSpent / totalPurchases) : 0;
    const avgROAS = totalSpent > 0 ? (totalPurchaseValue / totalSpent).toFixed(2) : '0.00';
    
    return { totalSpent, totalBalance, totalPurchases, totalPurchaseValue, avgCPR, avgROAS };
  }, [filteredAccounts, getCampaignsForAccount, calculateRemainingBalance]);

  const totals = calculateTotals();

  // Date filter handlers
  const handleDateApply = () => {
    setAppliedDateRange(tempDateRange);
    setDatePickerOpen(false);
  };

  const handleDateCancel = () => {
    setTempDateRange(appliedDateRange);
    setDatePickerOpen(false);
  };

  // Save budget
  const saveBudget = async (newBudget: number) => {
    if (!editingBudget || !user?.id) return;
    
    try {
      if (editingBudget.type === 'campaign') {
        const response = await fetch('/api/campaigns', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            fbCampaignId: editingBudget.item.id, 
            dailyBudget: newBudget,
            userId: user.id
          }),
        });
        
        const result = await response.json();
        if (response.ok) {
          // Update local state
          setCampaigns(prev => prev.map(c => 
            c.id === editingBudget.item.id ? { ...c, daily_budget: newBudget } : c
          ));
        } else {
          console.error('Error saving budget:', result.error);
        }
      } else {
        const response = await fetch('/api/adsets', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            fbAdsetId: editingBudget.item.id, 
            dailyBudget: newBudget,
            userId: user.id
          }),
        });
        
        const result = await response.json();
        if (response.ok) {
          // Update local state
          setAdsets(prev => prev.map(a => 
            a.id === editingBudget.item.id ? { ...a, daily_budget: newBudget } : a
          ));
        } else {
          console.error('Error saving adset budget:', result.error);
        }
      }
    } catch (error) {
      console.error('Error saving budget:', error);
    }
    
    setEditingBudget(null);
  };

  // Bulk selection handlers
  const toggleCampaignSelection = useCallback((campaignId: string) => {
    setSelectedCampaigns(prev => {
      const next = new Set(prev);
      if (next.has(campaignId)) {
        next.delete(campaignId);
      } else {
        next.add(campaignId);
      }
      return next;
    });
  }, []);

  const toggleAllCampaignsInAccount = useCallback((accountId: string) => {
    const accountCampaigns = getCampaignsForAccount(accountId);
    const campaignIds = accountCampaigns.map(c => c.id);
    
    setSelectedCampaigns(prev => {
      const next = new Set(prev);
      const allSelected = campaignIds.every(id => next.has(id));
      
      if (allSelected) {
        // Deselect all
        campaignIds.forEach(id => next.delete(id));
      } else {
        // Select all
        campaignIds.forEach(id => next.add(id));
      }
      return next;
    });
  }, [getCampaignsForAccount]);

  const clearSelection = useCallback(() => {
    setSelectedCampaigns(new Set());
  }, []);

  // Bulk status toggle
  const handleBulkStatusToggle = async (newStatus: 'ACTIVE' | 'PAUSED') => {
    if (selectedCampaigns.size === 0 || !user?.id) return;
    
    setBulkActionLoading(true);
    try {
      // selectedCampaigns contains Facebook campaign IDs (from campaign.id which is fb_campaign_id)
      const bulkUpdates = Array.from(selectedCampaigns).map(fbCampaignId => ({
        fbCampaignId,
        status: newStatus
      }));

      const response = await fetch('/api/campaigns', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          bulkUpdates,
          userId: user.id
        }),
      });

      const result = await response.json();

      if (result.success) {
        // Update local state
        setCampaigns(prev => prev.map(c => 
          selectedCampaigns.has(c.id) ? { ...c, status: newStatus } : c
        ));
        clearSelection();
      }
    } catch (error) {
      console.error('Bulk status toggle error:', error);
    } finally {
      setBulkActionLoading(false);
    }
  };

  // Bulk budget update
  const handleBulkBudgetUpdate = async () => {
    if (selectedCampaigns.size === 0 || !user?.id || !bulkBudgetValue) return;
    
    setBulkActionLoading(true);
    try {
      // selectedCampaigns contains Facebook campaign IDs (from campaign.id which is fb_campaign_id)
      const bulkUpdates = Array.from(selectedCampaigns).map(fbCampaignId => ({
        fbCampaignId,
        dailyBudget: parseFloat(bulkBudgetValue)
      }));

      const response = await fetch('/api/campaigns', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          bulkUpdates,
          userId: user.id
        }),
      });

      const result = await response.json();

      if (result.success) {
        // Update local state
        setCampaigns(prev => prev.map(c => 
          selectedCampaigns.has(c.id) ? { ...c, daily_budget: parseFloat(bulkBudgetValue) } : c
        ));
        setBulkBudgetDialog(false);
        setBulkBudgetValue('');
        clearSelection();
      }
    } catch (error) {
      console.error('Bulk budget update error:', error);
    } finally {
      setBulkActionLoading(false);
    }
  };

  // Show setup prompt if no credentials
  if (!loading && !hasFbCredentials) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-6">
        <div className="p-4 rounded-full bg-primary/10">
          <Link2 className="h-12 w-12 text-primary" />
        </div>
        <div className="text-center max-w-md">
          <h2 className="text-xl font-bold mb-2">Hubungkan Facebook Ads</h2>
          <p className="text-muted-foreground text-sm mb-4">
            Untuk mulai memantau iklan Anda, silakan hubungkan akun Facebook Ads terlebih dahulu di halaman Settings.
          </p>
          <Button onClick={() => window.location.href = '/?view=settings'}>
            <Settings className="h-4 w-4 mr-2" />
            Buka Settings
          </Button>
        </div>
      </div>
    );
  }

  // Show empty state if no data yet
  if (!loading && hasFbCredentials && !hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-6">
        <div className="p-4 rounded-full bg-primary/10">
          <Database className="h-12 w-12 text-primary" />
        </div>
        <div className="text-center max-w-md">
          <h2 className="text-xl font-bold mb-2">Belum Ada Data</h2>
          <p className="text-muted-foreground text-sm mb-4">
            Sinkronkan data dari Facebook Ads untuk mulai memantau akun dan kampanye Anda.
          </p>
          <Button onClick={handleSync} disabled={syncing}>
            {syncing ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Menyinkronkan...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-2" />
                Sync Sekarang
              </>
            )}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Selamat datang, {user?.name || 'User'}!</h1>
          <p className="text-sm text-muted-foreground">Monitor & kelola iklan Facebook Anda</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {/* Date Filter */}
          <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="min-w-[180px] justify-start">
                <CalendarIcon className="h-4 w-4 mr-2" />
                {format(appliedDateRange.from, 'dd MMM', { locale: id })} - {format(appliedDateRange.to, 'dd MMM yyyy', { locale: id })}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <div className="p-3 border-b border-border">
                <Calendar
                  mode="range"
                  selected={{
                    from: tempDateRange.from,
                    to: tempDateRange.to,
                  }}
                  onSelect={(range) => {
                    if (range?.from && range?.to) {
                      setTempDateRange({ from: range.from, to: range.to });
                    }
                  }}
                  numberOfMonths={2}
                />
              </div>
              <div className="flex items-center justify-end gap-2 p-3 bg-muted/30">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={handleDateCancel}
                >
                  Batal
                </Button>
                <Button 
                  size="sm" 
                  onClick={handleDateApply}
                >
                  Terapkan
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          
          <Button size="sm" variant="outline" onClick={handleSync} disabled={syncing || loading}>
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-2 hidden sm:inline">Sync</span>
          </Button>
        </div>
      </div>

      {/* Stats Grid - Summary */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Dibelanjakan" value={formatCurrency(stats.totalSpent)} icon={DollarSign} loading={loading} />
        <StatCard title="Hasil (Purchases)" value={formatNumber(stats.totalPurchases)} icon={ShoppingCart} loading={loading} />
        <StatCard title="Avg CPR" value={formatCurrency(stats.avgCPR)} icon={Target} loading={loading} />
        <StatCard title="Avg ROAS" value={`${stats.avgROAS.toFixed(2)}x`} icon={TrendingUp} loading={loading} />
      </div>

      {/* Bulk Action Bar */}
      {selectedCampaigns.size > 0 && (
        <div className="flex items-center gap-3 p-3 bg-primary/10 border border-primary/20 rounded-lg">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">{selectedCampaigns.size} kampanye dipilih</span>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <Button 
              size="sm" 
              variant="outline"
              onClick={() => handleBulkStatusToggle('ACTIVE')}
              disabled={bulkActionLoading}
              className="h-7 text-xs"
            >
              {bulkActionLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Play className="h-3 w-3 mr-1" />}
              Hidupkan Semua
            </Button>
            <Button 
              size="sm" 
              variant="outline"
              onClick={() => handleBulkStatusToggle('PAUSED')}
              disabled={bulkActionLoading}
              className="h-7 text-xs"
            >
              {bulkActionLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Pause className="h-3 w-3 mr-1" />}
              Matikan Semua
            </Button>
            <Button 
              size="sm" 
              variant="outline"
              onClick={() => setBulkBudgetDialog(true)}
              disabled={bulkActionLoading}
              className="h-7 text-xs"
            >
              {bulkActionLoading ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Pencil className="h-3 w-3 mr-1" />}
              Edit Anggaran
            </Button>
            <Button 
              size="sm" 
              variant="ghost"
              onClick={clearSelection}
              className="h-7 text-xs"
            >
              Batal
            </Button>
          </div>
        </div>
      )}

      {/* Main Table - Ad Accounts with Campaigns */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Akun Iklan & Kampanye</CardTitle>
              <CardDescription>Klik panah untuk melihat kampanye</CardDescription>
            </div>
            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Cari akun..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-sm bg-background border-border"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
              <p className="text-muted-foreground">Memuat data...</p>
            </div>
          ) : filteredAccounts.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Database className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>Tidak ada akun ditemukan</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead 
                      className="bg-card w-[250px] cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('name')}
                    >
                      <div className="flex items-center">
                        ACCOUNT NAME
                        <SortIcon column="name" sortBy={sortBy} sortOrder={sortBy === 'name' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('status')}
                    >
                      <div className="flex items-center">
                        STATUS
                        <SortIcon column="status" sortBy={sortBy} sortOrder={sortBy === 'status' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('spent')}
                    >
                      <div className="flex items-center justify-end">
                        DIBELANJAKAN
                        <SortIcon column="spent" sortBy={sortBy} sortOrder={sortBy === 'spent' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('balance')}
                    >
                      <div className="flex items-center justify-end">
                        SISA SALDO
                        <SortIcon column="balance" sortBy={sortBy} sortOrder={sortBy === 'balance' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('results')}
                    >
                      <div className="flex items-center justify-end">
                        HASIL
                        <SortIcon column="results" sortBy={sortBy} sortOrder={sortBy === 'results' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('cpr')}
                    >
                      <div className="flex items-center justify-end">
                        CPR
                        <SortIcon column="cpr" sortBy={sortBy} sortOrder={sortBy === 'cpr' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('roas')}
                    >
                      <div className="flex items-center justify-end">
                        ROAS
                        <SortIcon column="roas" sortBy={sortBy} sortOrder={sortBy === 'roas' ? sortOrder : null} />
                      </div>
                    </TableHead>
                    <TableHead 
                      className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50"
                      onClick={() => handleSort('conversion')}
                    >
                      <div className="flex items-center justify-end">
                        KONVERSI
                        <SortIcon column="conversion" sortBy={sortBy} sortOrder={sortBy === 'conversion' ? sortOrder : null} />
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortAccounts(filteredAccounts).map((acc) => {
                    const accCampaigns = getCampaignsForAccount(acc.id);
                    const totalSpent = accCampaigns.reduce((sum, c) => sum + (c.spent || 0), 0);
                    const totalPurchases = accCampaigns.reduce((sum, c) => sum + (c.purchase_count || 0), 0);
                    const totalPurchaseValue = accCampaigns.reduce((sum, c) => sum + (c.purchase_value || 0), 0);
                    const cpr = totalPurchases > 0 ? Math.round(totalSpent / totalPurchases) : 0;
                    const roas = totalSpent > 0 ? (totalPurchaseValue / totalSpent).toFixed(2) : '0.00';
                    const isExpanded = expandedAccounts.has(acc.id);
                    const remainingBalance = calculateRemainingBalance(acc);
                    
                    return [
                      // Account Row
                      <TableRow 
                        key={`acc-${acc.id}`}
                        className="border-border hover:bg-secondary/30 cursor-pointer"
                        onClick={() => toggleAccountExpand(acc.id)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleAccountExpand(acc.id);
                              }}
                              className="p-0 m-0 bg-transparent border-none cursor-pointer hover:opacity-70"
                            >
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-primary" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-primary" />
                              )}
                            </button>
                            <span className="font-medium">{acc.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={acc.account_status === 1 ? 'badge-active' : 'badge-disabled'}>
                            {acc.account_status === 1 ? 'ACTIVE' : 'DISABLED'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-medium">{formatCurrency(totalSpent)}</TableCell>
                        <TableCell className={cn(
                          "text-right",
                          remainingBalance < 150000 && "text-red-500 font-bold"
                        )}>
                          {formatCurrency(remainingBalance)}
                        </TableCell>
                        <TableCell className="text-right text-green-500 font-medium">{totalPurchases}</TableCell>
                        <TableCell className={cn(
                          "text-right",
                          cpr >= 25000 ? "text-red-500 font-bold" : ""
                        )}>
                          {formatCurrency(cpr)}
                        </TableCell>
                        <TableCell className="text-right">
                          <span className={parseFloat(roas) >= 1 ? 'text-green-500' : 'text-red-500'}>{roas}x</span>
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(totalPurchaseValue)}</TableCell>
                      </TableRow>,
                      
                      // Campaigns Table (if expanded)
                      ...(isExpanded && accCampaigns.length > 0 ? [
                        <TableRow key={`camp-header-${acc.id}`} className="border-border bg-secondary/10">
                          <TableCell colSpan={8} className="p-0">
                            <div className="p-3 pl-10">
                              <Table>
                                <TableHeader>
                                  <TableRow className="border-border/50 hover:bg-transparent">
                                    <TableHead className="bg-secondary/30 h-8 text-xs w-10">
                                      <Checkbox
                                        checked={accCampaigns.every(c => selectedCampaigns.has(c.id))}
                                        onCheckedChange={() => toggleAllCampaignsInAccount(acc.id)}
                                        className="cursor-pointer"
                                      />
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('name')}
                                    >
                                      <div className="flex items-center">
                                        KAMPANYE
                                        <SortIcon column="name" sortBy={sortBy} sortOrder={sortBy === 'name' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs w-24 cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('status')}
                                    >
                                      <div className="flex items-center">
                                        STATUS
                                        <SortIcon column="status" sortBy={sortBy} sortOrder={sortBy === 'status' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs text-right w-32 cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('budget')}
                                    >
                                      <div className="flex items-center justify-end">
                                        ANGGARAN
                                        <SortIcon column="budget" sortBy={sortBy} sortOrder={sortBy === 'budget' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs text-right cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('spent')}
                                    >
                                      <div className="flex items-center justify-end">
                                        DIBELANJAKAN
                                        <SortIcon column="spent" sortBy={sortBy} sortOrder={sortBy === 'spent' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs text-right cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('results')}
                                    >
                                      <div className="flex items-center justify-end">
                                        HASIL
                                        <SortIcon column="results" sortBy={sortBy} sortOrder={sortBy === 'results' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs text-right cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('cpr')}
                                    >
                                      <div className="flex items-center justify-end">
                                        CPR
                                        <SortIcon column="cpr" sortBy={sortBy} sortOrder={sortBy === 'cpr' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead 
                                      className="bg-secondary/30 h-8 text-xs text-right cursor-pointer hover:bg-secondary/50"
                                      onClick={() => handleSort('roas')}
                                    >
                                      <div className="flex items-center justify-end">
                                        ROAS
                                        <SortIcon column="roas" sortBy={sortBy} sortOrder={sortBy === 'roas' ? sortOrder : null} />
                                      </div>
                                    </TableHead>
                                    <TableHead className="bg-secondary/30 h-8 text-xs text-right">KONVERSI</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {sortCampaigns(accCampaigns).map((camp) => {
                                    const campCPR = camp.purchase_count > 0 ? Math.round((camp.spent || 0) / camp.purchase_count) : 0;
                                    const campROAS = camp.spent > 0 && camp.purchase_value > 0 
                                      ? (camp.purchase_value / camp.spent).toFixed(2) 
                                      : '0.00';
                                    
                                    return (
                                      <TableRow key={`camp-${camp.id}`} className={cn(
                                        "border-border/50 hover:bg-secondary/20",
                                        selectedCampaigns.has(camp.id) && "bg-primary/5"
                                      )}>
                                        <TableCell className="w-10">
                                          <Checkbox
                                            checked={selectedCampaigns.has(camp.id)}
                                            onCheckedChange={() => toggleCampaignSelection(camp.id)}
                                            className="cursor-pointer"
                                          />
                                        </TableCell>
                                        <TableCell>
                                          <div className="flex items-center gap-2">
                                            <Zap className="h-3.5 w-3.5 text-muted-foreground" />
                                            <span className="text-sm">{camp.name}</span>
                                          </div>
                                        </TableCell>
                                        <TableCell>
                                          <div className="flex items-center gap-2">
                                            <Switch
                                              checked={camp.status === 'ACTIVE'}
                                              onCheckedChange={() => toggleCampaignStatus(camp.id, camp.status)}
                                              className="scale-75"
                                            />
                                            <span className={camp.status === 'ACTIVE' ? 'text-green-500 text-xs' : 'text-red-500 text-xs'}>
                                              {camp.status === 'ACTIVE' ? 'ON' : 'OFF'}
                                            </span>
                                          </div>
                                        </TableCell>
                                        <TableCell className="text-right">
                                          <button
                                            onClick={() => setEditingBudget({ type: 'campaign', item: camp })}
                                            className="hover:text-primary hover:underline cursor-pointer flex items-center gap-1 ml-auto"
                                          >
                                            {camp.daily_budget ? formatCurrency(camp.daily_budget) : '-'}
                                            <Pencil className="h-3 w-3 opacity-50" />
                                          </button>
                                        </TableCell>
                                        <TableCell className="text-right">{formatCurrency(camp.spent || 0)}</TableCell>
                                        <TableCell className="text-right text-green-500">{camp.purchase_count || 0}</TableCell>
                                        <TableCell className={cn(
                                          "text-right",
                                          campCPR >= 25000 ? "text-red-500 font-bold" : ""
                                        )}>
                                          {campCPR > 0 ? formatCurrency(campCPR) : '-'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                          {parseFloat(campROAS) > 0 ? (
                                            <span className={parseFloat(campROAS) >= 1 ? 'text-green-500' : 'text-red-500'}>{campROAS}x</span>
                                          ) : '-'}
                                        </TableCell>
                                        <TableCell className="text-right">{formatCurrency(camp.purchase_value || 0)}</TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </TableBody>
                              </Table>
                            </div>
                          </TableCell>
                        </TableRow>
                      ] : []),
                    ];
                  })}
                  
                  {/* Total Row */}
                  <TableRow className="border-border bg-primary/5 font-bold">
                    <TableCell>
                      <span className="font-bold">TOTAL</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="badge-active">
                        {filteredAccounts.filter(a => a.account_status === 1).length}/{filteredAccounts.length} AKTIF
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-bold">{formatCurrency(totals.totalSpent)}</TableCell>
                    <TableCell className={cn(
                      "text-right font-bold",
                      totals.totalBalance < 150000 && "text-red-500"
                    )}>
                      {formatCurrency(totals.totalBalance)}
                    </TableCell>
                    <TableCell className="text-right font-bold text-green-500">{totals.totalPurchases}</TableCell>
                    <TableCell className={cn(
                      "text-right font-bold",
                      totals.avgCPR >= 25000 ? "text-red-500" : ""
                    )}>
                      {formatCurrency(totals.avgCPR)}
                    </TableCell>
                    <TableCell className="text-right font-bold">
                      <span className={parseFloat(totals.avgROAS) >= 1 ? 'text-green-500' : 'text-red-500'}>{totals.avgROAS}x</span>
                    </TableCell>
                    <TableCell className="text-right font-bold">{formatCurrency(totals.totalPurchaseValue)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Budget Edit Dialog */}
      <Dialog open={!!editingBudget} onOpenChange={() => setEditingBudget(null)}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">
              Edit Anggaran {editingBudget?.type === 'campaign' ? 'Kampanye' : 'Ad Set'}
            </DialogTitle>
            <DialogDescription>{editingBudget?.item.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Anggaran Harian (IDR)</Label>
              <Input 
                type="number" 
                defaultValue={editingBudget?.item.daily_budget || ''} 
                className="h-9 bg-background border-border" 
                id="budget-input"
                placeholder="Masukkan anggaran harian"
              />
            </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setEditingBudget(null)}>Batal</Button>
            <Button size="sm" onClick={() => {
              const budget = (document.getElementById('budget-input') as HTMLInputElement)?.value;
              if (budget) {
                saveBudget(parseFloat(budget));
              }
            }}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Budget Edit Dialog */}
      <Dialog open={bulkBudgetDialog} onOpenChange={setBulkBudgetDialog}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Edit Anggaran Massal</DialogTitle>
            <DialogDescription>
              Mengubah anggaran untuk {selectedCampaigns.size} kampanye terpilih
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Anggaran Harian Baru (IDR)</Label>
              <Input 
                type="number" 
                value={bulkBudgetValue}
                onChange={(e) => setBulkBudgetValue(e.target.value)}
                className="h-9 bg-background border-border" 
                placeholder="Masukkan anggaran harian"
              />
            </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => {
              setBulkBudgetDialog(false);
              setBulkBudgetValue('');
            }}>Batal</Button>
            <Button 
              size="sm" 
              onClick={handleBulkBudgetUpdate}
              disabled={bulkActionLoading || !bulkBudgetValue}
            >
              {bulkActionLoading ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                  Menyimpan...
                </>
              ) : (
                'Simpan ke Semua'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Zap,
  Plus,
  Loader2,
  Play,
  Pause,
  Trash2,
  MoreVertical,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  Settings,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Check,
  Info,
  Edit3,
  ArrowUpCircle,
  ArrowDownCircle,
  Lock,
  History,
  Eye,
  Sparkles,
  Target,
  Shield,
  Clock,
  Power,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Filter,
} from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { cn } from '@/lib/utils';

// Budget steps array
const BUDGET_STEPS = [
  100000, 120000, 144000, 172800, 207360, 248832, 298598, 358317,
  429981, 515977, 619172, 743007, 891608, 1069930, 1283916, 1540699,
  1848839, 2218606, 2662328, 3194793, 3833752, 4600503, 5520603,
  6624723, 7949668, 9539601, 11447522
];

const GLOBAL_MAX_BUDGET = 11447522;

// Format helpers
const formatCurrency = (value: number) => 
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);

const formatNumber = (value: number) => {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return value.toString();
};

const formatDateTime = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

interface Automation {
  id: string;
  user_id: string;
  ad_account_id: string;
  fb_campaign_id: string;
  campaign_name: string;
  starting_budget: number;
  current_budget: number;
  max_budget: number;
  cpr_scale_limit: number;
  cpr_pause_limit: number;
  spend_pause_limit: number;
  scaling_mode: 'standard' | 'barbar';
  automation_mode: 'automation' | 'hybrid';
  check_interval: number;
  auto_resume: boolean;
  telegram_notifications: boolean;
  telegram_chat_id: string | null;
  status: 'active' | 'paused' | 'deleted';  // Status AUTOMATION
  campaign_status?: 'ACTIVE' | 'PAUSED';     // Status CAMPAIGN dari Facebook
  total_increases: number;
  total_decreases: number;
  total_paused_events: number;
  total_resumed_events: number;
  last_check_at: string | null;
  last_action_at: string | null;
  last_action_type: string | null;
  last_cpr: number | null;
  last_purchase_count: number | null;
  last_spent: number | null;
  insights_date?: string | null;  // Date (YYYY-MM-DD) that insights data is for
  current_step: number;
  created_at: string;
  updated_at: string;
  ad_accounts?: {
    id: string;
    fb_account_id: string;
    name: string;
    currency: string;
  };
}

interface ActivityLog {
  id: string;
  automation_id: string;
  action_type: string;
  previous_budget: number | null;
  new_budget: number | null;
  previous_status: string | null;
  new_status: string | null;
  cpr: number | null;
  spent: number | null;
  purchase_count: number | null;
  reason: string | null;
  created_at: string;
}

interface Account {
  id: string;
  fb_account_id: string;
  name: string;
  account_status: number;
}

interface Campaign {
  id: string;
  fb_campaign_id: string;
  name: string;
  status: string;
  daily_budget: number | null;
  spent: number;
  purchase_count: number;
}

export function AutomationView() {
  const { user } = useAuthStore();
  
  // State
  const [loading, setLoading] = useState(true);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAutomations, setSelectedAutomations] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  
  // Create dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  
  // Form state
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedCampaigns, setSelectedCampaigns] = useState<Campaign[]>([]);
  const [availableCampaigns, setAvailableCampaigns] = useState<Campaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  
  // Search filters
  const [accountSearch, setAccountSearch] = useState('');
  const [campaignSearch, setCampaignSearch] = useState('');
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  
  // Automation settings
  const [startingBudget, setStartingBudget] = useState('100000');
  const [maxBudget, setMaxBudget] = useState('0');
  const [cprScaleLimit, setCprScaleLimit] = useState('25000');
  const [cprPauseLimit, setCprPauseLimit] = useState('30000');
  const [spendPauseLimit, setSpendPauseLimit] = useState('25000');  // CHANGED from '0' to '25000'
  const [scalingMode, setScalingMode] = useState<'standard' | 'barbar'>('standard');
  const [checkInterval, setCheckInterval] = useState('10');
  const [autoResume, setAutoResume] = useState(true);
  
  // Edit dialog
  const [editingAutomation, setEditingAutomation] = useState<Automation | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  
  // Bulk edit dialog
  const [bulkEditDialogOpen, setBulkEditDialogOpen] = useState(false);
  const [bulkEditMode, setBulkEditMode] = useState<'automation' | 'hybrid'>('automation');
  const [savingBulkEdit, setSavingBulkEdit] = useState(false);
  
  // Budget adjustment state
  const [adjustingBudget, setAdjustingBudget] = useState<string | null>(null);

  // Activity log dialog
  const [activityLogDialogOpen, setActivityLogDialogOpen] = useState(false);
  const [selectedAutomationLogs, setSelectedAutomationLogs] = useState<ActivityLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [selectedAutomationName, setSelectedAutomationName] = useState('');

  // Sorting state for table
  type SortKey = 'campaign_name' | 'account' | 'auto_status' | 'campaign_status' | 'budget' | 'spend' | 'results' | 'cpr';
  type SortDirection = 'asc' | 'desc';
  const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>(null);

  // Campaign status filter for create dialog
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'all' | 'ACTIVE' | 'PAUSED'>('all');

  // Jakarta timezone info from API
  const [jakartaToday, setJakartaToday] = useState<string>('');
  const [lastSyncTime, setLastSyncTime] = useState<string>('');

  // Handle sort
  const handleSort = (key: SortKey) => {
    if (sortConfig?.key === key) {
      if (sortConfig.direction === 'asc') {
        setSortConfig({ key, direction: 'desc' });
      } else {
        setSortConfig(null);
      }
    } else {
      setSortConfig({ key, direction: 'asc' });
    }
  };

  // Sort icon component
  const SortIcon = ({ columnKey }: { columnKey: SortKey }) => {
    if (sortConfig?.key !== columnKey) {
      return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />;
    }
    return sortConfig.direction === 'asc' 
      ? <ArrowUp className="h-3 w-3 ml-1 text-primary" />
      : <ArrowDown className="h-3 w-3 ml-1 text-primary" />;
  };

  // Filtered accounts based on search
  const filteredAccounts = accounts.filter(acc => 
    accountSearch ? acc.name.toLowerCase().includes(accountSearch.toLowerCase()) : true
  );

  // Filtered campaigns based on search and status filter - ACTIVE campaigns first
  const filteredCampaigns = availableCampaigns
    .filter(camp => 
      campaignSearch ? camp.name.toLowerCase().includes(campaignSearch.toLowerCase()) : true
    )
    .filter(camp =>
      campaignStatusFilter === 'all' ? true : camp.status?.toUpperCase() === campaignStatusFilter
    )
    .sort((a, b) => {
      // ACTIVE campaigns first
      const aActive = a.status?.toUpperCase() === 'ACTIVE' ? 0 : 1;
      const bActive = b.status?.toUpperCase() === 'ACTIVE' ? 0 : 1;
      return aActive - bActive;
    });

  // Get Jakarta date string (client-side calculation) - MUST format directly without toISOString()
  const getJakartaDateString = useCallback(() => {
    const now = new Date();
    // Use Intl.DateTimeFormat to get Jakarta date parts directly
    const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    // en-CA format is YYYY-MM-DD which is what we need
    return jakartaFormatter.format(now);
  }, []);

  // Fetch automations from database (fast, no FB API call)
  // Pass syncFromFb=true only when user clicks Sync button
  const fetchAutomations = useCallback(async (syncFromFb = false) => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      const today = getJakartaDateString();
      
      // Default: load from DB only (no refresh=true → no FB API call → no timeout)
      // Sync button: passes refresh=true to trigger real-time FB sync
      const refreshParam = syncFromFb ? '&refresh=true' : '';
      const response = await fetch(`/api/automation?userId=${user.id}&date=${today}${refreshParam}`);
      
      if (!response.ok) {
        console.error('Automation API error:', response.status, response.statusText);
        setAutomations([]);
        return;
      }
      
      const data = await response.json();
      setAutomations(data.automations || []);
      if (data.jakartaToday) setJakartaToday(data.jakartaToday);
      if (data.jakartaNow) setLastSyncTime(data.jakartaNow);
      
      // Fetch accounts from DB directly (fast, no FB API)
      // Only fetch accounts if not already loaded
      if (accounts.length === 0) {
        const accountsRes = await fetch(`/api/ad-accounts?userId=${user.id}`);
        
        if (!accountsRes.ok) {
          console.error('Ad accounts API error:', accountsRes.status, accountsRes.statusText);
          setAccounts([]);
          return;
        }
        
        const accountsData = await accountsRes.json();
        setAccounts(accountsData.accounts || []);
      }
    } catch (error) {
      console.error('Error fetching automations:', error);
      setAutomations([]);
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, getJakartaDateString, accounts.length]);

  useEffect(() => {
    fetchAutomations();
  }, [fetchAutomations]);

  // Fetch campaigns for selected account - from database (fast)
  const fetchCampaigns = async (accountId: string, showLoading = true) => {
    if (!user?.id || !accountId) return;
    
    if (showLoading) setLoadingCampaigns(true);
    try {
      // Get campaigns from DB directly (fast, no FB API)
      const response = await fetch(`/api/campaigns?adAccountId=${accountId}`);
      
      if (!response.ok) {
        console.error('Campaigns API error for account:', accountId, response.status);
        setAvailableCampaigns([]);
        return;
      }
      
      const data = await response.json();
      
      if (data.campaigns) {
        // Map to match Campaign interface used in this component
        const mapped = data.campaigns.map((c: any) => ({
          id: c.id,
          fb_campaign_id: c.fb_campaign_id,
          name: c.name,
          status: c.status,
          daily_budget: c.daily_budget,
          spent: c.spend || 0,
          purchase_count: c.purchase_count || 0,
          ad_account_id: c.ad_account_id,
        }));
        setAvailableCampaigns(mapped);
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error);
      setAvailableCampaigns([]);
    } finally {
      setLoadingCampaigns(false);
    }
  };

  // Handle account selection
  const handleAccountSelect = (accountId: string) => {
    setSelectedAccountId(accountId);
    setSelectedCampaigns([]);
    setCampaignSearch('');
    fetchCampaigns(accountId);
    setAccountDropdownOpen(false);
  };

  // Toggle campaign selection
  const toggleCampaign = (campaign: Campaign) => {
    setSelectedCampaigns(prev => {
      const exists = prev.find(c => c.fb_campaign_id === campaign.fb_campaign_id);
      if (exists) {
        return prev.filter(c => c.fb_campaign_id !== campaign.fb_campaign_id);
      }
      return [...prev, campaign];
    });
  };

  // Toggle all campaigns
  const toggleAllCampaigns = () => {
    if (selectedCampaigns.length === filteredCampaigns.length) {
      setSelectedCampaigns([]);
    } else {
      setSelectedCampaigns(filteredCampaigns);
    }
  };

  // Get current budget for campaign
  const getEffectiveBudget = (campaign: Campaign) => {
    const startBudget = parseFloat(startingBudget) || 100000;
    const existingBudget = campaign.daily_budget || 0;
    return Math.max(startBudget, existingBudget);
  };

  // Create automations
  const handleCreate = async () => {
    if (!user?.id || selectedCampaigns.length === 0) return;
    
    setCreating(true);
    try {
      const response = await fetch('/api/automation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          adAccountId: selectedAccountId,
          campaigns: selectedCampaigns.map(c => ({
            fbCampaignId: c.fb_campaign_id || c.id,
            name: c.name,
            currentBudget: getEffectiveBudget(c),
          })),
          startingBudget: parseFloat(startingBudget),
          maxBudget: Math.min(parseFloat(maxBudget) || 0, GLOBAL_MAX_BUDGET),
          cprScaleLimit: parseFloat(cprScaleLimit),
          cprPauseLimit: parseFloat(cprPauseLimit),
          spendPauseLimit: parseFloat(spendPauseLimit) || 0,
          scalingMode,
          checkInterval: parseInt(checkInterval),
          autoResume,
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setAutomations(prev => [...data.automations, ...prev]);
        closeCreateDialog();
      } else {
        console.error('Error creating automation:', data.error);
      }
    } catch (error) {
      console.error('Error creating automation:', error);
    } finally {
      setCreating(false);
    }
  };

  // Close create dialog
  const closeCreateDialog = () => {
    setCreateDialogOpen(false);
    setSelectedAccountId('');
    setSelectedCampaigns([]);
    setAvailableCampaigns([]);
    setAccountSearch('');
    setCampaignSearch('');
    setCampaignStatusFilter('all');
    setStartingBudget('100000');
    setMaxBudget('0');
    setCprScaleLimit('25000');
    setCprPauseLimit('30000');
    setSpendPauseLimit('25000');  // CHANGED from '0' to '25000'
    setScalingMode('standard');
    setCheckInterval('10');
    setAutoResume(true);
  };

  // Toggle automation status (status AUTOMATION, bukan campaign)
  const toggleStatus = async (automationId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'active' ? 'paused' : 'active';
    
    setAutomations(prev => prev.map(a => 
      a.id === automationId ? { ...a, status: newStatus } : a
    ));
    
    try {
      await fetch('/api/automation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ automationId, status: newStatus }),
      });
    } catch (error) {
      console.error('Error toggling automation:', error);
      setAutomations(prev => prev.map(a => 
        a.id === automationId ? { ...a, status: currentStatus } : a
      ));
    }
  };

  // Delete automation
  const deleteAutomation = async (automationId: string) => {
    try {
      const response = await fetch(`/api/automation?automationId=${automationId}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setAutomations(prev => prev.filter(a => a.id !== automationId));
      }
    } catch (error) {
      console.error('Error deleting automation:', error);
    }
  };

  // Adjust budget for hybrid mode
  const adjustBudget = async (automationId: string, direction: 'increase' | 'decrease') => {
    const automation = automations.find(a => a.id === automationId);
    if (!automation) return;
    
    setAdjustingBudget(automationId);
    
    try {
      const currentStep = automation.current_step || 0;
      let newStep = direction === 'increase' 
        ? Math.min(currentStep + 1, BUDGET_STEPS.length - 1)
        : Math.max(currentStep - 1, 0);
      
      const response = await fetch('/api/automation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          automationId, 
          budgetAdjustment: direction 
        }),
      });
      
      if (response.ok) {
        setAutomations(prev => prev.map(a => 
          a.id === automationId ? { 
            ...a, 
            current_step: newStep,
            current_budget: BUDGET_STEPS[newStep]
          } : a
        ));
      }
    } catch (error) {
      console.error('Error adjusting budget:', error);
    } finally {
      setAdjustingBudget(null);
    }
  };

  // Fetch activity logs
  const fetchActivityLogs = async (automationId: string, campaignName: string) => {
    setSelectedAutomationName(campaignName);
    setLoadingLogs(true);
    setActivityLogDialogOpen(true);
    
    try {
      const response = await fetch(`/api/automation/logs?automationId=${automationId}`);
      
      if (!response.ok) {
        console.error('Activity logs API error:', response.status, response.statusText);
        setSelectedAutomationLogs([]);
        return;
      }
      
      const data = await response.json();
      
      if (response.ok) {
        setSelectedAutomationLogs(data.logs || []);
      }
    } catch (error) {
      console.error('Error fetching activity logs:', error);
      setSelectedAutomationLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  // Bulk actions
  const handleBulkStatus = async (status: 'active' | 'paused') => {
    if (selectedAutomations.size === 0) return;
    
    setAutomations(prev => prev.map(a => 
      selectedAutomations.has(a.id) ? { ...a, status } : a
    ));
    
    try {
      for (const id of selectedAutomations) {
        await fetch('/api/automation', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ automationId: id, status }),
        });
      }
      setSelectedAutomations(new Set());
    } catch (error) {
      console.error('Error updating automations:', error);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedAutomations.size === 0) return;
    
    try {
      for (const id of selectedAutomations) {
        await fetch(`/api/automation?automationId=${id}`, {
          method: 'DELETE',
        });
      }
      setAutomations(prev => prev.filter(a => !selectedAutomations.has(a.id)));
      setSelectedAutomations(new Set());
    } catch (error) {
      console.error('Error deleting automations:', error);
    }
  };

  // Bulk edit mode
  const handleBulkEdit = async () => {
    if (selectedAutomations.size === 0) return;
    
    setSavingBulkEdit(true);
    try {
      for (const id of selectedAutomations) {
        await fetch('/api/automation', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            automationId: id, 
            automationMode: bulkEditMode 
          }),
        });
      }
      
      setAutomations(prev => prev.map(a => 
        selectedAutomations.has(a.id) ? { ...a, automation_mode: bulkEditMode } : a
      ));
      
      setSelectedAutomations(new Set());
      setBulkEditDialogOpen(false);
    } catch (error) {
      console.error('Error updating automation mode:', error);
    } finally {
      setSavingBulkEdit(false);
    }
  };

  // Toggle automation selection
  const toggleAutomationSelection = (id: string) => {
    setSelectedAutomations(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Filter automations with sorting
  const filteredAutomations = automations
    .filter(a => 
      searchQuery ? 
        a.campaign_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.ad_accounts?.name?.toLowerCase().includes(searchQuery.toLowerCase())
      : true
    )
    .sort((a, b) => {
      // Default sort: Active automation on top
      if (!sortConfig) {
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (a.status !== 'active' && b.status === 'active') return 1;
        return 0;
      }

      const { key, direction } = sortConfig;
      let comparison = 0;

      switch (key) {
        case 'campaign_name':
          comparison = a.campaign_name.localeCompare(b.campaign_name);
          break;
        case 'account':
          comparison = (a.ad_accounts?.name || '').localeCompare(b.ad_accounts?.name || '');
          break;
        case 'auto_status':
          comparison = a.status.localeCompare(b.status);
          break;
        case 'campaign_status':
          comparison = (a.campaign_status || '').localeCompare(b.campaign_status || '');
          break;
        case 'budget':
          comparison = (a.current_budget || 0) - (b.current_budget || 0);
          break;
        case 'spend':
          comparison = (a.last_spent || 0) - (b.last_spent || 0);
          break;
        case 'results':
          comparison = (a.last_purchase_count || 0) - (b.last_purchase_count || 0);
          break;
        case 'cpr':
          comparison = (a.last_cpr || 0) - (b.last_cpr || 0);
          break;
      }

      return direction === 'asc' ? comparison : -comparison;
    });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            Budget Automation
          </h1>
          <p className="text-sm text-muted-foreground">
            Auto-scale budgets based on campaign performance
          </p>
          {/* Jakarta timezone info */}
          <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
            {jakartaToday && (
              <span className="flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3 w-3" />
                Data: {jakartaToday} (Jakarta)
              </span>
            )}
            {lastSyncTime && (
              <span className="flex items-center gap-1">
                <RefreshCw className="h-3 w-3" />
                Last sync: {lastSyncTime.replace('T', ' ').replace(/\+.*$/, '')} WIB
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button 
            size="sm" 
            variant="outline" 
            onClick={() => fetchAutomations(true)} 
            disabled={loading}
            title="Sync data real-time dari Facebook"
          >
            <RefreshCw className={cn("h-4 w-4 mr-1", loading && "animate-spin")} />
            Sync
          </Button>
          <Button size="sm" onClick={() => setCreateDialogOpen(true)} className="bg-gradient-to-r from-primary to-primary/80">
            <Plus className="h-4 w-4 mr-1" />
            New Automation
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-3">
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Total Spend</p>
                <p className="text-2xl font-bold tracking-tight">
                  {formatCurrency(automations.reduce((sum, a) => sum + (a.last_spent || 0), 0))}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-500/10">
                <TrendingUp className="h-5 w-5 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Total Results</p>
                <p className="text-2xl font-bold tracking-tight">
                  {automations.reduce((sum, a) => sum + (a.last_purchase_count || 0), 0)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10">
                <Target className="h-5 w-5 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Avg CPR</p>
                <p className="text-2xl font-bold tracking-tight">
                  {(() => {
                    const totalSpend = automations.reduce((sum, a) => sum + (a.last_spent || 0), 0);
                    const totalResults = automations.reduce((sum, a) => sum + (a.last_purchase_count || 0), 0);
                    const avgCpr = totalResults > 0 ? totalSpend / totalResults : 0;
                    return avgCpr > 0 ? formatCurrency(avgCpr) : 'Rp 0';
                  })()}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-violet-500/10">
                <Shield className="h-5 w-5 text-violet-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bulk Action Bar */}
      {selectedAutomations.size > 0 && (
        <div className="flex items-center gap-3 p-3 bg-primary/10 border border-primary/20 rounded-lg">
          <div className="flex items-center gap-2">
            <CheckCircle className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium">{selectedAutomations.size} selected</span>
          </div>
          <div className="flex-1" />
          <div className="flex items-center gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => handleBulkStatus('active')} className="h-7 text-xs">
              <Play className="h-3 w-3 mr-1" />
              Active All
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleBulkStatus('paused')} className="h-7 text-xs">
              <Pause className="h-3 w-3 mr-1" />
              Pause All
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulkEditDialogOpen(true)} className="h-7 text-xs">
              <Edit3 className="h-3 w-3 mr-1" />
              Edit
            </Button>
            <Button size="sm" variant="destructive" onClick={handleBulkDelete} className="h-7 text-xs">
              <Trash2 className="h-3 w-3 mr-1" />
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedAutomations(new Set())} className="h-7 text-xs">
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Automations Table */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Automated Campaigns</CardTitle>
              <CardDescription>Manage your budget automations</CardDescription>
            </div>
            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Search..."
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
              <p className="text-muted-foreground">Loading automations...</p>
            </div>
          ) : filteredAutomations.length === 0 ? (
            <div className="p-8 text-center">
              <Zap className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground mb-4">No automations yet</p>
              <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1" />
                Create Your First Automation
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="bg-card w-10">
                      <Checkbox
                        checked={filteredAutomations.length > 0 && selectedAutomations.size === filteredAutomations.length}
                        onCheckedChange={() => {
                          if (selectedAutomations.size === filteredAutomations.length) {
                            setSelectedAutomations(new Set());
                          } else {
                            setSelectedAutomations(new Set(filteredAutomations.map(a => a.id)));
                          }
                        }}
                        aria-label="Select all"
                      />
                    </TableHead>
                    <TableHead className="bg-card cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('campaign_name')}>
                      <div className="flex items-center">CAMPAIGN <SortIcon columnKey="campaign_name" /></div>
                    </TableHead>
                    <TableHead className="bg-card cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('account')}>
                      <div className="flex items-center">ACCOUNT <SortIcon columnKey="account" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-center cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('auto_status')}>
                      <div className="flex items-center justify-center">AUTO <SortIcon columnKey="auto_status" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-center cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('campaign_status')}>
                      <div className="flex items-center justify-center">CAMPAIGN <SortIcon columnKey="campaign_status" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('budget')}>
                      <div className="flex items-center justify-end">BUDGET <SortIcon columnKey="budget" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('spend')}>
                      <div className="flex items-center justify-end">SPEND <SortIcon columnKey="spend" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('results')}>
                      <div className="flex items-center justify-end">RESULTS <SortIcon columnKey="results" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-right cursor-pointer select-none hover:bg-secondary/50" onClick={() => handleSort('cpr')}>
                      <div className="flex items-center justify-end">CPR <SortIcon columnKey="cpr" /></div>
                    </TableHead>
                    <TableHead className="bg-card text-center">LOG</TableHead>
                    <TableHead className="bg-card text-center">ACTION</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAutomations.map((automation) => (
                    <TableRow key={automation.id} className={cn(
                      "border-border hover:bg-secondary/20",
                      selectedAutomations.has(automation.id) && "bg-primary/5"
                    )}>
                      <TableCell className="w-10">
                        <Checkbox
                          checked={selectedAutomations.has(automation.id)}
                          onCheckedChange={() => toggleAutomationSelection(automation.id)}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{automation.campaign_name}</span>
                          <div className="flex items-center gap-1 mt-0.5">
                            {automation.automation_mode === 'hybrid' ? (
                              <Badge variant="outline" className="border-purple-500 text-purple-500 text-[10px] px-1.5 py-0">
                                <Lock className="h-2.5 w-2.5 mr-0.5" />
                                Hybrid
                              </Badge>
                            ) : (
                              <Badge variant="outline" className={cn(
                                "text-[10px] px-1.5 py-0",
                                automation.scaling_mode === 'barbar' ? 'border-orange-500 text-orange-500' : ''
                              )}>
                                {automation.scaling_mode === 'barbar' ? '🔥 Barbar' : 'Standard'}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{automation.ad_accounts?.name || 'Unknown'}</span>
                      </TableCell>
                      {/* Status AUTOMATION - dikontrol user */}
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Switch
                            checked={automation.status === 'active'}
                            onCheckedChange={() => toggleStatus(automation.id, automation.status)}
                            className="data-[state=checked]:bg-green-500"
                          />
                          <span className={cn(
                            "text-[10px] font-medium",
                            automation.status === 'active' ? 'text-green-500' : 'text-yellow-500'
                          )}>
                            {automation.status === 'active' ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </TableCell>
                      {/* Status CAMPAIGN - dari Facebook */}
                      <TableCell className="text-center">
                        <Badge 
                          variant="outline" 
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            automation.campaign_status === 'ACTIVE' 
                              ? "border-green-500 text-green-500 bg-green-500/10" 
                              : "border-red-500 text-red-500 bg-red-500/10"
                          )}
                        >
                          {automation.campaign_status === 'ACTIVE' ? (
                            <><Play className="h-2.5 w-2.5 mr-0.5" /> Active</>
                          ) : (
                            <><Pause className="h-2.5 w-2.5 mr-0.5" /> Paused</>
                          )}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-medium">{formatCurrency(automation.current_budget)}</span>
                          <span className="text-xs text-muted-foreground">
                            {automation.automation_mode === 'hybrid' 
                              ? 'Unlimited'
                              : `Max: ${formatCurrency(automation.max_budget || GLOBAL_MAX_BUDGET)}`
                            }
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-medium">{automation.last_spent ? formatCurrency(automation.last_spent) : 'Rp 0'}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {automation.insights_date || jakartaToday || '-'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end">
                          <span className="font-medium">{automation.last_purchase_count || 0}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <span className={cn(
                          "font-medium",
                          automation.last_cpr && automation.last_cpr >= automation.cpr_pause_limit ? 'text-red-500' :
                          automation.last_cpr && automation.last_cpr < automation.cpr_scale_limit ? 'text-green-500' : ''
                        )}>
                          {automation.last_cpr ? formatCurrency(automation.last_cpr) : '-'}
                        </span>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => fetchActivityLogs(automation.id, automation.campaign_name)}
                        >
                          <History className="h-3.5 w-3.5 mr-1" />
                          View
                        </Button>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          {/* Hybrid Mode - Show up/down arrows */}
                          {automation.automation_mode === 'hybrid' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-green-500 hover:bg-green-500/10"
                                onClick={() => adjustBudget(automation.id, 'increase')}
                                disabled={adjustingBudget === automation.id}
                                title="Naik Budget"
                              >
                                {adjustingBudget === automation.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ArrowUpCircle className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-red-500 hover:bg-red-500/10"
                                onClick={() => adjustBudget(automation.id, 'decrease')}
                                disabled={adjustingBudget === automation.id || automation.current_step <= 0}
                                title="Turun Budget"
                              >
                                {adjustingBudget === automation.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ArrowDownCircle className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="bg-card border-border min-w-[160px]">
                              <DropdownMenuItem onClick={() => {
                                setEditingAutomation(automation);
                                setEditDialogOpen(true);
                              }}>
                                <Settings className="h-4 w-4 mr-2" />
                                Edit Settings
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem 
                                onClick={() => deleteAutomation(automation.id)}
                                className="text-destructive"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Automation Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={closeCreateDialog}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="pb-4 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg">New Budget Automation</DialogTitle>
                <DialogDescription>
                  Setup automated budget scaling for your campaigns
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Step 1: Select Campaigns */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-primary text-primary-foreground">1</div>
                <h3 className="font-medium flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" />
                  Select Campaigns
                </h3>
              </div>
              
              <div className="space-y-3 pl-9">
                {/* Account Selector */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Ad Account</Label>
                  <Popover open={accountDropdownOpen} onOpenChange={setAccountDropdownOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between bg-background border-border h-9"
                      >
                        {selectedAccountId 
                          ? accounts.find(a => a.id === selectedAccountId)?.name 
                          : "Select ad account..."}
                        <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0 bg-card border-border" align="start">
                      <Command>
                        <CommandInput 
                          placeholder="Search accounts..." 
                          value={accountSearch}
                          onValueChange={setAccountSearch}
                        />
                        <CommandList>
                          <CommandEmpty>No account found.</CommandEmpty>
                          <CommandGroup>
                            {filteredAccounts.map((acc) => (
                              <CommandItem
                                key={acc.id}
                                value={acc.id}
                                onSelect={() => handleAccountSelect(acc.id)}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    selectedAccountId === acc.id ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                {acc.name}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Campaign Selector */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Campaigns</Label>
                  <div className="border border-border rounded-lg bg-background min-h-[120px]">
                    {!selectedAccountId ? (
                      <p className="text-sm text-muted-foreground text-center p-4">
                        📊 Select an ad account first
                      </p>
                    ) : loadingCampaigns ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="h-5 w-5 animate-spin mr-2" />
                        Loading campaigns...
                      </div>
                    ) : availableCampaigns.length === 0 ? (
                      <div className="p-4 text-center">
                        <p className="text-sm text-muted-foreground">No campaigns found in this account</p>
                      </div>
                    ) : (
                      <div className="p-3">
                        {/* Campaign Search and Filter */}
                        <div className="flex gap-2 mb-3">
                          <div className="relative flex-1">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                            <Input
                              placeholder="Search campaigns..."
                              value={campaignSearch}
                              onChange={(e) => setCampaignSearch(e.target.value)}
                              className="pl-8 h-8 text-sm bg-background border-border"
                            />
                          </div>
                          <Select value={campaignStatusFilter} onValueChange={(v) => setCampaignStatusFilter(v as 'all' | 'ACTIVE' | 'PAUSED')}>
                            <SelectTrigger className="w-[100px] h-8 text-xs bg-background border-border">
                              <Filter className="h-3 w-3 mr-1" />
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-card border-border">
                              <SelectItem value="all">All</SelectItem>
                              <SelectItem value="ACTIVE">Active</SelectItem>
                              <SelectItem value="PAUSED">Paused</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        
                        {/* Select All */}
                        <div className="flex items-center gap-2 pb-2 border-b border-border">
                          <Checkbox
                            checked={selectedCampaigns.length === filteredCampaigns.length && filteredCampaigns.length > 0}
                            onCheckedChange={toggleAllCampaigns}
                          />
                          <span className="text-xs text-muted-foreground">
                            Select All ({filteredCampaigns.length} campaigns)
                          </span>
                        </div>
                        
                        {/* Campaign List */}
                        <div className="max-h-[180px] overflow-y-auto space-y-1 mt-2">
                          {filteredCampaigns.map((camp) => (
                            <div key={camp.id || camp.fb_campaign_id} className="flex items-center gap-2 p-1.5 rounded hover:bg-secondary/50">
                              <Checkbox
                                checked={selectedCampaigns.some(c => c.fb_campaign_id === camp.fb_campaign_id)}
                                onCheckedChange={() => toggleCampaign(camp)}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="text-sm truncate">{camp.name}</p>
                                  <Badge 
                                    variant="outline" 
                                    className={cn(
                                      "text-[9px] px-1 py-0 shrink-0",
                                      camp.status?.toUpperCase() === 'ACTIVE' 
                                        ? "border-green-500 text-green-500" 
                                        : "border-red-500 text-red-500"
                                    )}
                                  >
                                    {camp.status?.toUpperCase() === 'ACTIVE' ? 'Active' : 'Paused'}
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                  {camp.daily_budget ? formatCurrency(camp.daily_budget) : 'No budget'}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {selectedCampaigns.length > 0 && (
                    <p className="text-xs text-primary flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      {selectedCampaigns.length} automation{selectedCampaigns.length > 1 ? 's' : ''} will be created
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Step 2: Budget Settings */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                  selectedCampaigns.length > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}>2</div>
                <h3 className="font-medium">Budget Settings</h3>
              </div>
              
              <div className="space-y-3 pl-9">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Starting Budget (IDR)</Label>
                    <Input
                      type="number"
                      value={startingBudget}
                      onChange={(e) => setStartingBudget(e.target.value)}
                      className="bg-background border-border h-9"
                      placeholder="100000"
                    />
                    <p className="text-[10px] text-muted-foreground">Reset at 23:00 WIB daily</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Maximum Budget (IDR)</Label>
                    <Input
                      type="number"
                      value={maxBudget}
                      onChange={(e) => setMaxBudget(e.target.value)}
                      className="bg-background border-border h-9"
                      placeholder="0 = unlimited"
                    />
                    <p className="text-[10px] text-muted-foreground">0 = unlimited</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3: Performance Limits */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                  selectedCampaigns.length > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}>3</div>
                <h3 className="font-medium flex items-center gap-2">
                  <Shield className="h-4 w-4 text-primary" />
                  Performance Limits
                </h3>
              </div>
              
              <div className="space-y-3 pl-9">
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">CPR Scale Limit (IDR)</Label>
                    <Input
                      type="number"
                      value={cprScaleLimit}
                      onChange={(e) => setCprScaleLimit(e.target.value)}
                      className="bg-background border-border h-9"
                      placeholder="25000"
                    />
                    <p className="text-[10px] text-muted-foreground">Scale up when CPR &lt; this</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">CPR Pause Limit (IDR)</Label>
                    <Input
                      type="number"
                      value={cprPauseLimit}
                      onChange={(e) => setCprPauseLimit(e.target.value)}
                      className="bg-background border-border h-9"
                      placeholder="30000"
                    />
                    <p className="text-[10px] text-muted-foreground">Pause when CPR ≥ this</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">Spend Pause Limit (IDR)</Label>
                    <Input
                      type="number"
                      value={spendPauseLimit}
                      onChange={(e) => setSpendPauseLimit(e.target.value)}
                      className="bg-background border-border h-9"
                      placeholder="25000"
                    />
                    <p className="text-[10px] text-muted-foreground">Pause if spend ≥ this, 0 purchase</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 4: Scaling Mode */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                  selectedCampaigns.length > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}>4</div>
                <h3 className="font-medium">Scaling Mode</h3>
              </div>
              
              <div className="space-y-3 pl-9">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setScalingMode('standard')}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all",
                      scalingMode === 'standard' 
                        ? "border-primary bg-primary/5 ring-1 ring-primary" 
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      <p className="font-medium text-sm">Standard</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Budget scales based on purchase count
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScalingMode('barbar')}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all",
                      scalingMode === 'barbar' 
                        ? "border-orange-500 bg-orange-500/5 ring-1 ring-orange-500" 
                        : "border-border hover:border-orange-500/50"
                    )}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm">🔥</span>
                      <p className="font-medium text-sm text-orange-500">Barbar</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Aggressive +2 steps per check
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Step 5: Settings */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold",
                  selectedCampaigns.length > 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                )}>5</div>
                <h3 className="font-medium flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  Settings
                </h3>
              </div>
              
              <div className="space-y-3 pl-9">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Check Interval</Label>
                  <Select value={checkInterval} onValueChange={setCheckInterval}>
                    <SelectTrigger className="bg-background border-border h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border">
                      <SelectItem value="5">Every 5 Minutes</SelectItem>
                      <SelectItem value="10">Every 10 Minutes</SelectItem>
                      <SelectItem value="15">Every 15 Minutes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-background border border-border">
                  <div>
                    <p className="text-sm font-medium">Auto Resume</p>
                    <p className="text-xs text-muted-foreground">Resume campaign when CPR improves</p>
                  </div>
                  <Switch checked={autoResume} onCheckedChange={setAutoResume} />
                </div>

                {/* Telegram Notifications - Managed in Settings */}
                <div className="flex items-center justify-between p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
                  <div>
                    <p className="text-sm font-medium flex items-center gap-1">
                      <span>Telegram Notifications</span>
                      <span className="text-xs text-blue-500">(Global)</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Configure in Settings → Telegram
                    </p>
                  </div>
                  <Badge variant="outline" className="text-xs text-blue-500 border-blue-500/30">
                    Auto
                  </Badge>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="border-t border-border pt-4">
            <Button variant="outline" onClick={closeCreateDialog}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={creating || selectedCampaigns.length === 0} className="bg-gradient-to-r from-primary to-primary/80">
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 mr-2" />
                  Create {selectedCampaigns.length > 0 ? `(${selectedCampaigns.length})` : ''}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Edit Automation</DialogTitle>
            <DialogDescription>{editingAutomation?.campaign_name}</DialogDescription>
          </DialogHeader>
          
          {editingAutomation && (
            <div className="space-y-4 py-4">
              {/* Mode Selection */}
              <div className="space-y-2">
                <Label className="text-xs font-medium">Mode</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAutomation({ ...editingAutomation, automation_mode: 'automation' })}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all",
                      editingAutomation.automation_mode === 'automation' 
                        ? "border-primary bg-primary/10" 
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Zap className="h-4 w-4 text-primary" />
                      <p className="font-medium text-sm">Automation</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Auto budget adjustment</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingAutomation({ ...editingAutomation, automation_mode: 'hybrid' })}
                    className={cn(
                      "p-3 rounded-lg border text-left transition-all",
                      editingAutomation.automation_mode === 'hybrid' 
                        ? "border-purple-500 bg-purple-500/10" 
                        : "border-border hover:border-purple-500/50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-purple-500" />
                      <p className="font-medium text-sm">Hybrid</p>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Manual control only</p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">Starting Budget</Label>
                  <Input
                    type="number"
                    value={editingAutomation.starting_budget}
                    onChange={(e) => setEditingAutomation({ ...editingAutomation, starting_budget: parseFloat(e.target.value) })}
                    className="bg-background border-border h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max Budget</Label>
                  <Input
                    type="number"
                    value={editingAutomation.max_budget}
                    onChange={(e) => setEditingAutomation({ ...editingAutomation, max_budget: Math.min(parseFloat(e.target.value), GLOBAL_MAX_BUDGET) })}
                    className="bg-background border-border h-9"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">CPR Scale Limit</Label>
                  <Input
                    type="number"
                    value={editingAutomation.cpr_scale_limit}
                    onChange={(e) => setEditingAutomation({ ...editingAutomation, cpr_scale_limit: parseFloat(e.target.value) })}
                    className="bg-background border-border h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">CPR Pause Limit</Label>
                  <Input
                    type="number"
                    value={editingAutomation.cpr_pause_limit}
                    onChange={(e) => setEditingAutomation({ ...editingAutomation, cpr_pause_limit: parseFloat(e.target.value) })}
                    className="bg-background border-border h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Spend Pause Limit</Label>
                  <Input
                    type="number"
                    value={editingAutomation.spend_pause_limit || 0}
                    onChange={(e) => setEditingAutomation({ ...editingAutomation, spend_pause_limit: parseFloat(e.target.value) })}
                    className="bg-background border-border h-9"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-xs">Auto Resume</Label>
                <Switch
                  checked={editingAutomation.auto_resume}
                  onCheckedChange={(checked) => setEditingAutomation({ ...editingAutomation, auto_resume: checked })}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Cancel</Button>
            <Button onClick={async () => {
              if (!editingAutomation) return;
              setSavingEdit(true);
              try {
                await fetch('/api/automation', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    automationId: editingAutomation.id,
                    startingBudget: editingAutomation.starting_budget,
                    maxBudget: editingAutomation.max_budget,
                    cprScaleLimit: editingAutomation.cpr_scale_limit,
                    cprPauseLimit: editingAutomation.cpr_pause_limit,
                    spendPauseLimit: editingAutomation.spend_pause_limit,
                    autoResume: editingAutomation.auto_resume,
                    automationMode: editingAutomation.automation_mode,
                  }),
                });
                setAutomations(prev => prev.map(a => a.id === editingAutomation.id ? editingAutomation : a));
                setEditDialogOpen(false);
              } catch (error) {
                console.error('Error updating automation:', error);
              } finally {
                setSavingEdit(false);
              }
            }} disabled={savingEdit}>
              {savingEdit && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Edit Dialog */}
      <Dialog open={bulkEditDialogOpen} onOpenChange={setBulkEditDialogOpen}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Bulk Edit Mode</DialogTitle>
            <DialogDescription>Change mode for {selectedAutomations.size} selected automations</DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-medium">Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBulkEditMode('automation')}
                  className={cn(
                    "p-3 rounded-lg border text-left transition-all",
                    bulkEditMode === 'automation' ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-primary" />
                    <p className="font-medium text-sm">Automation</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Auto budget adjustment</p>
                </button>
                <button
                  type="button"
                  onClick={() => setBulkEditMode('hybrid')}
                  className={cn(
                    "p-3 rounded-lg border text-left transition-all",
                    bulkEditMode === 'hybrid' ? "border-purple-500 bg-purple-500/10" : "border-border hover:border-purple-500/50"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-purple-500" />
                    <p className="font-medium text-sm">Hybrid</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Manual control only</p>
                </button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkEditDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleBulkEdit} disabled={savingBulkEdit}>
              {savingBulkEdit && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Apply to {selectedAutomations.size}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Activity Log Dialog */}
      <Dialog open={activityLogDialogOpen} onOpenChange={setActivityLogDialogOpen}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4 text-primary" />
              Activity Log
            </DialogTitle>
            <DialogDescription>{selectedAutomationName}</DialogDescription>
          </DialogHeader>
          
          {loadingLogs ? (
            <div className="p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
              <p className="text-muted-foreground">Loading logs...</p>
            </div>
          ) : selectedAutomationLogs.length === 0 ? (
            <div className="p-8 text-center">
              <History className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground">No activity logs yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {selectedAutomationLogs.map((log, index) => (
                <div key={log.id} className="p-3 rounded-lg bg-background border border-border">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {log.action_type === 'increase' && (
                        <div className="p-1.5 rounded-full bg-green-500/10">
                          <TrendingUp className="h-3.5 w-3.5 text-green-500" />
                        </div>
                      )}
                      {log.action_type === 'decrease' && (
                        <div className="p-1.5 rounded-full bg-red-500/10">
                          <TrendingDown className="h-3.5 w-3.5 text-red-500" />
                        </div>
                      )}
                      {log.action_type === 'pause' && (
                        <div className="p-1.5 rounded-full bg-yellow-500/10">
                          <Pause className="h-3.5 w-3.5 text-yellow-500" />
                        </div>
                      )}
                      {log.action_type === 'resume' && (
                        <div className="p-1.5 rounded-full bg-blue-500/10">
                          <Play className="h-3.5 w-3.5 text-blue-500" />
                        </div>
                      )}
                      <span className="font-medium text-sm capitalize">{log.action_type}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDateTime(log.created_at)}</span>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 text-xs mb-2">
                    {log.previous_budget && log.new_budget && (
                      <div>
                        <span className="text-muted-foreground">Budget:</span>
                        <span className="ml-1">{formatCurrency(log.previous_budget)} → {formatCurrency(log.new_budget)}</span>
                      </div>
                    )}
                    {log.cpr && (
                      <div>
                        <span className="text-muted-foreground">CPR:</span>
                        <span className="ml-1">{formatCurrency(log.cpr)}</span>
                      </div>
                    )}
                    {log.purchase_count !== null && (
                      <div>
                        <span className="text-muted-foreground">Results:</span>
                        <span className="ml-1">{log.purchase_count}</span>
                      </div>
                    )}
                  </div>
                  
                  {log.reason && (
                    <p className="text-xs text-muted-foreground bg-secondary/30 rounded px-2 py-1">
                      {log.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setActivityLogDialogOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

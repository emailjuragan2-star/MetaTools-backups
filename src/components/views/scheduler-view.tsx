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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Clock,
  Plus,
  Loader2,
  Play,
  Pause,
  Trash2,
  CheckCircle,
  Search,
  RefreshCw,
  Check,
  Sun,
  Moon,
  CalendarDays,
  Power,
  Edit3,
} from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { cn } from '@/lib/utils';

// Days of the week
const DAYS_OF_WEEK = [
  { id: 'mon', label: 'Sen', fullLabel: 'Senin' },
  { id: 'tue', label: 'Sel', fullLabel: 'Selasa' },
  { id: 'wed', label: 'Rab', fullLabel: 'Rabu' },
  { id: 'thu', label: 'Kam', fullLabel: 'Kamis' },
  { id: 'fri', label: 'Jum', fullLabel: 'Jumat' },
  { id: 'sat', label: 'Sab', fullLabel: 'Sabtu' },
  { id: 'sun', label: 'Min', fullLabel: 'Minggu' },
];

// Time options (every 30 minutes)
const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const minute = i % 2 === 0 ? '00' : '30';
  return `${hour.toString().padStart(2, '0')}:${minute}`;
});

// Format helpers
const formatCurrency = (value: number) => 
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);

const formatDateTime = (dateStr: string | null) => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

interface Scheduler {
  id: string;
  user_id: string;
  ad_account_id: string;
  name: string;
  campaign_ids: string[];
  on_time: string;
  off_time: string;
  active_days: string[];
  is_enabled: boolean;
  last_on_at: string | null;
  last_off_at: string | null;
  created_at: string;
  updated_at: string;
  ad_accounts?: {
    id: string;
    fb_account_id: string;
    name: string;
    currency: string;
  };
  campaign_names?: Array<{
    fb_campaign_id: string;
    name: string;
    status: string;
  }>;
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

export function SchedulerView() {
  const { user } = useAuthStore();
  
  // State
  const [loading, setLoading] = useState(true);
  const [schedulers, setSchedulers] = useState<Scheduler[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [jakartaTime, setJakartaTime] = useState('');
  const [jakartaDay, setJakartaDay] = useState('');
  
  // Create dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  
  // Edit dialog state
  const [editingScheduler, setEditingScheduler] = useState<Scheduler | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  
  // Form state
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedCampaigns, setSelectedCampaigns] = useState<Campaign[]>([]);
  const [availableCampaigns, setAvailableCampaigns] = useState<Campaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [schedulerName, setSchedulerName] = useState('');
  const [onTime, setOnTime] = useState('08:00');
  const [offTime, setOffTime] = useState('22:00');
  const [activeDays, setActiveDays] = useState<string[]>(['mon', 'tue', 'wed', 'thu', 'fri']);
  const [isEnabled, setIsEnabled] = useState(true);
  
  // Search filters
  const [campaignSearch, setCampaignSearch] = useState('');
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'all' | 'ACTIVE' | 'PAUSED'>('all');

  // Get Jakarta date string
  const getJakartaDateString = useCallback(() => {
    const now = new Date();
    const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return jakartaFormatter.format(now);
  }, []);

  // Fetch schedulers
  const fetchSchedulers = useCallback(async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      const response = await fetch(`/api/scheduler?userId=${user.id}`);
      
      if (!response.ok) {
        console.error('Scheduler API error:', response.status);
        setSchedulers([]);
        return;
      }
      
      const data = await response.json();
      setSchedulers(data.schedulers || []);
      setJakartaTime(data.jakartaTime || '');
      setJakartaDay(data.jakartaDay || '');
      
      // Fetch accounts
      const today = getJakartaDateString();
      const statsRes = await fetch(`/api/stats?userId=${user.id}&from=${today}&to=${today}`);
      
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setAccounts(statsData.accounts || []);
      }
    } catch (error) {
      console.error('Error fetching schedulers:', error);
      setSchedulers([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, getJakartaDateString]);

  useEffect(() => {
    fetchSchedulers();
  }, [fetchSchedulers]);

  // Fetch campaigns for selected account
  const fetchCampaigns = async (accountId: string) => {
    if (!user?.id || !accountId) return;
    
    setLoadingCampaigns(true);
    try {
      const today = getJakartaDateString();
      const response = await fetch(`/api/stats?userId=${user.id}&from=${today}&to=${today}`);
      
      if (response.ok) {
        const data = await response.json();
        if (data.campaigns) {
          const accountCampaigns = data.campaigns.filter((c: any) => c.ad_account_id === accountId);
          setAvailableCampaigns(accountCampaigns);
        }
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
    fetchCampaigns(accountId);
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
    const filtered = availableCampaigns
      .filter(camp => campaignSearch ? camp.name.toLowerCase().includes(campaignSearch.toLowerCase()) : true)
      .filter(camp => campaignStatusFilter === 'all' ? true : camp.status?.toUpperCase() === campaignStatusFilter);
    
    if (selectedCampaigns.length === filtered.length) {
      setSelectedCampaigns([]);
    } else {
      setSelectedCampaigns(filtered);
    }
  };

  // Toggle day selection
  const toggleDay = (dayId: string) => {
    setActiveDays(prev => {
      if (prev.includes(dayId)) {
        return prev.filter(d => d !== dayId);
      }
      return [...prev, dayId];
    });
  };

  // Create scheduler
  const handleCreate = async () => {
    if (!user?.id || selectedCampaigns.length === 0) return;
    
    setCreating(true);
    try {
      const response = await fetch('/api/scheduler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          adAccountId: selectedAccountId,
          name: schedulerName || `Scheduler ${new Date().toLocaleDateString('id-ID')}`,
          campaigns: selectedCampaigns.map(c => ({
            fbCampaignId: c.fb_campaign_id || c.id,
            name: c.name,
          })),
          onTime,
          offTime,
          activeDays,
          isEnabled,
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setSchedulers(prev => [data.scheduler, ...prev]);
        closeCreateDialog();
      } else {
        console.error('Error creating scheduler:', data.error);
      }
    } catch (error) {
      console.error('Error creating scheduler:', error);
    } finally {
      setCreating(false);
    }
  };

  // Update scheduler
  const handleUpdate = async () => {
    if (!editingScheduler) return;
    
    setSavingEdit(true);
    try {
      const response = await fetch('/api/scheduler', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schedulerId: editingScheduler.id,
          name: schedulerName,
          campaigns: selectedCampaigns.map(c => ({
            fbCampaignId: c.fb_campaign_id || c.id,
            name: c.name,
          })),
          onTime,
          offTime,
          activeDays,
          isEnabled,
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        setSchedulers(prev => prev.map(s => s.id === editingScheduler.id ? data.scheduler : s));
        closeEditDialog();
      } else {
        console.error('Error updating scheduler:', data.error);
      }
    } catch (error) {
      console.error('Error updating scheduler:', error);
    } finally {
      setSavingEdit(false);
    }
  };

  // Toggle scheduler enabled status
  const toggleEnabled = async (schedulerId: string, currentEnabled: boolean) => {
    const newEnabled = !currentEnabled;
    
    setSchedulers(prev => prev.map(s => 
      s.id === schedulerId ? { ...s, is_enabled: newEnabled } : s
    ));
    
    try {
      await fetch('/api/scheduler', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedulerId, isEnabled: newEnabled }),
      });
    } catch (error) {
      console.error('Error toggling scheduler:', error);
      setSchedulers(prev => prev.map(s => 
        s.id === schedulerId ? { ...s, is_enabled: currentEnabled } : s
      ));
    }
  };

  // Delete scheduler
  const deleteScheduler = async (schedulerId: string) => {
    if (!confirm('Yakin ingin menghapus scheduler ini?')) return;
    
    try {
      const response = await fetch(`/api/scheduler?schedulerId=${schedulerId}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setSchedulers(prev => prev.filter(s => s.id !== schedulerId));
      }
    } catch (error) {
      console.error('Error deleting scheduler:', error);
    }
  };

  // Open edit dialog
  const openEditDialog = (scheduler: Scheduler) => {
    setEditingScheduler(scheduler);
    setSchedulerName(scheduler.name);
    setSelectedAccountId(scheduler.ad_account_id);
    setOnTime(scheduler.on_time);
    setOffTime(scheduler.off_time);
    setActiveDays(scheduler.active_days);
    setIsEnabled(scheduler.is_enabled);
    
    // Fetch campaigns for this account
    fetchCampaigns(scheduler.ad_account_id);
    
    // Set selected campaigns from scheduler
    const campaignObjs = (scheduler.campaign_names || []).map(c => ({
      id: c.fb_campaign_id,
      fb_campaign_id: c.fb_campaign_id,
      name: c.name,
      status: c.status,
      daily_budget: null,
      spent: 0,
      purchase_count: 0,
    }));
    setSelectedCampaigns(campaignObjs);
    
    setEditDialogOpen(true);
  };

  // Close create dialog
  const closeCreateDialog = () => {
    setCreateDialogOpen(false);
    setSelectedAccountId('');
    setSelectedCampaigns([]);
    setAvailableCampaigns([]);
    setSchedulerName('');
    setOnTime('08:00');
    setOffTime('22:00');
    setActiveDays(['mon', 'tue', 'wed', 'thu', 'fri']);
    setIsEnabled(true);
    setCampaignSearch('');
    setCampaignStatusFilter('all');
  };

  // Close edit dialog
  const closeEditDialog = () => {
    setEditDialogOpen(false);
    setEditingScheduler(null);
    closeCreateDialog();
  };

  // Filtered campaigns
  const filteredCampaigns = availableCampaigns
    .filter(camp => campaignSearch ? camp.name.toLowerCase().includes(campaignSearch.toLowerCase()) : true)
    .filter(camp => campaignStatusFilter === 'all' ? true : camp.status?.toUpperCase() === campaignStatusFilter)
    .sort((a, b) => {
      const aActive = a.status?.toUpperCase() === 'ACTIVE' ? 0 : 1;
      const bActive = b.status?.toUpperCase() === 'ACTIVE' ? 0 : 1;
      return aActive - bActive;
    });

  // Filtered schedulers
  const filteredSchedulers = schedulers.filter(s => 
    searchQuery ? 
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.ad_accounts?.name?.toLowerCase().includes(searchQuery.toLowerCase())
    : true
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            Campaign Scheduler
          </h1>
          <p className="text-sm text-muted-foreground">
            Auto ON/OFF campaigns based on schedule
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-xs text-muted-foreground bg-secondary/50 px-3 py-1.5 rounded-lg">
            <span className="font-medium">{jakartaTime}</span> WIB • {DAYS_OF_WEEK.find(d => d.id === jakartaDay)?.fullLabel || jakartaDay}
          </div>
          <Button 
            size="sm" 
            variant="outline" 
            onClick={() => fetchSchedulers()} 
            disabled={loading}
          >
            <RefreshCw className={cn("h-4 w-4 mr-1", loading && "animate-spin")} />
            Sync
          </Button>
          <Button size="sm" onClick={() => setCreateDialogOpen(true)} className="bg-gradient-to-r from-primary to-primary/80">
            <Plus className="h-4 w-4 mr-1" />
            New Schedule
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 grid-cols-3">
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Total Schedulers</p>
                <p className="text-2xl font-bold tracking-tight">{schedulers.length}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10">
                <Clock className="h-5 w-5 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Active Schedulers</p>
                <p className="text-2xl font-bold tracking-tight text-green-500">
                  {schedulers.filter(s => s.is_enabled).length}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-green-500/10">
                <Power className="h-5 w-5 text-green-500" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-gradient-to-br from-card to-card/50 hover:shadow-md transition-shadow">
          <CardContent className="p-5">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium text-muted-foreground">Campaigns Scheduled</p>
                <p className="text-2xl font-bold tracking-tight">
                  {schedulers.reduce((sum, s) => sum + (s.campaign_ids?.length || 0), 0)}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-violet-500/10">
                <CalendarDays className="h-5 w-5 text-violet-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Schedulers Table */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Schedule Rules</CardTitle>
              <CardDescription>Manage your campaign ON/OFF schedules</CardDescription>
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
              <p className="text-muted-foreground">Loading schedulers...</p>
            </div>
          ) : filteredSchedulers.length === 0 ? (
            <div className="p-8 text-center">
              <Clock className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-muted-foreground mb-4">No schedulers yet</p>
              <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-1" />
                Create Your First Schedule
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="bg-card">NAME</TableHead>
                    <TableHead className="bg-card">ACCOUNT</TableHead>
                    <TableHead className="bg-card text-center">STATUS</TableHead>
                    <TableHead className="bg-card text-center">ON TIME</TableHead>
                    <TableHead className="bg-card text-center">OFF TIME</TableHead>
                    <TableHead className="bg-card">ACTIVE DAYS</TableHead>
                    <TableHead className="bg-card text-center">CAMPAIGNS</TableHead>
                    <TableHead className="bg-card text-center">LAST ON</TableHead>
                    <TableHead className="bg-card text-center">LAST OFF</TableHead>
                    <TableHead className="bg-card text-center">ACTIONS</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSchedulers.map((scheduler) => (
                    <TableRow key={scheduler.id} className="border-border hover:bg-secondary/20">
                      <TableCell>
                        <span className="font-medium text-sm">{scheduler.name}</span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm">{scheduler.ad_accounts?.name || 'Unknown'}</span>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Switch
                            checked={scheduler.is_enabled}
                            onCheckedChange={() => toggleEnabled(scheduler.id, scheduler.is_enabled)}
                            className="data-[state=checked]:bg-green-500"
                          />
                          <span className={cn(
                            "text-[10px] font-medium",
                            scheduler.is_enabled ? 'text-green-500' : 'text-yellow-500'
                          )}>
                            {scheduler.is_enabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Sun className="h-3.5 w-3.5 text-yellow-500" />
                          <span className="font-medium text-sm">{scheduler.on_time}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Moon className="h-3.5 w-3.5 text-blue-500" />
                          <span className="font-medium text-sm">{scheduler.off_time}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-0.5">
                          {DAYS_OF_WEEK.map(day => (
                            <div
                              key={day.id}
                              className={cn(
                                "w-5 h-5 text-[9px] flex items-center justify-center rounded",
                                scheduler.active_days?.includes(day.id)
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-secondary text-muted-foreground"
                              )}
                            >
                              {day.label.charAt(0)}
                            </div>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-xs">
                          {scheduler.campaign_ids?.length || 0} campaigns
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {formatDateTime(scheduler.last_on_at)}
                      </TableCell>
                      <TableCell className="text-center text-xs text-muted-foreground">
                        {formatDateTime(scheduler.last_off_at)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openEditDialog(scheduler)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-red-500 hover:bg-red-500/10"
                            onClick={() => deleteScheduler(scheduler.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      {/* Create Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Create New Schedule
            </DialogTitle>
            <DialogDescription>
              Set up automatic ON/OFF schedule for campaigns
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Scheduler Name */}
            <div className="space-y-2">
              <Label>Schedule Name</Label>
              <Input
                value={schedulerName}
                onChange={(e) => setSchedulerName(e.target.value)}
                placeholder="e.g., Daily Business Hours"
              />
            </div>

            {/* Account Selection */}
            <div className="space-y-2">
              <Label>Select Ad Account</Label>
              <Select value={selectedAccountId} onValueChange={handleAccountSelect}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose an ad account..." />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map(acc => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Campaign Selection */}
            {selectedAccountId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Select Campaigns</Label>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={toggleAllCampaigns}
                  >
                    {selectedCampaigns.length === filteredCampaigns.length ? 'Deselect All' : 'Select All'}
                  </Button>
                </div>
                
                {/* Filters */}
                <div className="flex gap-2">
                  <Input
                    placeholder="Search campaigns..."
                    value={campaignSearch}
                    onChange={(e) => setCampaignSearch(e.target.value)}
                    className="h-8 text-sm"
                  />
                  <Select value={campaignStatusFilter} onValueChange={(v: any) => setCampaignStatusFilter(v)}>
                    <SelectTrigger className="w-28 h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="ACTIVE">Active</SelectItem>
                      <SelectItem value="PAUSED">Paused</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Campaign List */}
                <div className="border rounded-lg max-h-48 overflow-y-auto">
                  {loadingCampaigns ? (
                    <div className="p-4 text-center">
                      <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                    </div>
                  ) : filteredCampaigns.length === 0 ? (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      No campaigns found
                    </div>
                  ) : (
                    filteredCampaigns.map(campaign => (
                      <div
                        key={campaign.fb_campaign_id || campaign.id}
                        className="flex items-center gap-2 p-2 hover:bg-secondary/50 cursor-pointer border-b last:border-b-0"
                        onClick={() => toggleCampaign(campaign)}
                      >
                        <Checkbox
                          checked={selectedCampaigns.some(c => c.fb_campaign_id === (campaign.fb_campaign_id || campaign.id))}
                          onCheckedChange={() => toggleCampaign(campaign)}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium truncate">{campaign.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {campaign.daily_budget ? formatCurrency(campaign.daily_budget) : 'No budget'}
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px]",
                            campaign.status === 'ACTIVE' ? 'border-green-500 text-green-500' : 'border-red-500 text-red-500'
                          )}
                        >
                          {campaign.status}
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
                
                {selectedCampaigns.length > 0 && (
                  <div className="text-xs text-muted-foreground">
                    {selectedCampaigns.length} campaigns selected
                  </div>
                )}
              </div>
            )}

            {/* Time Settings */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Sun className="h-4 w-4 text-yellow-500" />
                  ON Time (WIB)
                </Label>
                <Select value={onTime} onValueChange={setOnTime}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {TIME_OPTIONS.map(time => (
                      <SelectItem key={time} value={time}>{time}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Moon className="h-4 w-4 text-blue-500" />
                  OFF Time (WIB)
                </Label>
                <Select value={offTime} onValueChange={setOffTime}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {TIME_OPTIONS.map(time => (
                      <SelectItem key={time} value={time}>{time}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Active Days */}
            <div className="space-y-2">
              <Label>Active Days</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS_OF_WEEK.map(day => (
                  <Button
                    key={day.id}
                    type="button"
                    variant={activeDays.includes(day.id) ? 'default' : 'outline'}
                    size="sm"
                    className={cn(
                      "h-8",
                      activeDays.includes(day.id) && "bg-primary"
                    )}
                    onClick={() => toggleDay(day.id)}
                  >
                    {day.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Enable Switch */}
            <div className="flex items-center justify-between">
              <div>
                <Label>Enable Schedule</Label>
                <p className="text-xs text-muted-foreground">Turn on to activate this schedule</p>
              </div>
              <Switch
                checked={isEnabled}
                onCheckedChange={setIsEnabled}
                className="data-[state=checked]:bg-green-500"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeCreateDialog}>
              Cancel
            </Button>
            <Button 
              onClick={handleCreate} 
              disabled={creating || selectedCampaigns.length === 0}
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 mr-1" />
                  Create Schedule
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit3 className="h-5 w-5 text-primary" />
              Edit Schedule
            </DialogTitle>
            <DialogDescription>
              Update campaign schedule settings
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Scheduler Name */}
            <div className="space-y-2">
              <Label>Schedule Name</Label>
              <Input
                value={schedulerName}
                onChange={(e) => setSchedulerName(e.target.value)}
                placeholder="e.g., Daily Business Hours"
              />
            </div>

            {/* Campaign Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Campaigns</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={toggleAllCampaigns}
                >
                  {selectedCampaigns.length === filteredCampaigns.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>
              
              {/* Filters */}
              <div className="flex gap-2">
                <Input
                  placeholder="Search campaigns..."
                  value={campaignSearch}
                  onChange={(e) => setCampaignSearch(e.target.value)}
                  className="h-8 text-sm"
                />
                <Select value={campaignStatusFilter} onValueChange={(v: any) => setCampaignStatusFilter(v)}>
                  <SelectTrigger className="w-28 h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="PAUSED">Paused</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Campaign List */}
              <div className="border rounded-lg max-h-48 overflow-y-auto">
                {loadingCampaigns ? (
                  <div className="p-4 text-center">
                    <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                  </div>
                ) : filteredCampaigns.length === 0 ? (
                  <div className="p-4 text-center text-sm text-muted-foreground">
                    No campaigns found
                  </div>
                ) : (
                  filteredCampaigns.map(campaign => (
                    <div
                      key={campaign.fb_campaign_id || campaign.id}
                      className="flex items-center gap-2 p-2 hover:bg-secondary/50 cursor-pointer border-b last:border-b-0"
                      onClick={() => toggleCampaign(campaign)}
                    >
                      <Checkbox
                        checked={selectedCampaigns.some(c => c.fb_campaign_id === (campaign.fb_campaign_id || campaign.id))}
                        onCheckedChange={() => toggleCampaign(campaign)}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{campaign.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {campaign.daily_budget ? formatCurrency(campaign.daily_budget) : 'No budget'}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px]",
                          campaign.status === 'ACTIVE' ? 'border-green-500 text-green-500' : 'border-red-500 text-red-500'
                        )}
                      >
                        {campaign.status}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
              
              {selectedCampaigns.length > 0 && (
                <div className="text-xs text-muted-foreground">
                  {selectedCampaigns.length} campaigns selected
                </div>
              )}
            </div>

            {/* Time Settings */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Sun className="h-4 w-4 text-yellow-500" />
                  ON Time (WIB)
                </Label>
                <Select value={onTime} onValueChange={setOnTime}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {TIME_OPTIONS.map(time => (
                      <SelectItem key={time} value={time}>{time}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Moon className="h-4 w-4 text-blue-500" />
                  OFF Time (WIB)
                </Label>
                <Select value={offTime} onValueChange={setOffTime}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {TIME_OPTIONS.map(time => (
                      <SelectItem key={time} value={time}>{time}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Active Days */}
            <div className="space-y-2">
              <Label>Active Days</Label>
              <div className="flex flex-wrap gap-2">
                {DAYS_OF_WEEK.map(day => (
                  <Button
                    key={day.id}
                    type="button"
                    variant={activeDays.includes(day.id) ? 'default' : 'outline'}
                    size="sm"
                    className={cn(
                      "h-8",
                      activeDays.includes(day.id) && "bg-primary"
                    )}
                    onClick={() => toggleDay(day.id)}
                  >
                    {day.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Enable Switch */}
            <div className="flex items-center justify-between">
              <div>
                <Label>Enable Schedule</Label>
                <p className="text-xs text-muted-foreground">Turn on to activate this schedule</p>
              </div>
              <Switch
                checked={isEnabled}
                onCheckedChange={setIsEnabled}
                className="data-[state=checked]:bg-green-500"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeEditDialog}>
              Cancel
            </Button>
            <Button 
              onClick={handleUpdate} 
              disabled={savingEdit || selectedCampaigns.length === 0}
            >
              {savingEdit ? (
                <>
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 mr-1" />
                  Save Changes
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

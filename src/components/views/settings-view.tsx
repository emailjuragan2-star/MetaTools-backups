'use client';

import { useState, useEffect, useCallback, memo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Alert,
  AlertDescription,
} from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Key,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  EyeOff,
  Send,
  MessageSquare,
  Bell,
  TestTube,
  ExternalLink,
  Trash2,
  Search,
  Users,
} from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { cn } from '@/lib/utils';

// Format currency
const formatCurrency = (value: number) => 
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);

// Section Card Component
const SectionCard = memo(function SectionCard({ 
  title, 
  description, 
  icon: Icon, 
  children 
}: { 
  title: string; 
  description: string; 
  icon: React.ElementType; 
  children: React.ReactNode;
}) {
  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-primary" />
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
});

export function SettingsView() {
  const { user } = useAuthStore();
  
  // Loading states
  const [loading, setLoading] = useState(true);
  
  // Facebook credentials state
  const [fbAppId, setFbAppId] = useState('');
  const [fbAppSecret, setFbAppSecret] = useState('');
  const [fbAccessToken, setFbAccessToken] = useState('');
  const [showFbSecret, setShowFbSecret] = useState(false);
  const [showFbToken, setShowFbToken] = useState(false);
  const [fbTesting, setFbTesting] = useState(false);
  const [fbSaving, setFbSaving] = useState(false);
  const [fbResult, setFbResult] = useState<{ success: boolean; message: string } | null>(null);
  const [hasFbCreds, setHasFbCreds] = useState(false);
  const [fbDeleting, setFbDeleting] = useState(false);

  // Ad Account Selection Modal
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [availableAccounts, setAvailableAccounts] = useState<any[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set());
  const [accountSearch, setAccountSearch] = useState('');
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [savingAccounts, setSavingAccounts] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Telegram state
  const [tgBotToken, setTgBotToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgWebhook, setTgWebhook] = useState('');
  const [showTgToken, setShowTgToken] = useState(false);
  const [tgTesting, setTgTesting] = useState(false);
  const [tgSaving, setTgSaving] = useState(false);
  const [tgResult, setTgResult] = useState<{ success: boolean; message: string } | null>(null);
  const [hasTgSettings, setHasTgSettings] = useState(false);
  const [tgNotifications, setTgNotifications] = useState({
    budgetAlerts: true,
    statusChanges: true,
    dailyReports: false,
    weeklyReports: true,
    lowBalanceAlerts: true, // Alert when balance < 100000 IDR
  });

  // Load existing data
  useEffect(() => {
    if (!user?.id) return;
    
    const loadData = async () => {
      setLoading(true);
      
      try {
        // Load FB credentials
        const fbRes = await fetch(`/api/fb-credentials?userId=${user.id}`);
        const fbData = await fbRes.json();
        setHasFbCreds(fbData.hasCredentials || false);
        
        // Load Telegram settings
        const tgRes = await fetch(`/api/telegram-settings?userId=${user.id}`);
        const tgData = await tgRes.json();
        
        if (tgData.settings) {
          setHasTgSettings(true);
          setTgWebhook(tgData.settings.webhook_url || '');
          setTgNotifications({
            budgetAlerts: tgData.settings.notify_budget_alerts ?? true,
            statusChanges: tgData.settings.notify_status_changes ?? true,
            dailyReports: tgData.settings.notify_daily_reports ?? false,
            weeklyReports: tgData.settings.notify_weekly_reports ?? true,
            lowBalanceAlerts: tgData.settings.notify_low_balance ?? true,
          });
        }
      } catch (error) {
        console.error('Error loading settings:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadData();
  }, [user?.id]);

  // Test Facebook credentials
  const testFbCredentials = async () => {
    if (!fbAppId || !fbAppSecret || !fbAccessToken) {
      setFbResult({ success: false, message: 'Please fill all fields' });
      return;
    }
    setFbTesting(true);
    setFbResult(null);
    
    try {
      const response = await fetch('/api/fb-credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId: fbAppId, appSecret: fbAppSecret, accessToken: fbAccessToken }),
      });
      
      const data = await response.json();
      
      if (data.valid) {
        setFbResult({ success: true, message: 'Credentials valid!' });
      } else {
        setFbResult({ success: false, message: data.error || 'Invalid credentials' });
      }
    } catch (error) {
      setFbResult({ success: false, message: 'Failed to test credentials' });
    } finally {
      setFbTesting(false);
    }
  };

  // Save Facebook credentials
  const saveFbCredentials = async () => {
    if (!user?.id || !fbAppId || !fbAppSecret || !fbAccessToken) {
      setFbResult({ success: false, message: 'Please fill all fields' });
      return;
    }
    
    setFbSaving(true);
    setFbResult(null);
    
    try {
      const response = await fetch('/api/fb-credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          appId: fbAppId,
          appSecret: fbAppSecret,
          accessToken: fbAccessToken
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setHasFbCreds(true);
        setFbResult({ success: true, message: 'Credentials saved successfully!' });
        // Clear form
        setFbAppId('');
        setFbAppSecret('');
        setFbAccessToken('');
        
        // Fetch ad accounts and show selection modal
        fetchAdAccounts();
      } else {
        setFbResult({ success: false, message: data.error || 'Failed to save' });
      }
    } catch (error) {
      setFbResult({ success: false, message: 'Failed to save credentials' });
    } finally {
      setFbSaving(false);
    }
  };

  // Fetch ad accounts from Facebook
  const fetchAdAccounts = async () => {
    if (!user?.id) {
      setFbResult({ success: false, message: 'User not logged in' });
      return;
    }
    
    setLoadingAccounts(true);
    setModalError(null);
    setAvailableAccounts([]);
    setSelectedAccounts(new Set());
    setShowAccountModal(true); // Open modal FIRST
    
    try {
      console.log('[Settings] Fetching ad accounts for user:', user.id);
      
      // First, get currently selected accounts from database
      const savedResponse = await fetch(`/api/ad-accounts?userId=${user.id}`);
      const savedData = await savedResponse.json();
      const savedAccountIds = new Set(
        (savedData.accounts || []).map((a: any) => a.id)
      );
      console.log('[Settings] Previously saved accounts:', savedAccountIds.size);
      
      // Then fetch all available accounts from Facebook
      const response = await fetch('/api/ad-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userId: user.id,
          limit: 500 
        }),
      });
      
      const data = await response.json();
      console.log('[Settings] Ad accounts response:', { 
        ok: response.ok, 
        status: response.status,
        accountsCount: data.accounts?.length || 0,
        error: data.error,
        message: data.message
      });
      
      if (response.ok) {
        if (data.accounts && data.accounts.length > 0) {
          console.log('[Settings] Setting available accounts:', data.accounts.length);
          setAvailableAccounts(data.accounts);
          
          // Pre-select only the previously saved accounts
          if (savedAccountIds.size > 0) {
            setSelectedAccounts(savedAccountIds);
            console.log('[Settings] Pre-selected saved accounts:', savedAccountIds.size);
          } else {
            // If no previously saved accounts, select all by default (for new users)
            setSelectedAccounts(new Set(data.accounts.map((a: any) => a.id)));
            console.log('[Settings] No saved accounts, selecting all');
          }
        } else {
          // Show more detailed error message
          const errorMsg = data.error || data.message || 'Tidak ada akun iklan ditemukan. Pastikan token memiliki permission ads_read dan Anda memiliki akses ke akun iklan.';
          console.log('[Settings] No accounts found:', errorMsg);
          setModalError(errorMsg);
        }
      } else {
        // Handle error response with details
        let errorMsg = data.error || 'Gagal mengambil data akun iklan';
        console.log('[Settings] Error:', errorMsg);
        setModalError(errorMsg);
      }
    } catch (error) {
      console.error('[Settings] Error fetching ad accounts:', error);
      setModalError('Terjadi kesalahan saat mengambil data');
    } finally {
      setLoadingAccounts(false);
    }
  };

  // Toggle account selection
  const toggleAccount = (accountId: string) => {
    setSelectedAccounts(prev => {
      const next = new Set(prev);
      if (next.has(accountId)) {
        next.delete(accountId);
      } else {
        next.add(accountId);
      }
      return next;
    });
  };

  // Select/Deselect all
  const toggleAllAccounts = () => {
    if (selectedAccounts.size === filteredAccounts.length) {
      setSelectedAccounts(new Set());
    } else {
      setSelectedAccounts(new Set(filteredAccounts.map(a => a.id)));
    }
  };

  // Save selected accounts
  const saveSelectedAccounts = async () => {
    if (!user?.id) return;
    
    setSavingAccounts(true);
    
    try {
      const response = await fetch('/api/ad-accounts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          accountIds: Array.from(selectedAccounts),
        }),
      });
      
      if (response.ok) {
        setShowAccountModal(false);
        setFbResult({ success: true, message: `${selectedAccounts.size} akun dipilih untuk dimonitor` });
      } else {
        setModalError('Failed to save selections');
      }
    } catch (error) {
      console.error('Error saving selections:', error);
      setModalError('Failed to save selections');
    } finally {
      setSavingAccounts(false);
    }
  };

  // Delete Facebook credentials
  const deleteFbCredentials = async () => {
    if (!user?.id) return;
    if (!confirm('Are you sure you want to delete your Facebook credentials?')) return;
    
    setFbDeleting(true);
    
    try {
      const response = await fetch(`/api/fb-credentials?userId=${user.id}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setHasFbCreds(false);
        setFbResult({ success: true, message: 'Credentials deleted' });
      }
    } catch (error) {
      setFbResult({ success: false, message: 'Failed to delete' });
    } finally {
      setFbDeleting(false);
    }
  };

  // Test Telegram
  const testTelegram = async () => {
    if (!tgBotToken || !tgChatId) {
      setTgResult({ success: false, message: 'Bot token and Chat ID required' });
      return;
    }
    setTgTesting(true);
    setTgResult(null);
    
    try {
      const response = await fetch('/api/telegram-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botToken: tgBotToken, chatId: tgChatId }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        setTgResult({ success: true, message: 'Test message sent!' });
      } else {
        setTgResult({ success: false, message: data.error || 'Failed to send' });
      }
    } catch (error) {
      setTgResult({ success: false, message: 'Failed to test' });
    } finally {
      setTgTesting(false);
    }
  };

  // Save Telegram settings
  const saveTelegram = async () => {
    if (!user?.id || !tgBotToken || !tgChatId) {
      setTgResult({ success: false, message: 'Please fill all fields' });
      return;
    }
    
    setTgSaving(true);
    setTgResult(null);
    
    try {
      const response = await fetch('/api/telegram-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          botToken: tgBotToken,
          chatId: tgChatId,
          ...tgNotifications
        }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setHasTgSettings(true);
        setTgResult({ success: true, message: 'Telegram settings saved!' });
        setTgBotToken('');
        setTgChatId('');
      } else {
        setTgResult({ success: false, message: data.error || 'Failed to save' });
      }
    } catch (error) {
      setTgResult({ success: false, message: 'Failed to save' });
    } finally {
      setTgSaving(false);
    }
  };

  // Set webhook
  const setWebhook = async () => {
    if (!tgBotToken) {
      setTgResult({ success: false, message: 'Bot token required' });
      return;
    }
    setTgTesting(true);
    
    try {
      const webhookUrl = `${window.location.origin}/api/telegram/webhook`;
      
      const response = await fetch('/api/telegram-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botToken: tgBotToken, setWebhook: true, webhookUrl }),
      });
      
      setTgWebhook(webhookUrl);
      setTgResult({ success: true, message: `Webhook set: ${webhookUrl}` });
    } catch (error) {
      setTgResult({ success: false, message: 'Failed to set webhook' });
    } finally {
      setTgTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  // Filter accounts by search
  const filteredAccounts = availableAccounts.filter(acc =>
    accountSearch ? acc.name.toLowerCase().includes(accountSearch.toLowerCase()) : true
  );

  return (
    <div className="space-y-4 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Konfigurasi API dan notifikasi</p>
      </div>

      <Tabs defaultValue="facebook" className="space-y-4">
        <TabsList className="bg-card border border-border">
          <TabsTrigger value="facebook" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Key className="h-3.5 w-3.5 mr-1.5" />
            Facebook API
          </TabsTrigger>
          <TabsTrigger value="telegram" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Telegram
          </TabsTrigger>
        </TabsList>

        {/* Facebook Tab */}
        <TabsContent value="facebook" className="space-y-4 mt-0">
          {/* Status */}
          {hasFbCreds && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-green-500/10 border border-green-500/20">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-sm">Facebook API connected</span>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={fetchAdAccounts}
                  className="text-xs cursor-pointer"
                  type="button"
                >
                  <Users className="h-3 w-3 mr-1" />
                  Pilih Akun
                </Button>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-red-500 hover:text-red-600"
                  onClick={deleteFbCredentials}
                  disabled={fbDeleting}
                  type="button"
                >
                  {fbDeleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                </Button>
              </div>
            </div>
          )}

          <SectionCard
            title="Facebook Credentials"
            description="Connect your Facebook Ads account"
            icon={Key}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">App ID</Label>
                <Input
                  placeholder="123456789012345"
                  value={fbAppId}
                  onChange={(e) => setFbAppId(e.target.value)}
                  className="h-9 bg-background border-border font-mono text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">App Secret</Label>
                <div className="relative">
                  <Input
                    type={showFbSecret ? 'text' : 'password'}
                    placeholder="your-app-secret"
                    value={fbAppSecret}
                    onChange={(e) => setFbAppSecret(e.target.value)}
                    className="h-9 bg-background border-border font-mono text-sm pr-9"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-9 w-9"
                    onClick={() => setShowFbSecret(!showFbSecret)}
                  >
                    {showFbSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Access Token</Label>
                <div className="relative">
                  <Input
                    type={showFbToken ? 'text' : 'password'}
                    placeholder="your-access-token"
                    value={fbAccessToken}
                    onChange={(e) => setFbAccessToken(e.target.value)}
                    className="h-9 bg-background border-border font-mono text-sm pr-9"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-9 w-9"
                    onClick={() => setShowFbToken(!showFbToken)}
                  >
                    {showFbToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>

              {fbResult && (
                <Alert className={cn('py-2', fbResult.success ? 'border-green-500/50 bg-green-500/10' : 'border-destructive/50 bg-destructive/10')}>
                  {fbResult.success ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
                  <AlertDescription className="text-xs">{fbResult.message}</AlertDescription>
                </Alert>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button size="sm" variant="outline" onClick={testFbCredentials} disabled={fbTesting || fbSaving} type="button">
                  {fbTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TestTube className="h-3.5 w-3.5" />}
                  <span className="ml-1.5">Test</span>
                </Button>
                <Button size="sm" onClick={saveFbCredentials} disabled={fbTesting || fbSaving} type="button">
                  {fbSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Key className="h-3.5 w-3.5" />}
                  <span className="ml-1.5">Save</span>
                </Button>
              </div>
            </div>
          </SectionCard>

          {/* Help */}
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <ExternalLink className="h-4 w-4 text-primary" />
                </div>
                <div className="space-y-1 text-sm">
                  <p className="font-medium">How to get credentials</p>
                  <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
                    <li>Create app at <a href="https://developers.facebook.com/apps" target="_blank" className="text-primary hover:underline">Facebook Developer Console</a></li>
                    <li>Add Marketing API product</li>
                    <li>Generate long-lived access token with ads_read permission</li>
                  </ol>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Telegram Tab */}
        <TabsContent value="telegram" className="space-y-4 mt-0">
          {/* Status */}
          {hasTgSettings && (
            <div className="flex items-center justify-between p-3 rounded-lg bg-green-500/10 border border-green-500/20">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-sm">Telegram bot connected</span>
              </div>
              <Badge variant="outline" className="badge-active text-xs">Active</Badge>
            </div>
          )}

          <SectionCard
            title="Telegram Bot Configuration"
            description="Setup notifications to your Telegram"
            icon={Send}
          >
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Bot Token</Label>
                <div className="relative">
                  <Input
                    type={showTgToken ? 'text' : 'password'}
                    placeholder="123456789:ABCdefGHIjklMNOpqrsTUVwxyz"
                    value={tgBotToken}
                    onChange={(e) => setTgBotToken(e.target.value)}
                    className="h-9 bg-background border-border font-mono text-sm pr-9"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-9 w-9"
                    onClick={() => setShowTgToken(!showTgToken)}
                  >
                    {showTgToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground">Get from @BotFather on Telegram</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Chat ID</Label>
                <Input
                  placeholder="-1001234567890"
                  value={tgChatId}
                  onChange={(e) => setTgChatId(e.target.value)}
                  className="h-9 bg-background border-border font-mono text-sm"
                />
                <p className="text-[10px] text-muted-foreground">Your group or channel ID</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Webhook URL</Label>
                <div className="flex items-center gap-2">
                  <Input
                    value={tgWebhook || 'Click "Set Webhook" to generate'}
                    readOnly
                    className="h-9 bg-background border-border font-mono text-sm"
                  />
                  <Button size="sm" variant="outline" onClick={setWebhook} disabled={tgTesting} type="button">
                    Set Webhook
                  </Button>
                </div>
              </div>

              {tgResult && (
                <Alert className={cn('py-2', tgResult.success ? 'border-green-500/50 bg-green-500/10' : 'border-destructive/50 bg-destructive/10')}>
                  {tgResult.success ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <XCircle className="h-4 w-4 text-destructive" />}
                  <AlertDescription className="text-xs">{tgResult.message}</AlertDescription>
                </Alert>
              )}

              <div className="flex items-center gap-2 pt-2">
                <Button size="sm" variant="outline" onClick={testTelegram} disabled={tgTesting || tgSaving} type="button">
                  {tgTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquare className="h-3.5 w-3.5" />}
                  <span className="ml-1.5">Test</span>
                </Button>
                <Button size="sm" onClick={saveTelegram} disabled={tgTesting || tgSaving} type="button">
                  {tgSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  <span className="ml-1.5">Save</span>
                </Button>
              </div>
            </div>
          </SectionCard>

          {/* Notification Preferences */}
          <SectionCard
            title="Notification Preferences"
            description="Choose what notifications to receive"
            icon={Bell}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Automation Alerts</p>
                  <p className="text-xs text-muted-foreground">Budget increase, decrease, pause, resume notifications</p>
                </div>
                <Switch
                  checked={tgNotifications.budgetAlerts}
                  onCheckedChange={(checked) => setTgNotifications({ ...tgNotifications, budgetAlerts: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Status Changes</p>
                  <p className="text-xs text-muted-foreground">Account/campaign disabled</p>
                </div>
                <Switch
                  checked={tgNotifications.statusChanges}
                  onCheckedChange={(checked) => setTgNotifications({ ...tgNotifications, statusChanges: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Low Balance Alerts</p>
                  <p className="text-xs text-muted-foreground">When remaining balance &lt; Rp 100.000</p>
                </div>
                <Switch
                  checked={tgNotifications.lowBalanceAlerts}
                  onCheckedChange={(checked) => setTgNotifications({ ...tgNotifications, lowBalanceAlerts: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Daily Reports</p>
                  <p className="text-xs text-muted-foreground">Summary every day at 9 AM</p>
                </div>
                <Switch
                  checked={tgNotifications.dailyReports}
                  onCheckedChange={(checked) => setTgNotifications({ ...tgNotifications, dailyReports: checked })}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Weekly Reports</p>
                  <p className="text-xs text-muted-foreground">Summary every Monday</p>
                </div>
                <Switch
                  checked={tgNotifications.weeklyReports}
                  onCheckedChange={(checked) => setTgNotifications({ ...tgNotifications, weeklyReports: checked })}
                />
              </div>
            </div>
          </SectionCard>

          {/* Telegram Help */}
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <MessageSquare className="h-4 w-4 text-primary" />
                </div>
                <div className="space-y-1 text-sm">
                  <p className="font-medium">Setup Telegram Bot</p>
                  <ol className="text-xs text-muted-foreground space-y-1 list-decimal list-inside">
                    <li>Open Telegram and search @BotFather</li>
                    <li>Send /newbot and follow instructions</li>
                    <li>Copy the bot token</li>
                    <li>Add bot to your group/channel</li>
                    <li>Get Chat ID: add @getidsbot to group or use API</li>
                  </ol>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Ad Account Selection Modal */}
      <Dialog open={showAccountModal} onOpenChange={setShowAccountModal}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <Users className="h-5 w-5" />
              Pilih Akun Iklan
            </DialogTitle>
            <DialogDescription>
              Pilih akun iklan yang ingin Anda monitor
            </DialogDescription>
          </DialogHeader>
          
          {loadingAccounts ? (
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin mb-4" />
              <p className="text-sm text-muted-foreground">Mengambil data akun iklan dari Facebook...</p>
            </div>
          ) : modalError ? (
            <div className="flex flex-col items-center justify-center py-16">
              <XCircle className="h-12 w-12 text-red-500 mb-4" />
              <p className="text-sm text-center">{modalError}</p>
              <Button 
                variant="outline" 
                size="sm" 
                className="mt-4"
                onClick={() => setShowAccountModal(false)}
              >
                Tutup
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 py-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Cari akun..."
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    className="pl-8 h-8 text-sm bg-background border-border"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{selectedAccounts.size} dipilih</span>
                  <Button size="sm" variant="outline" onClick={toggleAllAccounts} className="text-xs" type="button">
                    {selectedAccounts.size === filteredAccounts.length ? 'Unselect All' : 'Select All'}
                  </Button>
                </div>
              </div>
              
              <div className="flex-1 overflow-auto border border-border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="bg-card w-12"></TableHead>
                      <TableHead className="bg-card">NAMA AKUN</TableHead>
                      <TableHead className="bg-card">STATUS</TableHead>
                      <TableHead className="bg-card text-right">SPENT</TableHead>
                      <TableHead className="bg-card text-right">SALDO</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAccounts.map((acc) => (
                      <TableRow 
                        key={acc.id} 
                        className="border-border cursor-pointer"
                        onClick={() => toggleAccount(acc.id)}
                      >
                        <TableCell>
                          <Checkbox 
                            checked={selectedAccounts.has(acc.id)}
                            onCheckedChange={() => toggleAccount(acc.id)}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{acc.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={acc.account_status === 1 ? 'badge-active' : 'badge-disabled'}>
                            {acc.account_status === 1 ? 'ACTIVE' : 'DISABLED'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(acc.amount_spent || 0)}</TableCell>
                        <TableCell className="text-right">{formatCurrency(acc.balance || 0)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              
              <DialogFooter className="mt-4">
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => setShowAccountModal(false)}
                  type="button"
                >
                  Batal
                </Button>
                <Button 
                  size="sm" 
                  onClick={saveSelectedAccounts}
                  disabled={savingAccounts || selectedAccounts.size === 0}
                  type="button"
                >
                  {savingAccounts && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                  Simpan ({selectedAccounts.size})
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

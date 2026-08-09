'use client';

import { useState, useEffect, useCallback, memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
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
  Shield,
  Database,
  Server,
  RefreshCw,
  Settings,
  Clock,
  CheckCircle2,
  User,
  Key,
  MessageSquare,
  Loader2,
  Edit,
  Trash2,
  AlertTriangle,
  Copy,
  Check,
  ArrowLeftRight,
  LogIn,
} from 'lucide-react';
import { useAuthStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Status Card Component
const StatusCard = memo(function StatusCard({ 
  title, 
  value, 
  status, 
  icon: Icon 
}: { 
  title: string; 
  value: string; 
  status: 'ok' | 'warning' | 'error';
  icon: React.ElementType;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
      <div className={cn(
        'p-2 rounded-lg',
        status === 'ok' && 'bg-green-500/10',
        status === 'warning' && 'bg-yellow-500/10',
        status === 'error' && 'bg-red-500/10'
      )}>
        <Icon className={cn(
          'h-4 w-4',
          status === 'ok' && 'text-green-500',
          status === 'warning' && 'text-yellow-500',
          status === 'error' && 'text-red-500'
        )} />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{title}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
      {status === 'ok' && <CheckCircle2 className="h-4 w-4 text-green-500 ml-auto" />}
    </div>
  );
});

interface UserItem {
  id: string;
  email: string;
  name: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  last_login: string | null;
  hasFbCredentials: boolean;
  hasTelegram: boolean;
  accountsCount: number;
}

export function AdminView() {
  const { user, setUser } = useAuthStore();
  
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [editDialog, setEditDialog] = useState<{ open: boolean; user: UserItem | null }>({ open: false, user: null });
  const [deleteDialog, setDeleteDialog] = useState<{ open: boolean; user: UserItem | null }>({ open: false, user: null });
  const [loginAsDialog, setLoginAsDialog] = useState<{ open: boolean; user: UserItem | null }>({ open: false, user: null });
  const [saving, setSaving] = useState(false);
  const [impersonating, setImpersonating] = useState(false);
  
  // Configuration states
  const [syncBatchSize, setSyncBatchSize] = useState('10');
  const [maxAccounts, setMaxAccounts] = useState('500');
  const [cronSecret, setCronSecret] = useState('');
  const [copied, setCopied] = useState(false);

  // Generate cron secret
  const generateCronSecret = () => {
    const secret = 'cron_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
    setCronSecret(secret);
    toast.success('Cron secret generated!');
  };

  // Copy to clipboard
  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Fetch users
  const fetchUsers = useCallback(async () => {
    if (!user?.id) return;
    
    setLoading(true);
    try {
      const response = await fetch(`/api/users?adminUserId=${user.id}`);
      const data = await response.json();
      
      if (response.ok) {
        setUsers(data.users || []);
      } else {
        console.error('Error fetching users:', data.error);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Check if admin
  if (user?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <AlertTriangle className="h-12 w-12 text-yellow-500" />
        <div className="text-center">
          <h2 className="text-xl font-bold">Access Denied</h2>
          <p className="text-muted-foreground text-sm">You need admin privileges to access this page</p>
        </div>
      </div>
    );
  }

  // Update user role
  const updateRole = async (targetUserId: string, newRole: string) => {
    if (!user?.id) return;
    
    setSaving(true);
    try {
      const response = await fetch('/api/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminUserId: user.id,
          targetUserId,
          role: newRole
        }),
      });
      
      if (response.ok) {
        setUsers(prev => prev.map(u => 
          u.id === targetUserId ? { ...u, role: newRole } : u
        ));
        setEditDialog({ open: false, user: null });
        toast.success('User role updated');
      }
    } catch (error) {
      console.error('Error updating user:', error);
      toast.error('Failed to update user');
    } finally {
      setSaving(false);
    }
  };

  // Delete user
  const deleteUser = async (targetUserId: string) => {
    if (!user?.id) return;
    
    setSaving(true);
    try {
      const response = await fetch(`/api/users?adminUserId=${user.id}&userId=${targetUserId}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        setUsers(prev => prev.filter(u => u.id !== targetUserId));
        setDeleteDialog({ open: false, user: null });
        toast.success('User deleted');
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      toast.error('Failed to delete user');
    } finally {
      setSaving(false);
    }
  };

  // Login As (impersonate user)
  const handleLoginAs = async (targetUser: UserItem) => {
    if (!user?.id) return;
    
    setImpersonating(true);
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'loginAs',
          adminUserId: user.id,
          targetUserId: targetUser.id
        }),
      });

      const data = await response.json();

      if (response.ok) {
        // Store original admin ID for "Back to Admin" feature
        localStorage.setItem('originalAdminId', user.id);
        localStorage.setItem('isImpersonating', 'true');
        
        // Update the current user state
        setUser(data.user);
        
        // Close dialog
        setLoginAsDialog({ open: false, user: null });
        toast.success(`Now viewing as ${targetUser.name || targetUser.email}`);
      } else {
        toast.error(data.error || 'Failed to login as user');
      }
    } catch (error) {
      console.error('Error logging in as user:', error);
      toast.error('An error occurred');
    } finally {
      setImpersonating(false);
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold">Admin Panel</h1>
        <p className="text-sm text-muted-foreground">System configuration & user management</p>
      </div>

      {/* System Status */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">System Status</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 grid-cols-1 sm:grid-cols-3">
          <StatusCard title="Database" value="Connected" status="ok" icon={Database} />
          <StatusCard title="API" value="Operational" status="ok" icon={RefreshCw} />
          <StatusCard title="Cron Jobs" value="Active" status="ok" icon={Clock} />
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">Users</CardTitle>
            </div>
            <Badge variant="outline" className="text-xs">{users.length} users</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">Loading users...</p>
            </div>
          ) : users.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <User className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No users found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="bg-card">User</TableHead>
                  <TableHead className="bg-card">Role</TableHead>
                  <TableHead className="bg-card">API</TableHead>
                  <TableHead className="bg-card">Telegram</TableHead>
                  <TableHead className="bg-card w-28">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id} className="border-border">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-7 w-7">
                          <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                            {(u.name || u.email)?.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium text-sm">{u.name || 'No name'}</p>
                          <p className="text-xs text-muted-foreground">{u.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs',
                          u.role === 'admin' ? 'bg-primary/10 text-primary border-primary/20' : ''
                        )}
                      >
                        {u.role === 'admin' && <Shield className="mr-1 h-3 w-3" />}
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.hasFbCredentials ? (
                        <Badge variant="outline" className="badge-active text-xs">
                          <Key className="mr-1 h-3 w-3" />
                          Connected
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {u.hasTelegram ? (
                        <Badge variant="outline" className="badge-active text-xs">
                          <MessageSquare className="mr-1 h-3 w-3" />
                          Connected
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {/* Login As Button */}
                        {u.id !== user?.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-primary"
                            title="Login as this user"
                            onClick={() => setLoginAsDialog({ open: true, user: u })}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setEditDialog({ open: true, user: u })}
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </Button>
                        {u.id !== user?.id && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => setDeleteDialog({ open: true, user: u })}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Settings */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Configuration</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Sync Batch Size</p>
              <p className="text-xs text-muted-foreground">Items per batch</p>
            </div>
            <Select value={syncBatchSize} onValueChange={setSyncBatchSize}>
              <SelectTrigger className="w-24 h-8 bg-background border-border text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                <SelectItem value="5">5</SelectItem>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Max Accounts</p>
              <p className="text-xs text-muted-foreground">Per user limit</p>
            </div>
            <Select value={maxAccounts} onValueChange={setMaxAccounts}>
              <SelectTrigger className="w-24 h-8 bg-background border-border text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                <SelectItem value="100">100</SelectItem>
                <SelectItem value="250">250</SelectItem>
                <SelectItem value="500">500</SelectItem>
                <SelectItem value="1000">1000</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Cron Secret</p>
                <p className="text-xs text-muted-foreground">For external cron jobs</p>
              </div>
              <Button 
                size="sm" 
                variant="outline" 
                className="h-8 text-xs"
                onClick={generateCronSecret}
              >
                Generate
              </Button>
            </div>
            {cronSecret && (
              <div className="flex items-center gap-2">
                <Input 
                  value={cronSecret} 
                  readOnly 
                  className="h-8 text-xs font-mono bg-background border-border"
                />
                <Button 
                  size="sm" 
                  variant="ghost" 
                  className="h-8 w-8 p-0"
                  onClick={() => copyToClipboard(cronSecret)}
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5" />}
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cron Setup */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Cron Job Setup</CardTitle>
          </div>
          <CardDescription>Configure external cron jobs via cron-job.org</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Campaigns Sync */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Campaigns Sync</p>
            <div className="p-3 rounded-lg bg-secondary/50 font-mono text-xs space-y-1">
              <p><span className="text-muted-foreground">URL:</span> <span className="text-primary">POST /api/cron</span></p>
              <p><span className="text-muted-foreground">Header:</span> <span className="text-primary">Authorization: Bearer YOUR_SECRET</span></p>
              <p><span className="text-muted-foreground">Body:</span></p>
              <pre className="text-green-500">{`{"syncType": "campaigns"}`}</pre>
            </div>
            <p className="text-[10px] text-muted-foreground">Note: Returns immediately (background process)</p>
          </div>
          
          {/* Automation Check */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Budget Automation</p>
            <p className="text-xs text-muted-foreground">Runs every 5 minutes, checks each automation based on its interval</p>
            <div className="p-3 rounded-lg bg-secondary/50 font-mono text-xs space-y-1">
              <p><span className="text-muted-foreground">URL:</span> <span className="text-primary">POST /api/cron</span></p>
              <p><span className="text-muted-foreground">Header:</span> <span className="text-primary">Authorization: Bearer YOUR_SECRET</span></p>
              <p><span className="text-muted-foreground">Body:</span></p>
              <pre className="text-green-500">{`{"syncType": "automation"}`}</pre>
            </div>
            <p className="text-[10px] text-muted-foreground">Note: Returns immediately (background process)</p>
          </div>
          
          {/* Combined */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Combined (Sync + Automation)</p>
            <div className="p-3 rounded-lg bg-secondary/50 font-mono text-xs space-y-1">
              <p><span className="text-muted-foreground">Body:</span></p>
              <pre className="text-green-500">{`{"syncType": "all"}`}</pre>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit User Dialog */}
      <Dialog open={editDialog.open} onOpenChange={(open) => setEditDialog({ open, user: editDialog.user })}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Edit User</DialogTitle>
            <DialogDescription>{editDialog.user?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-xs">Role</Label>
              <Select
                value={editDialog.user?.role || 'user'}
                onValueChange={(value) => updateRole(editDialog.user?.id || '', value)}
              >
                <SelectTrigger className="bg-background border-border h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setEditDialog({ open: false, user: null })}
            >
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete User Dialog */}
      <Dialog open={deleteDialog.open} onOpenChange={(open) => setDeleteDialog({ open, user: deleteDialog.user })}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base">Delete User</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{deleteDialog.user?.email}</strong>? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setDeleteDialog({ open: false, user: null })}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => deleteUser(deleteDialog.user?.id || '')}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Login As Dialog */}
      <Dialog open={loginAsDialog.open} onOpenChange={(open) => setLoginAsDialog({ open, user: loginAsDialog.user })}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <LogIn className="h-4 w-4 text-primary" />
              Login As User
            </DialogTitle>
            <DialogDescription>
              You will be logged in as <strong>{loginAsDialog.user?.name || loginAsDialog.user?.email}</strong>. 
              You can switch back to your admin account from the sidebar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setLoginAsDialog({ open: false, user: null })}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => loginAsDialog.user && handleLoginAs(loginAsDialog.user)}
              disabled={impersonating}
            >
              {impersonating ? (
                <>
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                  Switching...
                </>
              ) : (
                <>
                  <ArrowLeftRight className="mr-2 h-3 w-3" />
                  Switch Account
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

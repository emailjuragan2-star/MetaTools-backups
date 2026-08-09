import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  User, 
  AdAccount, 
  Campaign, 
  AdSet, 
  Ad, 
  SyncJob, 
  FbCredential,
  UserSettings 
} from './supabase';

// Auth Store
interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: true,
      isAuthenticated: false,
      setUser: (user) => set({ user, isAuthenticated: !!user, isLoading: false }),
      setLoading: (loading) => set({ isLoading: loading }),
      logout: () => set({ user: null, isAuthenticated: false }),
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ user: state.user }),
    }
  )
);

// Facebook Credentials Store
interface FbCredsState {
  credentials: FbCredential | null;
  isValid: boolean;
  isLoading: boolean;
  setCredentials: (creds: FbCredential | null) => void;
  setValid: (valid: boolean) => void;
  setLoading: (loading: boolean) => void;
}

export const useFbCredsStore = create<FbCredsState>()(
  persist(
    (set) => ({
      credentials: null,
      isValid: false,
      isLoading: false,
      setCredentials: (creds) => set({ credentials: creds, isValid: creds?.is_valid || false }),
      setValid: (valid) => set({ isValid: valid }),
      setLoading: (loading) => set({ isLoading: loading }),
    }),
    {
      name: 'fb-creds-storage',
    }
  )
);

// Ad Accounts Store
interface AdAccountsState {
  accounts: AdAccount[];
  selectedAccounts: string[];
  isLoading: boolean;
  searchQuery: string;
  statusFilter: 'all' | 'active' | 'spending' | 'disabled';
  setAccounts: (accounts: AdAccount[]) => void;
  addAccounts: (accounts: AdAccount[]) => void;
  setSelectedAccounts: (ids: string[]) => void;
  toggleAccountSelection: (id: string) => void;
  setLoading: (loading: boolean) => void;
  setSearchQuery: (query: string) => void;
  setStatusFilter: (filter: 'all' | 'active' | 'spending' | 'disabled') => void;
}

export const useAdAccountsStore = create<AdAccountsState>()((set) => ({
  accounts: [],
  selectedAccounts: [],
  isLoading: false,
  searchQuery: '',
  statusFilter: 'all',
  setAccounts: (accounts) => set({ accounts }),
  addAccounts: (newAccounts) => set((state) => ({ 
    accounts: [...state.accounts, ...newAccounts] 
  })),
  setSelectedAccounts: (ids) => set({ selectedAccounts: ids }),
  toggleAccountSelection: (id) => set((state) => ({
    selectedAccounts: state.selectedAccounts.includes(id)
      ? state.selectedAccounts.filter((aid) => aid !== id)
      : [...state.selectedAccounts, id]
  })),
  setLoading: (loading) => set({ isLoading: loading }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setStatusFilter: (filter) => set({ statusFilter: filter }),
}));

// Campaigns Store
interface CampaignsState {
  campaigns: Campaign[];
  adSets: Record<string, AdSet[]>;
  ads: Record<string, Ad[]>;
  selectedCampaignId: string | null;
  isLoading: boolean;
  expandedCampaigns: string[];
  setCampaigns: (campaigns: Campaign[]) => void;
  updateCampaign: (id: string, updates: Partial<Campaign>) => void;
  setAdSets: (campaignId: string, adSets: AdSet[]) => void;
  setAds: (adSetId: string, ads: Ad[]) => void;
  setSelectedCampaign: (id: string | null) => void;
  setLoading: (loading: boolean) => void;
  toggleCampaignExpand: (id: string) => void;
}

export const useCampaignsStore = create<CampaignsState>()((set) => ({
  campaigns: [],
  adSets: {},
  ads: {},
  selectedCampaignId: null,
  isLoading: false,
  expandedCampaigns: [],
  setCampaigns: (campaigns) => set({ campaigns }),
  updateCampaign: (id, updates) => set((state) => ({
    campaigns: state.campaigns.map((c) => 
      c.id === id ? { ...c, ...updates } : c
    )
  })),
  setAdSets: (campaignId, adSets) => set((state) => ({
    adSets: { ...state.adSets, [campaignId]: adSets }
  })),
  setAds: (adSetId, ads) => set((state) => ({
    ads: { ...state.ads, [adSetId]: ads }
  })),
  setSelectedCampaign: (id) => set({ selectedCampaignId: id }),
  setLoading: (loading) => set({ isLoading: loading }),
  toggleCampaignExpand: (id) => set((state) => ({
    expandedCampaigns: state.expandedCampaigns.includes(id)
      ? state.expandedCampaigns.filter((cid) => cid !== id)
      : [...state.expandedCampaigns, id]
  })),
}));

// Sync Jobs Store
interface SyncJobsState {
  currentJob: SyncJob | null;
  isSyncing: boolean;
  autoRefreshEnabled: boolean;
  autoRefreshInterval: number;
  lastSyncTime: Date | null;
  syncProgress: { current: number; total: number };
  setCurrentJob: (job: SyncJob | null) => void;
  setSyncing: (syncing: boolean) => void;
  setAutoRefreshEnabled: (enabled: boolean) => void;
  setAutoRefreshInterval: (interval: number) => void;
  setLastSyncTime: (time: Date | null) => void;
  setSyncProgress: (current: number, total: number) => void;
}

export const useSyncJobsStore = create<SyncJobsState>()(
  persist(
    (set) => ({
      currentJob: null,
      isSyncing: false,
      autoRefreshEnabled: false,
      autoRefreshInterval: 300, // 5 minutes
      lastSyncTime: null,
      syncProgress: { current: 0, total: 0 },
      setCurrentJob: (job) => set({ currentJob: job }),
      setSyncing: (syncing) => set({ isSyncing: syncing }),
      setAutoRefreshEnabled: (enabled) => set({ autoRefreshEnabled: enabled }),
      setAutoRefreshInterval: (interval) => set({ autoRefreshInterval: interval }),
      setLastSyncTime: (time) => set({ lastSyncTime: time }),
      setSyncProgress: (current, total) => set({ syncProgress: { current, total } }),
    }),
    {
      name: 'sync-jobs-storage',
      partialize: (state) => ({ 
        autoRefreshEnabled: state.autoRefreshEnabled,
        autoRefreshInterval: state.autoRefreshInterval,
        lastSyncTime: state.lastSyncTime
      }),
    }
  )
);

// Settings Store
interface SettingsState {
  settings: UserSettings | null;
  isLoading: boolean;
  setSettings: (settings: UserSettings | null) => void;
  setLoading: (loading: boolean) => void;
  updateSettings: (updates: Partial<UserSettings>) => void;
}

export const useSettingsStore = create<SettingsState>()((set) => ({
  settings: null,
  isLoading: false,
  setSettings: (settings) => set({ settings }),
  setLoading: (loading) => set({ isLoading: loading }),
  updateSettings: (updates) => set((state) => ({
    settings: state.settings ? { ...state.settings, ...updates } : null
  })),
}));

// UI Store
interface UIState {
  sidebarCollapsed: boolean;
  activeTab: string;
  modalOpen: string | null;
  toggleSidebar: () => void;
  setActiveTab: (tab: string) => void;
  setModalOpen: (modal: string | null) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      activeTab: 'dashboard',
      modalOpen: null,
      toggleSidebar: () => set((state) => ({ 
        sidebarCollapsed: !state.sidebarCollapsed 
      })),
      setActiveTab: (tab) => set({ activeTab: tab }),
      setModalOpen: (modal) => set({ modalOpen: modal }),
    }),
    {
      name: 'ui-storage',
      partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed }),
    }
  )
);

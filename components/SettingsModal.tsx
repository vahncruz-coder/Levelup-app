import React, { useState, useRef } from 'react';
import {
  X,
  Key,
  Link,
  Shield,
  PlusCircle,
  Trash2,
  Zap,
  User as UserIcon,
  Download,
  Upload,
  RefreshCcw,
  Sliders,
} from 'lucide-react';
import { Integration, Arc, UserState, User, DailyBaseline, ModeFlags } from '../types';
import MyState from './MyState';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User;
  onUpdateUser?: (updates: Partial<User>) => void;
  integrations: Integration[];
  onIntegrationToggle?: (id: string) => void;
  onToggleIntegration?: (id: string) => void;
  allArcs?: Arc[];
  activeArcId?: string | null;
  onSetActiveArc?: (id: string | null) => void;
  onDeleteArc?: (id: string) => void;
  onOpenArcModal?: () => void;
  userState?: UserState;
  onUpdateUserState?: (newState: UserState) => void;
  onDownloadBackup?: () => void;
  onExportData?: () => void;
  onUploadBackup?: (file: File) => void;
  onImportData?: (raw: string) => void;
  onResetData: () => void;
  userName?: string;
  userPicture?: string | null;
  onProfilePictureChange: (dataUrl: string | null) => void;
  apiKey: string;
  onSaveApiKey?: (key: string) => void;
  onOpenApiKeyModal?: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  onUpdateUser,
  integrations,
  onIntegrationToggle,
  onToggleIntegration,
  allArcs = [],
  activeArcId = null,
  onSetActiveArc,
  onDeleteArc,
  onOpenArcModal,
  userState,
  onUpdateUserState,
  onDownloadBackup,
  onExportData,
  onUploadBackup,
  onImportData,
  onResetData,
  userName,
  userPicture,
  onProfilePictureChange,
  apiKey,
  onSaveApiKey,
  onOpenApiKeyModal,
}) => {
  const [localApiKey, setLocalApiKey] = useState(apiKey);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resolvedName = userName || user?.name || 'Shane';
  const resolvedState = userState || user?.state || {
    coreMission: '',
    longTermGoals: '',
    shortTermGoals: '',
    emergencyGoals: '',
    sideQuests: '',
  };

  const baseline: DailyBaseline = user?.dailyBaseline || {
    pushups: 60,
    squats: 60,
    legLifts: 30,
    stretchMinutes: 15,
    runMiles: 2,
    bonusQuestCount: 2,
  };

  const modes: ModeFlags = user?.modes || {
    vacationPaused: false,
    fatigueProtocol: false,
    quietMode: false,
    freeWeightsEnabled: true,
  };

  const handleToggleIntegrationClick = (id: string) => {
    if (onIntegrationToggle) onIntegrationToggle(id);
    if (onToggleIntegration) onToggleIntegration(id);
  };

  const handleSaveKeyClick = () => {
    if (onSaveApiKey) {
      onSaveApiKey(localApiKey);
    } else if (onOpenApiKeyModal) {
      localStorage.setItem('googleAiApiKey', localApiKey);
      onOpenApiKeyModal();
    }
  };

  const handleDownloadClick = () => {
    if (onDownloadBackup) onDownloadBackup();
    else if (onExportData) onExportData();
  };

  const handleUploadFile = (file: File) => {
    if (onUploadBackup) {
      onUploadBackup(file);
    } else if (onImportData) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') onImportData(reader.result);
      };
      reader.readAsText(file);
    }
  };

  const updateBaselineField = (field: keyof DailyBaseline, val: number) => {
    if (!onUpdateUser || !Number.isFinite(val)) return;
    onUpdateUser({
      dailyBaseline: {
        ...baseline,
        [field]: val,
      },
    });
  };

  const toggleModeField = (field: keyof ModeFlags) => {
    if (!onUpdateUser) return;
    onUpdateUser({
      modes: {
        ...modes,
        [field]: !modes[field],
      },
    });
  };

  const handleProfilePicClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onProfilePictureChange(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-primary rounded-2xl p-6 w-full max-w-2xl relative border border-border-color max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-text-secondary hover:text-white"
        >
          <X className="w-6 h-6" />
        </button>

        {/* Account Section */}
        <div>
          <h2 className="font-display font-bold text-xl uppercase tracking-wider mb-4 text-text-primary flex items-center">
            <UserIcon className="w-5 h-5 mr-2.5 text-accent-primary" />
            Account
          </h2>
          <div className="bg-background p-4 rounded-xl border border-border-color flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="relative group">
                <img
                  src={
                    userPicture ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(resolvedName)}&background=0f172a&color=38bdf8`
                  }
                  alt="User profile"
                  className="w-16 h-16 rounded-full object-cover cursor-pointer border border-accent-primary/40"
                  onClick={handleProfilePicClick}
                />
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/png, image/jpeg, image/gif"
                  onChange={handleFileChange}
                />
              </div>
              <div>
                <p className="font-semibold text-text-primary">
                  Profile: <span className="text-accent-primary">{resolvedName}</span>
                </p>
                <div className="flex items-center space-x-4 mt-2">
                  <button
                    type="button"
                    onClick={handleProfilePicClick}
                    className="text-xs text-accent-primary hover:underline flex items-center gap-1"
                  >
                    <Upload size={12} />
                    <span>Upload Picture</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onProfilePictureChange(null)}
                    className="text-xs text-accent-red hover:underline flex items-center gap-1"
                  >
                    <RefreshCcw size={12} />
                    <span>Reset Picture</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Protocol Modes & Daily Baseline */}
        {user && onUpdateUser && (
          <div className="mt-8 pt-6 border-t border-border-color space-y-4">
            <h3 className="font-display font-bold text-xl uppercase tracking-wider text-text-primary flex items-center">
              <Sliders className="w-5 h-5 mr-2.5 text-accent-primary" />
              Protocol Modes &amp; Daily Baseline
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {

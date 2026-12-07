import React, { useEffect, useState, useRef } from 'react';
import {
  Mic,
  Laptop,
  Cloud,
  Users,
  BarChart3,
  BookA,
  Scissors,
  Palette,
  FileText,
  Settings as SettingsIcon,
  Play,
  Pause,
  Copy,
  Check,
  Plus,
  Trash2,
  Square,
  Sparkles,
  Sliders,
  CheckSquare,
  Volume2,
  Key,
  Flame,
  Zap,
  Globe,
  Radio,
  Cpu,
  Type,
  ArrowUpRight,
  ChevronDown,
  ShieldCheck,
  RotateCcw,
  VolumeX,
  Volume1,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Home,
  Sun,
  Moon,
  Monitor,
  Search,
  Clock,
  UserRound,
  Keyboard,
} from 'lucide-react';
import { ShortcutSettings } from './ShortcutSettings';
import {
  DEFAULT_GEMINI_WRITING_MODEL,
  DEFAULT_GROQ_SPEECH_MODEL,
  DEFAULT_OPENAI_SPEECH_MODEL,
  DEFAULT_OPENAI_WRITING_MODEL,
  GROQ_SPEECH_MODELS,
  OPENAI_SPEECH_MODELS,
  groqSpeechModelLabel,
  openAiSpeechModelLabel,
  speechModelLabel,
} from '../shared/speechModels';
import { AccountPrivacy, AdminDashboard } from './AccountPrivacy';
import { accountAccessError } from '../shared/accountAccess';
import type { AccountStatus } from '../shared/cloud';
import { AudioRecorder } from './audioRecorder';
import { WritingMemory } from './WritingMemory';
import { HistoryCorrection, canCorrect } from './HistoryCorrection';
import { WritingSettings } from './WritingSettings';
import { SPEECH_LANGUAGES, supportsSpeechLanguage, providerSupportsLanguage, selectSpeechModel, languageName, usesHindiConversion } from '../shared/speechLanguages';
import { writingProvider } from '../shared/writingConfig';
import { AppearanceSettings } from './AppearanceSettings';
import { LocalSpeechSettings } from './LocalSpeechSettings';
import { FirstRunSetup } from './LocalSetup';
import { BarAvatar } from './BarAvatar';
import { normalizeBarDesign } from '../shared/barDesigns';
import { KeycapCombo, SegmentedControl, SettingGroup, SettingRow, StatusPill, ToggleSwitch } from './ui';
import owlioIcon from '../../assets/brand/owlio-icon.png';

type DashboardTab = 'dictation' | 'words' | 'setup' | 'labs' | 'notetaker' | 'style' | 'settings' | 'models' | 'text' | 'appearance' | 'account' | 'admin';
const TAB_ALIASES: Record<string, DashboardTab> = { dictionary: 'words', snippets: 'words', insights: 'dictation', scratchpad: 'dictation', setup: 'models', style: 'text', labs: 'notetaker' };
type SettingsSection = 'speech' | 'text' | 'general' | 'style';
const SETTINGS_FIELDS: Record<SettingsSection, string[]> = {
  speech: ['localSttModel', 'provider', 'groqApiKey', 'groqSttModel', 'openaiApiKey', 'openaiSttModel', 'localSttUrl', 'dictationLanguage'],
  text: ['writingProvider', 'localLlmModel', 'groqApiKey', 'openaiApiKey', 'openaiWritingModel', 'formattingProvider', 'geminiApiKey', 'geminiModel', 'romanizationProvider', 'localLlmUrl', 'instructModeEnabled'],
  general: ['barDesign', 'microphoneDeviceId', 'micNoiseSuppression', 'micAutoGainControl', 'micEchoCancellation', 'hotkey', 'mode', 'retainAudio', 'startWithWindows'],
  style: ['writingStyle', 'geminiStructuredFormatting', 'contextAwarePunctuation', 'punctuationMode', 'autoLearnCorrections'],
};
const DASHBOARD_TABS: DashboardTab[] = ['dictation', 'words', 'setup', 'labs', 'notetaker', 'style', 'settings', 'models', 'text', 'appearance', 'account', 'admin'];

export const DashboardApp: React.FC = () => {
  const [accountStatus,setAccountStatus]=useState<AccountStatus|null>(null);
  const accessLocked = !!accountAccessError(accountStatus);
  const accessAllowedRef = useRef(false);
  accessAllowedRef.current = !accessLocked;
  useEffect(()=>{
    let mounted=true,observed=false;const api=(window as any).api;
    const unsubscribe=api.onAccountChanged?.((status:AccountStatus)=>{observed=true;if(mounted)setAccountStatus(status);});
    void api.getAccountStatus?.().then((status:AccountStatus)=>{if(mounted&&!observed)setAccountStatus(status);}).catch(()=>{});
    return()=>{mounted=false;unsubscribe?.();};
  },[]);
  const [activeTab, setActiveTab] = useState<DashboardTab>(() => {
    const raw = new URLSearchParams(window.location.search).get('tab') as DashboardTab;
    const mapped = TAB_ALIASES[raw] || raw;
    return DASHBOARD_TABS.includes(mapped) ? mapped : 'dictation';
  });
  const [dictMode, setDictMode] = useState<'spellings' | 'snippets'>('spellings');
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>('');

  // Audio input devices & mic diagnostic testing
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [micTestVolume, setMicTestVolume] = useState(0);
  const [micPeakVolume, setMicPeakVolume] = useState(0);
  const [micTestDb, setMicTestDb] = useState(-100);
  const testRecorderRef = useRef<AudioRecorder | null>(null);
  const peakHoldTimeRef = useRef<number>(0);

  // Quality Recording & Playback test
  const [isRecordingQualitySample, setIsRecordingQualitySample] = useState(false);
  const [qualityCountdown, setQualityCountdown] = useState(5);
  const [qualitySampleUrl, setQualitySampleUrl] = useState<string | null>(null);
  const [qualityIsPlaying, setQualityIsPlaying] = useState(false);
  const [qualityMetrics, setQualityMetrics] = useState<{
    peakDb: number;
    speechRmsDb: number;
    noiseFloorDb: number;
    snr: number;
    status: 'optimal' | 'low' | 'noisy' | 'silent';
    verdict: string;
    recommendations: string[];
  } | null>(null);
  const qualityRecorderRef = useRef<AudioRecorder | null>(null);
  const qualityTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qualityAudioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Settings state
  const [settings, setSettings] = useState<any>({
    provider: 'local',
    groqApiKey: '',
    groqSttModel: DEFAULT_GROQ_SPEECH_MODEL,
    openaiApiKey: '',
    openaiSttModel: DEFAULT_OPENAI_SPEECH_MODEL,
    openaiWritingModel: DEFAULT_OPENAI_WRITING_MODEL,
    formattingProvider: 'basic',
    writingProvider: 'off',
    geminiApiKey: '',
    geminiModel: DEFAULT_GEMINI_WRITING_MODEL,
    geminiStructuredFormatting: true,
    romanizationProvider: 'off',
    autoLearnCorrections: false,
    contextAwarePunctuation: true,
    punctuationMode: 'auto',
    barDesign: 'owl',
    theme: 'system',
    meetingNotesEnabled: false,
    floatingBarVisibility: 'always',
    floatingBarPosition: 'bottom-center',
    setupCompleted: true,
    localSttUrl: 'http://localhost:8000/v1',
    localSttModel: 'base',
    localLlmUrl: 'http://localhost:11434',
    localLlmModel: 'llama3.2',
    hotkey: 'F8',
    mode: 'push_to_talk',
    writingStyle: 'auto',
    instructModeEnabled: false,
    minAudioDurationMs: 300,
    microphoneDeviceId: '',
    micNoiseSuppression: true,
    micAutoGainControl: true,
    micEchoCancellation: true,
    dictationLanguage: 'en',
    retainAudio: true,
    startWithWindows: false,
  });

  // History state
  const [lastFailure, setLastFailure] = useState<{ timestamp: number; errorMessage: string } | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [searchHistory, setSearchHistory] = useState('');
  const [setupExpanded, setSetupExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Dictionary state
  const [dictionary, setDictionary] = useState<any[]>([]);
  const dictionaryRef = useRef<any[]>([]);
  const dictionarySaveRef = useRef(Promise.resolve());
  const [newFrom, setNewFrom] = useState('');
  const [newTo, setNewTo] = useState('');

  // Snippets state
  const [snippets, setSnippets] = useState<any[]>([]);
  const snippetsRef = useRef<any[]>([]);
  const snippetsSaveRef = useRef(Promise.resolve());
  const [newSnippetTrigger, setNewSnippetTrigger] = useState('');
  const [newSnippetText, setNewSnippetText] = useState('');
  const [newSnippetDesc, setNewSnippetDesc] = useState('');


  // Meeting Notetaker state
  const [isMeetingRecording, setIsMeetingRecording] = useState(false);
  const [meetingDuration, setMeetingDuration] = useState(0);
  const [meetingNotes, setMeetingNotes] = useState<any[]>([]);
  const [currentMeetingSummary, setCurrentMeetingSummary] = useState<string | null>(null);
  const [currentActionItems, setCurrentActionItems] = useState<string[]>([]);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const meetingRecorderRef = useRef<AudioRecorder | null>(null);
  const meetingTimerRef = useRef<any>(null);
  const meetingSessionRef = useRef<{id: string; index: number; queue: Promise<void>; error?: Error; stopping: boolean} | null>(null);
  const meetingStartingRef = useRef(false);
  const [isMeetingStarting, setIsMeetingStarting] = useState(false);
  const [meetingError, setMeetingError] = useState('');
  const [meetingWarning, setMeetingWarning] = useState('');
  const [meetingRecoveries, setMeetingRecoveries] = useState<{id:string;createdAt:number;seconds:number}[]>([]);
  const [recoveringId, setRecoveringId] = useState('');
  useEffect(() => {
    if (!accessLocked) return;
    const session = meetingSessionRef.current;
    if (session) session.stopping = true;
    meetingSessionRef.current = null;
    clearInterval(meetingTimerRef.current);
    void meetingRecorderRef.current?.dispose();
    void testRecorderRef.current?.dispose();
    meetingRecorderRef.current = null;
    testRecorderRef.current = null;
    setIsMeetingRecording(false);
    setIsTestingMic(false);
    setMicTestVolume(0);
    audioPlayerRef.current?.pause();
  }, [accessLocked]);

  const [choosingLanguage,setChoosingLanguage]=useState(false);
  const [languageModelNotice,setLanguageModelNotice]=useState('');
  const languageSelection=useRef(0);
  const [savedSettings, setSavedSettings] = useState<any>(null);
  const [correctingId, setCorrectingId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [startupStatus, setStartupStatus] = useState<{supported:boolean;enabled:boolean;error?:string}|null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashCopied = (id: string) => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    setCopiedId(id);
    copiedTimerRef.current = setTimeout(() => { setCopiedId(null); copiedTimerRef.current = null; }, 1500);
  };
  const allSettingsFields = [...new Set(Object.values(SETTINGS_FIELDS).flat())];
  const anySettingsDirty = Boolean(savedSettings && allSettingsFields.some(key => settings[key] !== savedSettings[key]));
  const sectionDirty = (section: SettingsSection) => Boolean(savedSettings && SETTINGS_FIELDS[section].some(key => settings[key] !== savedSettings[key]));
  const sectionSaved = (_section: SettingsSection) => !!savedSettings && !anySettingsDirty && !saveError;
  const applySavedSettings = (patch: any) => {
    setSettings((previous: any) => ({...previous, ...patch}));
    setSavedSettings((previous: any) => previous ? {...previous, ...patch} : previous);
  };
  const syncSetupSettings = (patch: any) => {
    // A background runtime refresh must not replace a pending provider or server edit.
    setSettings((previous: any) => ({...previous, ...Object.fromEntries(Object.entries(patch).filter(([key]) => !savedSettings || previous[key] === savedSettings[key]))}));
    setSavedSettings((previous: any) => previous ? {...previous, ...patch} : previous);
  };

  // Keep document theme immediately synced with the saved choice + OS scheme for Auto.
  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const mode = settings.theme === 'dark' || settings.theme === 'light'
        ? settings.theme
        : scheme.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = mode;
    };
    apply();
    scheme.addEventListener('change', apply);
    return () => {
      scheme.removeEventListener('change', apply);
    };
  }, [settings.theme]);
  const chooseTheme = (theme: 'system' | 'light' | 'dark') => {
    const previous = settings.theme;
    applySavedSettings({ theme });
    void (window as any).api.updateSettings({ theme }).catch((error: Error) => {
      applySavedSettings({ theme: previous });
      setSaveError(error.message);
    });
  };

  useEffect(() => {
    document.querySelector('.main-content')?.scrollTo({top: 0});
    setSaveError('');
    if (activeTab === 'notetaker') void refreshMeetingRecoveries();
  }, [activeTab]);

  useEffect(() => {
    void loadAll();
    let startupDisposed = false;
    void (window as any).api.getStartupStatus?.().then((status: {supported:boolean;enabled:boolean;error?:string}) => { if (!startupDisposed) setStartupStatus(status); }).catch(() => { if (!startupDisposed) setStartupStatus({supported:true,enabled:false,error:'Could not read Windows startup settings. Reopen Owlio to try again.'}); });
    void loadAudioDevices(true);
    const devicesChanged = () => { void loadAudioDevices(false); };
    navigator.mediaDevices.addEventListener('devicechange', devicesChanged);
    const cleanupNavigation = (window as any).api.onDashboardNavigate((tab: string) => {
      const target = TAB_ALIASES[tab] || tab;
      if (DASHBOARD_TABS.includes(target as DashboardTab)) setActiveTab(target as DashboardTab);
    });
    let disposed = false;
    const refreshDictation = async () => {
      const [history, failure] = await Promise.all([(window as any).api.getHistory(), (window as any).api.getLastFailure()]);
      if (!disposed) { setHistory(history || []); setLastFailure(failure); }
    };
    void refreshDictation().catch(console.error);
    const cleanupDictation = (window as any).api.onDictationUpdated(() => { void refreshDictation().catch(console.error); });
    const cleanupSettings = (window as any).api.onSettingsUpdated?.(() => {
      void (window as any).api.getSettings().then((s: any) => {
        if (!disposed && s) { setSettings(s); setSavedSettings(s); }
      }).catch(() => {});
    });
    return () => {
      disposed = true;
      startupDisposed = true;
      languageSelection.current++;
      navigator.mediaDevices.removeEventListener('devicechange', devicesChanged);
      cleanupDictation();
      cleanupSettings?.();
      audioPlayerRef.current?.pause();
      cleanupNavigation();
      void testRecorderRef.current?.dispose();
      void meetingRecorderRef.current?.dispose();
      void qualityRecorderRef.current?.dispose();
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
      if (qualityTimerRef.current) clearInterval(qualityTimerRef.current);
      if (qualityAudioPlayerRef.current) qualityAudioPlayerRef.current.pause();
      clearInterval(meetingTimerRef.current);
    };
  }, []);

  const loadAudioDevices = async (requestPermission = false) => {
    try {
      // Request temporary permission to get full device labels
      if (requestPermission) await navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
        stream.getTracks().forEach((t) => t.stop());
      }).catch(() => {});

      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === 'audioinput');
      setAudioDevices(mics);
    } catch (e) {
      console.warn('Could not enumerate audio devices', e);
    }
  };

  const loadAll = async () => {
    try {
      const s = await (window as any).api.getSettings();
      setSettings(s);
      setSavedSettings(s);
      const h = await (window as any).api.getHistory();
      setHistory(h || []);
      const d = await (window as any).api.getDictionary();
      dictionaryRef.current = d || [];
      setDictionary(dictionaryRef.current);
      const snips = await (window as any).api.getSnippets?.();
      snippetsRef.current = snips || [];
      setSnippets(snippetsRef.current);
      const meetings = await (window as any).api.getMeetings?.();
      setMeetingNotes(meetings || []);
    } catch (e) {
      console.error('Failed to load data', e);
    }
  };

  const [justSaved, setJustSaved] = useState(false);
  const justSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashSaved = () => {
    setJustSaved(true);
    if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
    justSavedTimerRef.current = setTimeout(() => setJustSaved(false), 1800);
  };

  const settingsSnapshot=useRef(settings);settingsSnapshot.current=settings;
  const persistPatch = async (patch: Record<string, unknown>) => {
    setSaving(true);
    try {
      setSaveError('');
      const updated = await (window as any).api.updateSettings(patch);
      const { startupError, ...saved } = updated || {};
      if (startupError) setSaveError(`Windows startup could not be changed: ${startupError}`);
      if (saved && Object.keys(saved).length) {
        setSavedSettings(saved);
        setSettings((previous: any) => ({
          ...previous,
          ...Object.fromEntries(Object.keys(patch).filter(key => previous[key] === patch[key]).map(key => [key, saved[key]])),
        }));
      } else {
        applySavedSettings(patch);
      }
      flashSaved();
    } catch (e) {
      console.error(e);
      setSaveError(e instanceof Error ? e.message : 'Settings could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const chooseSpokenLanguage=async(language:string,provider=settings.provider)=>{
    const revision=++languageSelection.current;
    setLanguageModelNotice('');
    setSettings((previous:any)=>({...previous,provider,dictationLanguage:language}));
    if(provider!=='local'){
      setChoosingLanguage(false);
      // When switching to a cloud provider before a key is entered, let the user enter and save their key first without flashing an error.
      if (provider === 'groq' && !settingsSnapshot.current.groqApiKey?.trim()) return;
      if (provider === 'openai' && !settingsSnapshot.current.openaiApiKey?.trim()) return;
      void persistPatch({ provider, dictationLanguage: language });
      return;
    }
    setChoosingLanguage(true);
    try {
      const catalogue=await Promise.race([(window as any).api.getLocalModels().catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),8000))]);
      if(revision!==languageSelection.current)return;
      const latest=settingsSnapshot.current;
      if(latest.provider!=='local'||latest.dictationLanguage!==language)return;
      const models=catalogue?.speech?.models || [];
      const choice=selectSpeechModel(language,latest.localSttModel,models);
      const name=models.find((model:{id:string;name:string})=>model.id===choice.model)?.name || (choice.model==='bodhan-flex'?'Bodhan Flex':`Whisper ${choice.model==='turbo'?'large v3 turbo':choice.model}`);
      const patch: Record<string, unknown> = { provider, dictationLanguage: language };
      if (choice.downloaded) {
        patch.localSttModel = choice.model;
        setLanguageModelNotice(choice.changed ? `Switched to ${name} for ${languageName(language)}.` : '');
      } else if (catalogue?.speech?.online) {
        setLanguageModelNotice(`Download ${name} under Speech model for ${languageName(language)}.`);
      }
      setSettings((previous:any)=>previous.provider==='local'&&previous.dictationLanguage===language?{...previous,localSttModel:choice.model}:previous);
      void persistPatch(patch);
    } finally {if(revision===languageSelection.current)setChoosingLanguage(false);}
  };

  const saveSecretFields = (keys: string[]) => {
    const patch = Object.fromEntries(keys.map((key) => [key, settings[key]]));
    void persistPatch(patch);
  };
  const secretDirty = (key: string) => Boolean(savedSettings && settings[key] !== savedSettings[key]);

  const savedStatusPill = () => (
    <div className="section-save">
      {saving ? (
        <span className="saved-status-pill" role="status">Saving…</span>
      ) : justSaved ? (
        <span className="saved-status-pill active" role="status"><Check size={14}/><span>Saved</span></span>
      ) : null}
    </div>
  );

  const micRecorderOptions = (overrides?: Partial<{ deviceId: string; noiseSuppression: boolean; autoGainControl: boolean; echoCancellation: boolean; allowSilence: boolean }>) => ({
    deviceId: overrides?.deviceId ?? settings.microphoneDeviceId,
    noiseSuppression: overrides?.noiseSuppression ?? (settings.micNoiseSuppression !== false),
    autoGainControl: overrides?.autoGainControl ?? (settings.micAutoGainControl !== false),
    echoCancellation: overrides?.echoCancellation ?? (settings.micEchoCancellation !== false),
    ...(overrides?.allowSilence ? { allowSilence: true } : {}),
  });

  const startLiveMicTest = async (overrides?: Partial<{ deviceId: string; noiseSuppression: boolean; autoGainControl: boolean; echoCancellation: boolean }>) => {
    setIsTestingMic(true);
    setMicTestVolume(0);
    setMicPeakVolume(0);
    setMicTestDb(-100);
    await testRecorderRef.current?.dispose();
    if (!accessAllowedRef.current) { setIsTestingMic(false); return; }
    const recorder = new AudioRecorder();
    testRecorderRef.current = recorder;
    recorder.onAudioMetrics = ({ volume, db }) => {
      setMicTestDb(Math.round(db));
      setMicTestVolume((prev) => (volume > prev ? volume : Math.max(0, prev - 0.035)));
      setMicPeakVolume((prev) => {
        if (volume > prev) {
          peakHoldTimeRef.current = Date.now() + 1500;
          return volume;
        }
        if (Date.now() > peakHoldTimeRef.current) {
          return Math.max(0, prev - 0.02);
        }
        return prev;
      });
    };
    try {
      await recorder.start(micRecorderOptions(overrides));
    } catch (err) {
      console.error('Failed to test microphone', err);
      await testRecorderRef.current?.dispose();
      testRecorderRef.current = null;
      setIsTestingMic(false);
    }
  };

  const handleTestMicToggle = async () => {
    if (isTestingMic) {
      setIsTestingMic(false);
      setMicTestVolume(0);
      setMicPeakVolume(0);
      setMicTestDb(-100);
      await testRecorderRef.current?.dispose();
      testRecorderRef.current = null;
    } else {
      await startLiveMicTest();
    }
  };

  const stopQualityRecording = async () => {
    if (qualityTimerRef.current) {
      clearInterval(qualityTimerRef.current);
      qualityTimerRef.current = null;
    }
    const recorder = qualityRecorderRef.current;
    if (!recorder) {
      setIsRecordingQualitySample(false);
      return;
    }
    try {
      const result = await recorder.stop();
      await recorder.dispose();
      qualityRecorderRef.current = null;
      setIsRecordingQualitySample(false);

      if (result && result.buffer && result.buffer.byteLength > 44) {
        const blob = new Blob([result.buffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        setQualitySampleUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });

        const int16 = new Int16Array(result.buffer, 44);
        let peak = 0;
        let sumSquares = 0;
        const frameSize = 800; // 50ms at 16kHz
        const frameRmsList: number[] = [];

        for (let i = 0; i < int16.length; i += frameSize) {
          const slice = int16.subarray(i, Math.min(int16.length, i + frameSize));
          let sliceSq = 0;
          for (let j = 0; j < slice.length; j++) {
            const norm = slice[j] / 32768.0;
            const abs = Math.abs(norm);
            if (abs > peak) peak = abs;
            sliceSq += norm * norm;
          }
          const sliceRms = Math.sqrt(sliceSq / slice.length);
          frameRmsList.push(sliceRms);
          sumSquares += sliceSq;
        }

        frameRmsList.sort((a, b) => a - b);
        const noiseCount = Math.max(1, Math.floor(frameRmsList.length * 0.25));
        const speechCount = Math.max(1, Math.floor(frameRmsList.length * 0.35));
        const noiseFloorRms = frameRmsList.slice(0, noiseCount).reduce((a, b) => a + b, 0) / noiseCount;
        const speechRms = frameRmsList.slice(-speechCount).reduce((a, b) => a + b, 0) / speechCount;

        const peakDb = Math.round(20 * Math.log10(Math.max(1e-5, peak)));
        const speechRmsDb = Math.round(20 * Math.log10(Math.max(1e-5, speechRms)));
        const noiseFloorDb = Math.round(20 * Math.log10(Math.max(1e-5, noiseFloorRms)));
        const snr = Math.max(0, speechRmsDb - noiseFloorDb);

        let status: 'optimal' | 'low' | 'noisy' | 'silent' = 'optimal';
        let verdict = 'Optimal: Clear speech, excellent for AI transcription';
        const recommendations: string[] = [];

        if (peak < 0.012 || peakDb < -38) {
          status = 'silent';
          verdict = 'Silent: No speech detected';
          recommendations.push('Check if your microphone has a hardware mute switch or is muted in Windows.');
          recommendations.push('Verify Windows microphone permissions under Settings → Privacy & Security → Microphone.');
        } else if (peakDb < -22 || speechRmsDb < -34) {
          status = 'low';
          verdict = 'Low volume: Speech is quiet';
          recommendations.push('Move closer to your microphone (10-15 cm / 4-6 inches).');
          recommendations.push('Open Windows Sound Settings and increase your microphone input volume slider to 80%-100%.');
          recommendations.push('If your mic has a physical gain dial or USB interface, increase its input level.');
        } else if (noiseFloorDb > -28 || snr < 10) {
          status = 'noisy';
          verdict = 'High background noise detected';
          recommendations.push('Background noise (PC fan, typing, room echo) was detected in the silent parts.');
          recommendations.push('Keep Noise Suppression enabled or move to a quieter room for optimal transcription.');
        } else {
          status = 'optimal';
          verdict = 'Optimal: Crisp voice with clean background';
          recommendations.push('Signal strength and clarity are ideal for offline Whisper transcription.');
        }

        setQualityMetrics({ peakDb, speechRmsDb, noiseFloorDb, snr, status, verdict, recommendations });
      } else {
        setIsRecordingQualitySample(false);
      }
    } catch (e) {
      console.error('Failed to stop quality recording', e);
      setIsRecordingQualitySample(false);
    }
  };

  const startQualityRecording = async () => {
    if (isTestingMic) await handleTestMicToggle();
    if (qualityAudioPlayerRef.current) {
      qualityAudioPlayerRef.current.pause();
      setQualityIsPlaying(false);
    }
    setQualitySampleUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setQualityMetrics(null);
    setQualityCountdown(5);
    setIsRecordingQualitySample(true);

    const recorder = new AudioRecorder();
    qualityRecorderRef.current = recorder;

    try {
      await recorder.start(micRecorderOptions({ allowSilence: true }));

      let remaining = 5;
      qualityTimerRef.current = setInterval(() => {
        remaining -= 1;
        setQualityCountdown(remaining);
        if (remaining <= 0) {
          void stopQualityRecording();
        }
      }, 1000);
    } catch (err) {
      console.error('Failed to start quality recording', err);
      setIsRecordingQualitySample(false);
    }
  };

  const handleToggleQualityPlayback = () => {
    if (!qualitySampleUrl) return;
    if (qualityIsPlaying) {
      qualityAudioPlayerRef.current?.pause();
      setQualityIsPlaying(false);
    } else {
      if (!qualityAudioPlayerRef.current) {
        const audio = new Audio(qualitySampleUrl);
        qualityAudioPlayerRef.current = audio;
        audio.onended = () => setQualityIsPlaying(false);
        audio.onerror = () => setQualityIsPlaying(false);
      } else {
        qualityAudioPlayerRef.current.src = qualitySampleUrl;
      }
      qualityAudioPlayerRef.current.play().then(() => setQualityIsPlaying(true)).catch(() => setQualityIsPlaying(false));
    }
  };

  const handlePlayAudio = (audioUrl: string, id: string) => {
    if (!audioUrl) return;

    if (playingId === id) {
      audioPlayerRef.current?.pause();
      setPlayingId(null);
      return;
    }

    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
    }

    const audio = new Audio(audioUrl);
    audioPlayerRef.current = audio;
    setPlayingId(id);

    audio.onended = () => {
      setPlayingId(null);
    };

    audio.onerror = () => {
      setPlayingId(null);
    };

    audio.play().catch(() => setPlayingId(null));
  };

  const handleAddDictionaryItem = async () => {
    if (!newFrom.trim() || !newTo.trim()) return;
    const newItem = { id: String(Date.now()), from: newFrom.trim(), to: newTo.trim() };
    const updated = [...dictionaryRef.current, newItem];
    dictionaryRef.current = updated;
    setDictionary(updated);
    setNewFrom('');
    setNewTo('');
    dictionarySaveRef.current = dictionarySaveRef.current.catch(() => {}).then(() => (window as any).api.setDictionary(updated));
    try { await dictionarySaveRef.current; } catch (e) { setSaveError(e instanceof Error ? e.message : 'Dictionary could not be saved.'); await loadAll(); }
  };

  const handleDeleteDictionaryItem = async (id: string) => {
    const updated = dictionaryRef.current.filter((item) => item.id !== id);
    dictionaryRef.current = updated;
    setDictionary(updated);
    dictionarySaveRef.current = dictionarySaveRef.current.catch(() => {}).then(() => (window as any).api.setDictionary(updated));
    try { await dictionarySaveRef.current; } catch (e) { setSaveError(e instanceof Error ? e.message : 'Dictionary could not be saved.'); await loadAll(); }
  };

  const handleAddSnippet = async () => {
    if (!newSnippetTrigger.trim() || !newSnippetText.trim()) return;
    const newItem = {
      id: String(Date.now()),
      trigger: newSnippetTrigger.trim(),
      replacement: newSnippetText.trim(),
      description: newSnippetDesc.trim(),
    };
    const updated = [...snippetsRef.current, newItem];
    snippetsRef.current = updated;
    setSnippets(updated);
    setNewSnippetTrigger('');
    setNewSnippetText('');
    setNewSnippetDesc('');
    snippetsSaveRef.current = snippetsSaveRef.current.catch(() => {}).then(() => (window as any).api.setSnippets?.(updated));
    try { await snippetsSaveRef.current; } catch (e) { setSaveError(e instanceof Error ? e.message : 'Snippets could not be saved.'); await loadAll(); }
  };

  const handleDeleteSnippet = async (id: string) => {
    const updated = snippetsRef.current.filter((item) => item.id !== id);
    snippetsRef.current = updated;
    setSnippets(updated);
    snippetsSaveRef.current = snippetsSaveRef.current.catch(() => {}).then(() => (window as any).api.setSnippets?.(updated));
    try { await snippetsSaveRef.current; } catch (e) { setSaveError(e instanceof Error ? e.message : 'Snippets could not be saved.'); await loadAll(); }
  };

  const handleCopyHistory = async (text: string, id: string) => {
    try {
      await (window as any).api.copyText(text);
      flashCopied(id);
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not copy your words.'); }
  };

  const handleClearHistory = async () => {
    if (confirm('Are you sure you want to clear your dictation history?')) {
      try { await (window as any).api.clearHistory(); setHistory([]); }
      catch (e) { setSaveError(e instanceof Error ? e.message : 'History could not be cleared.'); }
    }
  };

  // Meeting Notetaker Controls
  const refreshMeetingRecoveries = async () => {
    try { const entries = await (window as any).api.getMeetingRecoveries?.(); if (entries) setMeetingRecoveries(entries); }
    catch (error) { setMeetingError(error instanceof Error ? error.message : 'Could not load unfinished meetings.'); }
  };
  const queueMeetingChunk = (session: NonNullable<typeof meetingSessionRef.current>, buffer: ArrayBuffer) => {
    const index = session.index++;
    session.queue = session.queue.then(async () => {
      if (!session.error) await (window as any).api.appendMeetingChunk(session.id, index, buffer);
    }).catch(error => {
      session.error = error instanceof Error ? error : new Error('Could not save meeting audio.');
      if (!session.stopping) void stopMeetingRecording();
    });
  };
  const completeMeeting = async (id: string) => {
    const note = await (window as any).api.finishMeetingCapture(id);
    setCurrentMeetingSummary(note.summary);
    setCurrentActionItems(note.actions || []);
    setMeetingNotes(previous => [note, ...previous.filter(item => item.id !== note.id)]);
    setSelectedMeetingId(note.id);
    setMeetingWarning(note.warning || '');
  };
  const startMeetingRecording = async () => {
    if (meetingStartingRef.current || meetingSessionRef.current || isSummarizing) return;
    meetingStartingRef.current = true;
    setIsMeetingStarting(true); setMeetingError(''); setMeetingWarning('');
    meetingRecorderRef.current ??= new AudioRecorder();
    setMeetingDuration(0);
    setCurrentMeetingSummary(null);
    setCurrentActionItems([]);

    try {
      const id = await (window as any).api.beginMeetingCapture();
      if (!accessAllowedRef.current) {
        await (window as any).api.abandonMeetingCapture(id).catch(() => {});
        return;
      }
      const session = {id, index:0, queue:Promise.resolve(), stopping:false};
      meetingSessionRef.current = session;
      const recorder = meetingRecorderRef.current;
      recorder.chunkSeconds = 60; recorder.maxDurationSeconds = 7200;
      recorder.onChunk = buffer => queueMeetingChunk(session, buffer);
      recorder.onDurationLimit = () => { setMeetingError('The two-hour recording limit was reached. Generating notes from the captured audio.'); void stopMeetingRecording(); };
      recorder.onInputEnded = () => { setMeetingError('The microphone disconnected. Processing the audio captured so far.'); void stopMeetingRecording(); };
      setIsMeetingRecording(true);
      await recorder.start(micRecorderOptions());
      if (!session.stopping) meetingTimerRef.current = setInterval(() => setMeetingDuration(d => d + 1), 1000);
    } catch (e) {
      const session = meetingSessionRef.current;
      if (!session?.stopping) {
        setMeetingError(e instanceof Error ? e.message : 'Could not start the meeting microphone.');
        setIsMeetingRecording(false); clearInterval(meetingTimerRef.current);
        if (session) await (window as any).api.abandonMeetingCapture(session.id).catch(() => {});
        meetingSessionRef.current = null;
      }
    } finally { meetingStartingRef.current = false; setIsMeetingStarting(false); }
  };

  const stopMeetingRecording = async () => {
    const session = meetingSessionRef.current;
    if (!session || session.stopping) return;
    session.stopping = true;
    setIsMeetingRecording(false);
    clearInterval(meetingTimerRef.current);
    setIsSummarizing(true);

    try {
      const res = await meetingRecorderRef.current?.stop();
      if (res?.buffer.byteLength) queueMeetingChunk(session, res.buffer);
      await session.queue;
      if (session.error) throw session.error;
      if (!res || res.isTooShort) throw new Error('Meeting recording is empty or too short.');
      await completeMeeting(session.id);
    } catch (e) {
      setMeetingError(e instanceof Error ? e.message : 'Meeting processing failed.');
      await (window as any).api.abandonMeetingCapture(session.id).catch(() => {});
    } finally {
      meetingSessionRef.current = null;
      setIsSummarizing(false);
      void (window as any).api.getMeetings().then(setMeetingNotes).catch(() => {});
      void refreshMeetingRecoveries();
    }
  };

  const recoverMeeting = async (id: string) => {
    setIsSummarizing(true); setMeetingError('');
    try { await completeMeeting(id); }
    catch (error) { setMeetingError(error instanceof Error ? error.message : 'Could not recover this meeting.'); }
    finally { setIsSummarizing(false); void refreshMeetingRecoveries(); void (window as any).api.getMeetings().then(setMeetingNotes).catch(() => {}); }
  };

  const formatMeetingTime = (sec: number) => {
    const total = Math.max(0, Math.round(sec || 0));
    const mins = Math.floor(total / 60);
    const s = total % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  // Stats calculation
  const totalRecordedWords = history.reduce((acc, item) => {
    return acc + (item.wordCount || (item.formattedText || '').trim().split(/\s+/).filter(Boolean).length);
  }, 0);

  const validWpms = history.map((h) => h.wpm).filter((w) => w && w > 0);
  const averageWpm = validWpms.length > 0 ? Math.round(validWpms.reduce((a, b) => a + b, 0) / validWpms.length) : 0;
  const activeDays = new Set(history.map((item) => new Date(item.timestamp).toDateString()));
  let streak = 0;
  const day = new Date();
  while (activeDays.has(day.toDateString())) { streak += 1; day.setDate(day.getDate() - 1); }
  const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const weekWords = history.filter(item => item.timestamp >= weekStart).reduce((acc, item) => acc + (item.wordCount || (item.formattedText || '').trim().split(/\s+/).filter(Boolean).length), 0);
  const hoursSaved = totalRecordedWords / 40 / 60;
  const filteredHistory = history.filter(
    (item) =>
      (item.formattedText || '').toLowerCase().includes(searchHistory.toLowerCase()) ||
      (item.processName || '').toLowerCase().includes(searchHistory.toLowerCase())
  );
  const dayLabel = (timestamp: number) => {
    const date = new Date(timestamp), today = new Date(), yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  };
  const historyGroups = filteredHistory.reduce<{ label: string; items: typeof filteredHistory }[]>((groups, item) => {
    const label = dayLabel(item.timestamp), last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item); else groups.push({ label, items: [item] });
    return groups;
  }, []);
  const saveNow = (patch: Record<string, unknown>) => {
    const rollback = Object.fromEntries(Object.keys(patch).map(key => [key, settings[key]]));
    applySavedSettings(patch);
    void (window as any).api.updateSettings(patch).catch((error: Error) => {
      applySavedSettings(rollback);
      setSaveError(error.message);
    });
  };
  const microphoneName = audioDevices.find(device => device.deviceId === settings.microphoneDeviceId)?.label || 'System default';
  const speechModelName = settings.provider === 'local'
    ? speechModelLabel(settings.localSttModel || 'base')
    : settings.provider === 'openai'
      ? `OpenAI · ${openAiSpeechModelLabel(settings.openaiSttModel)}`
      : `Groq · ${groqSpeechModelLabel(settings.groqSttModel)}`;
  const outputScript = (settings.romanizationProvider === 'gemini' || settings.romanizationProvider === 'openai') && usesHindiConversion(settings.dictationLanguage)
    ? `Roman Hinglish · ${settings.romanizationProvider === 'openai' ? 'OpenAI' : 'Gemini'}`
    : 'Speech model’s original script';
  const cleanupName = settings.formattingProvider === 'basic'
    ? 'Basic punctuation'
    : `Writing AI · ${writingProvider(settings) === 'openai' ? 'OpenAI' : writingProvider(settings) === 'gemini' ? 'Gemini' : writingProvider(settings)}`;

  const selectedMeeting =
    meetingNotes.find((m) => m.id === selectedMeetingId) ||
    (currentMeetingSummary ? { id: '__live__', timestamp: Date.now(), title: 'Latest meeting', duration: meetingDuration, summary: currentMeetingSummary, actions: currentActionItems, transcript: '' } : null) ||
    meetingNotes[0] ||
    null;
  const selectedMeetingActions: string[] = selectedMeeting?.actions || selectedMeeting?.actionItems || [];

  const handleClearMeetings = async () => {
    if (confirm('Clear all saved meeting notes?')) {
      try {
        await (window as any).api.clearMeetings();
        setMeetingNotes([]);
        setSelectedMeetingId('');
        setCurrentMeetingSummary(null);
        setCurrentActionItems([]);
      } catch (e) {
        setMeetingError(e instanceof Error ? e.message : 'Meetings could not be cleared.');
      }
    }
  };

  const activeCompanion = normalizeBarDesign(settings.barDesign);

  return (
    <div className="dashboard-layout">
      {/* Single-Level Sidebar: Workspace + Settings */}
      <aside className="sidebar" inert={settings.setupCompleted === false || accessLocked}>
        <div className="brand">
          <div className="brand-icon">
            <img src={owlioIcon} alt="" width={34} height={34} />
          </div>
          <div>
            <div className="brand-title">Owlio</div>
            <div className="brand-subtitle">Voice workspace</div>
          </div>
        </div>

        <nav className="nav-menu" aria-label="Main navigation">
          <div className="nav-section">
            <div className="nav-group-label">Workspace</div>
            <button
              className={`nav-item${activeTab === 'dictation' ? ' active' : ''}`}
              aria-current={activeTab === 'dictation' ? 'page' : undefined}
              onClick={() => setActiveTab('dictation')}
            >
              <Home size={16} />
              <span>Home</span>
            </button>
            <button
              className={`nav-item${activeTab === 'words' ? ' active' : ''}`}
              aria-current={activeTab === 'words' ? 'page' : undefined}
              onClick={() => setActiveTab('words')}
            >
              <BookA size={16} />
              <span>Dictionary</span>
            </button>
            <button
              className={`nav-item${activeTab === 'notetaker' || activeTab === 'labs' ? ' active' : ''}`}
              aria-current={activeTab === 'notetaker' || activeTab === 'labs' ? 'page' : undefined}
              onClick={() => setActiveTab('notetaker')}
            >
              <Users size={16} />
              <span>Meetings</span>
            </button>
          </div>

          <div className="nav-section">
            <div className="nav-group-label">Settings</div>
            <button
              className={`nav-item${activeTab === 'models' || activeTab === 'setup' ? ' active' : ''}`}
              aria-current={activeTab === 'models' || activeTab === 'setup' ? 'page' : undefined}
              onClick={() => setActiveTab('models')}
            >
              <Cpu size={16} />
              <span>Voice &amp; Models</span>
            </button>
            <button
              className={`nav-item${activeTab === 'text' || activeTab === 'style' ? ' active' : ''}`}
              aria-current={activeTab === 'text' || activeTab === 'style' ? 'page' : undefined}
              onClick={() => setActiveTab('text')}
            >
              <Sparkles size={16} />
              <span>Writing &amp; Tone</span>
            </button>
            <button
              className={`nav-item${activeTab === 'settings' ? ' active' : ''}`}
              aria-current={activeTab === 'settings' ? 'page' : undefined}
              onClick={() => setActiveTab('settings')}
            >
              <Keyboard size={16} />
              <span>Shortcut &amp; Mic</span>
            </button>
            <button
              className={`nav-item${activeTab === 'appearance' ? ' active' : ''}`}
              aria-current={activeTab === 'appearance' ? 'page' : undefined}
              onClick={() => setActiveTab('appearance')}
            >
              <Palette size={16} />
              <span>Appearance</span>
            </button>
            <button
              className={`nav-item${activeTab === 'account' || activeTab === 'admin' ? ' active' : ''}`}
              aria-current={activeTab === 'account' || activeTab === 'admin' ? 'page' : undefined}
              onClick={() => setActiveTab('account')}
            >
              <UserRound size={16} />
              <span>Account</span>
            </button>
          </div>
        </nav>

        <div className="sidebar-footer">
          <div className="theme-switch" role="radiogroup" aria-label="Theme">
            {([['system', 'Auto', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={(settings.theme || 'system') === value}
                className={(settings.theme || 'system') === value ? 'active' : ''}
                onClick={() => chooseTheme(value)}
              >
                <Icon size={13} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={() => void (window as any).api.showFloatingBar().catch((error: Error) => setSaveError(error.message))}
          >
            <Mic size={15} />
            <span>Show floating bar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Canvas */}
      <main className="main-content">
        {accessLocked ? (
          <AccountPrivacy onContinue={() => setActiveTab('dictation')} onAdmin={() => {}} />
        ) : settings.setupCompleted === false && activeTab !== 'account' && activeTab !== 'admin' ? (
          <FirstRunSetup onChange={applySavedSettings} onDone={() => setActiveTab('models')} onAccount={() => setActiveTab('account')} />
        ) : (
          <>
            {saveError && (
              <div className="v2-page v2-page-settings" style={{ marginBottom: '16px' }}>
                <div className="v2-alert v2-alert-danger" role="alert">
                  <span>{saveError}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSaveError('')}>Dismiss</button>
                </div>
              </div>
            )}

            {/* ================= HOME WORKSPACE ================= */}
            {activeTab === 'dictation' && (
              <section className="v2-page v2-page-home dictation-page" aria-label="Home">
                {/* Owl Hero Strip */}
                <div className="home-hero owl-status" role="status">
                  <div className="home-hero-left">
                    <div className="home-owl-orb">
                      <BarAvatar design={activeCompanion} state="idle" awake />
                    </div>
                    <div className="home-hero-copy">
                      <h1>Ready to dictate</h1>
                      <div className="home-hero-sub">
                        <span>{settings.mode === 'toggle' ? 'Press' : 'Hold'}</span>
                        <KeycapCombo shortcut={settings.hotkey} size="sm" />
                        <span>anywhere on Windows</span>
                      </div>
                    </div>
                  </div>
                  <div className="home-hero-pills">
                    {settings.provider === 'groq' && !settings.groqApiKey?.trim() ? (
                      <StatusPill tone="warn" label="Add Groq key" onClick={() => setActiveTab('models')} />
                    ) : settings.provider === 'openai' && !settings.openaiApiKey?.trim() ? (
                      <StatusPill tone="warn" label="Add OpenAI key" onClick={() => setActiveTab('models')} />
                    ) : (
                      <StatusPill tone="ready" label="Ready" pulse />
                    )}
                    <StatusPill tone="accent" label={speechModelName} onClick={() => setActiveTab('models')} />
                    <StatusPill tone="muted" label={languageName(settings.dictationLanguage)} onClick={() => setActiveTab('models')} />
                    <StatusPill tone="muted" label={cleanupName} onClick={() => setActiveTab('text')} />
                  </div>
                </div>

                {/* 4 Uniform KPI Tiles */}
                <div className="home-kpi-strip home-stats" aria-label="Dictation stats">
                  <div className="home-kpi-tile">
                    <div className="home-kpi-tile-top">
                      <span>words this week</span>
                      <Type size={14} />
                    </div>
                    <strong>{weekWords.toLocaleString()}</strong>
                  </div>
                  <div className="home-kpi-tile">
                    <div className="home-kpi-tile-top">
                      <span>time saved</span>
                      <Clock size={14} />
                    </div>
                    <strong>{hoursSaved >= 1 ? `${hoursSaved.toFixed(1)} h` : `${Math.round(hoursSaved * 60)} min`}</strong>
                  </div>
                  <div className="home-kpi-tile">
                    <div className="home-kpi-tile-top">
                      <span>day streak</span>
                      <Flame size={14} />
                    </div>
                    <strong>{streak}</strong>
                  </div>
                  <div className="home-kpi-tile">
                    <div className="home-kpi-tile-top">
                      <span>avg. WPM</span>
                      <Zap size={14} />
                    </div>
                    <strong>{averageWpm > 0 ? averageWpm : '—'}</strong>
                  </div>
                </div>

                {lastFailure && (
                  <div className="v2-alert v2-alert-warn" role="status">
                    <div>
                      <strong>Last dictation issue · {new Date(lastFailure.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                      <div>{lastFailure.errorMessage}</div>
                    </div>
                  </div>
                )}

                {/* Unified Dictation Timeline */}
                <div className="v2-panel dictation-feed" role="region" aria-label="Dictation history" tabIndex={0}>
                  <div className="history-panel-head history-toolbar" role="group" aria-label="History controls">
                    <div className="history-search-wrap">
                      <Search size={15} />
                      <input
                        type="search"
                        className="input"
                        aria-label="Search dictation history"
                        placeholder="Search dictations or apps…"
                        value={searchHistory}
                        onChange={(e) => setSearchHistory(e.target.value)}
                      />
                    </div>
                    {history.length > 0 && (
                      <button className="btn btn-danger btn-sm" onClick={handleClearHistory}>
                        <Trash2 size={14} />
                        <span>Clear history</span>
                      </button>
                    )}
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="history-empty">
                      <Mic size={28} style={{ opacity: 0.45 }} />
                      <p>No dictations yet. {settings.mode === 'toggle' ? 'Press' : 'Hold'} <KeycapCombo shortcut={settings.hotkey} size="sm" /> and start speaking.</p>
                    </div>
                  ) : (
                    historyGroups.map((group) => (
                      <section key={group.label} className="history-day" aria-label={group.label}>
                        <div className="history-day-header">{group.label}</div>
                        {group.items.map((item) => (
                          <div key={item.id} className={`history-item${playingId === item.id ? ' playing' : ''}`}>
                            <div className="history-meta">
                              <span className="app-badge">{item.processName || 'Window'}</span>
                              {item.isInstruct && <span className="app-badge rewrite-badge">Rewrite</span>}
                              <span>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>

                              <div className="history-actions">
                                {item.deliveryStatus === 'failed' && item.audioUrl && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={Boolean(recoveringId)}
                                    onClick={async () => {
                                      setRecoveringId(item.id);
                                      try { await (window as any).api.recoverDictation(item.id); flashCopied(item.id); }
                                      catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not recover this recording.'); }
                                      finally { setRecoveringId(''); }
                                    }}
                                  >
                                    {recoveringId === item.id ? 'Recovering…' : 'Retry'}
                                  </button>
                                )}
                                {item.audioUrl && (
                                  <button className="btn btn-secondary btn-sm" onClick={() => handlePlayAudio(item.audioUrl, item.id)}>
                                    {playingId === item.id ? <Pause size={13} /> : <Play size={13} />}
                                    <span>{playingId === item.id ? 'Pause' : 'Play'}</span>
                                  </button>
                                )}
                                {canCorrect(item) && (
                                  <button className="btn btn-secondary btn-sm" aria-expanded={correctingId === item.id} onClick={() => setCorrectingId(correctingId === item.id ? '' : item.id)}>
                                    Correct
                                  </button>
                                )}
                                <button className="btn btn-secondary btn-sm" onClick={() => handleCopyHistory(item.editedText || item.formattedText, item.id)}>
                                  {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
                                  <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                            </div>

                            {item.deliveryStatus === 'failed' && (
                              <p className="delivery-error">
                                <strong>Not inserted.</strong> {item.errorMessage}
                              </p>
                            )}
                            {item.deliveryStatus === 'processing' && <p className="muted" role="status">Processing…</p>}
                            <div className="history-text">{item.editedText || item.formattedText || 'No transcript yet.'}</div>
                            {item.editedText && <p className="muted" style={{ fontSize: 'var(--text-xs)' }}>Corrected · Original preserved</p>}
                            <HistoryCorrection item={item} open={correctingId === item.id} onOpenChange={(open) => setCorrectingId(open ? item.id : '')} />
                            {item.warning && <p className="muted" style={{ fontSize: 'var(--text-xs)' }}>{item.warning}</p>}
                          </div>
                        ))}
                      </section>
                    ))
                  )}
                </div>
              </section>
            )}

            {/* ================= DICTIONARY WORKSPACE ================= */}
            {activeTab === 'words' && (
              <section className="v2-page v2-page-dictionary" aria-label="Dictionary">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Dictionary</h1>
                    <p className="page-description">Custom spellings Owlio fixes and voice snippets it expands.</p>
                  </div>
                  <SegmentedControl<'spellings' | 'snippets'>
                    ariaLabel="Dictionary section"
                    value={dictMode}
                    onChange={setDictMode}
                    options={[
                      { value: 'spellings', label: `Spellings (${dictionary.length})` },
                      { value: 'snippets', label: `Snippets (${snippets.length})` },
                    ]}
                  />
                </div>

                {dictMode === 'spellings' ? (
                  <>
                    <WritingMemory view="vocabulary" />
                    <SettingGroup title="Add custom spelling">
                      <form
                        className="dict-add-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAddDictionaryItem();
                        }}
                      >
                        <input
                          type="text"
                          className="input"
                          aria-label="Spoken word or phrase"
                          placeholder="When you say (e.g. k8s)"
                          value={newFrom}
                          onChange={(e) => setNewFrom(e.target.value)}
                        />
                        <input
                          type="text"
                          className="input"
                          aria-label="Replacement spelling"
                          placeholder="Replace with (e.g. Kubernetes)"
                          value={newTo}
                          onChange={(e) => setNewTo(e.target.value)}
                        />
                        <button type="submit" className="btn btn-primary" disabled={!newFrom.trim() || !newTo.trim()}>
                          <Plus size={15} />
                          <span>Add</span>
                        </button>
                      </form>
                    </SettingGroup>

                    <SettingGroup title="Saved spellings">
                      {dictionary.length === 0 ? (
                        <div className="v2-row"><p className="muted">No custom spellings yet. Add names, product terms, or acronyms above.</p></div>
                      ) : (
                        dictionary.map((item) => (
                          <div key={item.id} className="dict-row">
                            <div className="dict-pair">
                              <span className="dict-code">{item.from}</span>
                              <span className="muted">→</span>
                              <span className="dict-code target">{item.to}</span>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Delete replacement ${item.from}`}
                              onClick={() => handleDeleteDictionaryItem(item.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </SettingGroup>
                  </>
                ) : (
                  <>
                    <SettingGroup title="New voice snippet">
                      <form
                        className="dict-snippet-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleAddSnippet();
                        }}
                      >
                        <div className="dict-snippet-top">
                          <input
                            type="text"
                            className="input"
                            aria-label="Shortcut trigger phrase"
                            placeholder="Trigger phrase (e.g. ;intro)"
                            value={newSnippetTrigger}
                            onChange={(e) => setNewSnippetTrigger(e.target.value)}
                          />
                          <input
                            type="text"
                            className="input"
                            aria-label="Shortcut description"
                            placeholder="Short label (optional)"
                            value={newSnippetDesc}
                            onChange={(e) => setNewSnippetDesc(e.target.value)}
                          />
                        </div>
                        <textarea
                          className="input"
                          aria-label="Expanded shortcut text"
                          style={{ height: '84px', resize: 'vertical' }}
                          placeholder="Full text to paste when you say the trigger phrase…"
                          value={newSnippetText}
                          onChange={(e) => setNewSnippetText(e.target.value)}
                        />
                        <div>
                          <button type="submit" className="btn btn-primary" disabled={!newSnippetTrigger.trim() || !newSnippetText.trim()}>
                            <Plus size={15} />
                            <span>Add snippet</span>
                          </button>
                        </div>
                      </form>
                    </SettingGroup>

                    <SettingGroup title="Saved snippets">
                      {snippets.length === 0 ? (
                        <div className="v2-row"><p className="muted">No voice snippets yet. Create one above to expand frequently used messages.</p></div>
                      ) : (
                        snippets.map((snip) => (
                          <div key={snip.id} className="dict-row" style={{ alignItems: 'flex-start' }}>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div className="dict-pair">
                                <span className="dict-code target">{snip.trigger}</span>
                                {snip.description && <span className="muted">{snip.description}</span>}
                              </div>
                              <div className="dict-snippet-body">{snip.replacement}</div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-label={`Delete shortcut ${snip.trigger}`}
                              onClick={() => handleDeleteSnippet(snip.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))
                      )}
                    </SettingGroup>
                  </>
                )}
              </section>
            )}

            {/* ================= MEETINGS WORKSPACE (2-PANE MASTER-DETAIL) ================= */}
            {(activeTab === 'notetaker' || activeTab === 'labs') && (
              <section className="v2-page v2-page-meetings" aria-label="Meetings">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Meetings</h1>
                    <p className="page-description">Record microphone audio up to 2 hours for transcripts and AI summaries.</p>
                  </div>
                  {!isMeetingRecording ? (
                    <button className="btn btn-primary" disabled={isMeetingStarting || isSummarizing} onClick={startMeetingRecording}>
                      <Play size={15} />
                      <span>{isMeetingStarting ? 'Starting mic…' : 'Start recording'}</span>
                    </button>
                  ) : (
                    <button className="btn btn-danger" onClick={stopMeetingRecording}>
                      <Square size={14} />
                      <span>Stop ({formatMeetingTime(meetingDuration)})</span>
                    </button>
                  )}
                </div>

                {meetingError && <div className="v2-alert v2-alert-danger" role="alert">{meetingError}</div>}

                {meetingWarning && (
                  <div className="v2-alert v2-alert-warn" role="status" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <span>{meetingWarning}</span>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      {writingProvider(settings) === 'off' && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveTab('text')}>
                          Connect Writing AI
                        </button>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMeetingWarning('')}>
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {isMeetingRecording && (
                  <div className="meeting-live-banner" role="status">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <StatusPill tone="danger" label="Recording live" pulse />
                      <span className="muted">Capturing microphone audio · up to 2 hours</span>
                    </div>
                    <div className="meeting-live-timer">{formatMeetingTime(meetingDuration)}</div>
                  </div>
                )}

                {isSummarizing && (
                  <div className="v2-alert v2-alert-ok" role="status" style={{ justifyContent: 'space-between' }}>
                    <span>Transcribing meeting audio and generating summary…</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void (window as any).api.cancelMeetingProcessing?.().catch((e: Error) => setMeetingError(e.message))}
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {meetingRecoveries.length > 0 && (
                  <SettingGroup title="Unfinished recordings">
                    {meetingRecoveries.map((entry) => (
                      <SettingRow
                        key={entry.id}
                        title={new Date(entry.createdAt).toLocaleString()}
                        description={`${formatMeetingTime(Math.round(entry.seconds))} recorded`}
                        control={
                          <>
                            <button className="btn btn-primary btn-sm" disabled={isSummarizing || isMeetingRecording || isMeetingStarting} onClick={() => void recoverMeeting(entry.id)}>Retry</button>
                            <button
                              className="btn btn-ghost btn-sm"
                              disabled={isSummarizing || isMeetingRecording || isMeetingStarting}
                              onClick={async () => {
                                try { await (window as any).api.discardMeetingCapture(entry.id); await refreshMeetingRecoveries(); }
                                catch (error) { setMeetingError(error instanceof Error ? error.message : 'Could not discard recording.'); }
                              }}
                            >
                              Discard
                            </button>
                          </>
                        }
                      />
                    ))}
                  </SettingGroup>
                )}

                <div className="meetings-split">
                  {/* Left Archive Rail */}
                  <SettingGroup
                    title={`Archive (${meetingNotes.length})`}
                    action={
                      meetingNotes.length > 0 ? (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleClearMeetings()}>
                          <Trash2 size={13} />
                          <span>Clear</span>
                        </button>
                      ) : undefined
                    }
                  >
                    {meetingNotes.length === 0 ? (
                      <div className="v2-row"><p className="muted">No meetings recorded yet.</p></div>
                    ) : (
                      meetingNotes.map((note) => {
                        const active = selectedMeeting?.id === note.id;
                        return (
                          <button
                            key={note.id}
                            type="button"
                            className={`meetings-list-item${active ? ' active' : ''}`}
                            onClick={() => setSelectedMeetingId(note.id)}
                          >
                            <span className="meetings-list-title">
                              <span>{note.title || 'Meeting note'}</span>
                              <span className="meetings-list-meta">{formatMeetingTime(note.duration || 0)}</span>
                            </span>
                            <span className="meetings-list-meta">{new Date(note.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                          </button>
                        );
                      })
                    )}
                  </SettingGroup>

                  {/* Right Document Pane */}
                  <SettingGroup title="Meeting notes">
                  <div className="meeting-doc">
                    {selectedMeeting ? (() => {
                      const hasDistinctSummary = Boolean(
                        selectedMeeting.summary &&
                        selectedMeeting.summary.trim() !== (selectedMeeting.transcript || '').trim()
                      );
                      const copyPayload = hasDistinctSummary ? selectedMeeting.summary : (selectedMeeting.transcript || selectedMeeting.summary || '');
                      return (
                      <>
                        <div className="meeting-doc-header">
                          <div>
                            <h2 className="meeting-doc-title">{selectedMeeting.title || 'Meeting summary'}</h2>
                            <p className="muted">
                              {new Date(selectedMeeting.timestamp).toLocaleString()} · {formatMeetingTime(selectedMeeting.duration || 0)}
                            </p>
                          </div>
                          {copyPayload && (
                            <button className="btn btn-secondary btn-sm" onClick={() => handleCopyHistory(copyPayload, selectedMeeting.id)}>
                              {copiedId === selectedMeeting.id ? <Check size={14} /> : <Copy size={14} />}
                              <span>{copiedId === selectedMeeting.id ? 'Copied' : hasDistinctSummary ? 'Copy summary' : 'Copy transcript'}</span>
                            </button>
                          )}
                        </div>

                        {hasDistinctSummary && (
                          <div className="meeting-section">
                            <h4>Summary</h4>
                            <p className="meeting-summary-text">{selectedMeeting.summary}</p>
                          </div>
                        )}

                        {selectedMeetingActions.length > 0 && (
                          <div className="meeting-section">
                            <h4>Action items</h4>
                            <ul style={{ paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {selectedMeetingActions.map((item: string, i: number) => (
                                <li key={i} className="meeting-summary-text">{item}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {selectedMeeting.transcript && (
                          <div className="meeting-section">
                            <h4>Transcript</h4>
                            <div className="meeting-transcript-box">{selectedMeeting.transcript}</div>
                          </div>
                        )}

                        {!hasDistinctSummary && writingProvider(settings) === 'off' && (
                          <p className="muted" style={{ fontSize: 'var(--text-xs)' }}>
                            Transcript saved. Connect Gemini or Ollama in Writing &amp; Tone to generate AI summaries and action items.
                          </p>
                        )}
                      </>
                      );
                    })() : (
                      <div className="history-empty">
                        <FileText size={28} style={{ opacity: 0.45 }} />
                        <p>Start a recording above to capture a transcript and AI summary.{writingProvider(settings) === 'off' ? ' Connect Gemini or Ollama in Writing & Tone to add summaries.' : ''}</p>
                      </div>
                    )}
                  </div>
                  </SettingGroup>
                </div>

                <SettingGroup title="Quick access">
                  <SettingRow
                    title="Show Meetings button on floating bar"
                    description="Adds a one-click Meetings icon when hovering the desktop floating bar."
                    control={
                      <ToggleSwitch
                        ariaLabel="Show Meetings button on floating bar"
                        checked={Boolean(settings.meetingNotesEnabled)}
                        onChange={(meetingNotesEnabled) => {
                          setSettings((previous: any) => ({ ...previous, meetingNotesEnabled }));
                          void persistPatch({ meetingNotesEnabled });
                        }}
                      />
                    }
                  />
                </SettingGroup>
              </section>
            )}

            {/* ================= SETTINGS: VOICE & MODELS ================= */}
            {(activeTab === 'models' || activeTab === 'setup') && (
              <section className="v2-page v2-page-settings models-page" aria-label="Voice and models">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Voice &amp; Models</h1>
                    <p className="page-description">Speech recognition engine, model, and spoken language.</p>
                  </div>
                </div>

                <SettingGroup title="Speech engine">
                  <SettingRow
                    title="Processing"
                    description={
                      settings.provider === 'local'
                        ? 'Audio stays private on this computer and works offline.'
                        : settings.provider === 'openai'
                          ? 'Cloud transcription via OpenAI Speech API.'
                          : 'Fast cloud transcription via Groq Whisper.'
                    }
                    control={
                      <SegmentedControl<'local' | 'groq' | 'openai'>
                        ariaLabel="Dictation provider"
                        value={settings.provider === 'groq' ? 'groq' : settings.provider === 'openai' ? 'openai' : 'local'}
                        onChange={(val) => void chooseSpokenLanguage(settings.dictationLanguage, val)}
                        options={[
                          { value: 'local', label: 'On this PC', icon: <Laptop size={14} /> },
                          { value: 'groq', label: 'Groq Cloud', icon: <Cloud size={14} /> },
                          { value: 'openai', label: 'OpenAI', icon: <Sparkles size={14} /> },
                        ]}
                      />
                    }
                  />

                  {settings.provider === 'groq' && (
                    <>
                      <SettingRow title="Groq API key" description="Stored with Windows encryption." htmlFor="groq-speech-key">
                        <div className="inline-save-row">
                          <input
                            id="groq-speech-key"
                            autoComplete="off"
                            type="password"
                            className="input"
                            placeholder="gsk_…"
                            value={settings.groqApiKey || ''}
                            onChange={(e) => setSettings({ ...settings, groqApiKey: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && settings.groqApiKey?.trim()) {
                                void persistPatch({ provider: 'groq', groqApiKey: settings.groqApiKey.trim(), dictationLanguage: settings.dictationLanguage });
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={saving || !settings.groqApiKey?.trim() || (!secretDirty('groqApiKey') && savedSettings?.provider === 'groq')}
                            onClick={() => void persistPatch({ provider: 'groq', groqApiKey: settings.groqApiKey.trim(), dictationLanguage: settings.dictationLanguage })}
                          >
                            Save key
                          </button>
                        </div>
                      </SettingRow>
                      <SettingRow
                        title="Groq Whisper model"
                        description="Turbo is fastest; Large v3 offers highest multilingual accuracy."
                        control={
                          <SegmentedControl<string>
                            ariaLabel="Groq Whisper model"
                            value={settings.groqSttModel || DEFAULT_GROQ_SPEECH_MODEL}
                            onChange={(groqSttModel) => {
                              setSettings((previous: any) => ({ ...previous, groqSttModel }));
                              void persistPatch({ groqSttModel });
                            }}
                            options={GROQ_SPEECH_MODELS.map((m) => ({
                              value: m.id,
                              label: m.id === 'whisper-large-v3-turbo' ? 'Large v3 Turbo' : 'Large v3',
                            }))}
                          />
                        }
                      />
                    </>
                  )}

                  {settings.provider === 'openai' && (
                    <>
                      <SettingRow title="OpenAI API key" description="Stored with Windows encryption. Shared with Writing AI." htmlFor="openai-speech-key">
                        <div className="inline-save-row">
                          <input
                            id="openai-speech-key"
                            autoComplete="off"
                            type="password"
                            className="input"
                            placeholder="sk-…"
                            value={settings.openaiApiKey || ''}
                            onChange={(e) => setSettings({ ...settings, openaiApiKey: e.target.value })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && settings.openaiApiKey?.trim()) {
                                void persistPatch({ provider: 'openai', openaiApiKey: settings.openaiApiKey.trim(), dictationLanguage: settings.dictationLanguage });
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={saving || !settings.openaiApiKey?.trim() || (!secretDirty('openaiApiKey') && savedSettings?.provider === 'openai')}
                            onClick={() => void persistPatch({ provider: 'openai', openaiApiKey: settings.openaiApiKey.trim(), dictationLanguage: settings.dictationLanguage })}
                          >
                            Save key
                          </button>
                        </div>
                      </SettingRow>
                      <SettingRow
                        title="OpenAI speech model"
                        description="Choose between GPT-4o Transcribe models and classic Whisper-1."
                        htmlFor="openai-stt-model"
                        control={
                          <select
                            id="openai-stt-model"
                            aria-label="OpenAI speech model"
                            className="select select-compact"
                            value={settings.openaiSttModel || DEFAULT_OPENAI_SPEECH_MODEL}
                            onChange={(e) => {
                              const openaiSttModel = e.target.value;
                              setSettings((previous: any) => ({ ...previous, openaiSttModel }));
                              void persistPatch({ openaiSttModel });
                            }}
                          >
                            {OPENAI_SPEECH_MODELS.map((m) => (
                              <option key={m.id} value={m.id}>{m.label}</option>
                            ))}
                          </select>
                        }
                      />
                    </>
                  )}
                </SettingGroup>

                <SettingGroup title="Language">
                  <SettingRow
                    title="Spoken language"
                    description={
                      settings.dictationLanguage === 'hinglish'
                        ? 'Hindi and English mixed naturally in one sentence.'
                        : settings.dictationLanguage === 'auto'
                          ? 'Automatically detects supported languages.'
                          : 'Guiding the model with your primary language boosts accuracy.'
                    }
                    htmlFor="spoken-language"
                    control={
                      <select
                        id="spoken-language"
                        aria-label="Spoken language"
                        className="select select-compact"
                        value={settings.dictationLanguage || 'en'}
                        disabled={choosingLanguage}
                        onChange={(event) => void chooseSpokenLanguage(event.target.value)}
                      >
                        {SPEECH_LANGUAGES.filter((lang) => providerSupportsLanguage(settings.provider, lang.code) || lang.code === settings.dictationLanguage).map((lang) => (
                          <option key={lang.code} value={lang.code} disabled={!providerSupportsLanguage(settings.provider, lang.code)}>
                            {lang.name}
                          </option>
                        ))}
                      </select>
                    }
                  >
                    <div className="chip-row" role="group" aria-label="Common spoken languages">
                      {[['auto', 'Auto-detect'], ['en', 'English'], ['hi', 'Hindi'], ['hinglish', 'Hinglish']]
                        .filter(([code]) => providerSupportsLanguage(settings.provider, code))
                        .map(([code, label]) => (
                          <button
                            key={code}
                            type="button"
                            className="v2-chip"
                            aria-pressed={settings.dictationLanguage === code}
                            disabled={choosingLanguage}
                            onClick={() => void chooseSpokenLanguage(code)}
                          >
                            {label}
                          </button>
                        ))}
                    </div>
                    {!supportsSpeechLanguage(settings.provider, settings.localSttModel, settings.dictationLanguage) && (
                      <div className="v2-alert v2-alert-warn" role="alert">The selected model does not support this language.</div>
                    )}
                    {!choosingLanguage && languageModelNotice && settings.provider === 'local' && (
                      <div className="v2-alert v2-alert-ok" role="status" id="language-model-selection">{languageModelNotice}</div>
                    )}
                  </SettingRow>
                </SettingGroup>

                {settings.provider === 'local' && (
                  <LocalSpeechSettings
                    settings={settings}
                    currentModel={savedSettings?.localSttModel}
                    onChange={(patch) => {
                      if (patch.localSttModel !== undefined) setLanguageModelNotice('');
                      setSettings((previous: any) => ({ ...previous, ...patch }));
                      void persistPatch(patch);
                    }}
                    onConnected={syncSetupSettings}
                    onOpenWizard={() => {
                      void (window as any).api.updateSettings({ setupCompleted: false })
                        .then(() => setSettings((previous: any) => ({ ...previous, setupCompleted: false })))
                        .catch((error: Error) => setSaveError(error.message));
                    }}
                    serverUrlControl={
                      <details className="v2-disclosure">
                        <summary>
                          <div>
                            Custom speech server address
                            <span className="v2-disclosure-meta">Only needed if running your own local server</span>
                          </div>
                          <ChevronDown size={16} className="v2-chevron" />
                        </summary>
                        <div className="v2-disclosure-body">
                          <div className="inline-save-row">
                            <input
                              id="speech-server-address"
                              type="text"
                              className="input"
                              value={settings.localSttUrl || 'http://localhost:8000/v1'}
                              onChange={(e) => setSettings({ ...settings, localSttUrl: e.target.value })}
                              onKeyDown={(e) => { if (e.key === 'Enter') saveSecretFields(['localSttUrl']); }}
                            />
                            <button type="button" className="btn btn-secondary btn-sm" disabled={saving || !secretDirty('localSttUrl')} onClick={() => saveSecretFields(['localSttUrl'])}>
                              Save
                            </button>
                          </div>
                        </div>
                      </details>
                    }
                  />
                )}
              </section>
            )}

            {/* ================= SETTINGS: WRITING & TONE ================= */}
            {(activeTab === 'text' || activeTab === 'style') && (
              <section className="v2-page v2-page-settings text-page style-page" aria-label="Writing and tone">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Writing &amp; Tone</h1>
                    <p className="page-description">AI cleanup, writing tone, punctuation, and personal rules.</p>
                  </div>
                </div>
                <WritingSettings
                  settings={settings}
                  onChange={(patch, immediate = true) => {
                    setSettings((previous: any) => ({ ...previous, ...patch }));
                    if (immediate) void persistPatch(patch);
                  }}
                  onSaveSecret={(keys) => saveSecretFields(keys as string[])}
                  secretDirty={(key) => secretDirty(key as string)}
                  saving={saving}
                />
              </section>
            )}

            {/* ================= SETTINGS: SHORTCUT & MIC ================= */}
            {activeTab === 'settings' && (
              <section className="v2-page v2-page-settings" aria-label="Shortcut and microphone">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Shortcut &amp; Mic</h1>
                    <p className="page-description">Dictation hotkey, audio input, microphone processing, and startup.</p>
                  </div>
                </div>

                <ShortcutSettings
                  shortcut={settings.hotkey}
                  mode={settings.mode}
                  onShortcutChange={(hotkey) => {
                    setSettings((previous: any) => ({ ...previous, hotkey }));
                    void persistPatch({ hotkey });
                  }}
                  onModeChange={(mode) => {
                    setSettings((previous: any) => ({ ...previous, mode }));
                    void persistPatch({ mode });
                  }}
                />

                <SettingGroup title="Microphone" hint="Turn off audio processing if you use an external USB audio interface or studio condenser mic.">
                  <SettingRow
                    title="Input device"
                    description="Choose a dedicated microphone or follow your Windows default."
                    htmlFor="microphone-select"
                    control={
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <select
                          id="microphone-select"
                          aria-label="Your microphone"
                          className="select select-compact"
                          value={settings.microphoneDeviceId || ''}
                          onChange={(e) => {
                            const nextDevice = e.target.value;
                            setSettings((previous: any) => ({ ...previous, microphoneDeviceId: nextDevice }));
                            void persistPatch({ microphoneDeviceId: nextDevice });
                            if (isTestingMic) void startLiveMicTest({ deviceId: nextDevice });
                          }}
                        >
                          <option value="">Windows default</option>
                          {audioDevices.map((d) => (
                            <option key={d.deviceId} value={d.deviceId}>
                              {d.label || `Microphone ${d.deviceId.slice(0, 8)}`}
                            </option>
                          ))}
                        </select>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadAudioDevices(true)} title="Rescan audio devices">
                          <RotateCcw size={14} />
                        </button>
                      </div>
                    }
                  />

                  <SettingRow
                    title="Audio check"
                    description="Test your live input level or record a 5-second quality diagnostic."
                    control={
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${isTestingMic ? 'btn-danger' : 'btn-secondary'}`}
                          onClick={handleTestMicToggle}
                          disabled={isRecordingQualitySample}
                        >
                          <Mic size={14} />
                          <span>{isTestingMic ? 'Stop meter' : 'Live meter'}</span>
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${isRecordingQualitySample ? 'btn-danger' : 'btn-primary'}`}
                          onClick={() => {
                            if (isRecordingQualitySample) void stopQualityRecording();
                            else void startQualityRecording();
                          }}
                          disabled={isTestingMic}
                        >
                          {isRecordingQualitySample ? <Square size={13} /> : <Volume1 size={14} />}
                          <span>{isRecordingQualitySample ? `Stop (${qualityCountdown}s)` : '5s quality test'}</span>
                        </button>
                      </div>
                    }
                  >
                    {isTestingMic && (
                      <div className="mic-meter-box">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)' }}>
                          <span>
                            <Radio size={13} style={{ verticalAlign: 'middle', marginRight: '5px', color: micTestVolume > 0.1 ? 'var(--ok)' : 'var(--muted)' }} />
                            Live signal: <strong>{Math.round(micTestVolume * 100)}%</strong> {micTestDb > -90 ? `(${micTestDb} dBFS)` : ''}
                          </span>
                          <span>Peak: <strong>{Math.round(micPeakVolume * 100)}%</strong></span>
                        </div>
                        <div className="mic-meter-track">
                          <div
                            style={{
                              width: `${Math.min(100, micTestVolume * 100)}%`,
                              height: '100%',
                              background: micTestVolume > 0.85 ? 'var(--danger-dot)' : micTestVolume > 0.65 ? 'var(--warn-dot)' : micTestVolume > 0.08 ? 'var(--ok-dot)' : 'var(--muted)',
                              transition: 'width 40ms ease-out',
                            }}
                          />
                        </div>
                        <span className="muted" style={{ fontSize: 'var(--text-xs)' }}>
                          {micTestVolume < 0.03
                            ? 'No signal — speak or check if muted.'
                            : micTestVolume < 0.2
                              ? 'Low volume — speak closer or raise Windows input gain.'
                              : micTestVolume <= 0.85
                                ? 'Optimal speech level.'
                                : 'Very loud — watch for clipping.'}
                        </span>
                      </div>
                    )}

                    {isRecordingQualitySample && (
                      <div className="v2-alert v2-alert-danger" role="status">
                        <span>Speak naturally ({qualityCountdown}s left): “Owlio dictation is working smoothly on my Windows PC.”</span>
                      </div>
                    )}

                    {!isRecordingQualitySample && qualitySampleUrl && qualityMetrics && (
                      <div className="mic-meter-box">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <StatusPill
                            tone={qualityMetrics.status === 'optimal' ? 'ready' : qualityMetrics.status === 'silent' ? 'danger' : 'warn'}
                            label={qualityMetrics.verdict}
                          />
                          <button type="button" className={`btn btn-sm ${qualityIsPlaying ? 'btn-danger' : 'btn-secondary'}`} onClick={handleToggleQualityPlayback}>
                            {qualityIsPlaying ? <Pause size={13} /> : <Play size={13} />}
                            <span>{qualityIsPlaying ? 'Stop' : 'Listen'}</span>
                          </button>
                        </div>
                        <div className="mic-metrics-grid">
                          <div className="mic-metric-chip"><span>Peak</span><strong>{qualityMetrics.peakDb} dBFS</strong></div>
                          <div className="mic-metric-chip"><span>Speech</span><strong>{qualityMetrics.speechRmsDb} dBFS</strong></div>
                          <div className="mic-metric-chip"><span>Noise floor</span><strong>{qualityMetrics.noiseFloorDb} dBFS</strong></div>
                          <div className="mic-metric-chip"><span>SNR</span><strong>~{qualityMetrics.snr} dB</strong></div>
                        </div>
                      </div>
                    )}
                  </SettingRow>

                  <SettingRow
                    title="Noise suppression"
                    description="Reduces steady background hum from fans or AC."
                    control={
                      <ToggleSwitch
                        ariaLabel="Noise suppression"
                        checked={settings.micNoiseSuppression !== false}
                        onChange={(checked) => {
                          setSettings((previous: any) => ({ ...previous, micNoiseSuppression: checked }));
                          void persistPatch({ micNoiseSuppression: checked });
                          if (isTestingMic) void startLiveMicTest({ noiseSuppression: checked });
                        }}
                      />
                    }
                  />
                  <SettingRow
                    title="Auto gain control (AGC)"
                    description="Automatically boosts quiet speech and levels volume."
                    control={
                      <ToggleSwitch
                        ariaLabel="Auto gain control"
                        checked={settings.micAutoGainControl !== false}
                        onChange={(checked) => {
                          setSettings((previous: any) => ({ ...previous, micAutoGainControl: checked }));
                          void persistPatch({ micAutoGainControl: checked });
                          if (isTestingMic) void startLiveMicTest({ autoGainControl: checked });
                        }}
                      />
                    }
                  />
                  <SettingRow
                    title="Echo cancellation"
                    description="Filters speaker feedback during dictation or meetings."
                    control={
                      <ToggleSwitch
                        ariaLabel="Echo cancellation"
                        checked={settings.micEchoCancellation !== false}
                        onChange={(checked) => {
                          setSettings((previous: any) => ({ ...previous, micEchoCancellation: checked }));
                          void persistPatch({ micEchoCancellation: checked });
                          if (isTestingMic) void startLiveMicTest({ echoCancellation: checked });
                        }}
                      />
                    }
                  />
                </SettingGroup>

                <SettingGroup title="System & recordings">
                  <SettingRow
                    title="Start with Windows"
                    description={!startupStatus ? 'Checking startup status…' : !startupStatus.supported ? 'Available in the installed Windows app.' : startupStatus.error || 'Launches minimized with your floating bar ready.'}
                    htmlFor="start-with-windows"
                    control={
                      <ToggleSwitch
                        id="start-with-windows"
                        ariaLabel="Start Owlio when I sign in to Windows"
                        checked={settings.startWithWindows === true}
                        disabled={!startupStatus?.supported || !!startupStatus.error}
                        onChange={(startWithWindows) => {
                          setSettings((previous: any) => ({ ...previous, startWithWindows }));
                          void persistPatch({ startWithWindows });
                        }}
                      />
                    }
                  />
                  <SettingRow
                    title="Save audio recordings"
                    description="Keep audio for 7 days for playback and retry on Home."
                    control={
                      <ToggleSwitch
                        ariaLabel="Save audio recordings"
                        checked={settings.retainAudio !== false}
                        onChange={(retainAudio) => {
                          setSettings((previous: any) => ({ ...previous, retainAudio }));
                          void persistPatch({ retainAudio });
                        }}
                      />
                    }
                  />
                </SettingGroup>
              </section>
            )}

            {/* ================= SETTINGS: APPEARANCE STUDIO ================= */}
            {activeTab === 'appearance' && (
              <section className="v2-page v2-page-settings" aria-label="Appearance">
                <div className="v2-page-header">
                  <div>
                    <h1 className="page-title">Appearance</h1>
                    <p className="page-description">Customize your floating bar companion and color theme.</p>
                  </div>
                </div>
                <AppearanceSettings
                  design={settings.barDesign}
                  onSaved={(barDesign) => {
                    setSettings((previous: any) => ({ ...previous, barDesign }));
                    void persistPatch({ barDesign });
                  }}
                  theme={settings.theme || 'system'}
                  onThemeChange={chooseTheme}
                  floatingBarVisibility={settings.floatingBarVisibility || 'always'}
                  onVisibilityChange={(floatingBarVisibility) => {
                    setSettings((previous: any) => ({ ...previous, floatingBarVisibility }));
                    void persistPatch({ floatingBarVisibility });
                  }}
                  floatingBarPosition={settings.floatingBarPosition || 'bottom-center'}
                  onPositionChange={(floatingBarPosition) => {
                    setSettings((previous: any) => ({ ...previous, floatingBarPosition }));
                    void persistPatch({ floatingBarPosition });
                  }}
                  onShowBar={() => void (window as any).api.showFloatingBar().catch((error: Error) => setSaveError(error.message))}
                />
              </section>
            )}

            {/* ================= SETTINGS: ACCOUNT ================= */}
            {activeTab === 'account' && <AccountPrivacy onContinue={() => setActiveTab('dictation')} onAdmin={() => setActiveTab('admin')} />}
            {activeTab === 'admin' && <AdminDashboard onBack={() => setActiveTab('account')} />}
          </>
        )}

        {/* Quiet Floating Save Toast */}
        {(saving || justSaved) && (
          <div className="v2-toast" role="status" aria-live="polite">
            <Check size={14} />
            <span>{saving ? 'Saving…' : 'Saved'}</span>
          </div>
        )}
      </main>
    </div>
  );
};

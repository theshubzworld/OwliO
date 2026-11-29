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
  FlaskConical,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { ShortcutSettings } from './ShortcutSettings';
import { DEFAULT_GROQ_SPEECH_MODEL, GROQ_SPEECH_MODELS, groqSpeechModelLabel, speechModelLabel } from '../shared/speechModels';
import { PrivacySettings } from './PrivacySettings';
import { AccountPrivacy, AdminDashboard } from './AccountPrivacy';
import { accountAccessError } from '../shared/accountAccess';
import type { AccountStatus } from '../shared/cloud';
import { LocalModels } from './LocalModels';
import { AudioRecorder } from './audioRecorder';
import { WritingMemory } from './WritingMemory';
import { HistoryCorrection, canCorrect } from './HistoryCorrection';
import { WritingSettings } from './WritingSettings';
import { SPEECH_LANGUAGES, supportsSpeechLanguage, providerSupportsLanguage, selectSpeechModel, languageName, usesHindiConversion } from '../shared/speechLanguages';
import { writingProvider } from '../shared/writingConfig';
import { StyleSettings } from './StyleSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { DictationFlow } from './DictationFlow';
import { LocalSpeechSettings } from './LocalSpeechSettings';
import { FirstRunSetup, LocalSetupPanel } from './LocalSetup';
import { OwlAvatar } from './OwlAvatar';
import { BAR_DESIGNS } from '../shared/barDesigns';
import owlioIcon from '../../assets/brand/owlio-icon.png';

type DashboardTab = 'dictation' | 'words' | 'setup' | 'labs' | 'notetaker' | 'style' | 'settings' | 'models' | 'text' | 'account' | 'admin';
const SETUP_PAGES: DashboardTab[] = ['models', 'text', 'style', 'settings', 'account', 'admin'];
// Setup steps run in this order; each can also be opened directly.
const SETUP_STEPS: { tab: DashboardTab; label: string; hint: string; section?: SettingsSection }[] = [
  { tab: 'models', label: 'Speech', hint: 'Model and where it runs', section: 'speech' },
  { tab: 'text', label: 'Text', hint: 'Cleanup and script', section: 'text' },
  { tab: 'style', label: 'Style', hint: 'Tone and rules', section: 'style' },
  { tab: 'settings', label: 'Shortcut', hint: 'Key, microphone and more', section: 'general' },
  { tab: 'account', label: 'Account', hint: 'Guest or sign in' },
];
// Older links and tray actions may still name the retired pages.
const TAB_ALIASES: Record<string, DashboardTab> = { dictionary: 'words', snippets: 'words', insights: 'dictation', scratchpad: 'dictation' };
type SettingsSection = 'speech' | 'text' | 'general' | 'style';
const SETTINGS_FIELDS: Record<SettingsSection, string[]> = {
  speech: ['localSttModel', 'provider', 'groqApiKey', 'groqSttModel', 'localSttUrl', 'dictationLanguage'],
  text: ['writingProvider', 'localLlmModel', 'groqApiKey', 'formattingProvider', 'geminiApiKey', 'romanizationProvider', 'localLlmUrl', 'instructModeEnabled'],
  general: ['barDesign', 'microphoneDeviceId', 'micNoiseSuppression', 'micAutoGainControl', 'micEchoCancellation', 'hotkey', 'mode', 'retainAudio', 'startWithWindows'],
  style: ['writingStyle', 'geminiStructuredFormatting', 'contextAwarePunctuation', 'punctuationMode', 'autoLearnCorrections'],
};
const DASHBOARD_TABS: DashboardTab[] = ['dictation', 'words', 'setup', 'labs', 'notetaker', 'style', 'settings', 'models', 'text', 'account', 'admin'];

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
    const tab = new URLSearchParams(window.location.search).get('tab') as DashboardTab;
    return DASHBOARD_TABS.includes(tab) ? tab : 'dictation';
  });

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
    formattingProvider: 'basic',
    writingProvider: 'off',
    geminiApiKey: '',
    geminiStructuredFormatting: true,
    romanizationProvider: 'off',
    autoLearnCorrections: false,
    contextAwarePunctuation: true,
    punctuationMode: 'auto',
    barDesign: 'owl',
    theme: 'system',
    meetingNotesEnabled: false,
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

  // Main sets nativeTheme from the saved choice, so the system color scheme reflects Auto, Light or Dark.
  useEffect(() => {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = scheme.matches ? 'dark' : 'light'; };
    apply();
    scheme.addEventListener('change', apply);
    return () => {
      scheme.removeEventListener('change', apply);
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);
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
    return () => {
      disposed = true;
      startupDisposed = true;
      languageSelection.current++;
      navigator.mediaDevices.removeEventListener('devicechange', devicesChanged);
      cleanupDictation();
      audioPlayerRef.current?.pause();
      cleanupNavigation();
      void testRecorderRef.current?.dispose();
      void meetingRecorderRef.current?.dispose();
      void qualityRecorderRef.current?.dispose();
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

  const settingsSnapshot=useRef(settings);settingsSnapshot.current=settings;
  const chooseSpokenLanguage=async(language:string,provider=settings.provider)=>{
    const revision=++languageSelection.current;
    setLanguageModelNotice('');
    setSettings((previous:any)=>({...previous,provider,dictationLanguage:language}));
    if(provider!=='local'){setChoosingLanguage(false);return;}
    setChoosingLanguage(true);
    try {
      const catalogue=await Promise.race([(window as any).api.getLocalModels().catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),8000))]);
      if(revision!==languageSelection.current)return;
      const latest=settingsSnapshot.current;
      if(latest.provider!=='local'||latest.dictationLanguage!==language)return;
      const models=catalogue?.speech?.models || [];
      const choice=selectSpeechModel(language,latest.localSttModel,models);
      const name=models.find((model:{id:string;name:string})=>model.id===choice.model)?.name || (choice.model==='bodhan-flex'?'Bodhan Flex':`Whisper ${choice.model==='turbo'?'large v3 turbo':choice.model}`);
      setLanguageModelNotice(`${choice.changed?'Selected':'Keeping'} ${name} for ${languageName(language)}. ${!catalogue?.speech?.online?'Check setup below; download status is unavailable.':choice.downloaded?'Save settings to apply.':'Download or set up the selected model below, then Save settings.'}`);
      setSettings((previous:any)=>previous.provider==='local'&&previous.dictationLanguage===language?{...previous,localSttModel:choice.model}:previous);
    } finally {if(revision===languageSelection.current)setChoosingLanguage(false);}
  };

  const handleSaveSettings = async (section: SettingsSection) => {
    setSaving(true);
    try {
      setSaveError('');
      const patch = Object.fromEntries(allSettingsFields.filter(key=>settings[key]!==savedSettings[key]).map(key => [key, settings[key]]));
      const updated = await (window as any).api.updateSettings(patch);
      const { startupError, ...saved } = updated;
      setSaveError(startupError ? `Other settings were saved, but Windows startup could not be changed: ${startupError}` : '');
      setSavedSettings(saved);
      // Apply only fields that still match this save, preserving edits made while it was in flight.
      setSettings((previous: any) => ({...previous, ...Object.fromEntries(Object.keys(patch).filter(key => previous[key] === patch[key]).map(key => [key, saved[key]]))}));
    } catch (e) {
      console.error(e);
      setSaveError(e instanceof Error ? e.message : 'Settings could not be saved.');
    } finally { setSaving(false); }
  };

  const saveButton = (section: SettingsSection) => <div className="section-save">
    {anySettingsDirty && <span className="unsaved-note" role="status">Unsaved changes</span>}
    <button className="btn btn-primary" disabled={saving || choosingLanguage || !savedSettings || !anySettingsDirty} onClick={() => void handleSaveSettings(section)}>
      {sectionSaved(section) ? <Check size={16}/> : <Sliders size={16}/>}
      <span>{saving ? 'Saving…' : sectionSaved(section) ? 'Saved!' : 'Save settings'}</span>
    </button>
  </div>;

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
    if (note.warning) setMeetingError(note.warning);
  };
  const startMeetingRecording = async () => {
    if (meetingStartingRef.current || meetingSessionRef.current || isSummarizing) return;
    meetingStartingRef.current = true;
    setIsMeetingStarting(true); setMeetingError('');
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
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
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
    : `Groq · ${groqSpeechModelLabel(settings.groqSttModel)}`;
  const outputScript = settings.romanizationProvider === 'gemini' && usesHindiConversion(settings.dictationLanguage) ? 'Roman Hinglish · Gemini'
    : 'Speech model’s original script';
  const cleanupName = settings.formattingProvider==='basic'?'Basic punctuation':`Writing AI · ${writingProvider(settings)}`;

  return (
    <div className="dashboard-layout">
      {/* Workspace tools and configuration */}
      <div className="sidebar" inert={settings.setupCompleted===false || accessLocked}>
        <div className="brand">
          <div className="brand-icon"><img src={owlioIcon} alt="" width={32} height={32} /></div>
          <div>
            <div className="brand-title">Owlio</div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--c-746f6b)' }}>Voice typing</div>
          </div>
        </div>

        <nav className="nav-menu" aria-label="Main navigation">
          <button className={`nav-item ${activeTab === 'dictation' ? 'active' : ''}`} aria-current={activeTab === 'dictation' ? 'page' : undefined} onClick={() => setActiveTab('dictation')}><Home size={18}/><span>Home</span></button>
          <button className={`nav-item ${activeTab === 'words' ? 'active' : ''}`} aria-current={activeTab === 'words' ? 'page' : undefined} onClick={() => setActiveTab('words')}><BookA size={18}/><span>Word book</span></button>
          <button className={`nav-item ${activeTab === 'setup' || SETUP_PAGES.includes(activeTab) ? 'active' : ''}`} aria-current={activeTab === 'setup' || SETUP_PAGES.includes(activeTab) ? 'page' : undefined} onClick={() => setActiveTab('setup')}>
            <SettingsIcon size={18}/><span>Setup</span>{(['speech', 'text', 'general', 'style'] as SettingsSection[]).some(sectionDirty) && <span className="draft-dot" aria-label="Unsaved setup changes"/>}
          </button>
          <button className={`nav-item ${activeTab === 'labs' ? 'active' : ''}`} aria-current={activeTab === 'labs' ? 'page' : undefined} onClick={() => setActiveTab('labs')}><FlaskConical size={18}/><span>Labs</span></button>
          {settings.meetingNotesEnabled && <button className={`nav-item nav-sub-item ${activeTab === 'notetaker' ? 'active' : ''}`} aria-current={activeTab === 'notetaker' ? 'page' : undefined} onClick={() => setActiveTab('notetaker')}><Users size={16}/><span>Meeting notes</span></button>}
        </nav>

        <div style={{ marginTop: 'auto', padding: '12px 8px' }}>
          <div className="theme-switch" role="radiogroup" aria-label="Theme">
            {([['system', 'Auto', Monitor], ['light', 'Light', Sun], ['dark', 'Dark', Moon]] as const).map(([value, label, Icon]) =>
              <button key={value} type="button" role="radio" aria-checked={(settings.theme || 'system') === value} className={(settings.theme || 'system') === value ? 'active' : ''} onClick={() => chooseTheme(value)}>
                <Icon size={14} aria-hidden="true" /><span>{label}</span>
              </button>)}
          </div>
          <button
            className="btn btn-secondary"
            style={{ width: '100%', justifyContent: 'center' }}
            onClick={() => void (window as any).api.showFloatingBar().catch((error: Error) => setSaveError(error.message))}
          >
            <Mic size={16} />
            <span>Show floating bar</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="main-content">
        {accessLocked?<AccountPrivacy onContinue={()=>setActiveTab('dictation')} onAdmin={()=>{}}/>:settings.setupCompleted===false && activeTab!=='account' && activeTab!=='admin'?<FirstRunSetup onChange={applySavedSettings} onDone={()=>setActiveTab('models')} onAccount={()=>setActiveTab('account')}/>:<>
        {settings.setupCompleted !== false && (activeTab === 'setup' || SETUP_PAGES.includes(activeTab)) && <nav className="setup-steps" aria-label="Setup steps">
          {SETUP_STEPS.map((step, index) => {
            const current = activeTab === step.tab || (activeTab === 'admin' && step.tab === 'account');
            return <button key={step.tab} className={`setup-step${current ? ' current' : ''}`} aria-current={current ? 'step' : undefined} onClick={() => setActiveTab(step.tab)}>
              <span className="setup-step-name">{index + 1}. {step.label}{step.section && sectionDirty(step.section) && <span className="draft-dot" aria-label="Unsaved changes"/>}</span>
              <span className="setup-step-hint">{step.hint}</span>
            </button>;
          })}
        </nav>}
        {activeTab==='account' && <AccountPrivacy onContinue={()=>setActiveTab('dictation')} onAdmin={()=>setActiveTab('admin')}/>}
        {activeTab==='admin' && <AdminDashboard onBack={()=>setActiveTab('account')}/>}
        {saveError && (
          <div className="card" role="alert" style={{ borderColor: 'rgba(239, 68, 68, 0.45)', color: 'var(--c-b14848)', marginBottom: '16px' }}>
            {saveError}
          </div>
        )}
        {/* ================= DICTATION TAB ================= */}
        {activeTab === 'dictation' && (
          <section className="dictation-page" aria-label="Dictation dashboard">
              <div className="header-row">
                <div>
                  <h1 className="page-title">Home</h1>
                </div>
              </div>

            <div className="dictation-layout">
            <div className="dictation-feed" role="region" aria-label="Dictation history" tabIndex={0}>
              {lastFailure && (
                <div className="recovery-notice" role="status">
                  <strong>Last dictation issue · {new Date(lastFailure.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
                  <p>{lastFailure.errorMessage}</p>
                  <span>Transcribed words that could not be inserted are kept in the history below. Copy them and paste into your text field.</span>
                </div>
              )}
              <div className="owl-status" role="status">
                <div className="owl-status-avatar"><OwlAvatar state="idle" awake /></div>
                <div className="owl-status-text">
                  <h2>Ready when you are</h2>
                  <p>{settings.mode === 'toggle' ? 'Press' : 'Hold'} <kbd>{settings.hotkey}</kbd> to dictate · {languageName(settings.dictationLanguage)} · {settings.provider === 'local' ? 'Speech on this computer' : 'Cloud speech'}{settings.formattingProvider !== 'basic' && writingProvider(settings) === 'gemini' ? ' · Gemini cleanup' : ''}</p>
                </div>
                <span className="owl-status-badge">Ready</span>
              </div>
              <p className="home-stats"><span><strong>{weekWords.toLocaleString()}</strong> words this week</span><span><strong>{hoursSaved >= 1 ? `${hoursSaved.toFixed(1)} h` : `${Math.round(hoursSaved * 60)} min`}</strong> saved</span><span><strong>{streak}</strong>-day streak</span>{averageWpm > 0 && <span><strong>{averageWpm}</strong> WPM</span>}</p>

              <div className="history-toolbar" role="group" aria-label="History controls">
                <input
                  type="search"
                  className="input"
                  aria-label="Search dictation history"
                  placeholder="Search past dictations or apps..."
                  value={searchHistory}
                  onChange={(e) => setSearchHistory(e.target.value)}
                />
                {history.length > 0 && <button className="btn btn-danger" onClick={handleClearHistory}>
                  <Trash2 size={16}/><span>Clear history</span>
                </button>}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredHistory.length === 0 ? (
                  <div className="card" style={{ textAlign: 'center', padding: '40px', color: 'var(--c-746f6b)' }}>
                    <Mic size={32} style={{ margin: '0 auto 12px auto', opacity: 0.5 }} />
                    <p>
                      No dictations yet. Hold your hotkey (<strong>{settings.hotkey}</strong>) and speak into your headset!
                    </p>
                  </div>
                ) : (
                  historyGroups.map(group => <section key={group.label} className="history-day" aria-label={group.label}><h3 className="history-day-label">{group.label}</h3>{group.items.map((item) => (
                    <div key={item.id} className={`history-item${playingId === item.id ? ' playing' : ''}`}>
                      <div className="history-meta">
                        <span className="app-badge">{item.processName || 'Window'}</span>
                        {item.isInstruct && (
                          <span className="app-badge rewrite-badge">
                            Rewrite
                          </span>
                        )}
                        <span>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>

                        <div style={{ marginLeft: 'auto', display: 'flex', gap: '4px' }}>
                          {item.deliveryStatus === 'failed' && item.audioUrl && <button className="btn btn-secondary" disabled={Boolean(recoveringId)} onClick={async () => {
                            setRecoveringId(item.id);
                            try { await (window as any).api.recoverDictation(item.id); flashCopied(item.id); }
                            catch (error) { setSaveError(error instanceof Error ? error.message : 'Could not recover this recording.'); }
                            finally { setRecoveringId(''); }
                          }}>{recoveringId === item.id ? 'Recovering…' : 'Transcribe again'}</button>}
                          {item.audioUrl && (
                            <button
                              className="btn btn-secondary"
                              style={{ padding: '4px 8px', fontSize: 'var(--text-xs)' }}
                              onClick={() => handlePlayAudio(item.audioUrl, item.id)}
                            >
                              {playingId === item.id ? <Pause size={14} style={{ color: 'var(--c-396f68)' }} /> : <Play size={14} style={{ color: 'var(--c-76608c)' }} />}
                              <span>{playingId === item.id ? 'Pause' : 'Play Audio'}</span>
                            </button>
                          )}
                          {canCorrect(item) && <button className="btn btn-secondary" aria-expanded={correctingId === item.id} onClick={() => setCorrectingId(correctingId === item.id ? '' : item.id)}><span>Correct</span></button>}
                          <button
                            className="btn btn-secondary"
                            style={{ padding: '4px 8px', fontSize: 'var(--text-xs)' }}
                            onClick={() => handleCopyHistory(item.editedText || item.formattedText, item.id)}
                          >
                            {copiedId === item.id ? <Check size={14} style={{ color: 'var(--c-36754c)' }} /> : <Copy size={14} />}
                            <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      </div>
                      {item.deliveryStatus === 'failed' && <p className="delivery-error"><strong>Not inserted.</strong> {item.errorMessage} {item.formattedText ? 'Use Copy to recover your words.' : 'Use Transcribe again when audio is available.'}</p>}
                      {item.deliveryStatus === 'processing' && <p className="muted" role="status">Processing recording…</p>}
                      <div className="history-text">{item.editedText || item.formattedText || 'No transcript yet. Use Transcribe again if audio is available.'}</div>
                      {item.editedText && <p className="muted">Corrected version · Original dictation is retained.</p>}
                      <HistoryCorrection item={item} open={correctingId === item.id} onOpenChange={open => setCorrectingId(open ? item.id : '')}/>
                      {item.warning && <p className="muted">{item.warning}</p>}
                    </div>
                  ))}</section>)
                )}
              </div>
            </div>

            </div>
          </section>
        )}

        {/* ================= NOTETAKER TAB ================= */}
        {activeTab === 'notetaker' && (
          <>
            <div className="header-row">
              <div>
                <h1 className="page-title">Meeting Notetaker</h1>
                <p style={{ color: 'var(--c-746f6b)', fontSize: 'var(--text-md)', marginTop: '4px' }}>
                  Records your microphone for up to two hours. Voices heard only through headphones are not captured. Turn on recording retention to retry unfinished recordings.
                </p>
              </div>
              {!isMeetingRecording ? (
                <button className="btn btn-primary" disabled={isMeetingStarting || isSummarizing} onClick={startMeetingRecording}>
                  <Play size={16} />
                  <span>{isMeetingStarting ? 'Starting microphone…' : 'Start recording'}</span>
                </button>
              ) : (
                <button className="btn btn-danger" onClick={stopMeetingRecording}>
                  <Square size={16} />
                  <span>Stop recording</span>
                </button>
              )}
            </div>

            {writingProvider(settings)==='off'&&<p className="muted">Meetings save a transcript. Connect Writing AI in Text output to add summaries.</p>}
            {meetingError && <p className="delivery-error" role="alert">{meetingError}</p>}
            {meetingRecoveries.length > 0 && <section className="card" aria-label="Unfinished meeting recordings">
              <h3>Unfinished recordings</h3><p className="muted">Retry uses completed transcription chunks. Discard removes the saved recording.</p>
              {meetingRecoveries.map(entry => <div key={entry.id} className="model-actions">
                <span>{new Date(entry.createdAt).toLocaleString()} · {formatMeetingTime(Math.round(entry.seconds))}</span>
                <button className="btn btn-secondary" disabled={isSummarizing || isMeetingRecording || isMeetingStarting} onClick={() => void recoverMeeting(entry.id)}>Retry meeting</button>
                <button className="btn btn-secondary" disabled={isSummarizing || isMeetingRecording || isMeetingStarting} onClick={async () => {
                  try { await (window as any).api.discardMeetingCapture(entry.id); await refreshMeetingRecoveries(); }
                  catch (error) { setMeetingError(error instanceof Error ? error.message : 'Could not discard this recording.'); }
                }}>Discard</button>
              </div>)}
            </section>}

            {isMeetingRecording && (
              <div
                className="card"
                style={{
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px 20px',
                  background: 'rgba(239, 68, 68, 0.05)',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div
                    style={{
                      width: '14px',
                      height: '14px',
                      borderRadius: '50%',
                      background: 'var(--c-ef4444)',
                      animation: 'pulse 1s infinite',
                    }}
                  />
                  <div>
                    <h4 style={{ fontWeight: 600 }}>Meeting Recording in Progress</h4>
                    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)' }}>Capturing microphone audio · two-hour limit</p>
                  </div>
                </div>
                <div style={{ fontSize: 'var(--text-xl)', fontWeight: 700, fontFamily: 'monospace', color: 'var(--c-ef4444)' }}>
                  {formatMeetingTime(meetingDuration)}
                </div>
              </div>
            )}

            {isSummarizing && (
              <div className="card" style={{ textAlign: 'center', padding: '32px' }}>
                <p style={{ color: 'var(--c-76608c)' }}>Processing meeting audio and extracting action items...</p>
                <button className="btn btn-secondary" onClick={() => void (window as any).api.cancelMeetingProcessing().catch((error: Error) => setMeetingError(error.message))}>Cancel processing</button>
              </div>
            )}

            {currentMeetingSummary && (
              <div className="card" style={{ borderColor: 'rgba(99, 102, 241, 0.3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={18} style={{ color: 'var(--c-76608c)' }} />
                  <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Latest Meeting Summary</h3>
                </div>
                <p style={{ fontSize: 'var(--text-md)', lineHeight: 1.6, color: 'var(--c-292627)', marginTop: '8px' }}>
                  {currentMeetingSummary}
                </p>

                {currentActionItems.length > 0 && (
                  <div style={{ marginTop: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <CheckSquare size={16} style={{ color: 'var(--c-36754c)' }} />
                      <span style={{ fontSize: 'var(--text-md)', fontWeight: 600 }}>Action Items / Todos</span>
                    </div>
                    <ul style={{ listStyleType: 'disc', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {currentActionItems.map((action, i) => (
                        <li key={i} style={{ fontSize: 'var(--text-sm)', color: 'var(--c-514c4d)' }}>
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' }}>
              {meetingNotes.map((note) => (
                <div key={note.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h4 style={{ fontWeight: 600 }}>{note.title}</h4>
                    <span className="app-badge">{formatMeetingTime(note.duration)}</span>
                  </div>
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)', marginTop: '4px' }}>{note.summary}</p>
                  {note.warning && <p className="delivery-error">{note.warning}</p>}
                  <details><summary>Transcript</summary><p style={{whiteSpace:'pre-wrap'}}>{note.transcript}</p></details>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ================= WORD BOOK ================= */}
        {activeTab === 'words' && (
          <>
            <div className="header-row">
              <div>
                <h1 className="page-title">Word book</h1>
                <p style={{ color: 'var(--c-746f6b)', fontSize: 'var(--text-md)', marginTop: '4px' }}>
                  Spellings Owlio should get right, and shortcuts it expands.
                </p>
              </div>
            </div>
            <div className="header-row word-book-section">
              <div>
                <h2 className="section-title">Spellings</h2>
              </div>
            </div>

            <WritingMemory view="vocabulary"/>
            <div className="card">
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Add word or replacement</h3>
              <form style={{ display: 'flex', gap: '12px', marginTop: '8px' }} onSubmit={(e) => { e.preventDefault(); void handleAddDictionaryItem(); }}>
                <input
                  type="text"
                  className="input"
                  aria-label="Spoken word or phrase"
                  placeholder="When you say (e.g. 'k8s')..."
                  value={newFrom}
                  onChange={(e) => setNewFrom(e.target.value)}
                />
                <input
                  type="text"
                  className="input"
                  aria-label="Replacement spelling"
                  placeholder="Replace with (e.g. 'Kubernetes')..."
                  value={newTo}
                  onChange={(e) => setNewTo(e.target.value)}
                />
                <button type="submit" className="btn btn-primary">
                  <Plus size={16} />
                  <span>Add</span>
                </button>
              </form>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {dictionary.map((item) => (
                <div
                  key={item.id}
                  className="history-item"
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
                    <span style={{ color: 'var(--c-746f6b)', fontFamily: 'monospace' }}>"{item.from}"</span>
                    <span style={{ color: 'var(--c-746f6b)' }}>→</span>
                    <span style={{ color: 'var(--c-76608c)', fontWeight: 600, fontFamily: 'monospace' }}>"{item.to}"</span>
                  </div>
                  <button type="button" className="btn btn-secondary" style={{ padding: '4px', flexShrink: 0 }} aria-label={`Delete replacement ${item.from}`} title={`Delete replacement ${item.from}`} onClick={() => handleDeleteDictionaryItem(item.id)}>
                    <Trash2 size={14} style={{ color: 'var(--c-b14848)' }} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ================= WORD BOOK SHORTCUTS ================= */}
        {activeTab === 'words' && (
          <>
            <div className="header-row">
              <div>
                <h2 className="section-title">Shortcuts</h2>
                <p style={{ color: 'var(--c-746f6b)', fontSize: 'var(--text-md)', marginTop: '4px' }}>
                  Say a trigger phrase and Owlio types the full text.
                </p>
              </div>
            </div>

            <form className="card" onSubmit={(e) => { e.preventDefault(); void handleAddSnippet(); }}>
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Add shortcut</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
                <input
                  type="text"
                  className="input"
                  aria-label="Shortcut trigger phrase"
                  placeholder="Trigger phrase (e.g. ';intro')"
                  value={newSnippetTrigger}
                  onChange={(e) => setNewSnippetTrigger(e.target.value)}
                />
                <input
                  type="text"
                  className="input"
                  aria-label="Shortcut description"
                  placeholder="Description (optional)"
                  value={newSnippetDesc}
                  onChange={(e) => setNewSnippetDesc(e.target.value)}
                />
              </div>
              <textarea
                className="input"
                aria-label="Expanded shortcut text"
                style={{ marginTop: '8px', height: '80px', resize: 'vertical' }}
                placeholder="Expanded template text..."
                value={newSnippetText}
                onChange={(e) => setNewSnippetText(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" style={{ marginTop: '8px', alignSelf: 'flex-start' }}>
                <Plus size={16} />
                <span>Add shortcut</span>
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {snippets.map((snip) => (
                <div key={snip.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
                      <span className="app-badge" style={{ fontFamily: 'monospace' }}>{snip.trigger}</span>
                      <span style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)' }}>{snip.description}</span>
                    </div>
                    <button type="button" className="btn btn-secondary" style={{ padding: '4px', flexShrink: 0 }} aria-label={`Delete shortcut ${snip.trigger}`} title={`Delete shortcut ${snip.trigger}`} onClick={() => handleDeleteSnippet(snip.id)}>
                      <Trash2 size={14} style={{ color: 'var(--c-b14848)' }} />
                    </button>
                  </div>
                  <div style={{ marginTop: '8px', fontSize: 'var(--text-md)', color: 'var(--c-292627)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    {snip.replacement}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ================= STYLE TAB ================= */}
        {activeTab === 'style' && (
          <section className="style-page" aria-label="Writing style">
            <div className="header-row">
              <div>
                <h1 className="page-title">Writing style</h1>
                <p style={{ color: 'var(--c-746f6b)', fontSize: 'var(--text-md)', marginTop: '4px' }}>
                  Your writing tone, smart lists, punctuation and personal rules.
                </p>
              </div>
              {saveButton('style')}
            </div>

            <StyleSettings settings={settings} onChange={patch=>setSettings((previous:any)=>({...previous,...patch}))} onOpenSettings={()=>setActiveTab('text')}/>
            <details className="settings-disclosure settings-advanced"><summary>Advanced writing preferences<span>Correction learning and custom rules</span></summary>
            <section className="card writing-learning" aria-label="Correction learning">
              <h3>Correction learning</h3>
              <label className="structure-toggle"><input type="checkbox" checked={settings.autoLearnCorrections !== false} onChange={event=>setSettings((previous:any)=>({...previous,autoLearnCorrections:event.target.checked}))}/>Learn spellings from my corrections</label>
              <p className="muted">Learn spellings from corrections to recent dictations. Review suggestions in Word book. Accepted spellings fix future dictations, with or without Gemini.</p>
              <details className="settings-disclosure"><summary>How learning works</summary><p className="muted">Owlio checks the same focused field for up to 30 seconds after pasting. With Gemini Writing AI configured, changed spelling candidates are sent for review. Password fields are excluded. You can also use “Correct” on Home.</p></details>
            </section>

            {writingProvider(settings) !== 'gemini' || settings.formattingProvider === 'basic' ? <p className="muted"><span className="needs-gemini">Needs Gemini</span> Writing rules are applied by Gemini cleanup.</p> : null}
            <WritingMemory view="preferences"/>
            </details>
          </section>
        )}

        {/* ================= SETUP ================= */}
        {activeTab === 'setup' && (
          <section className="setup-page" aria-label="Setup">
            <div className="header-row"><div><h1 className="page-title">Setup</h1><p className="page-description">Everything Owlio needs, on one page.</p></div></div>
            <div className="card setup-list">
              <div className="setup-row"><div><span className="setup-row-label">Speech</span><span>{speechModelName} · {settings.provider === 'local' ? 'on this computer' : 'cloud'}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('models')}>Change</button></div>
              <div className="setup-row"><div><span className="setup-row-label">Language</span><span>{languageName(settings.dictationLanguage)}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('models')}>Change</button></div>
              <div className="setup-row"><div><span className="setup-row-label">Text</span><span>{settings.formattingProvider === 'basic' ? 'Basic punctuation' : `AI cleanup with ${writingProvider(settings) === 'gemini' ? 'Gemini' : 'Ollama'}`}{settings.romanizationProvider === 'gemini' && usesHindiConversion(settings.dictationLanguage) ? ' · Roman Hinglish' : ''}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('text')}>Change</button></div>
              <div className="setup-row"><div><span className="setup-row-label">Writing style</span><span>{({ auto: 'Automatic', casual: 'Casual', professional: 'Professional', code: 'Code' } as Record<string, string>)[settings.writingStyle] || 'Automatic'}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('style')}>Change</button></div>
              <div className="setup-row"><div><span className="setup-row-label">Shortcut and microphone</span><span>{settings.mode === 'toggle' ? 'Press' : 'Hold'} {settings.hotkey} · {microphoneName}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('settings')}>Change</button></div>
              <div className="setup-row"><div><span className="setup-row-label">Companion</span><span>{BAR_DESIGNS.find(item => item.id === settings.barDesign)?.name || 'Owl'}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('settings')}>Change</button></div>
              <label className="setup-row setup-toggle"><div><span className="setup-row-label">Recordings</span><span>Keep recordings for 7 days, then delete them</span></div><input type="checkbox" role="switch" checked={settings.retainAudio !== false} onChange={event => saveNow({ retainAudio: event.target.checked })}/></label>
              <div className="setup-row"><div><span className="setup-row-label">Account and privacy</span><span>{accountStatus?.user ? 'Signed in' : 'Guest · no usage data sent'}</span></div><button className="btn btn-secondary" onClick={() => setActiveTab('account')}>Open</button></div>
            </div>
            <div className="setup-step-footer"><span className="muted">Go through each step, or change one setting above.</span><button className="btn btn-primary" onClick={() => setActiveTab('models')}><span>Start: Speech</span><ArrowRight size={16}/></button></div>
          </section>
        )}

        {/* ================= LABS ================= */}
        {activeTab === 'labs' && (
          <section className="labs-page" aria-label="Labs">
            <div className="header-row"><div><h1 className="page-title">Labs</h1><p className="page-description">Extra features, off by default. Turn on what you need.</p></div></div>
            <div className="card labs-card">
              <Users size={20} aria-hidden="true"/>
              <div><h3>Meeting notes</h3><p className="muted">Record a meeting and get a transcript and summary.</p>{settings.meetingNotesEnabled && <button className="btn btn-secondary" onClick={() => setActiveTab('notetaker')}>Open meeting notes</button>}</div>
              <input type="checkbox" role="switch" aria-label="Meeting notes" checked={!!settings.meetingNotesEnabled} onChange={event => saveNow({ meetingNotesEnabled: event.target.checked })}/>
            </div>
            <div className="card labs-card">
              <Sparkles size={20} aria-hidden="true"/>
              <div><h3>Voice rewrites</h3><p className="muted">Select text and say how to change it. Needs a Writing AI (Gemini or Ollama).</p><button className="btn btn-secondary" onClick={() => setActiveTab('text')}>{settings.instructModeEnabled ? 'Change' : 'Set up'}</button></div>
              <span className={`labs-state${settings.instructModeEnabled ? ' on' : ''}`}>{settings.instructModeEnabled ? 'On' : 'Off'}</span>
            </div>
          </section>
        )}

        {/* ================= SPEECH & MODELS ================= */}
        {activeTab === 'models' && (
          <section className="settings-page models-page" aria-label="Speech and models">
            <div className="header-row"><div><h1 className="page-title">Speech &amp; models</h1><p className="page-description">Choose who hears your voice and which language you speak.</p></div>{saveButton('speech')}</div>
            <DictationFlow settings={settings} />
            <div className="settings-basics">
            {/* AI Speech & Formatting Provider */}
            <div className="card speech-choice-card">
              <div className="speech-choice-heading">
                <Laptop size={20} aria-hidden="true" />
                <div><span className="settings-eyebrow">Recognition</span><h3>Where to process your voice</h3></div>
              </div>
              <p className="speech-choice-intro" id="speech-provider-help">Choose local processing or send audio to Groq.</p>
              <div>
                <label className="sr-only" htmlFor="speech-provider">Speech provider</label>
                <select
                  id="speech-provider"
                  aria-label="Dictation provider"
                  aria-describedby="speech-provider-help speech-provider-detail"
                  className="select"
                  value={settings.provider}
                  onChange={event=>void chooseSpokenLanguage(settings.dictationLanguage,event.target.value)}
                >
                  <option value="local">On this computer (local)</option>
                  <option value="groq">Groq (cloud)</option>
                </select>
              </div>
              <div className="speech-choice-summary" id="speech-provider-detail">
                <span className={`speech-processing-badge ${settings.provider==='local'?'local':'cloud'}`}>{settings.provider==='local'?<Laptop size={14} aria-hidden="true"/>:<Cloud size={14} aria-hidden="true"/>}{settings.provider==='local'?'Audio stays on this computer':'Audio sent to Groq'}</span>
                <p className="muted">{settings.provider==='local'?'Works offline after downloading a speech model.':'Requires internet and your Groq API key. Provider charges or limits may apply.'}</p>
              </div>

              {settings.provider === 'local' && (
                <details className="settings-disclosure settings-advanced speech-connection">
                  <summary>Connection settings<span>Only needed for a custom speech server</span></summary>
                  <div>
                    <label htmlFor="speech-server-address" style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)', display: 'block', marginBottom: '4px' }}>
                      Speech server address
                    </label>
                    <input
                      id="speech-server-address"
                      type="text"
                      className="input"
                      value={settings.localSttUrl || 'http://localhost:8000/v1'}
                      onChange={(e) => setSettings({ ...settings, localSttUrl: e.target.value })}
                    />
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--c-746f6b)', marginTop: '4px' }}>
                      Owlio starts managed speech automatically. Save address changes before managing models.
                    </div>
                  </div>
                </details>
              )}

              {settings.provider === 'groq' && (
                <>
                  <div style={{ marginTop: '12px' }}>
                    <label htmlFor="groq-speech-key" style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)', display: 'block', marginBottom: '4px' }}>
                      Groq API Key
                    </label>
                    <input
                      id="groq-speech-key"
                      autoComplete="off"
                      type="password"
                      className="input"
                      placeholder="gsk_..."
                      value={settings.groqApiKey || ''}
                      onChange={(e) => setSettings({ ...settings, groqApiKey: e.target.value })}
                    />
                  </div>
                  <div style={{ marginTop: '12px' }}>
                    <label htmlFor="groq-speech-model" style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)', display: 'block', marginBottom: '4px' }}>
                      Groq Whisper model
                    </label>
                    <select
                      id="groq-speech-model"
                      className="select"
                      value={settings.groqSttModel || DEFAULT_GROQ_SPEECH_MODEL}
                      onChange={(e) => setSettings({ ...settings, groqSttModel: e.target.value })}
                    >
                      {GROQ_SPEECH_MODELS.map((model) => (
                        <option key={model.id} value={model.id}>{model.label}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}



            </div>

            {/* Dictation Languages */}
            <div className="card speech-choice-card">
              <div className="speech-choice-heading">
                <Globe size={20} aria-hidden="true" />
                <div><span className="settings-eyebrow">Language</span><h3>What language do you speak?</h3></div>
              </div>
              <p className="speech-choice-intro" id="spoken-language-help">
                Choose your usual language, or let the model detect it.
              </p>
              <label className="sr-only" htmlFor="spoken-language">Spoken language</label>
              <select
                id="spoken-language"
                aria-label="Spoken language"
                aria-describedby="spoken-language-help spoken-language-detail"
                className="select"
                value={settings.dictationLanguage || 'en'}
                disabled={choosingLanguage}
                onChange={event=>void chooseSpokenLanguage(event.target.value)}
              >
                {SPEECH_LANGUAGES.filter(language=>providerSupportsLanguage(settings.provider,language.code)||language.code===settings.dictationLanguage).map(language=><option key={language.code} value={language.code} disabled={!providerSupportsLanguage(settings.provider,language.code)}>{language.name}</option>)}
              </select>
              <div className="speech-language-shortcuts" role="group" aria-label="Common spoken languages">
                {[['auto','Auto-detect'],['en','English'],['hi','Hindi'],['hinglish','Hinglish']].filter(([code])=>providerSupportsLanguage(settings.provider,code)).map(([code,label])=><button key={code} type="button" aria-pressed={settings.dictationLanguage===code} disabled={choosingLanguage} onClick={()=>void chooseSpokenLanguage(code)}>{label}</button>)}
              </div>
              {!supportsSpeechLanguage(settings.provider,settings.localSttModel,settings.dictationLanguage)&&<p className="model-warning" role="alert">The selected speech model does not support this language. Choose a compatible model or another language before saving.</p>}
              <p className="muted speech-language-detail" id="spoken-language-detail">{settings.dictationLanguage==='hinglish'?'For Hindi and English mixed in the same sentence.':settings.dictationLanguage==='auto'?'Detection is limited to the languages supported by your speech model.':'A specific language helps guide recognition.'} {settings.provider==='local'?'Owlio checks for a compatible model below.':'Groq handles recognition.'}</p>
              {choosingLanguage&&<p role="status" className="muted">Checking compatible downloaded models…</p>}
              {!choosingLanguage&&languageModelNotice&&settings.provider==='local'&&<p role="status" className="settings-status" id="language-model-selection">{languageModelNotice}</p>}
            </div>
            </div>
            <p className="settings-save-note"><strong>Save settings</strong> to apply your choices. Model downloads and setup start when you select them.</p>
            {settings.provider === 'local' && <LocalSpeechSettings settings={settings} currentModel={savedSettings?.localSttModel} onChange={patch=>{if(patch.localSttModel!==undefined)setLanguageModelNotice('');setSettings((previous:any)=>({...previous,...patch}));}} onConnected={syncSetupSettings} onOpenWizard={()=>{
              void(window as any).api.updateSettings({setupCompleted:false}).then(()=>setSettings((previous:any)=>({...previous,setupCompleted:false}))).catch((error:Error)=>setSaveError(error.message));
            }}/>}
          </section>
        )}

        {/* ================= TEXT OUTPUT ================= */}
        {activeTab === 'text' && (
          <section className="settings-page text-page" aria-label="Text output and cleanup">
            <div className="header-row"><div><h1 className="page-title">Text output</h1><p className="page-description">Choose the script and cleanup of your pasted text.</p></div>{saveButton('text')}</div>
            <WritingSettings settings={settings} onChange={patch=>setSettings((previous:any)=>({...previous,...patch}))}/>
            <p className="settings-save-note">Use <strong>Save settings</strong> to apply all pending settings.</p>
          </section>
        )}

        {/* ================= GENERAL SETTINGS ================= */}
        {activeTab === 'settings' && (
          <section className="settings-page" aria-label="General settings">
            <div className="header-row"><div><h1 className="page-title">Shortcut and more</h1><p className="page-description">Your shortcut, microphone, floating bar and recordings.</p></div>{saveButton('general')}</div>
            <p className="settings-save-note"><strong>Save settings</strong> applies all pending settings.</p>
            <section className="card" aria-labelledby="startup-heading">
              <h3 id="startup-heading" style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Startup</h3>
              <label className="structure-toggle" htmlFor="start-with-windows">
                <input id="start-with-windows" type="checkbox" checked={settings.startWithWindows === true} disabled={!startupStatus?.supported || !!startupStatus.error} onChange={event => setSettings((previous:any) => ({...previous,startWithWindows:event.target.checked}))} aria-describedby="startup-description"/>
                Start Owlio when I sign in to Windows
              </label>
              <p id="startup-description" className="muted">{!startupStatus?'Checking Windows startup settings…':!startupStatus.supported?'Available in the installed Windows app.':startupStatus.error||'After setup, Owlio starts minimized with the floating bar ready.'}</p>
            </section>
            {/* Microphone Selection & Comprehensive Quality Diagnostic Suite */}
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Volume2 size={20} style={{ color: 'var(--c-396f68)' }} />
                  <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Your microphone</h3>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 8px', fontSize: 'var(--text-xs)', height: '28px' }}
                  onClick={() => void loadAudioDevices(true)}
                  title="Rescan connected audio devices"
                >
                  <RotateCcw size={13} />
                  <span>Rescan mics</span>
                </button>
              </div>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--c-746f6b)', marginTop: '4px' }}>
                Use the Windows default or choose a microphone. Run a live level test or record a sample to inspect audio quality.
              </p>

              {/* Device Dropdown & Primary Test Action */}
              <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
                <select
                  aria-label="Your microphone"
                  className="select"
                  style={{ flex: 1, minWidth: '220px' }}
                  value={settings.microphoneDeviceId || ''}
                  onChange={(e) => {
                    const nextDevice = e.target.value;
                    setSettings({ ...settings, microphoneDeviceId: nextDevice });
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

                <button
                  type="button"
                  className={`btn ${isTestingMic ? 'btn-danger' : 'btn-secondary'}`}
                  onClick={handleTestMicToggle}
                  disabled={isRecordingQualitySample}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  <Mic size={16} />
                  <span>{isTestingMic ? 'Stop live meter' : 'Live level meter'}</span>
                </button>

                <button
                  type="button"
                  className={`btn ${isRecordingQualitySample ? 'btn-danger' : 'btn-primary'}`}
                  onClick={() => {
                    if (isRecordingQualitySample) void stopQualityRecording();
                    else void startQualityRecording();
                  }}
                  disabled={isTestingMic}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  {isRecordingQualitySample ? (
                    <>
                      <Square size={15} />
                      <span>Stop sample ({qualityCountdown}s)</span>
                    </>
                  ) : (
                    <>
                      <Volume1 size={16} />
                      <span>Record 5s quality sample</span>
                    </>
                  )}
                </button>
              </div>

              {/* Live VU Meter with Peak Hold & Decay */}
              {isTestingMic && (
                <div style={{ marginTop: '12px', padding: '12px', background: 'var(--c-edeae3)', borderRadius: '10px', border: '1px solid var(--c-dfd9cf)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--text-xs)', color: 'var(--c-65535b)', marginBottom: '8px', flexWrap: 'wrap', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Radio size={14} style={{ color: micTestVolume > 0.1 ? 'var(--c-2e7d32)' : 'var(--c-746f6b)' }} />
                      <strong style={{ fontWeight: 600 }}>Live Input Signal:</strong>
                      <span>{Math.round(micTestVolume * 100)}% Volume</span>
                      {micTestDb > -90 && <span style={{ color: 'var(--c-5b5357)' }}>({micTestDb} dBFS)</span>}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ color: 'var(--c-5b5357)' }}>Peak:</span>
                      <strong style={{ color: micPeakVolume > 0.85 ? 'var(--c-dc2626)' : micPeakVolume > 0.2 ? 'var(--c-2e7d32)' : 'var(--c-5b5357)' }}>
                        {Math.round(micPeakVolume * 100)}%
                      </strong>
                    </div>
                  </div>

                  {/* Multi-segment Level Bar with Peak Indicator */}
                  <div style={{ position: 'relative', width: '100%', height: '12px', background: 'var(--c-ddd7cd)', borderRadius: '6px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, micTestVolume * 100)}%`,
                        height: '100%',
                        background: micTestVolume > 0.85 ? 'var(--c-dc2626)' : micTestVolume > 0.65 ? 'var(--c-d97706)' : micTestVolume > 0.08 ? 'var(--c-2e7d32)' : 'var(--c-a8a29e)',
                        transition: 'width 0.04s ease-out, background-color 0.1s ease',
                      }}
                    />
                    {/* Peak Hold Marker */}
                    {micPeakVolume > 0.02 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: `${Math.min(99, micPeakVolume * 100)}%`,
                          width: '2px',
                          height: '100%',
                          background: 'var(--c-1f2937)',
                          boxShadow: '0 0 2px rgba(0,0,0,0.5)',
                        }}
                      />
                    )}
                  </div>

                  {/* Live Feedback Status */}
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-xs)' }}>
                    {micTestVolume < 0.03 ? (
                      <span style={{ color: 'var(--c-5b5357)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <VolumeX size={14} /> Silent / No signal — speak or check if your microphone is unmuted.
                      </span>
                    ) : micTestVolume < 0.2 ? (
                      <span style={{ color: 'var(--c-b45309)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertTriangle size={14} /> Low volume — speak closer to the mic or raise Windows input volume.
                      </span>
                    ) : micTestVolume <= 0.85 ? (
                      <span style={{ color: 'var(--c-2e7d32)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}>
                        <CheckCircle2 size={14} /> Clear speech level (Optimal for Whisper).
                      </span>
                    ) : (
                      <span style={{ color: 'var(--c-dc2626)', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 500 }}>
                        <AlertTriangle size={14} /> Very loud — watch out for clipping / audio distortion.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Quality Sample Recording in Progress */}
              {isRecordingQualitySample && (
                <div style={{ marginTop: '12px', padding: '16px', background: 'var(--c-fbf0ee)', border: '1px solid var(--c-f5c6cb)', borderRadius: '10px', textAlign: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: 'var(--c-9b2c2c)', fontWeight: 600 }}>
                    <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: 'var(--c-e53e3e)', animation: 'pulse 1s infinite' }} />
                    <span>Speak naturally: testing voice clarity &amp; noise floor ({qualityCountdown}s remaining)...</span>
                  </div>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--c-746f6b)', marginTop: '4px' }}>Say a normal test sentence like "Owlio dictation is working nicely on my Windows PC."</p>
                </div>
              )}

              {/* Quality Analysis & Audio Playback Box */}
              {!isRecordingQualitySample && qualitySampleUrl && qualityMetrics && (
                <div style={{ marginTop: '12px', padding: '16px', background: 'var(--c-f8f6f2)', border: '1px solid var(--c-e5dfd5)', borderRadius: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {qualityMetrics.status === 'optimal' ? (
                        <CheckCircle2 size={20} style={{ color: 'var(--c-2e7d32)' }} />
                      ) : qualityMetrics.status === 'silent' ? (
                        <VolumeX size={20} style={{ color: 'var(--c-dc2626)' }} />
                      ) : (
                        <AlertTriangle size={20} style={{ color: 'var(--c-d97706)' }} />
                      )}
                      <div>
                        <strong style={{ fontSize: 'var(--text-md)', color: qualityMetrics.status === 'optimal' ? 'var(--c-2e7d32)' : qualityMetrics.status === 'silent' ? 'var(--c-dc2626)' : 'var(--c-b45309)' }}>
                          {qualityMetrics.verdict}
                        </strong>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--c-746f6b)' }}>5-second test recording analyzed</div>
                      </div>
                    </div>

                    {/* Listen Playback Button */}
                    <button
                      type="button"
                      className={`btn ${qualityIsPlaying ? 'btn-danger' : 'btn-secondary'}`}
                      onClick={handleToggleQualityPlayback}
                      style={{ padding: '4px 12px', fontSize: 'var(--text-sm)' }}
                    >
                      {qualityIsPlaying ? <Pause size={15} /> : <Play size={15} />}
                      <span>{qualityIsPlaying ? 'Stop listening' : 'Listen to recording'}</span>
                    </button>
                  </div>

                  {/* Metrics Badges */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginTop: '12px' }}>
                    <div style={{ padding: '8px 12px', background: 'var(--c-ffffff)', borderRadius: '6px', border: '1px solid var(--c-ebe5dc)' }}>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', display: 'block' }}>Peak Level</span>
                      <strong style={{ fontSize: 'var(--text-sm)', color: qualityMetrics.peakDb > -6 ? 'var(--c-dc2626)' : qualityMetrics.peakDb > -24 ? 'var(--c-2e7d32)' : 'var(--c-b45309)' }}>
                        {qualityMetrics.peakDb} dBFS
                      </strong>
                    </div>
                    <div style={{ padding: '8px 12px', background: 'var(--c-ffffff)', borderRadius: '6px', border: '1px solid var(--c-ebe5dc)' }}>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', display: 'block' }}>Speech Volume</span>
                      <strong style={{ fontSize: 'var(--text-sm)', color: qualityMetrics.speechRmsDb > -30 ? 'var(--c-2e7d32)' : 'var(--c-b45309)' }}>
                        {qualityMetrics.speechRmsDb} dBFS
                      </strong>
                    </div>
                    <div style={{ padding: '8px 12px', background: 'var(--c-ffffff)', borderRadius: '6px', border: '1px solid var(--c-ebe5dc)' }}>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', display: 'block' }}>Noise Floor</span>
                      <strong style={{ fontSize: 'var(--text-sm)', color: qualityMetrics.noiseFloorDb < -35 ? 'var(--c-2e7d32)' : 'var(--c-b45309)' }}>
                        {qualityMetrics.noiseFloorDb} dBFS
                      </strong>
                    </div>
                    <div style={{ padding: '8px 12px', background: 'var(--c-ffffff)', borderRadius: '6px', border: '1px solid var(--c-ebe5dc)' }}>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', display: 'block' }}>Signal-to-Noise</span>
                      <strong style={{ fontSize: 'var(--text-sm)', color: qualityMetrics.snr > 15 ? 'var(--c-2e7d32)' : 'var(--c-b45309)' }}>
                        ~{qualityMetrics.snr} dB
                      </strong>
                    </div>
                  </div>

                  {/* Recommendations */}
                  {qualityMetrics.recommendations.length > 0 && (
                    <div style={{ marginTop: '12px', padding: '8px 12px', background: 'var(--c-ffffff)', borderRadius: '6px', border: '1px solid var(--c-ebe5dc)', fontSize: 'var(--text-xs)', color: 'var(--c-574f4a)' }}>
                      <strong style={{ display: 'block', marginBottom: '4px', color: 'var(--c-413833)' }}>Recommendations:</strong>
                      <ul style={{ paddingLeft: '18px', margin: 0 }}>
                        {qualityMetrics.recommendations.map((rec, i) => (
                          <li key={i} style={{ marginTop: i > 0 ? '3px' : 0 }}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Hardware DSP Processing Controls */}
              <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--c-e8e3da)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '4px' }}>
                  <strong style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Audio Processing Enhancements</strong>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)' }}>Applies to dictation, meetings &amp; tests (save settings to keep)</span>
                </div>
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={settings.micNoiseSuppression !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSettings((previous: any) => ({ ...previous, micNoiseSuppression: checked }));
                        if (isTestingMic) void startLiveMicTest({ noiseSuppression: checked });
                      }}
                    />
                    Noise suppression
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={settings.micAutoGainControl !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSettings((previous: any) => ({ ...previous, micAutoGainControl: checked }));
                        if (isTestingMic) void startLiveMicTest({ autoGainControl: checked });
                      }}
                    />
                    Auto gain control (AGC)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={settings.micEchoCancellation !== false}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSettings((previous: any) => ({ ...previous, micEchoCancellation: checked }));
                        if (isTestingMic) void startLiveMicTest({ echoCancellation: checked });
                      }}
                    />
                    Echo cancellation
                  </label>
                </div>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--c-5b5357)', marginTop: '4px' }}>
                  Tip: If using an external USB audio interface (like USB-UAC AP) or studio condenser mic, turning off Noise suppression, Auto Gain Control, and Echo cancellation prevents browser DSP from suppressing your voice.
                </p>
              </div>
            </div>

            <ShortcutSettings shortcut={settings.hotkey} mode={settings.mode}
              onShortcutChange={(hotkey) => setSettings((previous: any) => ({ ...previous, hotkey }))}
              onModeChange={(mode) => setSettings((previous: any) => ({ ...previous, mode }))} />

            <AppearanceSettings design={settings.barDesign} onSaved={barDesign => setSettings((previous:any)=>({...previous,barDesign}))} />

            <div className="card">
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 600 }}>Recording history</h3>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-md)' }}>
                <input type="checkbox" checked={settings.retainAudio !== false} onChange={(e) => setSettings({ ...settings, retainAudio: e.target.checked })} />
                Save audio recordings
              </label>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--c-746f6b)', marginTop: '4px' }}>Keep recordings for 7 days for playback on Home, then delete them. Turn off to keep transcripts only.</p>
            </div>
            <PrivacySettings/>
          </section>
        )}
        {settings.setupCompleted !== false && SETUP_PAGES.includes(activeTab) && (() => {
          const index = SETUP_STEPS.findIndex(step => step.tab === (activeTab === 'admin' ? 'account' : activeTab));
          const previous = SETUP_STEPS[index - 1], next = SETUP_STEPS[index + 1];
          return <div className="setup-step-footer">
            {previous ? <button className="btn btn-secondary" onClick={() => setActiveTab(previous.tab)}><ArrowLeft size={16}/><span>{previous.label}</span></button> : <span/>}
            {next ? <button className="btn btn-primary" onClick={() => setActiveTab(next.tab)}><span>Next: {next.label}</span><ArrowRight size={16}/></button>
              : <button className="btn btn-primary" onClick={() => setActiveTab('setup')}><Check size={16}/><span>Done</span></button>}
          </div>;
        })()}
        </>}
      </div>
    </div>
  );
};

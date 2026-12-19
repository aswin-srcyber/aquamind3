import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Home,
  ImagePlus,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { POLICY_LABELS, formatL } from '../engine/waterBalance';
import type {
  AIBriefingResponse,
  AIChatMessage,
  AIHomeEstimate,
  BuildingConfig,
  DataSourceMode,
  RainfallPredictionDay,
  SimulationSummary,
  SystemAlert,
} from '../types/aquamind';
import { buildEverydayWaterContext } from '../utils/aiContext';

type HelperMode = 'ask' | 'briefing' | 'home';

interface EverydayAIViewProps {
  building: BuildingConfig;
  simulation: SimulationSummary;
  predictions: RainfallPredictionDay[];
  alerts: SystemAlert[];
  dataSource: DataSourceMode;
  briefing: AIBriefingResponse | null;
  briefingLoading: boolean;
  briefingError: string | null;
  onGenerateBriefing: () => void;
  onAddEstimatedBuilding: (building: BuildingConfig) => void;
  initialMode?: HelperMode;
}

const STARTER_QUESTIONS = [
  'Will my water tank run low over the next 10 days?',
  'Should I water my garden today or wait for rain?',
  'Explain my current tank level and forecast in simple words.',
  'Give me 3 easy ways our household can save more rainwater.',
];

const HOME_EXAMPLES = [
  '2-story family home in Bengaluru with a flat concrete roof, 4 people living here, and a 5,000 L tank that is about half full.',
  'Small corner apartment building in Chennai with 6 flats, sloped metal roof, and a 15,000 L underground sump.',
  'Countryside house in Pune with a tiled roof, small garden, 3 people, and two 2,000 L rainwater barrels.',
];

function fileToBase64(file: File): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read the selected image.'));
        return;
      }
      resolve({
        mimeType: file.type || 'image/jpeg',
        data: result.slice(commaIdx + 1),
        previewUrl: result,
      });
    };
    reader.onerror = () => reject(new Error('Failed to load the image file.'));
    reader.readAsDataURL(file);
  });
}

export function EverydayAIView({
  building,
  simulation,
  predictions,
  alerts,
  dataSource,
  briefing,
  briefingLoading,
  briefingError,
  onGenerateBriefing,
  onAddEstimatedBuilding,
  initialMode = 'ask',
}: EverydayAIViewProps) {
  const [mode, setMode] = useState<HelperMode>(initialMode);

  // Q&A + Photo Check state
  const [messages, setMessages] = useState<AIChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi! I'm reading the latest numbers for ${building.name}. Ask any everyday question about your rainwater tank, upcoming rain, or household water use — or upload a photo of your roof, gutter, or tank for quick maintenance tips.`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{
    name: string;
    mimeType: string;
    data: string;
    previewUrl: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Voice Recognition & Read Aloud state (Web Speech API — 100% browser native)
  const [isListening, setIsListening] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [readAloud, setReadAloud] = useState<boolean>(false);
  const recognitionRef = useRef<{
    stop: () => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function speakText(text: string) {
    if (!readAloud || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/\s+/g, ' ').slice(0, 500));
    utterance.rate = 1.0;
    window.speechSynthesis.speak(utterance);
  }

  function toggleVoiceRecognition() {
    setVoiceError(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor =
      typeof window !== 'undefined'
        ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
        : undefined;

    if (typeof SpeechCtor !== 'function') {
      setVoiceError(
        'Voice recognition is not supported in this browser. Please use Chrome, Edge, or Safari, or type your question below.'
      );
      return;
    }

    try {
      const recognition = new (SpeechCtor as new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      })();

      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        setQuestion(transcript.trimStart());
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone access was blocked. Allow microphone permission in your browser settings.');
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Tap the microphone and try speaking again.');
        } else {
          setVoiceError('Voice capture stopped unexpectedly. Please try again or type your question.');
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setVoiceError('Could not start microphone voice recognition.');
      setIsListening(false);
    }
  }

  // Briefing checklist completion state
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // Smart Home Setup state
  const [homeDesc, setHomeDesc] = useState('');
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [homeEstimate, setHomeEstimate] = useState<AIHomeEstimate | null>(null);
  const [homeAdded, setHomeAdded] = useState(false);

  const contextText = buildEverydayWaterContext(
    building,
    simulation,
    predictions,
    alerts,
    dataSource
  );

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if ((!trimmed && !photo) || isAsking) return;

    const userText =
      trimmed || 'Please check this photo of my roof, gutter, or tank and share simple tips.';
    const userMsg: AIChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: userText,
      hasPhoto: Boolean(photo),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setAskError(null);
    setIsAsking(true);

    const attachedPhoto = photo;
    setPhoto(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: userText,
          context: contextText,
          image: attachedPhoto
            ? { mimeType: attachedPhoto.mimeType, data: attachedPhoto.data }
            : undefined,
        }),
      });
      const payload = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !payload.answer) {
        throw new Error(payload.error || 'Unable to get an answer right now.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: payload.answer ?? '',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      speakText(payload.answer ?? '');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsAsking(false);
    }
  }

  function handleAskForm(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  async function handlePhotoSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAskError('Please choose a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setAskError('Please pick a photo smaller than 4 MB.');
      return;
    }
    setAskError(null);
    try {
      const encoded = await fileToBase64(file);
      setPhoto({ name: file.name, ...encoded });
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Could not read image.');
    }
  }

  async function handleEstimateHome(e: FormEvent) {
    e.preventDefault();
    const trimmed = homeDesc.trim();
    if (!trimmed || homeLoading) return;
    setHomeLoading(true);
    setHomeError(null);
    setHomeEstimate(null);
    setHomeAdded(false);

    try {
      const res = await fetch('/api/ai/estimate-home', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });
      const payload = (await res.json()) as Partial<AIHomeEstimate> & { error?: string };
      if (!res.ok || !payload.name) {
        throw new Error(payload.error || 'Could not estimate home settings.');
      }
      setHomeEstimate(payload as AIHomeEstimate);
    } catch (err) {
      setHomeError(err instanceof Error ? err.message : 'Unable to estimate home right now.');
    } finally {
      setHomeLoading(false);
    }
  }

  function applyHomeEstimate() {
    if (!homeEstimate) return;
    onAddEstimatedBuilding({
      id: `bldg-ai-${Date.now()}`,
      name: homeEstimate.name,
      locationName: homeEstimate.locationName,
      latitude: homeEstimate.latitude,
      longitude: homeEstimate.longitude,
      roofAreaM2: homeEstimate.roofAreaM2,
      runoffCoefficient: homeEstimate.runoffCoefficient,
      tankCapacityL: homeEstimate.tankCapacityL,
      initialStorageL: homeEstimate.initialStorageL,
      dailyDemandL: homeEstimate.dailyDemandL,
      minimumReserveL: homeEstimate.minimumReserveL,
      activePolicy: homeEstimate.activePolicy,
      notes: homeEstimate.explanation,
    });
    setHomeAdded(true);
  }

  const modes: Array<{ id: HelperMode; label: string; icon: typeof MessageCircle }> = [
    { id: 'ask', label: 'Chatbot & Voice', icon: MessageCircle },
    { id: 'briefing', label: '10-Day Briefing', icon: Sun },
    { id: 'home', label: 'Easy Home Setup', icon: Home },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            AquaMind AI
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Voice-enabled water storage chatbot and plain-English helper for everyone.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          {modes.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition whitespace-nowrap ${
                  mode === m.id
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode 1: Plain-English Q&A + Photo Check */}
      {mode === 'ask' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Sparkles className="h-4 w-4 text-sky-700" />
                AquaMind AI Chatbot &amp; Voice
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setReadAloud((v) => {
                      if (v && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                      }
                      return !v;
                    });
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                    readAloud
                      ? 'border-sky-300 bg-sky-50 text-sky-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {readAloud ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  {readAloud ? 'Voice Replies On' : 'Read Aloud'}
                </button>
                {messages.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setMessages(messages.slice(0, 1))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear chat
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[440px] flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-sky-700 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {msg.hasPhoto && (
                      <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-sky-100">
                        <Camera className="h-3 w-3" />
                        Photo attached
                      </div>
                    )}
                    <div className="whitespace-pre-line">{msg.text}</div>
                    <div
                      className={`mt-1.5 font-mono text-[10px] ${
                        msg.role === 'user' ? 'text-sky-100' : 'text-slate-400'
                      }`}
                    >
                      {msg.timestamp}
                    </div>
                  </div>
                </div>
              ))}
              {isAsking && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-700" />
                    Thinking through your tank and forecast…
                  </div>
                </div>
              )}
            </div>

            {(askError || voiceError) && (
              <div className="mx-5 mb-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                {askError ?? voiceError}
              </div>
            )}

            {isListening && (
              <div className="mx-5 mb-2 flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs text-sky-900">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <Mic className="h-3.5 w-3.5 text-sky-700" />
                  Listening… speak your question clearly
                </span>
                <button
                  type="button"
                  onClick={toggleVoiceRecognition}
                  className="text-[11px] font-semibold text-sky-800 underline hover:text-sky-950"
                >
                  Stop
                </button>
              </div>
            )}

            <form onSubmit={handleAskForm} className="border-t border-slate-100 p-4">
              {photo && (
                <div className="mb-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <img
                    src={photo.previewUrl}
                    alt="Selected upload preview"
                    className="h-12 w-12 rounded object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-slate-800">
                      {photo.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Ready for roof, gutter, or tank check
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                    aria-label="Remove attached photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach a photo of your roof, gutter, or tank"
                  aria-label="Attach a photo"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-sky-700"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceRecognition}
                  title={isListening ? 'Stop voice recognition' : 'Speak your question with microphone'}
                  aria-label={isListening ? 'Stop voice recognition' : 'Start voice recognition'}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
                    isListening
                      ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-sky-700'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Type or tap the mic to ask AquaMind AI…"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isAsking || (!question.trim() && !photo)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-4 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Try Asking
              </h2>
              <div className="mt-3 space-y-2">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void submitQuestion(q)}
                    disabled={isAsking}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <Camera className="h-4 w-4 text-sky-700" />
                Photo Check (Roof, Gutter, Tank)
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Not sure if leaves are blocking your drain or if your gutter looks ready for rain? Tap the photo button to upload a picture (JPEG, PNG, or WebP, up to 4 MB) for easy-to-follow tips.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                Choose Photo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mode 2: Plain-English 10-Day Briefing & Rainy-Day Checklist */}
      {mode === 'briefing' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Plain-English 10-Day Water Briefing
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Turns charts and numbers for {building.name} into a quick everyday plan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCheckedItems({});
                onGenerateBriefing();
              }}
              disabled={briefingLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
            >
              {briefingLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {briefingLoading
                ? 'Writing Briefing…'
                : briefing
                  ? 'Refresh Briefing'
                  : 'Create My Briefing'}
            </button>
          </div>

          {briefingError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {briefingError}
            </div>
          )}

          {!briefing && !briefingLoading && !briefingError && (
            <div className="py-10 text-center">
              <Sun className="mx-auto h-8 w-8 text-sky-700/80" />
              <p className="mt-3 text-sm font-semibold text-slate-900">
                Get a quick, human-friendly summary of your next 10 days
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-600">
                Click &ldquo;Create My Briefing&rdquo; to see what the weather means for your family, what chores to do today, and a simple rainy-day checklist.
              </p>
            </div>
          )}

          {briefing && (
            <div className="mt-5 space-y-5">
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-4 py-3">
                <div className="text-base font-bold text-slate-900">{briefing.headline}</div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="text-xs font-semibold text-slate-500">Weather ahead</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {briefing.weatherPlainEnglish}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="text-xs font-semibold text-slate-500">What to do today</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {briefing.whatToDoToday}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-4">
                  <div className="text-xs font-semibold text-slate-500">Watch out for</div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {briefing.watchOutFor}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                <div className="md:col-span-7">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Your Rainy-Day Checklist
                  </h3>
                  <ul className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {briefing.checklist.map((item, idx) => {
                      const done = Boolean(checkedItems[idx]);
                      return (
                        <li key={idx}>
                          <button
                            type="button"
                            onClick={() =>
                              setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition hover:bg-slate-50"
                          >
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                done
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {done && <Check className="h-3.5 w-3.5" />}
                            </span>
                            <span className={done ? 'text-slate-400 line-through' : 'text-slate-800'}>
                              {item}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="flex flex-col justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 md:col-span-5">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-4 w-4" />
                      Everyday Water-Saving Tip
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-emerald-950">
                      {briefing.waterSavingTip}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Smart Home Setup (No Jargon!) */}
      {mode === 'home' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-slate-900">
              Describe Your Home in Everyday Words
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Don&apos;t know your roof area or runoff number? Just tell us your city, roof type, how many people live there, and roughly how big your tank is.
            </p>

            <form onSubmit={handleEstimateHome} className="mt-4 space-y-4">
              <textarea
                rows={4}
                value={homeDesc}
                onChange={(e) => setHomeDesc(e.target.value)}
                placeholder="Example: A 2-story house in Bengaluru with a flat concrete roof, 4 family members, a small garden, and a 5,000 L tank..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />

              {homeError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                  {homeError}
                </div>
              )}

              <button
                type="submit"
                disabled={homeLoading || !homeDesc.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50"
              >
                {homeLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {homeLoading ? 'Estimating Setup…' : 'Estimate My Tank Setup'}
              </button>
            </form>

            <div className="mt-6 border-t border-slate-100 pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Quick Examples
              </div>
              <div className="mt-2 space-y-2">
                {HOME_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => {
                      setHomeDesc(ex);
                      setHomeAdded(false);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Suggested Setup Preview
            </h2>
            {!homeEstimate ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Your estimated roof size, tank capacity, family daily water use, and emergency reserve will appear here so you can review and add it in one click.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                <div>
                  <div className="text-base font-bold text-slate-900">{homeEstimate.name}</div>
                  <div className="text-xs text-slate-500">{homeEstimate.locationName}</div>
                </div>

                <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                  {homeEstimate.explanation}
                </p>

                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Estimated roof size</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {homeEstimate.roofAreaM2} m²
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Rain capture rate</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {Math.round(homeEstimate.runoffCoefficient * 100)}%
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Tank capacity</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatL(homeEstimate.tankCapacityL)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Starting water level</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatL(homeEstimate.initialStorageL)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Daily water use</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatL(homeEstimate.dailyDemandL)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Protected reserve</dt>
                    <dd className="font-mono font-semibold text-red-700 tabular-nums">
                      {formatL(homeEstimate.minimumReserveL)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Starting strategy</dt>
                    <dd className="font-semibold text-sky-700">
                      {POLICY_LABELS[homeEstimate.activePolicy]}
                    </dd>
                  </div>
                </dl>

                {homeAdded ? (
                  <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Added &amp; set as your active home
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={applyHomeEstimate}
                    className="w-full rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-sky-800"
                  >
                    Add This Home to My Buildings
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

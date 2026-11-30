import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  Input,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  ToggleGroup,
  ToggleGroupItem,
  Popover,
  PopoverTrigger,
  PopoverContent,
  ScrollArea,
} from "@videolab/ui";
import {
  Check,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  AI_PROVIDER_DEFAULTS,
  canRememberAIKey,
  useAIConnectionStore,
  type AIProvider,
} from "../../../stores/ai-connection-store";
import { useEditorWorkspaceStore } from "../../../stores/editor-workspace-store";
import { useUIStore } from "../../../stores/ui-store";
import { useSettingsStore } from "../../../stores/settings-store";
import { aiModelLabel } from "./ai-connection-labels";
import { AssistantIcon } from "./AssistantIcon";
import {
  makeDirectBYOKClient,
  validateAIEndpoint,
} from "../../../services/agent/direct-llm-transport";
import {
  GEMINI_DEFAULT_MODEL,
  GEMINI_MODELS,
} from "../../../services/ai-models";
import {
  getGoogleOAuthClientId,
  saveGoogleOAuthClientId,
  signInWithGoogleOAuth,
} from "../../../services/agent/google-oauth";
import { useT } from "@videolab/i18n/react";

const providers = [
  {
    id: "anthropic",
    name: "Anthropic",
    subtitle: "Claude models",
    monogram: "A",
    color: "#D97757",
    provider: "anthropic",
  },
  {
    id: "openai",
    name: "OpenAI",
    subtitle: "GPT models",
    monogram: "O",
    color: "#E8E9EC",
    provider: "openai",
  },
  {
    id: "google",
    name: "Google",
    subtitle: "Gemini models",
    monogram: "G",
    color: "#5B8DEF",
    provider: "compatible",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: GEMINI_DEFAULT_MODEL,
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    subtitle: "Any model, one key",
    monogram: "R",
    color: "#8C6EFF",
    provider: "compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "",
  },
  {
    id: "ollama",
    name: "Ollama",
    subtitle: "Local, offline",
    monogram: "L",
    color: "#2bd49a",
    provider: "compatible",
    baseUrl: "http://localhost:11434/v1",
    model: "",
  },
  {
    id: "custom",
    name: "Custom",
    subtitle: "OpenAI-compatible URL",
    monogram: "{ }",
    color: "#F0A43A",
    provider: "compatible",
    ...AI_PROVIDER_DEFAULTS.compatible,
  },
] as const;
export function AIConnectionDialog() {
  const open = useEditorWorkspaceStore((s) => s.aiConnectionOpen);
  const setOpen = useEditorWorkspaceStore((s) => s.setAIConnectionOpen);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {open && <ConnectionForm onClose={() => setOpen(false)} />}
    </Dialog>
  );
}
function ConnectionForm({ onClose }: { onClose: () => void }) {
  const t = useT();
  const connection = useAIConnectionStore.getState();
  const [draft, setDraft] = useState({
    provider: connection.provider,
    apiKey: connection.apiKey,
    baseUrl: connection.baseUrl,
    model: connection.model,
    accountEmail: connection.accountEmail ?? "",
  });
  const [selected, setSelected] = useState(
    () =>
      providers.find((p) => "baseUrl" in p && p.baseUrl === connection.baseUrl)
        ?.id ?? connection.provider,
  );
  const [reveal, setReveal] = useState(false);
  const [testing, setTesting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(() => getGoogleOAuthClientId());
  const [showOAuthSetup, setShowOAuthSetup] = useState(() => !getGoogleOAuthClientId());
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [privacy, setPrivacy] = useState(false);
  const rememberAvailable = canRememberAIKey();
  const [remember, setRemember] = useState(connection.remember);
  const [modelOpen, setModelOpen] = useState(false);
  const [dryRun, setDryRun] = useState(useSettingsStore.getState().agentDryRun);
  const [autoConfirm, setAutoConfirm] = useState(
    useSettingsStore.getState().agentAutoConfirm,
  );
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const update = (value: Partial<typeof draft>) => {
    abort.current?.abort();
    setTesting(false);
    setResult(null);
    setDraft((d) => ({ ...d, ...value }));
  };
  const validate = () => {
    validateAIEndpoint(draft.baseUrl);
    if (!draft.model.trim())
      throw new Error("Enter a model ID that supports tool use.");
    if (draft.provider !== "compatible" && !draft.apiKey.trim())
      throw new Error("Enter your provider API key.");
  };
  const test = async () => {
    const ac = new AbortController();
    abort.current?.abort();
    abort.current = ac;
    try {
      validate();
      setTesting(true);
      setResult(null);
      const start = performance.now();
      await makeDirectBYOKClient({ ...draft, signal: ac.signal }).complete({
        messages: [{ role: "user", content: "Reply with OK." }],
        tools: [],
      });
      if (!ac.signal.aborted)
        setResult({
          ok: true,
          text: `Connected · ${Math.round(performance.now() - start)} ms · key stays on this computer`,
        });
    } catch (e) {
      if (!ac.signal.aborted)
        setResult({
          ok: false,
          text: e instanceof Error ? e.message : "Connection test failed.",
        });
    } finally {
      if (!ac.signal.aborted) setTesting(false);
    }
  };
  const handleGoogleSignIn = async () => {
    const id = googleClientId.trim();
    if (!id) {
      setShowOAuthSetup(true);
      setResult({
        ok: false,
        text: t("Enter your Google OAuth Client ID below to enable 1-click Google sign-in."),
      });
      return;
    }
    saveGoogleOAuthClientId(id);
    setSigningIn(true);
    setResult(null);
    try {
      const oauth = await signInWithGoogleOAuth(id);
      const nextModel = draft.model.trim() || GEMINI_DEFAULT_MODEL;
      update({
        provider: "compatible",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
        apiKey: oauth.accessToken,
        model: nextModel,
        accountEmail: oauth.email || "Google Account",
      });
      setShowOAuthSetup(false);
      setResult({
        ok: true,
        text: oauth.email
          ? `Signed in as ${oauth.email} · ready to connect`
          : "Signed in with Google · ready to connect",
      });
    } catch (e) {
      setShowOAuthSetup(true);
      setResult({
        ok: false,
        text: e instanceof Error ? e.message : "Google sign-in failed.",
      });
    } finally {
      setSigningIn(false);
    }
  };
  return (
    <DialogContent
      className="workspace-ai-connect"
      overlayClassName="bg-black/50"
      onEscapeKeyDown={() => abort.current?.abort()}
    >
      <div className="workspace-ai-connect-heading">
        <span>
          <AssistantIcon size={18} />
        </span>
        <div>
          <DialogTitle>{t("Connect your AI")}</DialogTitle>
          <DialogDescription>
            {t("AI assist edits your timeline for you. Connect the provider you already use, or run a model on your device.")}
          </DialogDescription>
        </div>
      </div>
      <ScrollArea className="workspace-ai-connect-scroll">
      <div className="workspace-ai-connect-content">
      <ToggleGroup type="single" value="provider" role="radiogroup" aria-label={t("How to power AI assist")} className="workspace-ai-plans">
        <ToggleGroupItem value="hosted" disabled title={t("VideoLab-hosted AI is not available in this installation")}>
          <strong>{t("VideoLab AI")}</strong>
          <span>{t("Hosted service not configured")}</span>
        </ToggleGroupItem>
        <ToggleGroupItem value="provider">
          <strong>{t("Your own provider")}</strong>
          <span>{t("Pay them directly · no VideoLab limits")}</span>
        </ToggleGroupItem>
      </ToggleGroup>
      <div className="workspace-ai-providers">
        {providers.map((p) => (
          <Button
            key={p.id}
            variant="outline"
            aria-pressed={selected === p.id}
            onClick={() => {
              if (selected === p.id) return;
              setSelected(p.id);
              setModelOpen(false);
              update({
                provider: p.provider as AIProvider,
                apiKey: "",
                ...("baseUrl" in p
                  ? { baseUrl: p.baseUrl, model: p.model }
                  : AI_PROVIDER_DEFAULTS[p.provider as AIProvider]),
              });
            }}
          >
            <span
              className="workspace-provider-monogram"
              style={{ color: p.color, background: `${p.color}22` }}
            >
              {p.monogram}
            </span>
            <span>
              <strong>{p.name}</strong>
              <small>{p.subtitle}</small>
            </span>
          </Button>
        ))}
      </div>
      <div className="workspace-ai-credentials">
        {selected === "google" && (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs">
                <strong className="block text-fg">{t("Sign in with Google (No API key needed)")}</strong>
                <span className="text-fg-muted">
                  {draft.accountEmail
                    ? `${t("Connected")}: ${draft.accountEmail}`
                    : t("Use your Google account directly via OAuth 2.0")}
                </span>
              </div>
              {draft.accountEmail ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => update({ apiKey: "", accountEmail: "" })}
                >
                  {t("Sign out")}
                </Button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowOAuthSetup((v) => !v)}
                  >
                    {showOAuthSetup ? t("Hide ID") : t("Edit Client ID")}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={signingIn}
                    onClick={() => void handleGoogleSignIn()}
                  >
                    {signingIn ? (
                      <Loader2 size={14} className="animate-spin mr-1.5" />
                    ) : (
                      <span className="mr-1.5 font-bold text-[#5B8DEF]">G</span>
                    )}
                    {t("Sign in with Google")}
                  </Button>
                </div>
              )}
            </div>
            {showOAuthSetup && !draft.accountEmail && (
              <div className="pt-1 space-y-1">
                <div className="flex gap-1.5">
                  <Input
                    aria-label={t("Google OAuth Client ID")}
                    value={googleClientId}
                    onChange={(e) => {
                      setGoogleClientId(e.target.value);
                      saveGoogleOAuthClientId(e.target.value);
                    }}
                    placeholder={t("Paste Google OAuth Web Client ID (e.g. 123...apps.googleusercontent.com)")}
                    spellCheck={false}
                  />
                  {googleClientId && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setGoogleClientId("");
                        saveGoogleOAuthClientId("");
                      }}
                    >
                      {t("Clear")}
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-fg-muted">
                  {t("Add this exact URL to Authorized JavaScript origins & Authorized redirect URIs in Google Cloud Console:")}{" "}
                  <code className="select-all text-fg">{typeof window !== "undefined" ? window.location.origin : "http://localhost:5173"}</code>
                </p>
              </div>
            )}
          </div>
        )}
        <label>
          {selected === "google" ? t("Or enter API key") : t("API key")}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                aria-label={t("Session API key")}
                type={reveal ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={draft.apiKey}
                onChange={(e) => update({ apiKey: e.target.value })}
                placeholder={
                  selected === "ollama"
                    ? t("Optional for local models")
                    : t("Enter your API key")
                }
              />
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={reveal ? t("Hide API key") : t("Show API key")}
                className="workspace-ai-key-visibility absolute right-1 top-1"
                onClick={() => setReveal(!reveal)}
              >
                {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
              </Button>
            </div>
            <Button
              variant="secondary"
              disabled={testing}
              onClick={() => void test()}
            >
              {testing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                t("Test")
              )}
            </Button>
          </div>
        </label>
        <div
          role="status"
          className={
            result?.ok
              ? "text-accent"
              : result
                ? "text-status-error"
                : "text-fg-muted"
          }
        >
          {result ? (
            <>
              {result.ok && <Check size={13} />}
              {result.text}
            </>
          ) : (
            rememberAvailable
              ? t("Your key stays on this computer. Tick Remember on this device to keep it in your system keychain. Test sends a short request to your provider.")
              : t("Your key stays in this tab and clears on reload. Test sends a short request to your provider.")
          )}
        </div>
        <div className="workspace-ai-model-fields">
          <label>
            {t("Editing model")}
            <Popover open={modelOpen} onOpenChange={setModelOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" aria-haspopup="dialog" aria-expanded={modelOpen}
                  aria-label={t("AI editing model")} title={draft.model || t("Choose a model or enter a model ID")}>
                  <span className="truncate">{aiModelLabel(draft.provider, draft.model)}</span><span aria-hidden="true" className="workspace-ai-caret">▾</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" aria-label={t("Choose AI editing model")} className="workspace-ai-model-menu">
                {draft.provider !== "compatible" && <Button variant="ghost" className="w-full justify-start"
                  onClick={() => { update({ model: AI_PROVIDER_DEFAULTS[draft.provider].model }); setModelOpen(false); }}>
                  {aiModelLabel(draft.provider, AI_PROVIDER_DEFAULTS[draft.provider].model)}
                </Button>}
                {selected === "google" && GEMINI_MODELS.map((m) => (
                  <Button key={m.id} variant="ghost" className="w-full justify-start"
                    onClick={() => { update({ model: m.id }); setModelOpen(false); }}>
                    {m.label}
                  </Button>
                ))}
                <label>{t("Model ID")}<Input aria-label={t("AI model ID")} value={draft.model} onChange={e => update({ model: e.target.value })}
                  placeholder={t("Tool-capable model ID")} spellCheck={false} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); setModelOpen(false); } }} /></label>
                <Button variant="secondary" onClick={() => setModelOpen(false)}>{t("Done")}</Button>
              </PopoverContent>
            </Popover>
          </label>
          <label>
            {t("Transcription")}
            <Select value="whisper">
              <SelectTrigger aria-label={t("Transcription engine")} icon={<span className="workspace-ai-caret" aria-hidden="true">▾</span>}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="whisper">{t("On-device (Whisper)")}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
        {rememberAvailable && (
          <label className="flex items-center gap-2">
            <input type="checkbox" aria-label={t("Remember on this device")} checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            {t("Remember on this device (system keychain)")}
          </label>
        )}
        {draft.provider === "compatible" && (
          <label>
            {t("Base URL")}
            <Input
              aria-label={t("AI base URL")}
              value={draft.baseUrl}
              onChange={(e) => update({ baseUrl: e.target.value })}
              spellCheck={false}
            />
          </label>
        )}
      </div>
      <div className="workspace-ai-permissions">
        <h3>WHAT THE ASSISTANT MAY DO</h3>
        <label>
          {t("Edit the timeline directly (every change is undoable)")}
          <Switch checked={!dryRun} onCheckedChange={(v) => setDryRun(!v)} />
        </label>
        <label>
          {t("Approve destructive edits automatically")}
          <Switch checked={autoConfirm} onCheckedChange={setAutoConfirm} />
        </label>
        <label title={t("Export always opens its settings dialog for your review and confirmation.")}>
          {t("Export or publish without asking")}
          <Switch checked={false} disabled aria-label={t("Export or publish without asking")} />
        </label>
      </div>
      {privacy && (
        <p className="workspace-ai-privacy">
          {t("Edit requests, timeline metadata and preview frames requested by the assistant go directly to your chosen endpoint. Original media stays on your device. Connection details and keys are held in memory for this tab only, unless you choose Remember on this device, which keeps the key in your system keychain. Export opens its settings dialog for your review and confirmation.")}
        </p>
      )}
      </div>
      </ScrollArea>
      <footer>
        <Button variant="link" onClick={() => setPrivacy(!privacy)}>
          {t("What gets sent to the provider?")}
        </Button>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            className="workspace-ai-primary"
            onClick={() => {
              try {
                validate();
                connection.configure({ ...draft, ...(rememberAvailable ? { remember } : {}) });
                useSettingsStore.getState().setAgentDryRun(dryRun);
                useSettingsStore.getState().setAgentAutoConfirm(autoConfirm);
                useUIStore.getState().setPanelVisible("agentChat", true);
                onClose();
              } catch (e) {
                setResult({
                  ok: false,
                  text:
                    e instanceof Error
                      ? e.message
                      : "Check your connection settings.",
                });
              }
            }}
          >
            {t("Connect and start")}
          </Button>
        </div>
      </footer>
    </DialogContent>
  );
}

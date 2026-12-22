"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { cn } from "@/lib/utils";
import { botAgentApi } from "@/services/fintrade";
import type { BotAgentSummary } from "@/types/trading";

interface ParsedConfigPreview {
  code?: string;
  name?: string;
  mode?: string;
  universe?: string;
  interval?: string;
  maxWeight?: number;
  minBarsRequired?: number;
  requiresDerivatives?: boolean;
  components?: Array<{ id?: string; file?: string; weight?: number }>;
}

const SAMPLE_CONFIG = {
  code: "my_ofi_momentum_1h",
  name: "My OFI Momentum 1H",
  description: "Alpha nhân quả dựa trên Order Flow Imbalance trên TOP20 khung 1h",
  visibility: "PUBLIC",
  mode: "SPOT_LONG_ONLY",
  universe: "TOP20",
  interval: "1h",
  maxWeight: 0.4,
  barrierTimeoutSec: 3.0,
  minBarsRequired: 100,
  requiresDerivatives: false,
  components: [
    {
      id: "alpha_ofi_1",
      file: "alpha_ofi_1.py",
      weight: 1.0,
      params: { delay: "1" },
    },
  ],
};

interface UploadBotAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded: (agent: BotAgentSummary) => void;
}

export function UploadBotAgentDialog({
  open,
  onOpenChange,
  onUploaded,
}: UploadBotAgentDialogProps) {
  const [configFile, setConfigFile] = useState<File | null>(null);
  const [parsedConfig, setParsedConfig] = useState<ParsedConfigPreview | null>(
    null,
  );
  const [configError, setConfigError] = useState<string | null>(null);
  const [pyFiles, setPyFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const resetForm = () => {
    setConfigFile(null);
    setParsedConfig(null);
    setConfigError(null);
    setPyFiles([]);
  };

  const handleConfigChange = async (file: File | null) => {
    setConfigFile(file);
    setParsedConfig(null);
    setConfigError(null);
    if (!file) return;

    try {
      const text = await file.text();
      const json = JSON.parse(text) as ParsedConfigPreview;
      if (!json || typeof json !== "object") {
        setConfigError("File JSON không hợp lệ");
        return;
      }
      setParsedConfig(json);
    } catch {
      setConfigError("Không thể parse JSON. Vui lòng kiểm tra cú pháp file .json.");
    }
  };

  const handlePyFilesAdd = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList).filter((f) =>
      f.name.toLowerCase().endsWith(".py"),
    );
    setPyFiles((prev) => {
      const byName = new Map<string, File>();
      for (const f of prev) byName.set(f.name, f);
      for (const f of incoming) byName.set(f.name, f);
      return Array.from(byName.values()).slice(0, 10);
    });
  };

  const handleRemovePyFile = (name: string) => {
    setPyFiles((prev) => prev.filter((f) => f.name !== name));
  };

  const handleDownloadSample = () => {
    const blob = new Blob([JSON.stringify(SAMPLE_CONFIG, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "config.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const uploadedNames = useMemo(
    () => new Set(pyFiles.map((f) => f.name)),
    [pyFiles],
  );

  const missingComponentFiles = useMemo(() => {
    const comps = parsedConfig?.components || [];
    return comps
      .map((c) => c.file)
      .filter((f): f is string => Boolean(f && !uploadedNames.has(f)));
  }, [parsedConfig, uploadedNames]);

  const canSubmit =
    Boolean(configFile) &&
    !configError &&
    pyFiles.length > 0 &&
    missingComponentFiles.length === 0 &&
    !submitting;

  const handleSubmit = async () => {
    if (!configFile || pyFiles.length === 0) return;
    setSubmitting(true);
    try {
      const created = await botAgentApi.uploadBotAgent(configFile, pyFiles);
      toast.success(
        `Đã tải lên Bot "${created.name}" — đang chạy Simulation Gate kiểm định!`,
      );
      onUploaded(created);
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Upload Bot Agent thất bại";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-primary" />
            <span>Upload Bot Agent (.json + .py)</span>
          </DialogTitle>
          <DialogDescription>
            Đăng ký Bot mới hoàn toàn độc lập. Hệ thống tự động kiểm tra bảo mật
            (AST Guard + Sandbox) và chạy Simulation Gate ép ngưỡng cứng trước
            khi kích hoạt lên chợ{" "}
            <code className="font-mono text-foreground">/bots</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Security & Gate Info Banner */}
          <div className="flex items-start gap-2.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-1">
              <div className="font-semibold text-foreground">
                Cổng kiểm định tự động (Simulation Gate)
              </div>
              <p>
                Chỉ whitelist{" "}
                <code className="font-mono text-foreground">
                  math, numpy, talib, statistics, collections, typing
                </code>
                . Bắt buộc pass kiểm tra Look-Ahead Bias,{" "}
                <span className="font-mono text-foreground">Sharpe ≥ 0.5</span>,{" "}
                <span className="font-mono text-foreground">MaxDD ≤ 35%</span>,{" "}
                <span className="font-mono text-foreground">Return &gt; 0%</span>
                ,{" "}
                <span className="font-mono text-foreground">Active ≥ 5%</span>.
              </p>
            </div>
          </div>

          {/* 1. Config JSON File */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="bot-agent-config-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
              >
                <FileJson className="h-4 w-4 text-amber-500" />
                <span>1. File cấu hình Bot (.json)</span>
              </label>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <Download className="h-3 w-3" />
                <span>Tải mẫu config.json</span>
              </button>
            </div>

            <input
              id="bot-agent-config-input"
              type="file"
              accept=".json,application/json"
              onChange={(e) =>
                void handleConfigChange(e.target.files?.[0] ?? null)
              }
              className="block w-full cursor-pointer rounded-lg border border-dashed border-border bg-background px-3 py-2.5 text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary/15 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary hover:border-primary/50"
            />

            {configError && (
              <div className="flex items-center gap-1.5 text-xs text-rose-500">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{configError}</span>
              </div>
            )}

            {parsedConfig && !configError && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 font-mono text-[11px]">
                <div className="flex flex-wrap items-center gap-2 text-foreground">
                  <span className="font-semibold">
                    {parsedConfig.name || parsedConfig.code || "(unnamed)"}
                  </span>
                  {parsedConfig.code && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {parsedConfig.code}
                    </span>
                  )}
                  <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                    {parsedConfig.universe || "TOP30"} •{" "}
                    {parsedConfig.interval || "1h"}
                  </span>
                  {parsedConfig.requiresDerivatives && (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-400">
                      Derivatives
                    </span>
                  )}
                </div>

                {parsedConfig.components && parsedConfig.components.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="text-[10px] uppercase text-muted-foreground">
                      Components yêu cầu ({parsedConfig.components.length}):
                    </div>
                    {parsedConfig.components.map((c, idx) => {
                      const hasFile = Boolean(
                        c.file && uploadedNames.has(c.file),
                      );
                      return (
                        <div
                          key={`${c.id ?? idx}-${c.file ?? idx}`}
                          className="flex items-center justify-between text-[11px]"
                        >
                          <span className="flex items-center gap-1.5">
                            {hasFile ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                            )}
                            <span>{c.file || "(thiếu field file)"}</span>
                          </span>
                          <span className="text-muted-foreground">
                            w={c.weight ?? "auto"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Python Alpha Files */}
          <div className="space-y-2">
            <label
              htmlFor="bot-agent-py-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
            >
              <FileCode2 className="h-4 w-4 text-sky-400" />
              <span>2. File thuật toán Alpha (.py — tối đa 10 file, ≤100KB/file)</span>
            </label>

            <input
              id="bot-agent-py-input"
              type="file"
              accept=".py"
              multiple
              onChange={(e) => {
                handlePyFilesAdd(e.target.files);
                e.target.value = "";
              }}
              className="block w-full cursor-pointer rounded-lg border border-dashed border-border bg-background px-3 py-2.5 text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-sky-500/15 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-sky-400 hover:border-sky-500/50"
            />

            {pyFiles.length > 0 && (
              <div className="space-y-1.5">
                {pyFiles.map((f) => {
                  const oversized = f.size > 102_400;
                  return (
                    <div
                      key={f.name}
                      className={cn(
                        "flex items-center justify-between rounded-md border px-2.5 py-1.5 font-mono text-xs",
                        oversized
                          ? "border-rose-500/50 bg-rose-500/10 text-rose-400"
                          : "border-border bg-card text-foreground",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                        <span>{f.name}</span>
                        <span className="text-[10px] text-muted-foreground">
                          ({(f.size / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => handleRemovePyFile(f.name)}
                        className="text-muted-foreground hover:text-rose-500"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {missingComponentFiles.length > 0 && (
              <div className="text-xs text-amber-500">
                Còn thiếu file .py theo config:{" "}
                <span className="font-mono">
                  {missingComponentFiles.join(", ")}
                </span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="button"
            loading={submitting}
            disabled={!canSubmit}
            onClick={() => void handleSubmit()}
          >
            <Upload className="h-4 w-4" />
            <span>Upload &amp; Chạy Simulation Gate</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

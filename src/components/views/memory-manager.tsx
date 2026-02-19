"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Brain,
  FileText,
  Loader2,
  Edit,
  Save,
  X,
  RefreshCcw,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";

interface MemoryFile {
  name: string;
  size?: number;
  modified?: string;
}

interface AgentMemory {
  agentId: string;
  agentName: string;
  gatewayId: string;
  gatewayName: string;
  files: MemoryFile[];
}

export function MemoryManager() {
  const [memoryData, setMemoryData] = useState<AgentMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [editingFile, setEditingFile] = useState<{
    agentId: string;
    gatewayId: string;
    fileName: string;
  } | null>(null);
  const [fileContent, setFileContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchMemoryFiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/openclaw/memory");
      const data = await res.json();
      setMemoryData(data.memoryFiles || []);
    } catch (err) {
      console.error("Failed to fetch memory files:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMemoryFiles();
  }, [fetchMemoryFiles]);

  const loadFileContent = async (
    agentId: string,
    gatewayId: string,
    fileName: string
  ) => {
    try {
      const res = await fetch(
        `/api/openclaw/memory?agentId=${agentId}&gatewayId=${gatewayId}&fileName=${encodeURIComponent(fileName)}`
      );
      const data = await res.json();
      const content = typeof data.content === "object" && data.content?.file?.content
        ? data.content.file.content
        : typeof data.content === "string"
        ? data.content
        : "";
      setFileContent(content);
      setOriginalContent(content);
      setEditingFile({ agentId, gatewayId, fileName });
    } catch (err) {
      console.error("Failed to load file:", err);
    }
  };

  const saveFile = async () => {
    if (!editingFile) return;
    setSaving(true);
    try {
      await fetch("/api/openclaw/memory", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: editingFile.agentId,
          gatewayId: editingFile.gatewayId,
          fileName: editingFile.fileName,
          content: fileContent,
        }),
      });
      setOriginalContent(fileContent);
      setEditingFile(null);
    } catch (err) {
      console.error("Failed to save file:", err);
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = () => {
    setFileContent(originalContent);
    setEditingFile(null);
  };

  const hasChanges = fileContent !== originalContent;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-card/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Brain className="w-6 h-6 text-primary" />
            <div>
              <h2 className="text-xl font-bold">Memory Management</h2>
              <p className="text-sm text-muted-foreground">
                View and edit agent memory files across all gateways
              </p>
            </div>
          </div>
          <Button
            onClick={fetchMemoryFiles}
            disabled={loading}
            variant="outline"
            size="sm"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCcw className="w-4 h-4" />
            )}
            <span className="ml-2">Refresh</span>
          </Button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Left: Agent List */}
        <ScrollArea className="w-1/3 border-r border-border">
          <div className="p-4 space-y-3">
            {loading && (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin mr-2" />
                Loading memory files...
              </div>
            )}
            {!loading && memoryData.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Brain className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No memory files found</p>
              </div>
            )}
            {memoryData.map((agent) => (
              <div
                key={`${agent.gatewayId}-${agent.agentId}`}
                className="border border-border rounded-lg bg-card/30 overflow-hidden"
              >
                <button
                  onClick={() =>
                    setExpandedAgent(
                      expandedAgent === agent.agentId ? null : agent.agentId
                    )
                  }
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Brain className="w-4 h-4 text-primary" />
                    <div className="text-left">
                      <div className="font-medium">{agent.agentName}</div>
                      <div className="text-xs text-muted-foreground">
                        {agent.files.length} file{agent.files.length !== 1 ? "s" : ""}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        agent.gatewayName === "C3PO"
                          ? "bg-green-500/10 text-green-500 border-green-500/20"
                          : "bg-blue-500/10 text-blue-500 border-blue-500/20"
                      }
                    >
                      {agent.gatewayName}
                    </Badge>
                    {expandedAgent === agent.agentId ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </div>
                </button>

                {expandedAgent === agent.agentId && (() => {
                  const isDigestFile = (name: string) => /digest/i.test(name) || /\d{4}-\d{2}-\d{2}/.test(name);
                  const coreFiles = agent.files.filter(f => !isDigestFile(f.name));
                  const digestFiles = agent.files.filter(f => isDigestFile(f.name)).sort((a, b) => b.name.localeCompare(a.name));
                  
                  const renderFile = (file: MemoryFile) => (
                    <button
                      key={file.name}
                      onClick={() => loadFileContent(agent.agentId, agent.gatewayId, file.name)}
                      className={`w-full px-4 py-2 text-left hover:bg-muted/50 transition-colors flex items-center gap-2 ${
                        editingFile?.agentId === agent.agentId &&
                        editingFile?.fileName === file.name
                          ? "bg-primary/10 text-primary"
                          : ""
                      }`}
                    >
                      <FileText className="w-3 h-3" />
                      <span className="text-sm font-mono">{file.name}</span>
                      {file.size && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {(file.size / 1024).toFixed(1)}KB
                        </span>
                      )}
                    </button>
                  );

                  return (
                    <div className="border-t border-border bg-muted/20">
                      {coreFiles.length > 0 && (
                        <div>
                          <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Core Memory</div>
                          {coreFiles.map(renderFile)}
                        </div>
                      )}
                      {digestFiles.length > 0 && (
                        <div>
                          <div className="px-4 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-t border-border/50">Daily Digests ({digestFiles.length})</div>
                          {digestFiles.map(renderFile)}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>
        </ScrollArea>

        {/* Right: File Editor */}
        <div className="flex-1 flex flex-col">
          {editingFile ? (
            <>
              {/* Editor Header */}
              <div className="border-b border-border bg-card/50 px-6 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FileText className="w-5 h-5 text-primary" />
                  <div>
                    <div className="font-medium font-mono">{editingFile.fileName}</div>
                    <div className="text-xs text-muted-foreground">
                      {memoryData.find((a) => a.agentId === editingFile.agentId)?.agentName}
                    </div>
                  </div>
                  {hasChanges && (
                    <Badge variant="outline" className="text-orange-500 border-orange-500/20">
                      Unsaved
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {hasChanges && (
                    <>
                      <Button onClick={cancelEdit} variant="outline" size="sm">
                        <X className="w-4 h-4 mr-2" />
                        Cancel
                      </Button>
                      <Button onClick={saveFile} disabled={saving} size="sm">
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <Save className="w-4 h-4 mr-2" />
                        )}
                        Save
                      </Button>
                    </>
                  )}
                  {!hasChanges && (
                    <Button onClick={() => setEditingFile(null)} variant="outline" size="sm">
                      <X className="w-4 h-4 mr-2" />
                      Close
                    </Button>
                  )}
                </div>
              </div>

              {/* Editor */}
              <div className="flex-1 p-4">
                <Textarea
                  value={fileContent}
                  onChange={(e) => setFileContent(e.target.value)}
                  className="w-full h-full font-mono text-sm resize-none"
                  placeholder="File content..."
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Edit className="w-16 h-16 mx-auto mb-4 opacity-30" />
                <p className="text-lg font-medium mb-2">No file selected</p>
                <p className="text-sm">Select a memory file from the left to view or edit</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

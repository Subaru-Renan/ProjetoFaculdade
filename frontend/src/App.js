import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import COUNTRIES from "./countries";
import HistoryPage from "./HistoryPage";

const API = "http://localhost:5000/api";

const SORT_KEYS = [
  { value: "name",       label: "🔤 Nome (A-Z)" },
  { value: "population", label: "👥 População" },
  { value: "area",       label: "📐 Área" },
  { value: "density",    label: "🏙️ Densidade" },
];

const SAMPLE_SIZES = [25, 50, 100];

const PSEUDOCODE = {
  linear: [
    "function buscaLinear(lista, alvo):",
    "  para i de 0 até lista.length-1:",
    "    comparações++",
    "    se lista[i] == alvo:",
    "      retorna i  ← ENCONTRADO ✅",
    "  retorna -1  ← NÃO ENCONTRADO ❌",
  ],
  binary: [
    "function buscaBinaria(lista, alvo):",
    "  low = 0; high = lista.length-1",
    "  enquanto low <= high:",
    "    mid = (low + high) / 2",
    "    comparações++",
    "    se lista[mid] == alvo:",
    "      retorna mid  ← ENCONTRADO ✅",
    "    se lista[mid] < alvo:",
    "      low = mid + 1  →",
    "    senão:",
    "      high = mid - 1  ←",
    "  retorna -1  ← NÃO ENCONTRADO ❌",
  ],
};

function getPseudoLine(type, step) {
  if (!step) return -1;
  if (type === "linear") { if (step.found) return 4; return 3; }
  if (type === "binary") {
    if (step.found) return 6;
    if (step.direction === "right") return 8;
    if (step.direction === "left") return 10;
    return 4;
  }
  return -1;
}

// Países embutidos — usados imediatamente e como fallback
const ALL_DEMO = COUNTRIES;

const cardColors = {
  idle:      { border: "2px solid #1e3a5f", bg: "#1e293b", shadow: "none", opacity: 1, filter: "none" },
  found:     { border: "3px solid #22c55e", bg: "#052e16", shadow: "0 0 32px #22c55e99", opacity: 1, filter: "none" },
  mid:       { border: "3px solid #fbbf24", bg: "#1c1a00", shadow: "0 0 28px #fbbf2499", opacity: 1, filter: "none" },
  current:   { border: "3px solid #60a5fa", bg: "#0c1e40", shadow: "0 0 28px #60a5fa99", opacity: 1, filter: "none" },
  low:       { border: "2px solid #a78bfa", bg: "#170e2e", shadow: "0 0 14px #a78bfa66", opacity: 1, filter: "none" },
  high:      { border: "2px solid #f472b6", bg: "#1f0a1c", shadow: "0 0 14px #f472b666", opacity: 1, filter: "none" },
  checked:   { border: "2px solid #0f1c2e", bg: "#111827", shadow: "none", opacity: 0.3, filter: "grayscale(0.8)" },
  discarded: { border: "2px solid #0a0f1a", bg: "#0a0f1a", shadow: "none", opacity: 0.12, filter: "grayscale(1)" },
};

function computeLinear(list, q, key) {
  const steps = [];
  for (let i = 0; i < list.length; i++) {
    const val = String(list[i][key] ?? "").toLowerCase();
    const found = val === q || val.includes(q);
    steps.push({ current: i, comparisons: i + 1, found, country: list[i] });
    if (found) return { steps, found: i, totalComparisons: i + 1 };
  }
  return { steps, found: -1, totalComparisons: list.length };
}

function computeBinary(list, q, key) {
  const steps = [];
  let low = 0, high = list.length - 1, comparisons = 0;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const val = String(list[mid][key] ?? "").toLowerCase();
    comparisons++;
    const dl = Array.from({ length: low }, (_, i) => i);
    const dr = Array.from({ length: list.length - high - 1 }, (_, i) => high + 1 + i);
    if (val === q) {
      steps.push({ low, mid, high, comparisons, current: mid, found: true, country: list[mid], discarded_left: dl, discarded_right: dr });
      return { steps, found: mid, totalComparisons: comparisons };
    } else if (val < q) {
      steps.push({ low, mid, high, comparisons, current: mid, found: false, direction: "right", country: list[mid], discarded_left: dl, discarded_right: dr });
      low = mid + 1;
    } else {
      steps.push({ low, mid, high, comparisons, current: mid, found: false, direction: "left", country: list[mid], discarded_left: dl, discarded_right: dr });
      high = mid - 1;
    }
  }
  return { steps, found: -1, totalComparisons: comparisons };
}

// ── Persistence panel component ───────────────────────────────────────────────
function PersistencePanel({ allCountries, onOfflineLoad, onSaved }) {
  const [saving, setSaving]         = useState(false);
  const [saveResult, setSaveResult] = useState(null);
  const [comparing, setComparing]   = useState(false);
  const [compareData, setCompareData] = useState(null);
  const [offlineFmt, setOfflineFmt] = useState("json");
  const [loadingOff, setLoadingOff] = useState(false);
  const [offMsg, setOffMsg]         = useState(null);
  const [chosenFmts, setChosenFmts] = useState(["json","csv","pickle","struct"]);
  const [saveLabel, setSaveLabel]   = useState("");

  const toggleFmt = (fmt) =>
    setChosenFmts(prev => prev.includes(fmt) ? prev.filter(f => f !== fmt) : [...prev, fmt]);

  const handleSave = async () => {
    if (!allCountries.length) return alert("Carregue os países primeiro.");
    if (!chosenFmts.length) return alert("Selecione pelo menos um formato.");
    setSaving(true); setSaveResult(null);
    try {
      const r = await fetch(`${API}/salvar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ countries: allCountries, formats: chosenFmts, label: saveLabel }),
      });
      const d = await r.json();
      setSaveResult(d);
      if (d.ok && onSaved) onSaved();
    } catch (e) {
      setSaveResult({ error: e.message });
    } finally {
      setSaving(false);
    }
  };

  const handleCompare = async () => {
    setComparing(true); setCompareData(null);
    try {
      const r = await fetch(`${API}/comparar`);
      setCompareData(await r.json());
    } catch (e) {
      setCompareData({ error: e.message });
    } finally {
      setComparing(false);
    }
  };

  const handleOfflineLoad = async () => {
    setLoadingOff(true); setOffMsg(null);
    try {
      const r = await fetch(`${API}/offline?fmt=${offlineFmt}`);
      const d = await r.json();
      if (d.error) { setOffMsg({ ok: false, text: d.error }); return; }
      onOfflineLoad(d.countries);
      setOffMsg({ ok: true, text: `✅ ${d.count} países carregados do arquivo ${offlineFmt.toUpperCase()} em ${d.load_ms}ms` });
    } catch (e) {
      setOffMsg({ ok: false, text: `Erro: ${e.message}` });
    } finally {
      setLoadingOff(false);
    }
  };

  const fmtColor = { json: "#60a5fa", csv: "#34d399", pickle: "#f59e0b", struct: "#f472b6" };

  return (
    <div style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 16, padding: 20, marginBottom: 20 }}>
      <div style={{ fontSize: 11, color: "#3d5a80", fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 16 }}>
        💾 Persistência de Dados
      </div>

      {/* Row 1: Save + Offline */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>

        {/* Save */}
        <div style={{ flex: 1, minWidth: 260, background: "#091525", border: "1px solid #1a3050", borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12, color: "#93c5fd", fontWeight: 800, marginBottom: 12 }}>📥 Salvar dataset em disco</div>

          {/* Label input */}
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>Nome do salvamento (opcional)</div>
            <input value={saveLabel} onChange={e => setSaveLabel(e.target.value)}
              placeholder="Ex: Dados completos da API..."
              style={{ width: "100%", background: "#0a1628", border: "1px solid #1a3050", color: "#e2e8f0",
                padding: "7px 10px", borderRadius: 8, fontSize: 12, boxSizing: "border-box" }} />
          </div>

          {/* Format checkboxes */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase", marginBottom: 8 }}>Formatos a salvar</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {[
                { key: "json",   icon: "📄", color: "#60a5fa", type: "Texto"   },
                { key: "csv",    icon: "📊", color: "#34d399", type: "Texto"   },
                { key: "pickle", icon: "🥒", color: "#f59e0b", type: "Binário" },
                { key: "struct", icon: "⚙️", color: "#f472b6", type: "Binário" },
              ].map(({ key, icon, color, type }) => {
                const on = chosenFmts.includes(key);
                return (
                  <div key={key} onClick={() => toggleFmt(key)}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, cursor: "pointer",
                      background: on ? `${color}15` : "#0a1628",
                      border: on ? `1px solid ${color}66` : "1px solid #1a3050" }}>
                    <div style={{ width: 16, height: 16, borderRadius: 4, border: `2px solid ${on ? color : "#1e3a5f"}`,
                      background: on ? color : "transparent", display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 10, color: "#000", fontWeight: 900, flexShrink: 0 }}>
                      {on && "✓"}
                    </div>
                    <span style={{ fontSize: 10 }}>{icon}</span>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 800, color: on ? color : "#64748b", textTransform: "uppercase" }}>{key}</div>
                      <div style={{ fontSize: 9, color: "#3d5a80" }}>{type}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <button onClick={handleSave} disabled={saving || !chosenFmts.length}
            style={{ ...btnBase, background: chosenFmts.length ? "linear-gradient(135deg,#1d4ed8,#3b82f6)" : "#1a3050",
              color: "#fff", width: "100%", marginBottom: 10 }}>
            {saving ? "⏳ Salvando..." : `💾 Salvar em ${chosenFmts.length} formato${chosenFmts.length !== 1 ? "s" : ""}`}
          </button>

          {saveResult && !saveResult.error && saveResult.formats && (
            <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {Object.entries(saveResult.formats).map(([fmt, info]) => (
                <div key={fmt} style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", background: "#0a1628", borderRadius: 8, fontSize: 12 }}>
                  <span style={{ color: fmtColor[fmt] || "#e2e8f0", fontWeight: 700, textTransform: "uppercase" }}>{fmt}</span>
                  <span style={{ color: "#64748b" }}>{info.size_kb} KB · {info.time_ms}ms</span>
                </div>
              ))}
              <div style={{ fontSize: 11, color: "#22c55e", marginTop: 4, fontWeight: 700 }}>✅ Salvo e registrado no histórico!</div>
            </div>
          )}
          {saveResult?.error && <div style={{ color: "#f87171", fontSize: 12, marginTop: 8 }}>{saveResult.error}</div>}
        </div>

        {/* Offline */}
        <div style={{ flex: 1, minWidth: 220, background: "#091525", border: "1px solid #1a3050", borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12, color: "#34d399", fontWeight: 800, marginBottom: 10 }}>📂 Modo offline — carregar do arquivo</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            {["json","csv","pickle","struct"].map(f => (
              <button key={f} onClick={() => setOfflineFmt(f)}
                style={{ padding: "6px 14px", borderRadius: 8, border: offlineFmt === f ? `2px solid ${fmtColor[f]}` : "1px solid #1e3a5f",
                  background: offlineFmt === f ? "#0a1628" : "transparent",
                  color: offlineFmt === f ? fmtColor[f] : "#3d5a80",
                  fontWeight: 800, fontSize: 12, cursor: "pointer", textTransform: "uppercase" }}>
                {f}
              </button>
            ))}
          </div>
          <button onClick={handleOfflineLoad} disabled={loadingOff}
            style={{ ...btnBase, background: "linear-gradient(135deg,#059669,#10b981)", color: "#fff", width: "100%", marginBottom: 8 }}>
            {loadingOff ? "⏳ Carregando..." : "📂 Carregar do arquivo (sem API)"}
          </button>
          {offMsg && (
            <div style={{ fontSize: 12, fontWeight: 700, color: offMsg.ok ? "#22c55e" : "#f87171", marginTop: 4 }}>
              {offMsg.text}
            </div>
          )}
        </div>
      </div>

      {/* Compare button */}
      <button onClick={handleCompare} disabled={comparing}
        style={{ ...btnBase, background: "#4c1d95", color: "#e9d5ff", width: "100%", marginBottom: 14 }}>
        {comparing ? "⏳ Comparando..." : "📊 Painel Comparativo — Tamanho, Tempo e Inspeção"}
      </button>

      {/* Compare panel */}
      {compareData && !compareData.error && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12, marginBottom: 14 }}>
            {Object.entries(compareData).map(([fmt, info]) => (
              <div key={fmt} style={{ background: "#0a1628", border: `1px solid ${fmtColor[fmt] || "#1a3050"}33`, borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 900, color: fmtColor[fmt] || "#e2e8f0", textTransform: "uppercase", marginBottom: 8 }}>{fmt}</div>
                {info.available ? (
                  <>
                    <div style={{ display: "flex", gap: 12, marginBottom: 10 }}>
                      <div style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700 }}>TAMANHO</div>
                        <div style={{ fontSize: 20, fontWeight: 900, color: "#e2e8f0" }}>{info.size_kb}</div>
                        <div style={{ fontSize: 9, color: "#3d5a80" }}>KB</div>
                      </div>
                      <div style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700 }}>LEITURA</div>
                        <div style={{ fontSize: 20, fontWeight: 900, color: "#34d399" }}>{info.load_ms}</div>
                        <div style={{ fontSize: 9, color: "#3d5a80" }}>ms</div>
                      </div>
                    </div>
                    {/* Text preview */}
                    <div style={{ marginBottom: 6 }}>
                      <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, marginBottom: 3 }}>TEXTO (legível):</div>
                      <pre style={{ margin: 0, padding: "6px 8px", background: "#060f1e", borderRadius: 6, fontSize: 9, color: "#93c5fd", overflow: "hidden", maxHeight: 60, whiteSpace: "pre-wrap", wordBreak: "break-all", border: "1px solid #1a3050" }}>
                        {info.preview}
                      </pre>
                    </div>
                    {/* Hexdump */}
                    <div>
                      <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, marginBottom: 3 }}>HEXDUMP (bytes brutos):</div>
                      <pre style={{ margin: 0, padding: "6px 8px", background: "#060f1e", borderRadius: 6, fontSize: 9, color: "#f59e0b", overflow: "hidden", maxHeight: 60, whiteSpace: "pre-wrap", wordBreak: "break-all", border: "1px solid #1a3050" }}>
                        {info.hexdump?.match(/.{1,2}/g)?.join(" ")}
                      </pre>
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: "#64748b", fontStyle: "italic" }}>Arquivo não encontrado — salve primeiro.</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {compareData?.error && <div style={{ color: "#f87171", fontSize: 12 }}>{compareData.error}</div>}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [allCountries, setAllCountries] = useState(COUNTRIES);
  const [sampleSize, setSampleSize]     = useState(25);
  const [usingDemo, setUsingDemo]       = useState(true);
  const [sortKey, setSortKey]           = useState("name");
  const [sorted, setSorted]             = useState(false);
  const [workingList, setWorkingList]   = useState(COUNTRIES.slice(0, 25));
  const [query, setQuery]               = useState("");
  const [speed, setSpeed]               = useState(500);
  const [activeAlgo, setActiveAlgo]     = useState(null);
  const [steps, setSteps]               = useState([]);
  const [currentStep, setCurrentStep]   = useState(-1);
  const [isPlaying, setIsPlaying]       = useState(false);
  const [result, setResult]             = useState(null);
  const [notFound, setNotFound]         = useState(false);
  const [stats, setStats]               = useState({ linear: null, binary: null });
  const [chartData, setChartData]       = useState([]);
  const [loadingChart, setLoadingChart] = useState(false);
  const [loading, setLoading]           = useState(false); // false = já temos dados embutidos
  const [dataSource, setDataSource]     = useState("builtin");
  const [cacheInfo, setCacheInfo]       = useState(null);
  const [activeTab, setActiveTab]       = useState("countries");
  const [historyCount, setHistoryCount] = useState(0);
  const intervalRef = useRef(null);

  const loadCountries = useCallback((force = false) => {
    // Tenta buscar do backend (cache ou API); se falhar, mantém os dados embutidos
    fetch(`${API}/countries${force ? "?force=true" : ""}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => {
        if (d.error) throw new Error(d.error);
        const countries = d.countries ?? d;
        if (!Array.isArray(countries) || countries.length === 0) throw new Error("vazio");
        setAllCountries(countries);
        setWorkingList(countries.slice(0, sampleSize));
        setUsingDemo(false);
        setDataSource(d.source ?? "api");
        if (d.source === "cache") setCacheInfo({ load_ms: d.load_ms });
        else setCacheInfo(null);
      })
      .catch(() => {
        // Backend indisponível — mantém os dados embutidos silenciosamente
        setDataSource("builtin");
      });
  }, [sampleSize]);

  // Tenta enriquecer com dados do backend em background, sem bloquear a UI
  useEffect(() => {
    loadCountries(false);
    // Busca contagem do histórico para o badge da aba
    fetch(`${API}/historico`)
      .then(r => r.json())
      .then(d => { if (Array.isArray(d)) setHistoryCount(d.length); })
      .catch(() => {});
  }, []);

  const handleOfflineLoad = (countries) => {
    setAllCountries(countries);
    setWorkingList(countries.slice(0, sampleSize));
    setSorted(false);
    setSteps([]); setCurrentStep(-1); setResult(null); setNotFound(false);
    setStats({ linear: null, binary: null }); setChartData([]);
    setDataSource("offline");
    setUsingDemo(false);
    setCacheInfo(null);
  };

  // Step/play logic
  const step     = steps[currentStep] ?? null;
  const progress = steps.length > 0 ? ((currentStep + 1) / steps.length) * 100 : 0;
  const pseudoLine = getPseudoLine(activeAlgo, step);

  const clearInterval_ = () => { if (intervalRef.current) clearInterval(intervalRef.current); };

  const pause = useCallback(() => { clearInterval_(); setIsPlaying(false); }, []);

  const resume = useCallback(() => {
    if (currentStep >= steps.length - 1) return;
    setIsPlaying(true);
    intervalRef.current = setInterval(() => {
      setCurrentStep(prev => {
        const next = prev + 1;
        if (next >= steps.length - 1) { clearInterval_(intervalRef.current); setIsPlaying(false); }
        const s = steps[next];
        if (s?.found && steps[next].country) {
          setResult(steps[next].country);
          setStats(st => ({ ...st, [activeAlgo]: steps[next].comparisons }));
        }
        return next;
      });
    }, speed);
  }, [currentStep, steps, speed, activeAlgo]);

  useEffect(() => { return () => clearInterval_(); }, []);

  const stepFwd = () => {
    pause();
    setCurrentStep(prev => {
      const next = Math.min(prev + 1, steps.length - 1);
      const s = steps[next];
      if (s?.found && s.country) { setResult(s.country); setStats(st => ({ ...st, [activeAlgo]: s.comparisons })); }
      return next;
    });
  };
  const stepBck = () => { pause(); setCurrentStep(prev => Math.max(prev - 1, 0)); };

  const resetSearch = () => {
    clearInterval_(); setIsPlaying(false); setSteps([]); setCurrentStep(-1);
    setResult(null); setNotFound(false);
  };

  const handleSort = () => {
    const sorted_ = [...workingList].sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      return typeof av === "number" ? av - bv : String(av).localeCompare(String(bv));
    });
    setWorkingList(sorted_); setSorted(true); resetSearch(); setChartData([]);
  };

  const runSearch = (algo) => {
    if (!query.trim()) return;
    clearInterval_(); setIsPlaying(false);
    setActiveAlgo(algo);
    const q = query.toLowerCase();
    const res = algo === "linear" ? computeLinear(workingList, q, sortKey) : computeBinary(workingList, q, sortKey);
    setSteps(res.steps);
    setCurrentStep(0);
    setResult(null); setNotFound(res.found === -1);
    setStats(prev => ({ ...prev, [algo]: res.totalComparisons }));
    if (res.found !== -1) {
      const foundStep = res.steps[res.steps.length - 1];
      setResult(foundStep?.country ?? null);
    }
    setTimeout(() => setIsPlaying(true), 100);
    setTimeout(() => {
      intervalRef.current = setInterval(() => {
        setCurrentStep(prev => {
          const next = prev + 1;
          if (next >= res.steps.length - 1) { clearInterval_(intervalRef.current); setIsPlaying(false); }
          const s = res.steps[next];
          if (s?.found && s.country) {
            setResult(s.country);
            setStats(st => ({ ...st, [algo]: s.comparisons }));
          }
          return next;
        });
      }, speed);
    }, 100);
  };

  const generateChart = async () => {
    if (!query.trim()) return;
    setLoadingChart(true);
    const sizes = [5, 10, 15, 25, 50, 100].filter(s => s <= allCountries.length);
    const data = sizes.map(n => {
      const slice = [...allCountries].slice(0, n).sort((a, b) => {
        const av = a[sortKey], bv = b[sortKey];
        return typeof av === "number" ? av - bv : String(av).localeCompare(String(bv));
      });
      const q = query.toLowerCase();
      const lin = computeLinear(slice, q, sortKey);
      const bin = computeBinary(slice, q, sortKey);
      return { size: n, linear: lin.totalComparisons, binary: bin.totalComparisons };
    });
    setChartData(data);
    setLoadingChart(false);
  };

  const getCardState = (i) => {
    if (!step) return "idle";
    const s = step;
    if (s.found && s.current === i) return "found";
    if (activeAlgo === "binary") {
      if (s.mid === i) return "mid";
      if (s.low === i) return "low";
      if (s.high === i) return "high";
      if (s.discarded_left?.includes(i) || s.discarded_right?.includes(i)) return "discarded";
      if (i < s.low || i > s.high) return "discarded";
    }
    if (activeAlgo === "linear" && i < s.current) return "checked";
    if (activeAlgo === "linear" && s.current === i) return "current";
    return "idle";
  };

  useEffect(() => {
    if (currentStep >= 0 && steps[currentStep]) {
      const el = document.getElementById(`card-${steps[currentStep].current}`);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [currentStep]);

  useEffect(() => {
    setWorkingList(allCountries.slice(0, sampleSize));
    setSorted(false); resetSearch(); setChartData([]);
  }, [sampleSize, allCountries]);

  if (loading) return (
    <div style={{ minHeight: "100vh", background: "#060f1e", display: "flex", alignItems: "center", justifyContent: "center", color: "#60a5fa", fontSize: 22, fontFamily: "monospace" }}>
      ⏳ Carregando países...
    </div>
  );
  return (
    <div style={{ minHeight: "100vh", background: "#060f1e", color: "#e2e8f0", fontFamily: "'Inter','Segoe UI',sans-serif", padding: "0 0 60px" }}>
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.6} }
        .pop { animation: pop 0.35s cubic-bezier(.17,.89,.32,1.28); }
        @keyframes pop { from{transform:scale(.92);opacity:0} to{transform:scale(1);opacity:1} }
        .found-pulse { box-shadow: 0 0 0 0 #22c55e88; animation: glow 1s ease infinite; }
        @keyframes glow { 0%,100%{box-shadow:0 0 0 0 #22c55e44} 50%{box-shadow:0 0 24px 6px #22c55e55} }
      `}</style>

      {/* Header */}
      <header style={{ background: "linear-gradient(180deg,#0c1f3f,#060f1e)", borderBottom: "1px solid #1a3050", padding: "28px 24px 0", marginBottom: 0 }}>
        <div style={{ maxWidth: 1300, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", paddingBottom: 20 }}>
            <div style={{ fontSize: 38 }}>🌍</div>
            <div>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900, color: "#f1f5f9", letterSpacing: -0.5 }}>Busca de Países</h1>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#3d5a80" }}>Busca Linear vs Binária · Persistência de arquivos texto e binário</p>
            </div>
            <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {dataSource === "offline"  && <Tag color="#34d399" bg="#031a0e" border="#065f46">📂 Dados do arquivo</Tag>}
              {dataSource === "api"      && <Tag color="#60a5fa" bg="#0c1e40" border="#1e3a5f">🌐 Carregado da API</Tag>}
              {dataSource === "cache"    && <Tag color="#a3e635" bg="#0f1e00" border="#365314">⚡ Cache ({cacheInfo?.load_ms}ms)</Tag>}
              {dataSource === "builtin"  && <Tag color="#94a3b8" bg="#0f172a" border="#334155">📦 Dados embutidos</Tag>}
              <Tag color="#a78bfa" bg="#170e2e" border="#4c1d95">{allCountries.length} países</Tag>
              <button
                onClick={() => loadCountries(true)}
                title="Ignorar cache e buscar da API"
                style={{ padding: "5px 12px", borderRadius: 8, border: "1px solid #1e3a5f", background: "#0a1628", color: "#64748b", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                🔄 Atualizar da API
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", gap: 0, borderBottom: "none" }}>
            {[
              { key: "countries", label: "🌍 Países", badge: null },
              { key: "history",   label: "📋 Histórico", badge: historyCount > 0 ? historyCount : null },
            ].map(tab => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                style={{ padding: "12px 24px", border: "none", borderBottom: activeTab === tab.key ? "3px solid #60a5fa" : "3px solid transparent",
                  background: "transparent", color: activeTab === tab.key ? "#60a5fa" : "#3d5a80",
                  fontWeight: 800, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", gap: 8,
                  transition: "color 0.2s", borderRadius: "8px 8px 0 0" }}>
                {tab.label}
                {tab.badge != null && (
                  <span style={{ background: "#1d4ed8", color: "#fff", fontSize: 10, fontWeight: 900, padding: "1px 7px", borderRadius: 20 }}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1300, margin: "0 auto", padding: "20px 16px" }}>
        {activeTab === "history" ? (
          <HistoryPage />
        ) : (
          <>

        {/* ── PERSISTENCE PANEL ── */}
        <PersistencePanel allCountries={allCountries} onOfflineLoad={handleOfflineLoad}
          onSaved={() => { loadCountries(false); setHistoryCount(c => c + 1); }} />

        {/* ── CONTROLS ── */}
        <section style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 16, padding: 20, marginBottom: 20, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>

          {/* Sample size */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={labelStyle}>📊 Quantidade de países</label>
            <div style={{ display: "flex", gap: 6 }}>
              {SAMPLE_SIZES.map(s => (
                <button key={s} onClick={() => { setSampleSize(s); setQuery(""); setSteps([]); setCurrentStep(-1); setResult(null); setNotFound(false); setStats({ linear: null, binary: null }); setChartData([]); }}
                  style={{ padding: "9px 18px", borderRadius: 10, border: s === sampleSize ? "2px solid #60a5fa" : "1px solid #1e3a5f", background: s === sampleSize ? "#0c2a52" : "#0a1628", color: s === sampleSize ? "#60a5fa" : "#64748b", fontWeight: 800, fontSize: 15, cursor: "pointer" }}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Sort key */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={labelStyle}>🔑 Chave de busca</label>
            <select style={selectStyle} value={sortKey} onChange={e => { setSortKey(e.target.value); setSorted(false); setWorkingList(allCountries.slice(0, sampleSize)); setSteps([]); setCurrentStep(-1); setResult(null); setNotFound(false); }}>
              {SORT_KEYS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </div>

          {/* Query */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <label style={labelStyle}>🔍 Termo de busca</label>
            <input style={inputStyle}
              placeholder={sortKey === "name" ? "Ex: brazil, france, japan..." : "Ex: 50000000"}
              value={query}
              onChange={e => { setQuery(e.target.value); setSteps([]); setCurrentStep(-1); setResult(null); setNotFound(false); }}
            />
          </div>

          {/* Speed */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 190 }}>
            <label style={labelStyle}>⚡ Velocidade: <span style={{ color: "#60a5fa", fontWeight: 900 }}>{speed}ms</span>/passo</label>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 10, color: "#3d5a80" }}>Rápido</span>
              <input type="range" min={80} max={1600} step={80} value={speed} onChange={e => setSpeed(Number(e.target.value))} style={{ flex: 1, accentColor: "#60a5fa" }} />
              <span style={{ fontSize: 10, color: "#3d5a80" }}>Lento</span>
            </div>
          </div>

          {/* Buttons */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <button onClick={handleSort} style={{ ...btnBase, background: "#1e3a5f", color: "#93c5fd" }}>⇅ Ordenar</button>
            <button onClick={() => runSearch("linear")} disabled={!query.trim()}
              style={{ ...btnBase, background: "linear-gradient(135deg,#1d4ed8,#3b82f6)", color: "#fff", boxShadow: "0 4px 18px #1d4ed844" }}>
              🔍 Busca Linear
            </button>
            <div style={{ position: "relative" }}>
              <button onClick={() => sorted && runSearch("binary")} disabled={!sorted || !query.trim()}
                style={{ ...btnBase, background: sorted ? "linear-gradient(135deg,#059669,#10b981)" : "#0a1628", color: sorted ? "#fff" : "#1e3a5f", boxShadow: sorted ? "0 4px 18px #05966944" : "none", border: sorted ? "none" : "1px solid #1a3050", cursor: sorted ? "pointer" : "not-allowed" }}>
                🎯 Busca Binária {!sorted && "🔒"}
              </button>
              {!sorted && (
                <div style={{ position: "absolute", bottom: "115%", left: "50%", transform: "translateX(-50%)", background: "#1a0500", border: "1px solid #f97316", color: "#fed7aa", padding: "7px 14px", borderRadius: 8, fontSize: 11, whiteSpace: "nowrap", zIndex: 200, fontWeight: 700, pointerEvents: "none" }}>
                  ⚠️ Clique em "Ordenar" primeiro!
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SPOTLIGHT */}
        {step && (
          <section className="pop" style={{ background: "linear-gradient(135deg,#0d1f3c,#0a1628)", border: "1px solid #1a3050", borderRadius: 16, padding: "16px 24px", marginBottom: 16, display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: 10, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 8 }}>👁️ Comparando agora</div>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <img src={step.country?.flag} alt="" style={{ height: 60, width: 96, objectFit: "cover", borderRadius: 8, border: "2px solid #1a3050", boxShadow: "0 4px 20px #00000088" }} onError={e => e.target.style.display = "none"} />
                <div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#f1f5f9" }}>{step.country?.name}</div>
                  <div style={{ fontSize: 11, color: "#3d5a80", marginTop: 2 }}>índice #{step.current} · {step.country?.region}</div>
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", flex: 1 }}>
              {activeAlgo === "binary" && (
                <>
                  <Pill label="LOW" value={step.low} color="#a78bfa" />
                  <Pill label="MID" value={step.mid} color="#fbbf24" />
                  <Pill label="HIGH" value={step.high} color="#f472b6" />
                  {step.direction && (
                    <div style={{ padding: "8px 16px", background: step.direction === "right" ? "#052e16" : "#1a0505", border: `1px solid ${step.direction === "right" ? "#22c55e" : "#ef4444"}`, borderRadius: 10, fontSize: 14, fontWeight: 800, color: step.direction === "right" ? "#22c55e" : "#f87171" }}>
                      {step.direction === "right" ? "→ buscar à direita" : "← buscar à esquerda"}
                    </div>
                  )}
                </>
              )}
              {activeAlgo === "linear" && <Pill label="ÍNDICE i" value={step.current} color="#60a5fa" />}
              <Pill label="COMPARAÇÕES" value={step.comparisons} color="#34d399" />
              {step.found && <div style={{ fontSize: 22, fontWeight: 900, color: "#22c55e", animation: "pulse 0.6s ease infinite" }}>✅ ENCONTRADO!</div>}
            </div>
          </section>
        )}

        {/* RESULT */}
        {result && (
          <section className="pop found-pulse" style={{ background: "linear-gradient(135deg,#031a0e,#052e16)", border: "2px solid #22c55e", borderRadius: 16, padding: "20px 28px", marginBottom: 16, display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
            <img src={result.flag} alt="" style={{ height: 84, width: 136, objectFit: "cover", borderRadius: 10, border: "3px solid #22c55e", boxShadow: "0 0 36px #22c55e88" }} onError={e => e.target.style.display = "none"} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, color: "#22c55e", fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.5 }}>✅ País encontrado!</div>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#fff", margin: "4px 0 6px" }}>{result.name}</div>
              <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 13, color: "#6ee7b7" }}>
                <span>👥 {result.population?.toLocaleString("pt-BR")}</span>
                <span>📐 {result.area ? result.area.toLocaleString("pt-BR") + " km²" : "—"}</span>
                <span>🏙️ {result.density} hab/km²</span>
                <span>🌍 {result.region}</span>
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 11, color: "#3d5a80" }}>Comparações usadas</div>
              <div style={{ fontSize: 42, fontWeight: 900, color: "#22c55e", lineHeight: 1 }}>{stats[activeAlgo]}</div>
            </div>
          </section>
        )}

        {notFound && (
          <div className="pop" style={{ background: "#150505", border: "2px solid #ef4444", borderRadius: 14, padding: "16px 24px", marginBottom: 16, color: "#fca5a5", fontWeight: 700, fontSize: 15 }}>
            ❌ "{query}" não encontrado após <strong>{stats[activeAlgo]}</strong> comparações.
          </div>
        )}

        {/* PLAYBACK */}
        {steps.length > 0 && (
          <section style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 14, padding: "14px 20px", marginBottom: 18, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <button onClick={stepBck} disabled={currentStep <= 0} style={btnPlaySmall}>⏮</button>
            {isPlaying
              ? <button onClick={pause} style={{ ...btnPlaySmall, background: "#7c3aed", color: "#e9d5ff", border: "none" }}>⏸ Pausar</button>
              : <button onClick={resume} disabled={currentStep >= steps.length - 1} style={{ ...btnPlaySmall, background: "#1d4ed8", color: "#fff", border: "none" }}>▶ Continuar</button>
            }
            <button onClick={stepFwd} disabled={currentStep >= steps.length - 1} style={btnPlaySmall}>⏭</button>
            <div style={{ flex: 1, height: 7, background: "#1a3050", borderRadius: 4, overflow: "hidden", minWidth: 100 }}>
              <div style={{ height: "100%", width: `${progress}%`, background: "linear-gradient(90deg,#60a5fa,#34d399)", borderRadius: 4, transition: "width 0.3s" }} />
            </div>
            <span style={{ color: "#3d5a80", fontSize: 13, whiteSpace: "nowrap" }}>
              Passo <strong style={{ color: "#e2e8f0" }}>{Math.max(currentStep + 1, 0)}</strong> / {steps.length}
            </span>
          </section>
        )}

        {/* SIDE PANELS */}
        {(steps.length > 0 || stats.linear != null || stats.binary != null || chartData.length > 0) && (
          <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: 16, marginBottom: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {steps.length > 0 && (
                <div style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 14, padding: 18, fontFamily: "monospace" }}>
                  <div style={sectionLabel}>{activeAlgo === "linear" ? "🔍 Pseudocódigo Linear" : "🎯 Pseudocódigo Binária"}</div>
                  {PSEUDOCODE[activeAlgo].map((line, i) => (
                    <div key={i} style={{ display: "flex", gap: 8, padding: "4px 8px", borderRadius: 6, fontSize: 12, color: i === pseudoLine ? "#fff" : "#3d5a80", background: i === pseudoLine ? "#1d4ed8" : "transparent", fontWeight: i === pseudoLine ? 800 : 400, transition: "all 0.2s", marginBottom: 2 }}>
                      <span style={{ minWidth: 16, color: i === pseudoLine ? "#93c5fd" : "#1a3050" }}>{i + 1}</span>
                      <span>{line}</span>
                    </div>
                  ))}
                </div>
              )}
              {(stats.linear != null || stats.binary != null) && (
                <div style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 14, padding: 18 }}>
                  <div style={sectionLabel}>📈 Comparações</div>
                  {stats.linear != null && <StatRow label="🔍 Linear" value={stats.linear} color="#60a5fa" />}
                  {stats.binary != null && <StatRow label="🎯 Binária" value={stats.binary} color="#34d399" />}
                  {stats.linear != null && stats.binary != null && (
                    <div style={{ marginTop: 12, padding: "10px 12px", background: "#0a1628", borderRadius: 8, fontSize: 12, color: "#fbbf24" }}>
                      {stats.linear > stats.binary ? `💡 Binária usou ${stats.linear - stats.binary} comparações a menos!`
                        : stats.binary > stats.linear ? `💡 Linear foi mais eficiente aqui.`
                        : "💡 Mesma eficiência neste caso."}
                    </div>
                  )}
                  <button onClick={generateChart} disabled={loadingChart || !query.trim()}
                    style={{ ...btnBase, marginTop: 12, width: "100%", background: "#4c1d95", color: "#e9d5ff", fontSize: 12, padding: "9px" }}>
                    {loadingChart ? "⏳ Calculando..." : "📊 Gerar gráfico comparativo"}
                  </button>
                </div>
              )}
            </div>

            {chartData.length > 0 ? (
              <div style={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 14, padding: 20 }}>
                <div style={sectionLabel}>📊 Crescimento de Comparações por Tamanho</div>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={chartData} margin={{ bottom: 24, right: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1a3050" />
                    <XAxis dataKey="size" stroke="#3d5a80" fontSize={12} label={{ value: "N° países", position: "insideBottom", offset: -14, fill: "#3d5a80", fontSize: 11 }} />
                    <YAxis stroke="#3d5a80" fontSize={12} />
                    <Tooltip contentStyle={{ background: "#0d1f3c", border: "1px solid #1a3050", borderRadius: 8, fontSize: 12 }} />
                    <Legend verticalAlign="top" wrapperStyle={{ fontSize: 12, paddingBottom: 8 }} />
                    <Line type="monotone" dataKey="linear" stroke="#60a5fa" strokeWidth={2.5} name="Linear" dot={{ r: 5 }} activeDot={{ r: 7 }} />
                    <Line type="monotone" dataKey="binary" stroke="#34d399" strokeWidth={2.5} name="Binária" dot={{ r: 5 }} activeDot={{ r: 7 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div style={{ background: "#0d1f3c", border: "1px dashed #1a3050", borderRadius: 14, padding: 20, display: "flex", alignItems: "center", justifyContent: "center", color: "#1a3050", fontSize: 14 }}>
                Execute uma busca e clique em "Gerar gráfico comparativo"
              </div>
            )}
          </div>
        )}

        {/* LEGEND */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          {[
            ["current",   "#60a5fa", "Verificando (Linear)"],
            ["mid",       "#fbbf24", "MID (Binária)"],
            ["low",       "#a78bfa", "LOW"],
            ["high",      "#f472b6", "HIGH"],
            ["found",     "#22c55e", "ENCONTRADO! ✅"],
            ["checked",   "#334155", "Já verificado"],
            ["discarded", "#1e293b", "Descartado"],
          ].map(([key, color, label]) => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 12px", background: "#0d1f3c", border: `1px solid ${color}33`, borderRadius: 20 }}>
              <div style={{ width: 9, height: 9, borderRadius: "50%", background: color }} />
              <span style={{ fontSize: 11, color: "#64748b" }}>{label}</span>
            </div>
          ))}
        </div>

        {/* COUNTRY GRID */}
        <section>
          <div style={{ fontSize: 13, color: "#3d5a80", fontWeight: 600, marginBottom: 12 }}>
            Exibindo {workingList.length} países {sorted ? `· ordenados por ${SORT_KEYS.find(k => k.value === sortKey)?.label}` : "· clique em Ordenar para ativar a busca binária"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))", gap: 10 }}>
            {workingList.map((c, i) => {
              const state = getCardState(i);
              const cs = cardColors[state] || cardColors.idle;
              const isActive = ["found","mid","current","low","high"].includes(state);
              const accentColor = cs.border.split(" ")[2] || "#1e3a5f";
              return (
                <div id={`card-${i}`} key={(c.code || c.name) + i}
                  className={`card ${state === "found" ? "found-pulse" : ""}`}
                  style={{ background: cs.bg, border: cs.border, borderRadius: 14, padding: "10px 8px", boxShadow: cs.shadow, opacity: cs.opacity, filter: cs.filter, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, position: "relative" }}>
                  <div style={{ position: "absolute", top: 5, left: 7, background: "#0a162899", color: "#3d5a80", fontSize: 9, fontWeight: 700, padding: "1px 5px", borderRadius: 4 }}>#{i}</div>
                  <div style={{ width: "100%", height: 82, borderRadius: 8, overflow: "hidden", border: `2px solid ${isActive ? accentColor : "#1a3050"}`, position: "relative", flexShrink: 0 }}>
                    {c.flag
                      ? <img src={c.flag} alt={c.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} loading="lazy" />
                      : <div style={{ width: "100%", height: "100%", background: "#0a1628", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28 }}>🏳️</div>
                    }
                    {isActive && <div style={{ position: "absolute", inset: 0, background: `${accentColor}22`, pointerEvents: "none" }} />}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 800, color: "#e2e8f0", textAlign: "center", lineHeight: 1.3, width: "100%" }}>{c.name}</div>
                  <div style={{ fontSize: 9, color: "#3d5a80", textAlign: "center" }}>👥 {(c.population || 0).toLocaleString("pt-BR")}</div>
                  <div style={{ fontSize: 9, color: "#3d5a80", textAlign: "center" }}>📐 {c.area ? c.area.toLocaleString("pt-BR") + " km²" : "—"}</div>
                  <div style={{ display: "flex", gap: 3, flexWrap: "wrap", justifyContent: "center", minHeight: 16 }}>
                    {step && activeAlgo === "binary" && step.mid === i   && <Badge label="MID"    color="#fbbf24" />}
                    {step && activeAlgo === "binary" && step.low === i   && <Badge label="LOW"    color="#a78bfa" />}
                    {step && activeAlgo === "binary" && step.high === i  && <Badge label="HIGH"   color="#f472b6" />}
                    {step && activeAlgo === "linear" && step.current === i && !step.found && <Badge label={`i=${i}`} color="#60a5fa" />}
                    {state === "found" && <Badge label="✅ ACHEI!" color="#22c55e" />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        </>
        )}
      </main>
    </div>
  );
}

function Tag({ color, bg, border, children }) {
  return <span style={{ background: bg, border: `1px solid ${border}`, color, padding: "4px 12px", borderRadius: 20, fontSize: 11, fontWeight: 700 }}>{children}</span>;
}
function Pill({ label, value, color }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", background: `${color}15`, border: `1px solid ${color}44`, borderRadius: 10, padding: "8px 14px", minWidth: 60 }}>
      <span style={{ fontSize: 9, color, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>
      <span style={{ fontSize: 24, fontWeight: 900, color, lineHeight: 1.1 }}>{value}</span>
    </div>
  );
}
function StatRow({ label, value, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #1a3050" }}>
      <span style={{ fontSize: 13, color: "#64748b" }}>{label}</span>
      <strong style={{ fontSize: 22, color }}>{value}</strong>
    </div>
  );
}
function Badge({ label, color }) {
  return <span style={{ background: color, color: "#000", fontSize: 8, padding: "2px 6px", borderRadius: 4, fontWeight: 900, letterSpacing: 0.5 }}>{label}</span>;
}

const labelStyle    = { fontSize: 10, color: "#3d5a80", fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.2 };
const sectionLabel  = { fontSize: 10, color: "#3d5a80", fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 12 };
const selectStyle   = { background: "#0a1628", border: "1px solid #1a3050", color: "#e2e8f0", padding: "9px 14px", borderRadius: 10, fontSize: 14, minWidth: 175, cursor: "pointer" };
const inputStyle    = { background: "#0a1628", border: "1px solid #1a3050", color: "#e2e8f0", padding: "9px 14px", borderRadius: 10, fontSize: 14, minWidth: 220 };
const btnBase       = { padding: "10px 20px", borderRadius: 10, border: "none", fontWeight: 800, fontSize: 14, cursor: "pointer" };
const btnPlaySmall  = { padding: "8px 14px", borderRadius: 8, border: "1px solid #1a3050", background: "#0a1628", color: "#93c5fd", fontSize: 13, fontWeight: 700, cursor: "pointer" };

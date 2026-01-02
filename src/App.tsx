import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Send, Settings, Share2, Info, X, ZoomIn, ZoomOut, AlertCircle, Loader2, Trash2, Eye, History, Clock } from 'lucide-react';

interface Node {
  id: string;
  label: string;
  type: 'concept' | 'intermediate';
  x?: number;
  y?: number;
}

interface Edge {
  source: string;
  target: string;
  label: string;
  type: 'positive' | 'negative' | 'neutral';
}

interface GraphData {
  nodes: Node[];
  edges: Edge[];
  summary: string;
}

interface HistoryItem {
  id: string;
  timestamp: number;
  conceptA: string;
  conceptB: string;
  graphData: GraphData;
}

const DEFAULT_API_KEY = ""; 

const generatePrompt = (conceptA: string, conceptB: string) => `
Analyze the causal or conceptual relationship between "${conceptA}" and "${conceptB}".
Construct a directional graph that explains how A influences B (or vice versa), including 1 to 3 intermediate steps if necessary.

Return ONLY raw JSON (no markdown formatting) with this structure:
{
  "nodes": [
    { "id": "1", "label": "${conceptA}", "type": "concept" },
    { "id": "...", "label": "...", "type": "intermediate" },
    { "id": "N", "label": "${conceptB}", "type": "concept" }
  ],
  "edges": [
    { "source": "1", "target": "2", "label": "increases", "type": "positive" }
  ],
  "summary": "A concise paragraph explaining the dynamic."
}
Rules:
1. Keep node labels short (1-3 words).
2. Edge types should be 'positive' (reinforces), 'negative' (diminishes), or 'neutral'.
3. Ensure the graph is connected.
`;

const Modal = ({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-700">
        <div className="flex justify-between items-center p-4 border-b border-slate-100 dark:border-slate-700">
          <h3 className="font-semibold text-lg text-slate-800 dark:text-slate-100">{title}</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
            <X size={20} />
          </button>
        </div>
        <div className="p-4">
          {children}
        </div>
      </div>
    </div>
  );
};

const GraphVisualizer = ({ data }: { data: GraphData }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });

  const layoutNodes = useMemo(() => {
    if (!data.nodes.length) return [];
    const width = 800;
    const height = 400;
    const padding = 100;
    
    const processedNodes = data.nodes.map((node, index) => {
      const x = padding + (index * ((width - padding * 2) / (data.nodes.length - 1 || 1)));
      const y = height / 2 + (index % 2 === 0 ? -30 : 30) * (index > 0 && index < data.nodes.length - 1 ? 1 : 0);
      return { ...node, x, y };
    });

    return processedNodes;
  }, [data]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const scale = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.1, Math.min(3, z * scale)));
  };

  const startPan = (e: React.MouseEvent) => {
    setDragging(true);
    setLastPos({ x: e.clientX, y: e.clientY });
  };

  const doPan = (e: React.MouseEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastPos.x;
    const dy = e.clientY - lastPos.y;
    setPan(p => ({ x: p.x + dx, y: p.y + dy }));
    setLastPos({ x: e.clientX, y: e.clientY });
  };

  const endPan = () => setDragging(false);

  return (
    <div className="relative w-full h-96 bg-slate-50 dark:bg-slate-900 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-move">
       <div className="absolute top-4 right-4 flex gap-2 z-10">
         <button onClick={() => setZoom(z => z + 0.1)} className="p-2 bg-white dark:bg-slate-800 rounded shadow hover:bg-slate-50"><ZoomIn size={16} /></button>
         <button onClick={() => setZoom(z => Math.max(0.1, z - 0.1))} className="p-2 bg-white dark:bg-slate-800 rounded shadow hover:bg-slate-50"><ZoomOut size={16} /></button>
       </div>

      <svg 
        ref={svgRef}
        width="100%" 
        height="100%" 
        onWheel={handleWheel}
        onMouseDown={startPan}
        onMouseMove={doPan}
        onMouseUp={endPan}
        onMouseLeave={endPan}
        className="touch-none"
      >
        <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
          {data.edges.map((edge, i) => {
            const startNode = layoutNodes.find(n => n.id === edge.source);
            const endNode = layoutNodes.find(n => n.id === edge.target);
            if (!startNode || !endNode) return null;

            const midX = (startNode.x! + endNode.x!) / 2;
            const midY = (startNode.y! + endNode.y!) / 2 - 20;

            const color = edge.type === 'positive' ? '#10b981' : edge.type === 'negative' ? '#ef4444' : '#64748b';

            return (
              <g key={`edge-${i}`}>
                <defs>
                  <marker id={`arrow-${i}`} markerWidth="10" markerHeight="7" refX="28" refY="3.5" orient="auto">
                    <polygon points="0 0, 10 3.5, 0 7" fill={color} />
                  </marker>
                </defs>
                <line 
                  x1={startNode.x} y1={startNode.y} 
                  x2={endNode.x} y2={endNode.y} 
                  stroke={color} 
                  strokeWidth="2" 
                  markerEnd={`url(#arrow-${i})`}
                  opacity="0.6"
                />
                <rect x={midX - 40} y={midY - 10} width="80" height="20" rx="4" fill="white" className="dark:fill-slate-800" stroke={color} strokeWidth="1" />
                <text x={midX} y={midY + 4} textAnchor="middle" fontSize="10" fill={color} fontWeight="bold">
                  {edge.label}
                </text>
              </g>
            );
          })}

          {layoutNodes.map((node) => (
            <g key={node.id} transform={`translate(${node.x},${node.y})`}>
              <circle 
                r="24" 
                fill={node.type === 'concept' ? '#3b82f6' : '#94a3b8'} 
                className="shadow-lg drop-shadow-md"
                stroke="white"
                strokeWidth="2"
              />
              <text 
                y="40" 
                textAnchor="middle" 
                className="text-xs font-semibold fill-slate-700 dark:fill-slate-200 pointer-events-none select-none"
                style={{ textShadow: '0px 1px 2px rgba(255,255,255,0.5)' }}
              >
                {node.label}
              </text>
              <text y="5" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold" pointerEvents="none">
                {node.label.substring(0,2).toUpperCase()}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
};

export default function App() {
  const [conceptA, setConceptA] = useState('');
  const [conceptB, setConceptB] = useState('');
  const [loading, setLoading] = useState(false);
  const [graphData, setGraphData] = useState<GraphData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState(DEFAULT_API_KEY);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('concept_connector_history');
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('concept_connector_history', JSON.stringify(history));
  }, [history]);

  const loadDemoData = () => {
    const demoData = {
      nodes: [
        { id: "1", label: "Money Printing", type: "concept" },
        { id: "2", label: "Money Supply", type: "intermediate" },
        { id: "3", label: "Currency Value", type: "intermediate" },
        { id: "4", label: "Asset Prices", type: "intermediate" },
        { id: "5", label: "House Affordability", type: "concept" }
      ],
      edges: [
        { source: "1", target: "2", label: "increases", type: "positive" },
        { source: "2", target: "3", label: "dilutes", type: "negative" },
        { source: "2", target: "4", label: "inflates", type: "positive" },
        { source: "4", target: "5", label: "decreases", type: "negative" }
      ],
      summary: "When central banks print more money, the money supply increases. This often leads to inflation of asset prices (like real estate) as more currency chases limited assets. Simultaneously, the purchasing power of the currency may drop. The result is often reduced housing affordability for those whose wages do not keep pace with asset inflation."
    };
    setGraphData(demoData as GraphData);
    return demoData;
  };

  const handleAnalyze = async () => {
    if (!conceptA || !conceptB) return;
    setError(null);
    setLoading(true);

    try {
      if (!apiKey) {
        await new Promise(resolve => setTimeout(resolve, 1500));
        if ((conceptA.toLowerCase().includes("money") && conceptB.toLowerCase().includes("house")) ||
            (conceptA.toLowerCase().includes("house") && conceptB.toLowerCase().includes("money"))) {
          const data = loadDemoData();
          setLoading(false);
          setHistory(prev => [{
            id: Date.now().toString(),
            timestamp: Date.now(),
            conceptA: "Money Printing",
            conceptB: "House Affordability",
            graphData: data as GraphData
          }, ...prev]);
          return;
        }
        throw new Error("API Key required for custom concepts. Please add your Gemini API Key in settings, or try 'Money Printing' and 'House Affordability' for a demo.");
      }

      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: generatePrompt(conceptA, conceptB) }] }]
        })
      });

      if (!response.ok) throw new Error("Failed to fetch from Gemini API");

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("No response generated.");
      const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsedData = JSON.parse(jsonStr);
      setGraphData(parsedData);
      const newItem: HistoryItem = {
        id: Date.now().toString(),
        timestamp: Date.now(),
        conceptA,
        conceptB,
        graphData: parsedData
      };
      setHistory(prev => [newItem, ...prev]);

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadHistoryItem = (item: HistoryItem) => {
    setConceptA(item.conceptA);
    setConceptB(item.conceptB);
    setGraphData(item.graphData);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteHistoryItem = (id: string) => {
    setHistory(prev => prev.filter(item => item.id !== id));
  };

  const clearHistory = () => {
    if (confirm('Are you sure you want to clear all history?')) {
      setHistory([]);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-4 sticky top-0 z-20">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Share2 className="text-blue-600" />
            <h1 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              ConceptConnector
            </h1>
          </div>
          <button 
            onClick={() => setIsSettingsOpen(true)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
          >
            <Settings size={20} className="text-slate-500" />
          </button>
        </div>
      </header>
      <main className="max-w-4xl mx-auto p-4 md:p-8 space-y-8">
        <section className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 md:p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-semibold mb-2">Find the hidden connection</h2>
            <p className="text-slate-500 dark:text-slate-400">
              Enter two seemingly unrelated concepts and let AI reveal the web of causality between them.
            </p>
          </div>
          <div className="flex flex-col md:flex-row gap-4 items-center">
            <div className="w-full relative group">
              <label className="absolute -top-2.5 left-4 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-blue-600">Concept A</label>
              <input 
                type="text" 
                value={conceptA}
                onChange={(e) => setConceptA(e.target.value)}
                placeholder="e.g., Money Printing"
                className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-blue-500 outline-none transition-all placeholder:text-slate-400"
              />
            </div>
            <div className="hidden md:flex text-slate-300">
              <svg width="40" height="20" viewBox="0 0 40 20">
                <path d="M0,10 L40,10 M35,5 L40,10 L35,15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div className="w-full relative group">
              <label className="absolute -top-2.5 left-4 bg-white dark:bg-slate-900 px-2 text-xs font-medium text-purple-600">Concept B</label>
              <input 
                type="text" 
                value={conceptB}
                onChange={(e) => setConceptB(e.target.value)}
                placeholder="e.g., House Affordability"
                className="w-full p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400"
              />
            </div>
          </div>
          <button 
            onClick={handleAnalyze}
            disabled={loading || !conceptA || !conceptB}
            className="mt-8 w-full bg-slate-900 dark:bg-blue-600 text-white p-4 rounded-xl font-semibold hover:bg-slate-800 dark:hover:bg-blue-700 transition-all flex justify-center items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-900/10"
          >
            {loading ? <Loader2 className="animate-spin" /> : <Send size={18} />}
            {loading ? "Analyzing Neural Pathways..." : "Reveal Connection"}
          </button>
          {!apiKey && (
            <p className="text-xs text-center mt-4 text-amber-600 bg-amber-50 dark:bg-amber-900/20 py-2 rounded">
              <Info size={12} className="inline mr-1"/>
              Using Demo Mode. Add API Key in settings for unlimited custom concepts.
            </p>
          )}
          {error && (
             <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 rounded-lg text-sm flex items-center gap-2">
               <AlertCircle size={16} />
               {error}
             </div>
          )}
        </section>
        {graphData && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <section className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                <h3 className="font-semibold text-slate-700 dark:text-slate-200">Relationship Map</h3>
                <span className="text-xs text-slate-400">Interactive Canvas</span>
              </div>
              <GraphVisualizer data={graphData} />
            </section>
            <section className="bg-indigo-50 dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-indigo-100 dark:border-slate-800">
              <div className="flex gap-4 items-start">
                <div className="p-3 bg-white dark:bg-slate-800 rounded-lg shadow-sm text-indigo-600 dark:text-indigo-400">
                   <Info size={24} />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-slate-900 dark:text-slate-100 mb-2">AI Analysis</h3>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {graphData.summary}
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
        {history.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-700">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
              <div className="flex items-center gap-2">
                <History className="text-slate-500" size={20} />
                <h3 className="font-semibold text-slate-700 dark:text-slate-200">Analysis History</h3>
              </div>
              <button 
                onClick={clearHistory}
                className="text-xs text-red-500 hover:text-red-700 font-medium px-2 py-1 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
              >
                Clear All
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600 dark:text-slate-300">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs uppercase font-semibold text-slate-500">
                  <tr>
                    <th className="px-6 py-4">Time</th>
                    <th className="px-6 py-4">Concepts</th>
                    <th className="px-6 py-4">Summary</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group">
                      <td className="px-6 py-4 whitespace-nowrap text-slate-400 text-xs">
                        <div className="flex items-center gap-1">
                          <Clock size={12} />
                          {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-blue-600">{item.conceptA}</span>
                          <span className="text-xs text-slate-400">vs</span>
                          <span className="font-medium text-purple-600">{item.conceptB}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 max-w-xs truncate" title={item.graphData.summary}>
                        {item.graphData.summary}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => loadHistoryItem(item)}
                            className="p-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                            title="View Analysis"
                          >
                            <Eye size={16} />
                          </button>
                          <button 
                            onClick={() => deleteHistoryItem(item.id)}
                            className="p-2 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
      <Modal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} title="Settings">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Gemini API Key</label>
            <input 
              type="password" 
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full p-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <p className="text-xs text-slate-500 mt-1">
              Required for live analysis. Your key is stored locally in memory only.
            </p>
          </div>
          <div className="flex justify-end pt-2">
            <button 
              onClick={() => setIsSettingsOpen(false)}
              className="px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-lg hover:opacity-90 transition-opacity text-sm font-medium"
            >
              Save & Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

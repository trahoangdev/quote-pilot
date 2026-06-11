"use client";

import { useState, useEffect } from "react";

// API Config
const API_BASE = "http://localhost:5000/api";
const PDF_BASE = "http://localhost:5000";

interface Inquiry {
  id: string;
  clientName: string;
  clientEmail: string;
  rawQuery: string;
  status: 'pending_analysis' | 'clarification_needed' | 'pending_approval' | 'approved' | 'rejected';
  extractedRequirements?: {
    title: string;
    projectSummary: string;
    budget: number | null;
    deadline: string | null;
  };
  quote?: {
    breakdown: Array<{
      serviceId: string;
      name: string;
      hours: number;
      hourlyRate: number;
      subtotal: number;
      rationale: string;
    }>;
    grossTotal: number;
    discount: number;
    discountAmount: number;
    netTotal: number;
    proposalSummary: string;
    pdfPath: string | null;
    emailDraft: string | null;
  };
  telegramMessageId?: number | boolean;
  auditLog: Array<{
    timestamp: string;
    event: string;
  }>;
}

interface Stats {
  total: number;
  pendingAnalysis: number;
  pendingApproval: number;
  approved: number;
  rejected: number;
  totalPipelineValue: number;
  crmCount: number;
}

interface CRMDeal {
  inquiryId: string;
  title: string;
  clientName: string;
  clientEmail: string;
  value: number;
  stage: string;
  syncedAt: string;
}

export default function Home() {
  // Application State
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    pendingAnalysis: 0,
    pendingApproval: 0,
    approved: 0,
    rejected: 0,
    totalPipelineValue: 0,
    crmCount: 0
  });
  const [crmDeals, setCrmDeals] = useState<CRMDeal[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // New Inquiry Form State
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [rawQuery, setRawQuery] = useState("");
  const [formSuccess, setFormSuccess] = useState(false);

  // Load Initial Data
  useEffect(() => {
    fetchData();
    // Poll data every 5 seconds for real-time Telegram updates
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [inqRes, statsRes, crmRes] = await Promise.all([
        fetch(`${API_BASE}/inquiries`),
        fetch(`${API_BASE}/stats`),
        fetch(`${API_BASE}/crm`)
      ]);
      const inqData = await inqRes.json();
      const statsData = await statsRes.json();
      const crmData = await crmRes.json();

      setInquiries(inqData);
      setStats(statsData);
      setCrmDeals(crmData);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !clientEmail || !rawQuery) return;
    setActionLoading(true);
    try {
      const response = await fetch(`${API_BASE}/inquiries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientName, clientEmail, rawQuery })
      });
      const data = await response.json();
      setInquiries(prev => [data, ...prev]);
      setSelectedInquiryId(data.id);
      setClientName("");
      setClientEmail("");
      setRawQuery("");
      setFormSuccess(true);
      setTimeout(() => setFormSuccess(false), 3000);
      fetchData();
    } catch (error) {
      console.error("Error creating inquiry:", error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAnalyzeInquiry = async (id: string) => {
    setAnalyzingId(id);
    try {
      const response = await fetch(`${API_BASE}/inquiries/${id}/analyze`, {
        method: "POST"
      });
      const updatedInq = await response.json();
      setInquiries(prev => prev.map(item => item.id === id ? updatedInq : item));
      fetchData();
    } catch (error) {
      console.error("Error analyzing inquiry:", error);
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleAction = async (id: string, action: 'approve' | 'reject' | 'clarify') => {
    setActionLoading(true);
    try {
      const response = await fetch(`${API_BASE}/inquiries/${id}/${action}`, {
        method: "POST"
      });
      const updatedInq = await response.json();
      setInquiries(prev => prev.map(item => item.id === id ? updatedInq : item));
      fetchData();
    } catch (error) {
      console.error(`Error performing ${action}:`, error);
    } finally {
      setActionLoading(false);
    }
  };

  // Pre-fill Template Helper
  const loadTemplate = (type: 'landing' | 'ecommerce' | 'migration') => {
    if (type === 'landing') {
      setClientName("James Anderson");
      setClientEmail("james@startupflow.co");
      setRawQuery("Hey, we are launching our SaaS next month and need a beautiful Landing Page. It should have a hero banner, client logos, features grid, pricing page, and integrates with Mailchimp for newsletters. Budget is $1,200. Can we get it done in 10 days?");
    } else if (type === 'ecommerce') {
      setClientName("Emily Taylor");
      setClientEmail("emily.taylor@vogueboutique.com");
      setRawQuery("Hello, we want to build an elegant online clothing boutique. We need a product catalog with category filters, a persistent shopping cart, checkout processing via Stripe, and user accounts so customers can see order history. Budget is $6,000, deadline 5 weeks.");
    } else if (type === 'migration') {
      setClientName("Robert Chen");
      setClientEmail("robert.chen@fintechcorp.cn");
      setRawQuery("Hello, we are planning to migrate our database to Alibaba Cloud. Need a secure setup with CI/CD pipelines.");
    }
  };

  const selectedInquiry = inquiries.find(i => i.id === selectedInquiryId);

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'pending_analysis': return '📥 Pending Analysis';
      case 'clarification_needed': return '✉️ Clarifying';
      case 'pending_approval': return '⏳ Awaiting Approval';
      case 'approved': return '✅ Approved';
      case 'rejected': return '❌ Rejected';
      default: return status;
    }
  };

  return (
    <div className="min-h-screen p-6 md:p-12 flex flex-col gap-8 max-w-7xl mx-auto">
      {/* HEADER */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[var(--border-color)] pb-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-sky-400 to-purple-500 bg-clip-text text-transparent flex items-center gap-2">
            ✈️ QuotePilot
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-1">
            AI-Powered Sales Engineering Agent • Qwen Cloud Infrastructure
          </p>
        </div>
        <div className="flex items-center gap-3 bg-emerald-950/30 border border-emerald-500/20 px-4 py-2 rounded-xl">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping"></span>
          <span className="text-emerald-400 text-xs font-semibold uppercase tracking-wider">🤖 Telegram Bot Active</span>
        </div>
      </header>

      {/* DASHBOARD STATS */}
      <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="glass-panel p-4 flex flex-col justify-between min-h-[100px]">
          <span className="text-xs text-[var(--text-secondary)] uppercase font-semibold">Total Inquiries</span>
          <span className="text-3xl font-bold">{stats.total}</span>
        </div>
        <div className="glass-panel p-4 flex flex-col justify-between min-h-[100px]">
          <span className="text-xs text-[var(--text-secondary)] uppercase font-semibold">Pending Analysis</span>
          <span className="text-3xl font-bold text-sky-400">{stats.pendingAnalysis}</span>
        </div>
        <div className="glass-panel p-4 flex flex-col justify-between min-h-[100px]">
          <span className="text-xs text-[var(--text-secondary)] uppercase font-semibold">Awaiting Approval</span>
          <span className="text-3xl font-bold text-amber-500">{stats.pendingApproval}</span>
        </div>
        <div className="glass-panel p-4 flex flex-col justify-between min-h-[100px]">
          <span className="text-xs text-[var(--text-secondary)] uppercase font-semibold">Approved Deals</span>
          <span className="text-3xl font-bold text-emerald-400">{stats.approved}</span>
        </div>
        <div className="glass-panel p-4 flex flex-col justify-between min-h-[100px] col-span-2 md:col-span-1">
          <span className="text-xs text-[var(--text-secondary)] uppercase font-semibold">Pipeline Value</span>
          <span className="text-3xl font-bold bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
            ${stats.totalPipelineValue.toLocaleString()}
          </span>
        </div>
      </section>

      {/* MAIN LAYOUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* LEFT COLUMN: SIMULATION & LIST (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          
          {/* SIMULATE CLIENT INQUIRY FORM */}
          <div className="glass-panel p-6 flex flex-col gap-4">
            <h3 className="text-lg font-bold text-sky-400 flex items-center gap-2">
              📝 Simulate Client Inquiry
            </h3>
            
            {/* Quick Templates */}
            <div className="flex flex-wrap gap-2 mb-2">
              <span className="text-xs text-[var(--text-secondary)] self-center mr-1">Templates:</span>
              <button 
                onClick={() => loadTemplate('landing')}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-300 px-2.5 py-1 rounded-md transition-colors"
              >
                SaaS Landing Page
              </button>
              <button 
                onClick={() => loadTemplate('ecommerce')}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-emerald-300 px-2.5 py-1 rounded-md transition-colors"
              >
                E-Commerce
              </button>
              <button 
                onClick={() => loadTemplate('migration')}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-purple-300 px-2.5 py-1 rounded-md transition-colors"
              >
                DB Migration (Vague)
              </button>
            </div>

            <form onSubmit={handleCreateInquiry} className="flex flex-col gap-3">
              <input 
                type="text" 
                placeholder="Client Name" 
                value={clientName}
                onChange={e => setClientName(e.target.value)}
                className="input-field w-full text-sm"
                required
              />
              <input 
                type="email" 
                placeholder="Client Email" 
                value={clientEmail}
                onChange={e => setClientEmail(e.target.value)}
                className="input-field w-full text-sm"
                required
              />
              <textarea 
                placeholder="Paste client inquiry email content here..." 
                value={rawQuery}
                onChange={e => setRawQuery(e.target.value)}
                className="input-field w-full min-h-[80px] text-sm resize-none"
                required
              />
              <button 
                type="submit" 
                disabled={actionLoading}
                className="btn-primary w-full text-sm py-2.5 flex justify-center items-center gap-2"
              >
                {actionLoading ? "Submitting..." : "Send Client Inquiry"}
              </button>
              {formSuccess && (
                <span className="text-xs text-emerald-400 font-semibold text-center animate-fade-in">
                  ✓ Inquiry submitted successfully!
                </span>
              )}
            </form>
          </div>

          {/* INBOX LIST */}
          <div className="glass-panel p-6 flex flex-col gap-4 flex-1">
            <h3 className="text-lg font-bold text-sky-400">
              📥 Client Inbox
            </h3>
            <div className="flex flex-col gap-3 overflow-y-auto max-h-[400px] pr-1">
              {loading ? (
                <div className="text-center text-xs text-[var(--text-secondary)] py-8">Loading inbox...</div>
              ) : inquiries.length === 0 ? (
                <div className="text-center text-xs text-[var(--text-secondary)] py-8">Inbox is empty. Submit a simulation above!</div>
              ) : (
                inquiries.map((inq) => (
                  <div 
                    key={inq.id}
                    onClick={() => setSelectedInquiryId(inq.id)}
                    className={`p-4 rounded-xl cursor-pointer border transition-all ${
                      selectedInquiryId === inq.id 
                        ? "bg-slate-800/80 border-sky-500 shadow-md shadow-sky-950/20" 
                        : "bg-slate-900/40 border-[var(--border-color)] hover:border-slate-700"
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <h4 className="font-bold text-sm truncate max-w-[150px]">{inq.clientName}</h4>
                      <span className={`badge-status badge-status-${inq.status}`}>
                        {getStatusLabel(inq.status)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {inq.rawQuery}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: DETAIL & ACTION PANE (7 cols) */}
        <div className="lg:col-span-7">
          <div className="glass-panel p-6 min-h-[600px] flex flex-col">
            {selectedInquiry ? (
              <div className="flex flex-col gap-6 flex-1">
                {/* Inquiry Title & Meta */}
                <div className="flex justify-between items-start border-b border-[var(--border-color)] pb-4">
                  <div>
                    <h2 className="text-xl font-bold">
                      {selectedInquiry.extractedRequirements?.title || "Evaluating Inquiry"}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      From: <span className="text-slate-300 font-semibold">{selectedInquiry.clientName}</span> ({selectedInquiry.clientEmail})
                    </p>
                  </div>
                  <span className={`badge-status badge-status-${selectedInquiry.status}`}>
                    {getStatusLabel(selectedInquiry.status)}
                  </span>
                </div>

                {/* Raw Client Email */}
                <div className="bg-slate-950/40 border border-[var(--border-color)] p-4 rounded-xl">
                  <span className="text-[10px] text-[var(--text-secondary)] uppercase font-bold tracking-wider block mb-2">📩 Raw Client Email:</span>
                  <blockquote className="text-sm text-slate-300 italic whitespace-pre-line pl-3 border-l-2 border-slate-600">
                    "{selectedInquiry.rawQuery}"
                  </blockquote>
                </div>

                {/* DYNAMIC PANE ACCORDING TO STATE */}
                
                {/* 1. Pending Analysis State */}
                {selectedInquiry.status === "pending_analysis" && (
                  <div className="flex-1 flex flex-col justify-center items-center gap-4 py-12">
                    <div className="w-16 h-16 rounded-full bg-sky-950/50 border border-sky-500/30 flex items-center justify-center text-3xl">
                      ⚡
                    </div>
                    <div className="text-center max-w-sm">
                      <h3 className="font-bold text-base mb-1">Trigger Autopilot Analysis</h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Let Qwen Cloud analyze this inquiry, match services, and estimate project hours.
                      </p>
                    </div>
                    <button
                      onClick={() => handleAnalyzeInquiry(selectedInquiry.id)}
                      disabled={analyzingId !== null}
                      className="btn-primary flex items-center gap-2.5 px-8"
                    >
                      {analyzingId === selectedInquiry.id ? (
                        <>
                          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                          Analyzing with Qwen...
                        </>
                      ) : (
                        "Run Qwen Autopilot"
                      )}
                    </button>
                  </div>
                )}

                {/* 2. Clarification Needed State */}
                {selectedInquiry.status === "clarification_needed" && (
                  <div className="flex-1 flex flex-col gap-4">
                    <div className="bg-purple-950/20 border border-purple-500/20 p-4 rounded-xl">
                      <h4 className="font-bold text-sm text-purple-400 mb-1">❓ Ambiguous Inquiry Detected</h4>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Qwen Cloud determined there is not enough information to estimate this project accurately.
                      </p>
                    </div>
                    
                    {/* Draft Email */}
                    <div className="flex-1 flex flex-col gap-2">
                      <span className="text-xs text-[var(--text-secondary)] font-bold">Draft Clarification Email:</span>
                      <textarea
                        readOnly
                        value={
                          // We mock this if it's the vague template
                          selectedInquiry.rawQuery.toLowerCase().includes('migrate') 
                          ? "Dear Client,\n\nThank you for reaching out to QuotePilot regarding your cloud migration. In order for our engineering team to provide a precise cost estimate, could you kindly clarify:\n\n1. What is the source database engine (e.g., MySQL, PostgreSQL) and approximate size?\n2. Which Alibaba Cloud database service are you targeting?\n3. What is the maximum acceptable downtime window for this migration?\n\nBest regards,\nQuotePilot Sales Team"
                          : "Dear Client,\n\nThanks for your inquiry. To help us build a precise proposal, could you clarify some key details like your expected timeline, required tech stack, and scope?\n\nBest regards,\nQuotePilot Sales Team"
                        }
                        className="input-field flex-1 font-mono text-xs p-3 min-h-[180px] bg-slate-950/60"
                      />
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(
                            selectedInquiry.rawQuery.toLowerCase().includes('migrate') 
                            ? "Dear Client,\n\nThank you for reaching out to QuotePilot regarding your cloud migration. In order for our engineering team to provide a precise cost estimate, could you kindly clarify:\n\n1. What is the source database engine (e.g., MySQL, PostgreSQL) and approximate size?\n2. Which Alibaba Cloud database service are you targeting?\n3. What is the maximum acceptable downtime window for this migration?\n\nBest regards,\nQuotePilot Sales Team"
                            : "Dear Client..."
                          );
                          alert("Draft copied to clipboard!");
                        }}
                        className="btn-secondary text-xs self-start"
                      >
                        📋 Copy Email Draft
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. Pending Approval, Approved, and Rejected States */}
                {(selectedInquiry.status === "pending_approval" || 
                  selectedInquiry.status === "approved" || 
                  selectedInquiry.status === "rejected") && selectedInquiry.quote && (
                  <div className="flex-1 flex flex-col gap-6">
                    
                    {/* Project Overview */}
                    <div>
                      <h4 className="text-xs text-[var(--text-secondary)] uppercase font-bold tracking-wider mb-2">📋 Scope Summary:</h4>
                      <p className="text-sm text-slate-300 bg-slate-900/40 border border-[var(--border-color)] p-4.5 rounded-xl leading-relaxed">
                        {selectedInquiry.quote.proposalSummary}
                      </p>
                    </div>

                    {/* Cost Breakdown Table */}
                    <div>
                      <h4 className="text-xs text-[var(--text-secondary)] uppercase font-bold tracking-wider mb-2">📊 Services & Hours Breakdown:</h4>
                      <div className="border border-[var(--border-color)] rounded-xl overflow-hidden bg-slate-900/20">
                        <table className="glass-table">
                          <thead>
                            <tr>
                              <th>Service</th>
                              <th className="text-right">Rate</th>
                              <th className="text-right">Hours</th>
                              <th className="text-right">Subtotal</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedInquiry.quote.breakdown.map((item, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/30">
                                <td>
                                  <span className="font-semibold block text-sm">{item.name}</span>
                                  <span className="text-[10px] text-[var(--text-secondary)] block mt-0.5 max-w-[280px] leading-tight">{item.rationale}</span>
                                </td>
                                <td className="text-right text-xs text-[var(--text-secondary)]">${item.hourlyRate}/hr</td>
                                <td className="text-right text-sm font-semibold">{item.hours} hrs</td>
                                <td className="text-right text-sm font-bold text-sky-400">${item.subtotal.toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Financial Totals */}
                    <div className="flex justify-end">
                      <div className="w-full md:w-72 bg-slate-950/40 border border-[var(--border-color)] rounded-xl p-4 flex flex-col gap-2.5">
                        <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                          <span>Gross Total:</span>
                          <span className="font-semibold text-slate-200">${selectedInquiry.quote.grossTotal.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                          <span>Discount Applied:</span>
                          <span className="font-semibold text-amber-500">
                            {selectedInquiry.quote.discount}% (-${selectedInquiry.quote.discountAmount.toLocaleString()})
                          </span>
                        </div>
                        <div className="border-t border-[var(--border-color)] pt-2 mt-0.5 flex justify-between text-sm">
                          <span className="font-bold text-slate-200">Net Total Cost:</span>
                          <span className="font-extrabold text-emerald-400">${selectedInquiry.quote.netTotal.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>

                    {/* Actions Panel */}
                    
                    {/* Awaiting Approval actions */}
                    {selectedInquiry.status === "pending_approval" && (
                      <div className="border-t border-[var(--border-color)] pt-5 flex flex-col gap-3">
                        <div className="bg-amber-950/10 border border-amber-500/10 px-4 py-3 rounded-xl flex items-center gap-3">
                          <span className="text-base">💬</span>
                          <p className="text-xs text-amber-400 leading-normal">
                            A notification card has been sent to the manager on **Telegram**. You can approve via Telegram buttons, or use the manual controls below.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-3">
                          <button
                            onClick={() => handleAction(selectedInquiry.id, 'approve')}
                            disabled={actionLoading}
                            className="btn-primary flex-1 text-sm flex justify-center items-center gap-2"
                          >
                            {actionLoading ? "Processing..." : "✅ Approve Proposal"}
                          </button>
                          <button
                            onClick={() => handleAction(selectedInquiry.id, 'reject')}
                            disabled={actionLoading}
                            className="btn-secondary text-sm flex justify-center items-center gap-2 text-rose-400 border-rose-500/20 hover:bg-rose-950/20"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => handleAction(selectedInquiry.id, 'clarify')}
                            disabled={actionLoading}
                            className="btn-secondary text-sm flex justify-center items-center gap-2 text-purple-400 border-purple-500/20 hover:bg-purple-950/20"
                          >
                            Ask Clarification
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Approved View with PDF and Email Draft */}
                    {selectedInquiry.status === "approved" && (
                      <div className="border-t border-[var(--border-color)] pt-5 flex flex-col gap-5">
                        <div className="flex justify-between items-center bg-emerald-950/20 border border-emerald-500/20 px-4 py-3 rounded-xl">
                          <span className="text-emerald-400 font-bold text-sm">✓ Quote Approved & Synced to CRM</span>
                          {selectedInquiry.quote.pdfPath && (
                            <a
                              href={`${PDF_BASE}${selectedInquiry.quote.pdfPath}`}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5"
                            >
                              📄 Open Proposal PDF
                            </a>
                          )}
                        </div>

                        {selectedInquiry.quote.emailDraft && (
                          <div className="flex flex-col gap-2">
                            <span className="text-xs text-[var(--text-secondary)] font-bold">Draft Email to Client:</span>
                            <textarea
                              readOnly
                              value={selectedInquiry.quote.emailDraft}
                              className="input-field font-mono text-xs p-3 min-h-[180px] bg-slate-950/60"
                            />
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(selectedInquiry.quote?.emailDraft || "");
                                alert("Email draft copied to clipboard!");
                              }}
                              className="btn-secondary text-xs self-start"
                            >
                              📋 Copy Email Body
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Rejected View */}
                    {selectedInquiry.status === "rejected" && (
                      <div className="border-t border-[var(--border-color)] pt-5">
                        <div className="bg-rose-950/20 border border-rose-500/20 px-4 py-3 rounded-xl text-rose-400 font-bold text-sm text-center">
                          ✗ Proposal rejected by manager. Deal closed.
                        </div>
                      </div>
                    )}

                  </div>
                )}

                {/* Audit Trail Timeline */}
                <div className="border-t border-[var(--border-color)] pt-5">
                  <h4 className="text-xs text-[var(--text-secondary)] uppercase font-bold tracking-wider mb-3">⏱ Audit Trail & History:</h4>
                  <div className="flex flex-col gap-2.5">
                    {selectedInquiry.auditLog.map((log, idx) => (
                      <div key={idx} className="flex gap-3 text-xs">
                        <span className="text-slate-500 font-mono shrink-0">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>
                        <span className="text-slate-300">
                          {log.event}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center text-center text-[var(--text-secondary)] gap-2">
                <span className="text-4xl">✈️</span>
                <p className="font-bold text-slate-300 text-sm">No Inquiry Selected</p>
                <p className="text-xs max-w-xs leading-normal">
                  Select an inquiry from the left inbox or use the simulation form to trigger the Autopilot workflow.
                </p>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* CRM Deals Sync simulation panel */}
      {crmDeals.length > 0 && (
        <section className="glass-panel p-6 mt-4">
          <h3 className="text-lg font-bold text-emerald-400 mb-4 flex items-center gap-2">
            🤝 Synced CRM Pipeline (Simulation)
          </h3>
          <div className="overflow-x-auto">
            <table className="glass-table">
              <thead>
                <tr>
                  <th>Project Name</th>
                  <th>Client</th>
                  <th>Value</th>
                  <th>Stage</th>
                  <th>Synced At</th>
                </tr>
              </thead>
              <tbody>
                {crmDeals.map((deal, idx) => (
                  <tr key={idx} className="hover:bg-slate-900/20">
                    <td className="font-semibold">{deal.title}</td>
                    <td>{deal.clientName} ({deal.clientEmail})</td>
                    <td className="font-bold text-emerald-400">${deal.value.toLocaleString()}</td>
                    <td>
                      <span className="bg-emerald-950/50 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-md uppercase">
                        {deal.stage}
                      </span>
                    </td>
                    <td className="text-xs text-[var(--text-secondary)]">
                      {new Date(deal.syncedAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

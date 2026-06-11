import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { 
  readDB, 
  writeDB, 
  getServices, 
  getInquiries, 
  getInquiryById, 
  updateInquiry,
  syncToCRM 
} from './services/db.js';
import { analyzeInquiry, draftProposalEmail } from './services/qwen.js';
import { generateProposalPDF } from './services/pdf.js';
import { sendApprovalRequest, startBot } from './services/telegram.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Serve static proposals folder
app.use('/proposals', express.static(path.join(__dirname, 'public/proposals')));

// API: Get Service Catalog
app.get('/api/services', (req, res) => {
  try {
    const services = getServices();
    res.json(services);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get All Inquiries
app.get('/api/inquiries', (req, res) => {
  try {
    const inquiries = getInquiries();
    res.json(inquiries);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get Inquiry Details
app.get('/api/inquiries/:id', (req, res) => {
  try {
    const inquiry = getInquiryById(req.params.id);
    if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });
    res.json(inquiry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Create a New Inquiry (Simulates form submission)
app.post('/api/inquiries', (req, res) => {
  try {
    const { clientName, clientEmail, rawQuery } = req.body;
    if (!clientName || !clientEmail || !rawQuery) {
      return res.status(400).json({ error: 'Missing clientName, clientEmail, or rawQuery' });
    }

    const db = readDB();
    const newInquiry = {
      id: `inq_${uuidv4().slice(0, 8)}`,
      clientName,
      clientEmail,
      rawQuery,
      status: 'pending_analysis',
      extractedRequirements: null,
      quote: null,
      auditLog: [
        {
          timestamp: new Date().toISOString(),
          event: 'Inquiry submitted by client.'
        }
      ]
    };

    db.inquiries.unshift(newInquiry);
    writeDB(db);

    res.status(201).json(newInquiry);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Analyze Inquiry via Qwen Cloud
app.post('/api/inquiries/:id/analyze', async (req, res) => {
  const { id } = req.params;
  try {
    const inquiry = getInquiryById(id);
    if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });

    const services = getServices();

    // 1. Call Qwen Cloud to analyze & extract requirements
    const analysis = await analyzeInquiry(inquiry.rawQuery, services);
    
    // 2. Process extracted details & calculate quote
    let quote = null;
    let nextStatus = 'clarification_needed';
    let auditMessage = '';

    if (!analysis.isAmbiguous) {
      const details = analysis.extractedDetails;
      const breakdown = details.modules.map(mod => {
        const service = services.find(s => s.id === mod.serviceId);
        const hourlyRate = service ? service.hourlyRate : 80;
        const subtotal = mod.estimatedHours * hourlyRate;
        return {
          serviceId: mod.serviceId,
          name: service ? service.name : mod.serviceId,
          hours: mod.estimatedHours,
          hourlyRate,
          subtotal,
          rationale: mod.rationale
        };
      });

      const grossTotal = breakdown.reduce((sum, item) => sum + item.subtotal, 0);
      
      // Calculate automated discount if client budget is stated and less than gross total
      let discount = 0;
      if (details.budget && grossTotal > details.budget) {
        // Offer a discount to match budget up to a max of 20%
        const diffPercent = Math.round(((grossTotal - details.budget) / grossTotal) * 100);
        discount = Math.min(diffPercent, 20); // Max 20% discount automated
      }

      const discountAmount = Math.round(grossTotal * (discount / 100));
      const netTotal = grossTotal - discountAmount;

      quote = {
        breakdown,
        grossTotal,
        discount,
        discountAmount,
        netTotal,
        proposalSummary: details.projectSummary,
        pdfPath: null,
        emailDraft: null
      };

      nextStatus = 'pending_approval';
      auditMessage = `Inquiry analyzed. Proposal drafted (Gross: $${grossTotal.toLocaleString()}, Net: $${netTotal.toLocaleString()}). Ready for manager review.`;
    } else {
      auditMessage = `Inquiry analyzed. Information was too ambiguous. Drafted request for clarification.`;
    }

    // 3. Update Database
    const updated = updateInquiry(id, {
      status: nextStatus,
      extractedRequirements: analysis.isAmbiguous ? null : analysis.extractedDetails,
      quote,
      auditLog: [
        {
          timestamp: new Date().toISOString(),
          event: auditMessage
        }
      ]
    });

    // 4. Send Telegram Approval Card if pending approval
    if (nextStatus === 'pending_approval' && quote) {
      const telegramMessageId = await sendApprovalRequest(updated, quote);
      if (telegramMessageId) {
        updateInquiry(id, {
          telegramMessageId,
          auditLog: [{
            timestamp: new Date().toISOString(),
            event: `Telegram approval notification sent (Message ID: ${telegramMessageId}).`
          }]
        });
      }
    }

    res.json(getInquiryById(id));
  } catch (error) {
    console.error('Error in analysis endpoint:', error);
    res.status(500).json({ error: error.message });
  }
});

// API: Manual Approve (Alternative to Telegram button)
app.post('/api/inquiries/:id/approve', async (req, res) => {
  const { id } = req.params;
  try {
    const inquiry = getInquiryById(id);
    if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });
    if (inquiry.status !== 'pending_approval') {
      return res.status(400).json({ error: `Cannot approve. Status is ${inquiry.status}` });
    }

    const pdfFileName = `proposal_${inquiry.id}.pdf`;
    const pdfPath = path.join(__dirname, 'public/proposals', pdfFileName);
    
    // Generate PDF
    await generateProposalPDF(inquiry, inquiry.quote, pdfPath);
    
    // Generate Email draft
    const emailDraft = await draftProposalEmail(inquiry.rawQuery, inquiry.extractedDetails, inquiry.quote);

    const pdfUrl = `/proposals/${pdfFileName}`;
    
    updateInquiry(id, {
      status: 'approved',
      quote: {
        ...inquiry.quote,
        pdfPath: pdfUrl,
        emailDraft: emailDraft
      },
      auditLog: [{
        timestamp: new Date().toISOString(),
        event: 'Proposal approved by manager via Dashboard UI. PDF and Email generated.'
      }]
    });

    syncToCRM({
      inquiryId: id,
      title: inquiry.extractedDetails.title,
      clientName: inquiry.clientName,
      clientEmail: inquiry.clientEmail,
      value: inquiry.quote.netTotal,
      stage: 'Proposal Approved'
    });

    res.json(getInquiryById(id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Manual Reject
app.post('/api/inquiries/:id/reject', (req, res) => {
  const { id } = req.params;
  try {
    const inquiry = getInquiryById(id);
    if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });

    updateInquiry(id, {
      status: 'rejected',
      auditLog: [{
        timestamp: new Date().toISOString(),
        event: 'Proposal rejected by manager via Dashboard UI.'
      }]
    });

    res.json(getInquiryById(id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Manual Request Clarification
app.post('/api/inquiries/:id/clarify', (req, res) => {
  const { id } = req.params;
  try {
    const inquiry = getInquiryById(id);
    if (!inquiry) return res.status(404).json({ error: 'Inquiry not found' });

    updateInquiry(id, {
      status: 'clarification_needed',
      auditLog: [{
        timestamp: new Date().toISOString(),
        event: 'Manager requested clarification from client.'
      }]
    });

    res.json(getInquiryById(id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get CRM Deals
app.get('/api/crm', (req, res) => {
  try {
    const db = readDB();
    res.json(db.crmDeals || []);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API: Get Dashboard Stats
app.get('/api/stats', (req, res) => {
  try {
    const db = readDB();
    const inquiries = db.inquiries || [];
    const crmDeals = db.crmDeals || [];

    const total = inquiries.length;
    const pendingAnalysis = inquiries.filter(i => i.status === 'pending_analysis').length;
    const pendingApproval = inquiries.filter(i => i.status === 'pending_approval').length;
    const approved = inquiries.filter(i => i.status === 'approved').length;
    const rejected = inquiries.filter(i => i.status === 'rejected').length;
    
    const totalPipelineValue = crmDeals.reduce((sum, deal) => sum + deal.value, 0);

    res.json({
      total,
      pendingAnalysis,
      pendingApproval,
      approved,
      rejected,
      totalPipelineValue,
      crmCount: crmDeals.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`QuotePilot API Server running on port ${PORT}`);
  
  // Start Telegram Bot
  startBot();
});

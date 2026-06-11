import { Telegraf, Markup } from 'telegraf';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { updateInquiry, getInquiryById, syncToCRM } from './db.js';
import { generateProposalPDF } from './pdf.js';
import { draftProposalEmail } from './qwen.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
let bot = null;
let activeChatId = process.env.TELEGRAM_CHAT_ID || null;

// Initialize Telegraf Bot
if (BOT_TOKEN) {
  bot = new Telegraf(BOT_TOKEN);
  console.log('Telegram Bot service initialized.');
} else {
  console.warn('TELEGRAM_BOT_TOKEN is not defined in environment variables. Telegram integration will be disabled.');
}

// Bot Command: /start
if (bot) {
  bot.start(async (ctx) => {
    activeChatId = ctx.chat.id.toString();
    console.log(`Telegram Bot started by user. Active Chat ID set to: ${activeChatId}`);
    
    // Save to env or dynamic memory/config
    await ctx.reply(
      `👋 Welcome to *QuotePilot Sales Autopilot Manager*!\n\n` +
      `Your Chat ID is: \`${activeChatId}\`.\n` +
      `I am now connected to QuotePilot! When new client inquiries require approval, you will receive them here.`,
      { parse_mode: 'Markdown' }
    );
  });

  // Handle Approve Action
  bot.action(/^approve_(.+)$/, async (ctx) => {
    const inquiryId = ctx.match[1];
    const inquiry = getInquiryById(inquiryId);
    
    if (!inquiry) {
      return ctx.answerCbQuery('Inquiry not found.');
    }
    
    if (inquiry.status !== 'pending_approval') {
      return ctx.answerCbQuery(`Cannot approve. Current status is ${inquiry.status}.`);
    }

    await ctx.answerCbQuery('Processing approval...');
    await ctx.editMessageText(`⏳ Processing approval and generating PDF for *${inquiry.extractedDetails.title}*...`, { parse_mode: 'Markdown' });

    try {
      const pdfFileName = `proposal_${inquiry.id}.pdf`;
      const pdfPath = path.join(__dirname, '../public/proposals', pdfFileName);
      
      // 1. Generate PDF
      await generateProposalPDF(inquiry, inquiry.quote, pdfPath);
      
      // 2. Draft Proposal Email via Qwen
      const emailDraft = await draftProposalEmail(inquiry.rawQuery, inquiry.extractedDetails, inquiry.quote);
      
      // 3. Update DB
      const pdfUrl = `/proposals/${pdfFileName}`;
      updateInquiry(inquiryId, {
        status: 'approved',
        quote: {
          ...inquiry.quote,
          pdfPath: pdfUrl,
          emailDraft: emailDraft
        },
        auditLog: [{
          timestamp: new Date().toISOString(),
          event: `Proposal approved by manager via Telegram. PDF generated.`
        }]
      });

      // 4. Sync to CRM Simulation
      syncToCRM({
        inquiryId: inquiryId,
        title: inquiry.extractedDetails.title,
        clientName: inquiry.clientName,
        clientEmail: inquiry.clientEmail,
        value: inquiry.quote.netTotal,
        stage: 'Proposal Approved'
      });

      // 5. Update Telegram Message
      await ctx.editMessageText(
        `✅ *PROPOSAL APPROVED*\n\n` +
        `• *Project:* ${inquiry.extractedDetails.title}\n` +
        `• *Client:* ${inquiry.clientName}\n` +
        `• *Value:* $${inquiry.quote.netTotal.toLocaleString()}\n` +
        `• *Status:* Approved & Synced to CRM!`,
        { parse_mode: 'Markdown' }
      );

      // 6. Send PDF to user on Telegram
      if (fs.existsSync(pdfPath)) {
        await ctx.replyWithDocument({ source: pdfPath, filename: pdfFileName }, {
          caption: `📄 Generated PDF Proposal for *${inquiry.clientName}*.`
        });
      }
    } catch (error) {
      console.error('Error during Telegram approval processing:', error);
      await ctx.reply(`❌ Error processing approval: ${error.message}`);
    }
  });

  // Handle Reject Action
  bot.action(/^reject_(.+)$/, async (ctx) => {
    const inquiryId = ctx.match[1];
    const inquiry = getInquiryById(inquiryId);
    
    if (!inquiry) {
      return ctx.answerCbQuery('Inquiry not found.');
    }
    
    await ctx.answerCbQuery('Proposal Rejected.');
    
    updateInquiry(inquiryId, {
      status: 'rejected',
      auditLog: [{
        timestamp: new Date().toISOString(),
        event: 'Proposal rejected by manager via Telegram.'
      }]
    });

    await ctx.editMessageText(
      `❌ *PROPOSAL REJECTED*\n\n` +
      `• *Project:* ${inquiry.extractedDetails.title || 'Untitled'}\n` +
      `• *Client:* ${inquiry.clientName}\n` +
      `• *Status:* Rejected by Manager.`,
      { parse_mode: 'Markdown' }
    );
  });

  // Handle Request Clarification Action
  bot.action(/^clarify_(.+)$/, async (ctx) => {
    const inquiryId = ctx.match[1];
    const inquiry = getInquiryById(inquiryId);
    
    if (!inquiry) {
      return ctx.answerCbQuery('Inquiry not found.');
    }

    await ctx.answerCbQuery('Requesting clarification...');

    updateInquiry(inquiryId, {
      status: 'clarification_needed',
      auditLog: [{
        timestamp: new Date().toISOString(),
        event: 'Manager requested clarification from client.'
      }]
    });

    await ctx.editMessageText(
      `✉️ *CLARIFICATION REQUESTED*\n\n` +
      `• *Client:* ${inquiry.clientName}\n` +
      `• *Status:* Awaiting client response regarding missing information.`,
      { parse_mode: 'Markdown' }
    );
  });
}

/**
 * Sends a notification to the manager on Telegram requesting quote approval.
 * @param {Object} inquiry - Client inquiry details.
 * @param {Object} quote - Estimated quote details.
 */
export async function sendApprovalRequest(inquiry, quote) {
  if (!bot) {
    console.warn('Cannot send Telegram notification: Bot not initialized.');
    return false;
  }
  if (!activeChatId) {
    console.warn('Cannot send Telegram notification: No active chat ID. Message "/start" to your Telegram Bot.');
    return false;
  }

  const messageText = 
    `🔔 *NEW PROPOSAL FOR APPROVAL*\n\n` +
    `• *Project:* ${inquiry.extractedDetails.title}\n` +
    `• *Client:* ${inquiry.clientName} (${inquiry.clientEmail})\n` +
    `• *Timeline:* ${inquiry.extractedDetails.deadline || 'TBD'}\n` +
    `• *Client Budget:* ${inquiry.extractedDetails.budget ? '$' + inquiry.extractedDetails.budget.toLocaleString() : 'Not stated'}\n\n` +
    `*📊 Cost Estimation Breakdown:*\n` +
    quote.breakdown.map(b => `  - _${b.name}_: ${b.hours}h ($${b.subtotal.toLocaleString()})`).join('\n') + `\n\n` +
    `*💰 Financial Summary:*\n` +
    `  - *Gross Total:* $${quote.grossTotal.toLocaleString()}\n` +
    `  - *Discount:* ${quote.discount}% (-$${quote.discountAmount.toLocaleString()})\n` +
    `  - *Net Total:* $${quote.netTotal.toLocaleString()}\n\n` +
    `⚠️ _Please review and approve the generated quote._`;

  const keyboard = Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ Approve', `approve_${inquiry.id}`),
      Markup.button.callback('❌ Reject', `reject_${inquiry.id}`)
    ],
    [
      Markup.button.callback('✉️ Ask Clarification', `clarify_${inquiry.id}`)
    ]
  ]);

  try {
    const msg = await bot.telegram.sendMessage(activeChatId, messageText, {
      parse_mode: 'Markdown',
      ...keyboard
    });
    return msg.message_id;
  } catch (error) {
    console.error('Failed to send Telegram message:', error);
    return false;
  }
}

/**
 * Starts the Telegram Bot long-polling server.
 */
export function startBot() {
  if (bot) {
    bot.launch()
      .then(() => console.log('Telegram Bot launched successfully.'))
      .catch((err) => console.error('Failed to launch Telegram Bot:', err));

    // Enable graceful stop
    process.once('SIGINT', () => bot.stop('SIGINT'));
    process.once('SIGTERM', () => bot.stop('SIGTERM'));
  }
}

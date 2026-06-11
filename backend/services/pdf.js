import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Generates a clean, professional PDF document for the project proposal.
 * @param {Object} inquiry - The customer inquiry details.
 * @param {Object} quote - The calculated quote and scope.
 * @param {string} outputPath - The destination file path.
 * @returns {Promise<string>} - Resolves with the outputPath on success.
 */
export function generateProposalPDF(inquiry, quote, outputPath) {
  return new Promise((resolve, reject) => {
    try {
      // Ensure directory exists
      const dir = path.dirname(outputPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const writeStream = fs.createWriteStream(outputPath);
      doc.pipe(writeStream);

      // Color Palette (Sleek professional theme)
      const primaryColor = '#1A365D';   // Deep Blue
      const secondaryColor = '#319795'; // Teal
      const textColor = '#2D3748';      // Charcoal
      const lightBg = '#F7FAFC';        // Off-white
      const borderLine = '#E2E8F0';     // Border light gray

      // --- HEADER ---
      doc.rect(0, 0, 595.28, 120).fill(primaryColor);
      doc.fillColor('#FFFFFF')
         .font('Helvetica-Bold')
         .fontSize(24)
         .text('PROJECT PROPOSAL', 50, 40);
      doc.fontSize(10)
         .font('Helvetica')
         .text('QuotePilot Automated Proposal System', 50, 70);
      
      // Company info in header (right-aligned)
      doc.fillColor('#E2E8F0')
         .fontSize(10)
         .text('QuotePilot Inc.', 400, 40, { align: 'right', width: 145 })
         .text('contact@quotepilot.ai', 400, 55, { align: 'right', width: 145 })
         .text('https://quotepilot.ai', 400, 70, { align: 'right', width: 145 });

      // Reset text color
      doc.fillColor(textColor);

      // --- CLIENT & PROJECT INFO ---
      doc.y = 150;
      doc.fontSize(12).font('Helvetica-Bold').fillColor(secondaryColor).text('PREPARED FOR:');
      doc.fontSize(10).font('Helvetica-Bold').fillColor(textColor).text(inquiry.clientName, 50, doc.y + 5);
      doc.font('Helvetica').text(`Email: ${inquiry.clientEmail}`);
      doc.text(`Date: ${new Date().toLocaleDateString('en-US')}`);
      doc.text(`Proposal ID: PRO-${inquiry.id.slice(4, 12).toUpperCase()}`);

      doc.y = 150;
      doc.fontSize(12).font('Helvetica-Bold').fillColor(secondaryColor).text('PREPARED BY:', 320);
      doc.fontSize(10).font('Helvetica-Bold').fillColor(textColor).text('QuotePilot Sales Agent', 320, doc.y + 5);
      doc.font('Helvetica').text('Powered by Qwen Cloud API', 320);
      doc.text('Status: Pending Manager Approval', 320);

      // Divider line
      doc.moveTo(50, 230).lineTo(545, 230).strokeColor(borderLine).stroke();

      // --- PROJECT OVERVIEW ---
      doc.y = 250;
      doc.x = 50;
      doc.fontSize(14).font('Helvetica-Bold').fillColor(primaryColor).text('1. Project Description');
      doc.fontSize(10).font('Helvetica').fillColor(textColor).text(quote.proposalSummary || 'Custom software development services.', 50, doc.y + 8, {
        width: 495,
        align: 'justify',
        lineGap: 4
      });

      // --- SCOPE OF WORK & ESTIMATES ---
      doc.y = doc.y + 30;
      doc.fontSize(14).font('Helvetica-Bold').fillColor(primaryColor).text('2. Scope of Work & Estimated Effort');
      
      doc.y = doc.y + 10;
      // Table Header
      const tableTop = doc.y;
      doc.rect(50, tableTop, 495, 20).fill(lightBg);
      doc.fillColor(textColor).font('Helvetica-Bold').fontSize(9);
      doc.text('Service/Module Name', 60, tableTop + 6, { width: 200 });
      doc.text('Hourly Rate', 280, tableTop + 6, { width: 80, align: 'right' });
      doc.text('Estimated Hours', 370, tableTop + 6, { width: 90, align: 'right' });
      doc.text('Subtotal', 470, tableTop + 6, { width: 65, align: 'right' });

      let currentY = tableTop + 20;
      doc.font('Helvetica').fontSize(9);
      
      quote.breakdown.forEach((item) => {
        // Draw row bottom border
        doc.moveTo(50, currentY + 20).lineTo(545, currentY + 20).strokeColor(borderLine).stroke();
        
        doc.fillColor(textColor);
        doc.text(item.name, 60, currentY + 6, { width: 200 });
        doc.text(`$${item.hourlyRate}/hr`, 280, currentY + 6, { width: 80, align: 'right' });
        doc.text(`${item.hours} hrs`, 370, currentY + 6, { width: 90, align: 'right' });
        doc.text(`$${item.subtotal.toLocaleString()}`, 470, currentY + 6, { width: 65, align: 'right' });
        
        currentY += 20;
      });

      // --- FINANCIAL SUMMARY ---
      doc.y = currentY + 20;
      const summaryTop = doc.y;

      doc.rect(320, summaryTop, 225, 85).fill(lightBg);
      doc.fillColor(textColor).font('Helvetica').fontSize(10);
      
      doc.text('Gross Total:', 340, summaryTop + 15);
      doc.font('Helvetica-Bold').text(`$${quote.grossTotal.toLocaleString()}`, 450, summaryTop + 15, { align: 'right', width: 80 });

      doc.font('Helvetica').text(`Discount (${quote.discount}%):`, 340, summaryTop + 35);
      doc.font('Helvetica-Bold').text(`-$${quote.discountAmount.toLocaleString()}`, 450, summaryTop + 35, { align: 'right', width: 80 });

      // Draw thin line before net total
      doc.moveTo(340, summaryTop + 55).lineTo(530, summaryTop + 55).strokeColor(borderLine).stroke();

      doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(11);
      doc.text('Net Total:', 340, summaryTop + 63);
      doc.text(`$${quote.netTotal.toLocaleString()}`, 450, summaryTop + 63, { align: 'right', width: 80 });

      // --- FOOTER / SIGN OFF ---
      doc.y = 750;
      doc.x = 50;
      doc.moveTo(50, 740).lineTo(545, 740).strokeColor(borderLine).stroke();
      doc.fillColor('#A0AEC0').fontSize(8).font('Helvetica')
         .text('This quote is generated automatically by QuotePilot and is valid for 30 days from the date of issue. Subject to final contract approval.', 50, 750, {
           align: 'center',
           width: 495
         });

      doc.end();

      writeStream.on('finish', () => {
        resolve(outputPath);
      });

      writeStream.on('error', (err) => {
        reject(err);
      });
    } catch (error) {
      reject(error);
    }
  });
}
